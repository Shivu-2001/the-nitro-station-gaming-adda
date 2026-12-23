import React from 'react';
import { BusinessSettings } from '../../shared/types';
import { STORE_INFO, SUPPLIED_PHOTOS } from './catalog';
import { DrawnArrow } from './DrawnArrow';

interface HubballiFloorSectionProps {
  settings: BusinessSettings | null;
}

export const HubballiFloorSection: React.FC<HubballiFloorSectionProps> = ({
  settings,
}) => {
  const addressText = settings?.address?.fullFormatted || STORE_INFO.fullAddress;
  const mapsUrl = settings?.address?.googleMapsUrl || STORE_INFO.googleMapsUrl;

  return (
    <section
      id="floor"
      aria-labelledby="floor-heading"
      className="taste-section ground-base"
      style={{ '--h': 1 } as React.CSSProperties}
    >
      <div className="taste-wrap gap-10">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="grid max-w-[740px] gap-3">
            <h2 id="floor-heading">Inside the Vidya Nagar floor</h2>
            <p className="t-lead text-[var(--muted)]">
              {addressText}. {STORE_INFO.openingHours}.
            </p>
          </div>

          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="t-link text-[16px]"
          >
            <span>Get directions</span>
            <DrawnArrow />
          </a>
        </div>

        {/* Exclusively the 4 authentic Hubballi venue photographs — strictly ZERO captions on or under any image */}
        <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-6">
          <div className="m-zoom overflow-hidden rounded-[var(--r-lg)] bg-[var(--surface)] lg:col-span-7">
            <img
              src={SUPPLIED_PHOTOS.showroomHero}
              alt="Main console hall and seating inside The Nitro Station at Channamma Arcade, Hubballi"
              loading="eager"
              className="aspect-[4/3] h-full w-full object-cover lg:aspect-auto lg:min-h-[480px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-4 lg:col-span-5 lg:grid-rows-2 lg:gap-6">
            <div className="m-zoom col-span-2 overflow-hidden rounded-[var(--r-lg)] bg-[var(--surface)]">
              <img
                src={SUPPLIED_PHOTOS.ps5}
                alt="PlayStation 5 bays with 4K screens at The Nitro Station Hubballi"
                loading="eager"
                className="aspect-[16/10] h-full w-full object-cover lg:aspect-auto"
              />
            </div>

            <div className="m-zoom overflow-hidden rounded-[var(--r-lg)] bg-[var(--surface)]">
              <img
                src={SUPPLIED_PHOTOS.racing}
                alt="Force-feedback racing simulator cockpit at The Nitro Station Hubballi"
                loading="eager"
                className="aspect-[4/3] h-full w-full object-cover lg:aspect-auto"
              />
            </div>

            <div className="m-zoom overflow-hidden rounded-[var(--r-lg)] bg-[var(--surface)]">
              <img
                src={SUPPLIED_PHOTOS.vr}
                alt="Virtual reality play space inside The Nitro Station Hubballi"
                loading="eager"
                className="aspect-[4/3] h-full w-full object-cover lg:aspect-auto"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
