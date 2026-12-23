import React, { useEffect, useRef } from 'react';
import { ShieldCheck, SlidersHorizontal, X, Check } from 'lucide-react';
import { AdConsentChoice, useAdConsent } from '../../utils/adConsent';

interface AdConsentBannerProps {
  adsenseReady: boolean;
  requireConsent: boolean;
  onOpenCookiePolicy?: () => void;
}

export const AdConsentBanner: React.FC<AdConsentBannerProps> = ({
  adsenseReady,
  requireConsent,
  onOpenCookiePolicy,
}) => {
  const { consent, setConsent, modalOpen, openModal, closeModal } = useAdConsent();
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  // Show the bottom consent banner on first visit when consent has not been chosen yet.
  // Essential Only and Accept All carry equal visual prominence (no dark patterns).
  const showBottomBar = requireConsent && consent === 'unset' && !modalOpen;

  useEffect(() => {
    if (!modalOpen) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      prevFocus?.focus?.();
    };
  }, [modalOpen, closeModal]);

  if (!showBottomBar && !modalOpen) {
    return null;
  }

  const options: Array<{
    id: Exclude<AdConsentChoice, 'unset'>;
    title: string;
    detail: string;
  }> = [
    {
      id: 'essential_only',
      title: 'Essential only (no advertising cookies)',
      detail:
        'Disables optional advertising scripts completely. Only strictly necessary login, booking, and preference storage remain active.',
    },
    {
      id: 'non_personalized',
      title: 'Non-personalized ads only',
      detail:
        'Permits contextual placements without cross-site profiling or personalized advertising cookies.',
    },
    {
      id: 'accepted_all',
      title: 'Accept all (personalized & partner ads)',
      detail: adsenseReady
        ? 'Allows approved Google AdSense units and aggregated impression reporting.'
        : 'Saves your permission for approved advertising units when enabled in future.',
    },
  ];

  return (
    <>
      {showBottomBar && (
        <aside
          role="region"
          aria-label="Cookie and privacy consent"
          className="fixed bottom-4 left-4 right-4 z-[95] mx-auto max-w-4xl rounded-2xl border border-rule-strong bg-paper-2/96 px-4 py-3.5 text-ink shadow-2xl backdrop-blur-md sm:px-5"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rule-strong bg-paper-3 text-cyan">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="font-syne text-sm font-semibold text-ink">
                  Cookie &amp; privacy choices
                </p>
                <p className="mt-0.5 font-space text-xs leading-relaxed text-ink-2">
                  We use strictly necessary cookies for login and bookings. Optional advertising cookies stay off unless you allow them.{' '}
                  {onOpenCookiePolicy && (
                    <button
                      type="button"
                      onClick={onOpenCookiePolicy}
                      className="text-cyan underline underline-offset-4 hover:text-ink cursor-pointer"
                    >
                      Cookie policy
                    </button>
                  )}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openModal}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rule-strong bg-paper px-3 font-space text-xs font-medium text-ink transition-colors hover:border-cyan hover:text-cyan focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan cursor-pointer"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                Manage
              </button>
              <button
                type="button"
                onClick={() => setConsent('essential_only')}
                className="h-9 rounded-lg border border-rule-strong bg-paper-3 px-3.5 font-space text-xs font-semibold text-ink transition-colors hover:border-cyan hover:text-cyan focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan cursor-pointer"
              >
                Essential only
              </button>
              <button
                type="button"
                onClick={() => setConsent('accepted_all')}
                className="h-9 rounded-lg border border-rule-strong bg-paper-3 px-3.5 font-space text-xs font-semibold text-ink transition-colors hover:border-accent hover:text-accent-bright focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan cursor-pointer"
              >
                Accept all
              </button>
            </div>
          </div>
        </aside>
      )}

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="nitro-ad-consent-title"
          className="fixed inset-0 z-[120] flex items-center justify-center bg-paper/86 p-4 backdrop-blur-sm"
          onClick={closeModal}
        >
          <div
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-rule-strong bg-paper-2 text-ink shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-rule bg-paper-3 px-6 py-4">
              <div>
                <p className="font-space text-xs font-medium text-accent-bright">
                  The Nitro Station privacy controls
                </p>
                <h3
                  id="nitro-ad-consent-title"
                  className="mt-0.5 font-syne text-lg font-bold tracking-tight text-ink"
                >
                  Cookie &amp; advertising preferences
                </h3>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={closeModal}
                aria-label="Close privacy preferences"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-rule-strong bg-paper text-ink-2 transition-colors hover:border-cyan hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-4 px-6 py-5">
              <p className="font-space text-xs leading-relaxed text-ink-2">
                Our hero showcase and booking workflow remain ad-free. Choose how optional cookies may be used below — you can change this anytime from the footer.
              </p>

              <div className="space-y-2.5">
                {options.map((opt) => {
                  const selected = consent === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setConsent(opt.id)}
                      className={`w-full rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan cursor-pointer ${
                        selected
                          ? 'border-accent bg-paper-3'
                          : 'border-rule bg-paper hover:border-rule-strong'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-space text-sm font-semibold text-ink">{opt.title}</span>
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                            selected
                              ? 'border-accent bg-accent text-accent-ink'
                              : 'border-rule-strong bg-paper-2 text-transparent'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      </div>
                      <p className="mt-1 font-space text-xs leading-relaxed text-ink-2">{opt.detail}</p>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-3 font-space text-xs text-muted">
                <span>
                  Current choice:{' '}
                  <strong className="font-semibold text-ink">
                    {consent === 'unset' ? 'Essential only (not saved yet)' : consent.replace('_', ' ')}
                  </strong>
                </span>
                {onOpenCookiePolicy && (
                  <button
                    type="button"
                    onClick={() => {
                      closeModal();
                      onOpenCookiePolicy();
                    }}
                    className="text-cyan underline underline-offset-4 hover:text-ink cursor-pointer"
                  >
                    Read cookie policy
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

