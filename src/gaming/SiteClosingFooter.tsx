import React from 'react';
import { BusinessSettings } from '../../shared/types';
import { STORE_INFO } from './catalog';
import { DrawnArrow } from './DrawnArrow';

interface SiteClosingFooterProps {
  settings: BusinessSettings | null;
  onBookSession: () => void;
  onOpenMyBookings: () => void;
  onOpenAdmin: () => void;
  onNavigateTo: (sectionId: string) => void;
}

export const SiteClosingFooter: React.FC<SiteClosingFooterProps> = ({
  settings,
  onBookSession,
  onOpenMyBookings,
  onOpenAdmin,
  onNavigateTo,
}) => {
  const phone = (settings?.phone || STORE_INFO.defaultPhone).replace(/\D/g, '');
  const whatsappUrl = `https://wa.me/91${phone.slice(-10)}?text=${encodeURIComponent(
    'Hello The Nitro Station, I would like to reserve a gaming slot.'
  )}`;

  return (
    <footer
      aria-labelledby="closing-heading"
      className="taste-footer closing footer--dark"
      style={{ '--h': 1 } as React.CSSProperties}
    >
      <div className="taste-wrap justify-between gap-16">
        {/* Dealt close--type: heading + full-width primary action button */}
        <div className="grid gap-6">
          <div className="grid max-w-[760px] gap-3">
            <h2 id="closing-heading">Reserve your bay in Hubballi</h2>
            <p className="t-lead text-[var(--muted)]">
              PS5 lounges, direct-drive racing simulator, and VR arena open daily from 11:00 AM at Channamma Arcade.
            </p>
          </div>

          <button
            type="button"
            onClick={onBookSession}
            className="t-btn t-btn--primary t-btn--xl"
          >
            <span>Book a session</span>
            <DrawnArrow />
          </button>
        </div>

        {/* Quiet architectural footer columns + legal row */}
        <div className="grid gap-10">
          <div className="grid grid-cols-1 gap-8 border-t border-[var(--line)] pt-10 md:grid-cols-12">
            <div className="grid content-start gap-3 md:col-span-6">
              <a
                href="#top"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateTo('top');
                }}
                className="inline-flex items-center gap-2.5 text-[24px] font-medium tracking-[-0.025em] text-[var(--ink)]"
              >
                <span className="t-mark-ring" aria-hidden="true" />
                <span>The Nitro Station</span>
              </a>
              <p className="max-w-[38ch] text-[14px] text-[var(--muted)]">
                {settings?.address?.fullFormatted || STORE_INFO.fullAddress}
              </p>
            </div>

            <div className="grid content-start gap-3 md:col-span-3">
              <h3 className="text-[14px] font-medium text-[var(--muted)]">Venue</h3>
              <ul className="grid gap-2.5 text-[14px]">
                {[
                  { id: 'top', label: 'Story' },
                  { id: 'games', label: 'Games' },
                  { id: 'rankings', label: 'Rankings' },
                  { id: 'visit', label: 'Prices & visit' },
                ].map((item) => (
                  <li key={item.id}>
                    <a
                      href={`#${item.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigateTo(item.id);
                      }}
                      className="text-[var(--ink)] transition-colors hover:text-[var(--action)]"
                    >
                      {item.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div className="grid content-start gap-3 md:col-span-3">
              <h3 className="text-[14px] font-medium text-[var(--muted)]">Connect</h3>
              <ul className="grid gap-2.5 text-[14px]">
                <li>
                  <button
                    type="button"
                    onClick={onOpenMyBookings}
                    className="text-[var(--ink)] transition-colors hover:text-[var(--action)] cursor-pointer"
                  >
                    My bookings
                  </button>
                </li>
                <li>
                  <a
                    href={STORE_INFO.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[var(--ink)] transition-colors hover:text-[var(--action)]"
                  >
                    Google Maps
                  </a>
                </li>
                <li>
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[var(--ink)] transition-colors hover:text-[var(--action)]"
                  >
                    WhatsApp
                  </a>
                </li>
                <li>
                  <a
                    href={STORE_INFO.instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[var(--ink)] transition-colors hover:text-[var(--action)]"
                  >
                    Instagram ({STORE_INFO.instagramHandle})
                  </a>
                </li>
                <li>
                  <a
                    href="#admin"
                    onClick={(e) => {
                      e.preventDefault();
                      onOpenAdmin();
                    }}
                    className="text-[var(--muted)] transition-colors hover:text-[var(--ink)]"
                  >
                    Staff portal
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--line)] pt-5 text-[13px] text-[var(--muted)]">
            <span>&copy; {new Date().getFullYear()} The Nitro Station – Gaming Adda</span>
            <span>Vidya Nagar, Hubballi · Open daily from 11:00 AM</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
