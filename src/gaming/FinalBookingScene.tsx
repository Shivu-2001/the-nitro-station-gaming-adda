import React, { useState } from 'react';
import { MapPin, ExternalLink } from 'lucide-react';
import { BusinessSettings } from '../../shared/types';
import { STORE_INFO } from './catalog';
import { DrawnArrow } from './DrawnArrow';
import { ScrollKineticHeadline } from './KineticText';

interface FinalBookingSceneProps {
  settings: BusinessSettings | null;
  reducedMotion: boolean;
  onBookExperience: (experienceId?: string) => void;
  onOpenMyBookings: () => void;
  onOpenAdmin: () => void;
  onNavigateTo: (sectionId: string) => void;
}

const EXPERIENCE_RATES = [
  {
    id: 'exp_ps5',
    index: '01',
    title: 'PS5',
    price: '₹120',
    unit: '/ hour',
    detail: '4K HDR 120Hz bay · DualSense controllers · Extra player ₹50',
    accent: '#F5C518',
  },
  {
    id: 'exp_racing_sim',
    index: '02',
    title: 'Racing Simulator',
    price: '₹199',
    unit: '/ hour',
    detail: 'Force-feedback wheel & 3-pedal cockpit · Extra player ₹50',
    accent: '#FF5412',
  },
  {
    id: 'exp_vr',
    index: '03',
    title: 'VR',
    price: '₹150',
    unit: '/ 30 minutes',
    detail: '360-degree room-scale motion tracking arena',
    accent: '#D6A845',
  },
] as const;

