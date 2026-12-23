import React from 'react';
import { BusinessSettings } from '../../shared/types';
import { STORE_INFO } from './catalog';
import { DrawnArrow } from './DrawnArrow';

interface PricesLedgerSectionProps {
  settings: BusinessSettings | null;
  onBookExperience: (experienceId?: string) => void;
}

const PRICE_ROWS = [
  {
    id: 'exp_ps5',
    name: 'PS5 gaming',
    detail: '4K HDR station with DualSense controllers',
    price: '₹120 / hour',
    bookable: true,
  },
  {
    id: 'exp_racing_sim',
    name: 'Racing simulator',
    detail: 'Force-feedback wheel, bucket seat, and three-pedal rig',
    price: '₹199 / hour',
    bookable: true,
  },
  {
    id: 'exp_vr',
    name: 'VR gaming',
    detail: 'Room-scale 360-degree virtual reality arena',
    price: '₹150 / 30 min',
    bookable: true,
  },
  {
    id: 'extra_player',
    name: 'Extra player',
    detail: 'Applies to PS5 gaming and racing simulator sessions',
    price: '₹50 / player',
    bookable: false,
  },
] as const;

export const PricesLedgerSection: React.FC<PricesLedgerSectionProps> = ({
  settings,
  onBookExperience,
}) => {
  const phone = (settings?.phone || STORE_INFO.defaultPhone).replace(/\D/g, '');
  const whatsappUrl = `https://wa.me/91${phone.slice(-10)}?text=${encodeURIComponent(
    'Hello The Nitro Station, I would like to book a gaming session.'
  )}`;

  return (
    <section
      id="prices"
      aria-labelledby="prices-heading"
      className="taste-section ground-base"
      style={{ '--h': 1 } as React.CSSProperties}
    >
      <div className="taste-wrap gap-10">
        <div className="grid max-w-[740px] gap-3">
          <h2 id="prices-heading">Session prices</h2>
          <p className="t-lead text-[var(--muted)]">
            Straight hourly and half-hour rates with no membership fees. Walk in or reserve your bay ahead.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
          {/* Left column: Ruled price rows */}
          <div className="lg:col-span-7">
            <ul className="t-rows">
              {PRICE_ROWS.map((row) => (
                <li
                  key={row.id}
                  className="flex flex-wrap items-center justify-between gap-4 py-6"
                >
                  <div className="grid gap-1">
                    <span className="text-[20px] font-medium text-[var(--ink)]">
                      {row.name}
                    </span>
                    <span className="text-[14px] text-[var(--muted)]">
                      {row.detail}
                    </span>
                  </div>

                  <div className="flex items-center gap-5">
                    <span className="font-mono-tabular text-[20px] font-medium text-[var(--ink)]">
                      {row.price}
                    </span>
                    {row.bookable && (
                      <button
                        type="button"
                        onClick={() => onBookExperience(row.id)}
                        className="t-btn t-btn--secondary t-btn--sm"
                      >
                        Book
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Right column: Venue visit & contact panel */}
          <div className="rounded-[var(--r-lg)] border border-[var(--line)] bg-[var(--surface)] p-7 lg:col-span-5 lg:p-8">
            <p className="t-label text-[var(--muted)]">Visit the venue</p>

            <address className="mt-4 not-italic text-[18px] leading-[1.6] text-[var(--ink)]">
              {STORE_INFO.addressLines.map((line) => (
                <span key={line} className="block">
                  {line}
                </span>
              ))}
            </address>

            <dl className="mt-6 grid gap-4 border-t border-[var(--line)] pt-5 text-[15px]">
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-[var(--muted)]">Hours</dt>
                <dd className="text-right font-medium text-[var(--ink)]">
                  {STORE_INFO.openingHours}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-[var(--muted)]">Phone &amp; WhatsApp</dt>
                <dd className="font-mono-tabular text-right font-medium text-[var(--ink)]">
                  +91 {phone.slice(-10)}
                </dd>
              </div>
            </dl>

            <div className="mt-7 flex flex-wrap items-center gap-5">
              <a
                href={STORE_INFO.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="t-link text-[15px]"
              >
                <span>Get directions</span>
                <DrawnArrow />
              </a>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="t-link text-[15px]"
              >
                <span>Message on WhatsApp</span>
                <DrawnArrow />
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
