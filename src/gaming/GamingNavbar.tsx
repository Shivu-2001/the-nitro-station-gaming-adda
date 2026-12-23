import React, { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { STORE_INFO } from './catalog';
import { DrawnArrow } from './DrawnArrow';

interface GamingNavbarProps {
  onNavigateTo: (sectionId: string) => void;
  onBookSession: (experienceId?: string) => void;
  onOpenMyBookings: () => void;
}

const ZONE_MENU_ITEMS = [
  {
    id: 'exp_ps5',
    title: 'PS5 gaming',
    meta: '₹120 / hour · 4K HDR bays for 1 to 4 players',
  },
  {
    id: 'exp_racing_sim',
    title: 'Racing simulator',
    meta: '₹199 / hour · Force-feedback wheel and 3-pedal rig',
  },
  {
    id: 'exp_vr',
    title: 'VR arena',
    meta: '₹150 / 30 min · Open 360-degree motion bay',
  },
] as const;

const PLAIN_NAV_LINKS = [
  { id: 'games', label: 'Games' },
  { id: 'rankings', label: 'Rankings' },
  { id: 'visit', label: 'Visit' },
] as const;

export const GamingNavbar: React.FC<GamingNavbarProps> = ({
  onNavigateTo,
  onBookSession,
  onOpenMyBookings,
}) => {
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  useEffect(() => {
    if (!isMobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isMobileOpen]);

  const handleLinkClick = (sectionId: string) => {
    setIsMobileOpen(false);
    onNavigateTo(sectionId);
  };

  return (
    <header className="t-nav">
      <div className="taste-wrap t-nav__bar">
        <a href="#main-content" className="skip-link">
          Skip to content
        </a>

        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            handleLinkClick('top');
          }}
          className="t-nav__logo"
          aria-label="The Nitro Station home"
        >
          <span className="t-mark-ring" aria-hidden="true" />
          <span>The Nitro Station</span>
        </a>

        {/* Desktop nav-mega (opaque, zero blur over WebGL) */}
        <nav
          aria-label="Main navigation"
          className="hidden h-full flex-1 items-center gap-1 lg:flex"
        >
          <div className="t-nav__item flex h-full items-center">
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                handleLinkClick('top');
              }}
              className="t-nav__link"
            >
              <span>Story</span>
              <svg
                className="h-3 w-3 opacity-60 transition-transform duration-200"
                viewBox="0 0 12 12"
                aria-hidden="true"
              >
                <path
                  d="M3 4.5l3 3 3-3"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </a>

            <div className="t-nav__menu">
              <div className="taste-wrap grid grid-cols-12 gap-6">
                <div className="col-span-5 grid content-start gap-2">
                  <p className="t-label text-[var(--muted)]">
                    Book a zone directly
                  </p>
                  <div className="grid gap-1">
                    {ZONE_MENU_ITEMS.map((zone) => (
                      <button
                        key={zone.id}
                        type="button"
                        onClick={() => onBookSession(zone.id)}
                        className="grid gap-0.5 rounded-[var(--r-sm)] py-2 text-left transition-colors hover:text-[var(--action)] cursor-pointer"
                      >
                        <span className="text-[16px] font-medium">{zone.title}</span>
                        <span className="text-[14px] font-normal text-[var(--muted)]">
                          {zone.meta}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="col-span-4 col-start-7 grid content-start gap-2">
                  <p className="t-label text-[var(--muted)]">Vidya Nagar, Hubballi</p>
                  <p className="text-[15px] leading-relaxed text-[var(--muted)]">
                    {STORE_INFO.fullAddress}. {STORE_INFO.openingHours}.
                  </p>
                  <div className="pt-2">
                    <a
                      href={STORE_INFO.googleMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="t-link text-[15px]"
                    >
                      <span>Open in Google Maps</span>
                      <DrawnArrow />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {PLAIN_NAV_LINKS.map((item) => (
            <div key={item.id} className="t-nav__item flex h-full items-center">
              <a
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleLinkClick(item.id);
                }}
                className="t-nav__link"
              >
                {item.label}
              </a>
            </div>
          ))}
        </nav>

        {/* Right actions */}
        <div className="ml-auto flex items-center gap-3 lg:gap-4">
          <button
            type="button"
            onClick={onOpenMyBookings}
            className="t-nav__link hidden lg:inline-flex"
          >
            My bookings
          </button>

          <button
            type="button"
            onClick={() => onBookSession()}
            className="t-btn t-btn--primary text-[14px] sm:text-[15px]"
          >
            <span>Book a session</span>
            <DrawnArrow />
          </button>

          <button
            type="button"
            onClick={() => setIsMobileOpen((prev) => !prev)}
            aria-expanded={isMobileOpen}
            aria-label={isMobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[var(--line-strong)] text-[var(--ink)] lg:hidden cursor-pointer"
          >
            {isMobileOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Full-screen mobile navigation sheet */}
      {isMobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Site navigation"
          className="fixed inset-x-0 bottom-0 top-[var(--nav)] z-50 flex flex-col justify-between overflow-y-auto bg-[var(--p-bg)] px-6 py-6 lg:hidden"
        >
          <nav className="flex flex-col divide-y divide-[var(--line)]">
            <button
              type="button"
              onClick={() => handleLinkClick('top')}
              className="flex min-h-[56px] items-center justify-between text-left text-[20px] font-medium text-[var(--ink)] cursor-pointer"
            >
              <span>Story</span>
            </button>
            {PLAIN_NAV_LINKS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleLinkClick(item.id)}
                className="flex min-h-[56px] items-center justify-between text-left text-[20px] font-medium text-[var(--ink)] cursor-pointer"
              >
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          <div className="mt-8 grid gap-3 border-t border-[var(--line)] pt-6">
            <button
              type="button"
              onClick={() => {
                setIsMobileOpen(false);
                onBookSession();
              }}
              className="t-btn t-btn--primary h-12 w-full"
            >
              <span>Book a session</span>
              <DrawnArrow />
            </button>
            <button
              type="button"
              onClick={() => {
                setIsMobileOpen(false);
                onOpenMyBookings();
              }}
              className="t-btn t-btn--secondary h-12 w-full"
            >
              My bookings
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
