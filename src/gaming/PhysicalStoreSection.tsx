import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowUpRight, Clock, MapPin } from 'lucide-react';
import { BusinessSettings } from '../../shared/types';
import { STORE_GALLERY_FRAMES, STORE_INFO } from './catalog';

gsap.registerPlugin(ScrollTrigger);

interface PhysicalStoreSectionProps {
  settings: BusinessSettings | null;
  reducedMotion: boolean;
  onBookNow: () => void;
}

export const PhysicalStoreSection: React.FC<PhysicalStoreSectionProps> = ({
  settings,
  reducedMotion,
  onBookNow,
}) => {
  const sectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || reducedMotion) return;

    const ctx = gsap.context(() => {
      const plates = el.querySelectorAll<HTMLElement>('.venue-photo-plate');
      plates.forEach((plate, idx) => {
        const img = plate.querySelector('img');
        if (!img) return;
        gsap.fromTo(
          img,
          { scale: 1.12, yPercent: idx % 2 === 0 ? -4 : 4 },
          {
            scale: 1.0,
            yPercent: idx % 2 === 0 ? 4 : -4,
            ease: 'none',
            scrollTrigger: {
              trigger: plate,
              start: 'top bottom',
              end: 'bottom top',
              scrub: 0.7,
            },
          }
        );
      });
    }, el);

    return () => ctx.revert();
  }, [reducedMotion]);

  const mapsUrl = settings?.googleMapsUrl || STORE_INFO.googleMapsUrl;
  const openingHours = STORE_INFO.openingHours;

  const [mainFloor, ps5Bay, racingBay, vrBay] = STORE_GALLERY_FRAMES;

  return (
    <section
      id="venue"
      ref={sectionRef}
      aria-label="The Real Nitro Station physical venue in Hubballi"
      className="relative z-20 border-t border-[#F4EFE4]/10 bg-[#111116] py-24 text-[#F4EFE4] lg:py-32"
    >
      <div className="nitro-wrap">
        {/* Editorial Heading & Real Location Block */}
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <p className="font-mono-tabular text-xs tracking-[0.24em] text-[#D6A845] uppercase">
              ACT 05 · THE REAL NITRO STATION
            </p>
            <h2 className="mt-4 font-display text-[clamp(2rem,4.6vw,3.9rem)] font-black leading-[0.98] tracking-[-0.025em] text-[#F4EFE4]">
              NOT JUST A PLACE TO PLAY.
              <span className="mt-1 block text-[#F5C518]">
                A PLACE TO EXPERIENCE.
              </span>
            </h2>
          </div>

          <div className="border-t border-[#F4EFE4]/14 pt-6 lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
            <div className="font-display text-sm font-extrabold tracking-[0.12em] text-[#F4EFE4]">
              THE NITRO STATION – GAMING ADDA
            </div>
            <div className="mt-3 flex items-start gap-2.5 text-sm leading-relaxed text-[#F4EFE4]/78">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#F5C518]" aria-hidden="true" />
              <span>
                Channamma Arcade, Prashant Colony, Vidya Nagar, Hubballi, Karnataka – 580031.
              </span>
            </div>
            <div className="mt-2.5 flex items-center gap-2.5 font-mono-tabular text-xs text-[#D6A845]">
              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{openingHours}.</span>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onBookNow}
                className="nitro-btn inline-flex min-h-[44px] items-center gap-2 rounded-sm bg-[#F5C518] px-5 py-2.5 text-xs font-extrabold tracking-[0.1em] text-[#070709] uppercase hover:bg-[#ffcf2c] cursor-pointer"
              >
                <span>Reserve Your Bay</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="nitro-link-underline inline-flex min-h-[44px] items-center gap-1.5 font-mono-tabular text-xs font-semibold tracking-[0.14em] text-[#F4EFE4]/85 uppercase hover:text-[#F5C518]"
              >
                <span>Get Directions</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>

        {/* Authentic 4-Photo Architectural Showcase (Strictly real Hubballi floor photography) */}
        <div className="mt-14 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Primary Wide Showroom Floor */}
          <figure className="venue-photo-plate group relative overflow-hidden border border-[#F4EFE4]/12 bg-[#070709] lg:col-span-8">
            <div className="aspect-[16/10] w-full overflow-hidden">
              <img
                src={mainFloor.image}
                alt={mainFloor.title}
                loading="eager"
                className="h-full w-full object-cover"
              />
            </div>
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(7,7,9,0.05) 45%, rgba(7,7,9,0.86) 100%)',
              }}
            />
            <figcaption className="absolute right-6 bottom-5 left-6 flex items-end justify-between gap-4">
              <div>
                <span className="font-mono-tabular text-[10px] tracking-[0.22em] text-[#F5C518]">
                  {mainFloor.index} · REAL FLOOR
                </span>
                <div className="mt-1 font-display text-lg font-bold text-[#F4EFE4]">
                  {mainFloor.title}
                </div>
              </div>
              <span className="hidden max-w-xs text-right text-xs text-[#F4EFE4]/72 sm:inline">
                {mainFloor.caption}
              </span>
            </figcaption>
          </figure>

          {/* Tall Right Frame: Racing Rig */}
          <figure className="venue-photo-plate group relative overflow-hidden border border-[#F4EFE4]/12 bg-[#070709] lg:col-span-4">
            <div className="aspect-[4/3] h-full w-full overflow-hidden lg:aspect-auto">
              <img
                src={racingBay.image}
                alt={racingBay.title}
                loading="eager"
                className="h-full w-full object-cover"
              />
            </div>
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(7,7,9,0.05) 45%, rgba(7,7,9,0.88) 100%)',
              }}
            />
            <figcaption className="absolute right-5 bottom-5 left-5">
              <span className="font-mono-tabular text-[10px] tracking-[0.22em] text-[#FF5412]">
                {racingBay.index} · SIM BAY
              </span>
              <div className="mt-1 font-display text-base font-bold text-[#F4EFE4]">
                {racingBay.title}
              </div>
            </figcaption>
          </figure>

          {/* Bottom Split: PS5 Bays + VR Zone */}
          <figure className="venue-photo-plate group relative overflow-hidden border border-[#F4EFE4]/12 bg-[#070709] lg:col-span-6">
            <div className="aspect-[16/10] w-full overflow-hidden">
              <img
                src={ps5Bay.image}
                alt={ps5Bay.title}
                loading="eager"
                className="h-full w-full object-cover"
              />
            </div>
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(7,7,9,0.05) 45%, rgba(7,7,9,0.88) 100%)',
              }}
            />
            <figcaption className="absolute right-6 bottom-5 left-6 flex items-end justify-between gap-4">
              <div>
                <span className="font-mono-tabular text-[10px] tracking-[0.22em] text-[#F5C518]">
                  {ps5Bay.index} · CONSOLE LOUNGES
                </span>
                <div className="mt-1 font-display text-base font-bold text-[#F4EFE4]">
                  {ps5Bay.title}
                </div>
              </div>
              <span className="hidden max-w-[230px] text-right text-xs text-[#F4EFE4]/72 sm:inline">
                4K HDR screens · DualSense wireless
              </span>
            </figcaption>
          </figure>

          <figure className="venue-photo-plate group relative overflow-hidden border border-[#F4EFE4]/12 bg-[#070709] lg:col-span-6">
            <div className="aspect-[16/10] w-full overflow-hidden">
              <img
                src={vrBay.image}
                alt={vrBay.title}
                loading="eager"
                className="h-full w-full object-cover"
              />
            </div>
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(7,7,9,0.05) 45%, rgba(7,7,9,0.88) 100%)',
              }}
            />
            <figcaption className="absolute right-6 bottom-5 left-6 flex items-end justify-between gap-4">
              <div>
                <span className="font-mono-tabular text-[10px] tracking-[0.22em] text-[#D6A845]">
                  {vrBay.index} · ROOM-SCALE VR
                </span>
                <div className="mt-1 font-display text-base font-bold text-[#F4EFE4]">
                  {vrBay.title}
                </div>
              </div>
              <span className="hidden max-w-[230px] text-right text-xs text-[#F4EFE4]/72 sm:inline">
                Unrestricted 360° arena floor
              </span>
            </figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
};
