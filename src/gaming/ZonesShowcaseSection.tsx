import React, { useState } from 'react';
import { SUPPLIED_PHOTOS } from './catalog';
import { DrawnArrow } from './DrawnArrow';

interface ZonesShowcaseSectionProps {
  onBookExperience: (experienceId: string) => void;
}

interface ZoneEntry {
  id: 'exp_ps5' | 'exp_racing_sim' | 'exp_vr';
  index: string;
  name: string;
  rate: string;
  summary: string;
  specs: string[];
  image: string;
  alt: string;
}

const ZONES: ZoneEntry[] = [
  {
    id: 'exp_ps5',
    index: '01',
    name: 'PS5 gaming',
    rate: '₹120 / hour',
    summary:
      'Dedicated 4K HDR PlayStation 5 stations with DualSense wireless controllers, tuned for solo stories and local couch rivalries up to four players.',
    specs: [
      '4K HDR 120Hz displays',
      'DualSense haptic controllers',
      'Extra player ₹50 per session',
    ],
    image: SUPPLIED_PHOTOS.ps5,
    alt: 'PlayStation 5 lounge bays with widescreen displays inside The Nitro Station',
  },
  {
    id: 'exp_racing_sim',
    index: '02',
    name: 'Racing simulator',
    rate: '₹199 / hour',
    summary:
      'Full motorsport bucket seat paired with a force-feedback steering wheel and three-pedal set built for Gran Turismo and Forza Horizon 5.',
    specs: [
      'Direct force-feedback wheel',
      'Progressive three-pedal telemetry set',
      'Extra player ₹50 per session',
    ],
    image: SUPPLIED_PHOTOS.racing,
    alt: 'Force-feedback racing simulator rig and bucket seat at The Nitro Station',
  },
  {
    id: 'exp_vr',
    index: '03',
    name: 'VR arena',
    rate: '₹150 / 30 min',
    summary:
      'Open room-scale virtual reality floor with full six-degree motion tracking and spatial audio so you can move freely without cables getting in the way.',
    specs: [
      '360-degree room-scale play area',
      'Six-degree motion controllers',
      '30-minute and extended slots',
    ],
    image: SUPPLIED_PHOTOS.vr,
    alt: 'Open room-scale virtual reality zone inside The Nitro Station Hubballi',
  },
];

export const ZonesShowcaseSection: React.FC<ZonesShowcaseSectionProps> = ({
  onBookExperience,
}) => {
  const [activeId, setActiveId] = useState<ZoneEntry['id']>('exp_ps5');
  const activeZone = ZONES.find((z) => z.id === activeId) || ZONES[0];

  return (
    <section
      id="zones"
      aria-labelledby="zones-heading"
      className="taste-section ground-base"
      style={{ '--h': 1 } as React.CSSProperties}
    >
      <div className="taste-wrap gap-10">
        <div className="grid max-w-[760px] gap-3">
          <h2 id="zones-heading">Three gaming zones</h2>
          <p className="t-lead text-[var(--muted)]">
            Choose a console bay, a force-feedback racing cockpit, or the room-scale VR floor.
          </p>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch lg:gap-10">
          {/* Left column: Interactive zone rows + active zone specification */}
          <div className="flex flex-col justify-between gap-6 lg:col-span-5">
            <ul className="t-rows" role="tablist" aria-label="Gaming zones">
              {ZONES.map((zone) => {
                const isSelected = zone.id === activeZone.id;
                return (
                  <li key={zone.id}>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      aria-controls={`zone-panel-${zone.id}`}
                      onClick={() => setActiveId(zone.id)}
                      className={`flex w-full items-baseline justify-between gap-4 py-5 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'text-[var(--ink)]'
                          : 'text-[var(--muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      <span className="flex items-baseline gap-4">
                        <span
                          className={`font-mono-tabular text-[13px] ${
                            isSelected ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
                          }`}
                        >
                          {zone.index}
                        </span>
                        <span className="text-[22px] font-medium tracking-[-0.02em]">
                          {zone.name}
                        </span>
                      </span>
                      <span className="font-mono-tabular text-[14px] text-[var(--ink)]">
                        {zone.rate}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>

            <div
              id={`zone-panel-${activeZone.id}`}
              role="tabpanel"
              className="grid gap-5 pt-2"
            >
              <p className="max-w-[48ch] text-[16px] leading-[1.6] text-[var(--ink)]">
                {activeZone.summary}
              </p>

              <ul className="grid gap-2 text-[14px] text-[var(--muted)]">
                {activeZone.specs.map((spec) => (
                  <li key={spec} className="flex items-center gap-3">
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]"
                      aria-hidden="true"
                    />
                    <span>{spec}</span>
                  </li>
                ))}
              </ul>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onBookExperience(activeZone.id)}
                  className="t-btn t-btn--primary"
                >
                  <span>Book a session</span>
                  <DrawnArrow />
                </button>
              </div>
            </div>
          </div>

          {/* Right column: Frameless full-height venue photograph — ZERO captions on or beneath */}
          <div className="lg:col-span-7">
            <div className="m-zoom relative h-full min-h-[300px] overflow-hidden rounded-[var(--r-lg)] bg-[var(--surface)] sm:min-h-[420px] lg:min-h-[520px]">
              <img
                key={activeZone.id}
                src={activeZone.image}
                alt={activeZone.alt}
                loading="eager"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