export const FinalBookingScene: React.FC<FinalBookingSceneProps> = ({
  settings,
  reducedMotion,
  onBookExperience,
  onOpenMyBookings,
  onOpenAdmin,
  onNavigateTo,
}) => {
  const [mapLoaded, setMapLoaded] = useState(false);

  const cleanPhone = (settings?.phone || STORE_INFO.defaultPhone).replace(/\D/g, '');
  const whatsappUrl = `https://wa.me/91${cleanPhone.slice(-10)}?text=${encodeURIComponent(
    'Hello The Nitro Station, I would like to book a gaming session.'
  )}`;
  const displayAddress = settings?.address?.fullFormatted || STORE_INFO.fullAddress;

  return (
    <footer
      id="book"
      aria-labelledby="final-booking-heading"
      className="relative overflow-hidden bg-[#09090B] pb-12 pt-24 text-[#F5F1E8] sm:pt-32"
    >
      {/* Subtle architectural horizon illumination */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px]"
        style={{
          background:
            'radial-gradient(ellipse 65% 55% at 50% 0%, rgba(245, 197, 24, 0.12) 0%, rgba(255, 84, 18, 0.04) 40%, rgba(9, 9, 11, 0) 75%)',
        }}
      />

      <div className="nitro-wrap relative z-10">
        {/* Kinetic Closing Headline */}
        <div className="max-w-[960px]">
          <p className="font-mono-tabular text-xs font-medium tracking-[0.28em] text-[#D6A845]">
            SECTION 05 · BOOK YOUR EXPERIENCE
          </p>
          <ScrollKineticHeadline
            id="final-booking-heading"
            variant="mask-rise"
            reducedMotion={reducedMotion}
            className="font-orbitron mt-4 text-[clamp(32px,5.6vw,74px)] font-black leading-[1.0] tracking-[-0.02em] text-[#F5F1E8]"
            lines={[
              { text: 'YOUR GAME STARTS HERE.' },
              {
                text: 'THE NITRO STATION.',
                className:
                  'mt-2 text-[clamp(18px,2.4vw,30px)] font-bold tracking-[0.12em] text-[#F5C518]',
              },
            ]}
          />
        </div>

        {/* Three Sculptural Pricing Pillars */}
        <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-3">
          {EXPERIENCE_RATES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onBookExperience(item.id)}
              className="group flex flex-col justify-between rounded-[14px] border border-white/12 bg-[#151519] p-7 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D6A845]/60"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span
                    className="font-mono-tabular text-xs font-semibold tracking-[0.2em]"
                    style={{ color: item.accent }}
                  >
                    {item.index}
                  </span>
                  <span className="font-mono-tabular text-xs text-[#9A958C] transition-colors group-hover:text-[#F5F1E8]">
                    Select bay
                  </span>
                </div>

                <h3 className="font-orbitron mt-4 text-xl font-bold text-[#F5F1E8]">
                  {item.title}
                </h3>

                <div className="mt-4 flex items-baseline gap-2">
                  <span
                    className="font-orbitron font-mono-tabular text-4xl font-extrabold"
                    style={{ color: item.accent }}
                  >
                    {item.price}
                  </span>
                  <span className="font-mono-tabular text-sm text-[#9A958C]">
                    {item.unit}
                  </span>
                </div>

                <p className="mt-4 text-sm leading-relaxed text-[#9A958C]">
                  {item.detail}
                </p>
              </div>

              <div className="mt-7 flex items-center gap-2 border-t border-white/10 pt-4 text-xs font-semibold tracking-[0.06em] text-[#F5F1E8] transition-colors group-hover:text-[#F5C518]">
                <span>Book {item.title}</span>
                <DrawnArrow />
              </div>
            </button>
          ))}
        </div>

        {/* Direct Action Row + Embedded Visible Hubballi Location Map */}
        <div className="mt-12 grid grid-cols-1 gap-8 border-t border-white/10 pt-10 lg:grid-cols-12 lg:items-stretch">
          {/* Left 5 cols: Primary Booking Actions & Venue Coordinates */}
          <div className="flex flex-col justify-between gap-7 lg:col-span-5">
            <div>
              <p className="font-mono-tabular text-xs font-medium tracking-[0.24em] text-[#D6A845]">
                FIND US IN HUBBALLI
              </p>
              <h3 className="font-orbitron mt-2 text-2xl font-bold text-[#F5F1E8]">
                THE NITRO STATION – GAMING ADDA
              </h3>
              <p className="mt-3 text-[15px] leading-relaxed text-[#9A958C]">
                {displayAddress}
              </p>
              <p className="mt-2 font-mono-tabular text-xs text-[#F5C518]">
                {STORE_INFO.openingHours}
              </p>
            </div>

            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={() => onBookExperience()}
                className="nitro-btn nitro-btn--yellow !min-h-[54px] w-full !px-7 !text-[15px]"
              >
                <span>BOOK YOUR EXPERIENCE</span>
                <DrawnArrow />
              </button>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <a
                  href={STORE_INFO.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="nitro-btn nitro-btn--dark-outline !min-h-[50px] w-full !px-5 !text-[13px]"
                >
                  <MapPin className="h-4 w-4 text-[#F5C518]" />
                  <span>GET DIRECTIONS</span>
                </a>

                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="nitro-btn nitro-btn--dark-outline !min-h-[50px] w-full !px-5 !text-[13px]"
                >
                  <span>WHATSAPP</span>
                  <DrawnArrow />
                </a>
              </div>
            </div>
          </div>

          {/* Right 7 cols: Visible Interactive Google Maps Embed + Always-Working External Link Bar */}
          <div className="flex flex-col overflow-hidden rounded-[14px] border border-white/12 bg-[#151519] lg:col-span-7">
            <div className="relative min-h-[280px] flex-1 bg-[#111115]">
              {!mapLoaded && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
                  <MapPin className="h-6 w-6 text-[#F5C518]" />
                  <p className="font-orbitron text-sm font-semibold text-[#F5F1E8]">
                    Channamma Arcade, Vidya Nagar, Hubballi
                  </p>
                  <p className="text-xs text-[#9A958C]">
                    Loading interactive map — or open directly in Google Maps below.
                  </p>
                </div>
              )}

              <iframe
                title="The Nitro Station – Gaming Adda, Channamma Arcade, Vidya Nagar, Hubballi"
                src={STORE_INFO.googleMapsEmbedUrl}
                loading="eager"
                referrerPolicy="no-referrer-when-downgrade"
                onLoad={() => setMapLoaded(true)}
                className="relative z-10 h-full min-h-[280px] w-full border-0 grayscale-[20%] contrast-[1.06]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#111115] px-5 py-3.5">
              <span className="font-mono-tabular text-xs text-[#9A958C]">
                Channamma Arcade · Prashant Colony · Hubballi 580031
              </span>
              <a
                href={STORE_INFO.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F5C518] transition-colors hover:text-[#ffd43b]"
              >
                <span>Open in Google Maps</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>

        {/* Quiet Architectural Footer Meta + Preserved Customer Bookings & Staff Admin Access */}
        <div className="mt-16 flex flex-col justify-between gap-6 border-t border-white/10 pt-8 md:flex-row md:items-center">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[#9A958C]">
            <button
              type="button"
              onClick={() => onNavigateTo('hero')}
              className="font-orbitron text-xs font-bold tracking-[0.14em] text-[#F5F1E8] transition-colors hover:text-[#F5C518]"
            >
              THE NITRO STATION
            </button>
            <button
              type="button"
              onClick={() => onNavigateTo('experiences')}
              className="transition-colors hover:text-[#F5F1E8]"
            >
              Experiences
            </button>
            <button
              type="button"
              onClick={() => onNavigateTo('games')}
              className="transition-colors hover:text-[#F5F1E8]"
            >
              Games
            </button>
            <button
              type="button"
              onClick={() => onNavigateTo('the-store')}
              className="transition-colors hover:text-[#F5F1E8]"
            >
              The Store
            </button>
            <button
              type="button"
              onClick={onOpenMyBookings}
              className="transition-colors hover:text-[#F5F1E8]"
            >
              My Bookings
            </button>
            <a
              href={STORE_INFO.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-[#F5F1E8]"
            >
              {STORE_INFO.instagramHandle}
            </a>
          </div>

          <button
            type="button"
            onClick={onOpenAdmin}
            className="self-start font-mono-tabular text-xs text-[#9A958C]/80 transition-colors hover:text-[#F5C518] md:self-auto"
          >
            Staff Portal
          </button>
        </div>

        <div className="mt-6 flex flex-col justify-between gap-2 border-t border-white/[0.06] pt-5 text-xs text-[#9A958C]/75 sm:flex-row">
          <span>© {new Date().getFullYear()} The Nitro Station – Gaming Adda, Hubballi.</span>
          <span className="font-mono-tabular">PS5 · RACING SIMULATOR · VR ARENA</span>
        </div>
      </div>
    </footer>
  );
};
