import React from 'react';
import { ArrowUpRight, MapPin, MessageCircle, ShieldCheck } from 'lucide-react';
import { BusinessSettings } from '../../shared/types';
import { STORE_INFO, SUPPLIED_PHOTOS } from './catalog';

interface FinalDestinationSectionProps {
  settings: BusinessSettings | null;
  onBookExperience: () => void;
  onOpenMyBookings: () => void;
  onOpenAdmin: () => void;
  onNavigateTo: (sectionId: string) => void;
}

export const FinalDestinationSection: React.FC<FinalDestinationSectionProps> = ({
  settings,
  onBookExperience,
  onOpenMyBookings,
  onOpenAdmin,
  onNavigateTo,
}) => {
  const phone = (settings?.phone || STORE_INFO.defaultPhone).replace(/\D/g, '');
  const whatsappNumber = phone.startsWith('91') ? phone : `91${phone}`;
  const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
    'Hi The Nitro Station! I would like to book a gaming session in Hubballi.'
  )}`;
  const mapsUrl = settings?.googleMapsUrl || STORE_INFO.googleMapsUrl;

  return (
    <footer
      id="visit"
      aria-label="Final booking call to action and footer"
      className="relative z-20 overflow-hidden border-t border-[#F4EFE4]/12 bg-[#070709] text-[#F4EFE4]"
    >
      {/* Subtle atmospheric glow of the authentic Hubballi floor behind closing statement */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <img
          src={SUPPLIED_PHOTOS.showroomHero}
          alt=""
          loading="eager"
          className="h-full w-full object-cover opacity-22"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, #070709 0%, rgba(7,7,9,0.72) 45%, #070709 100%)',
          }}
        />
      </div>

      {/* Act VIII Monumental Closing Stage */}
      <div className="nitro-wrap relative py-28 lg:py-36">
        <div className="max-w-4xl">
          <p className="font-mono-tabular text-xs tracking-[0.26em] text-[#F5C518] uppercase">
            ACT 08 · BOOK YOUR EXPERIENCE
          </p>
          <h2 className="mt-5 font-display text-[clamp(2.4rem,6.4vw,5.4rem)] font-black leading-[0.95] tracking-[-0.03em] text-[#F4EFE4]">
            THE NEXT MOVE
            <span className="mt-1 block text-[#F5C518]">IS YOURS.</span>
          </h2>

          <div className="mt-8 space-y-1 font-display text-sm tracking-[0.16em] text-[#F4EFE4]/85 uppercase sm:text-base">
            <p className="font-bold">THE NITRO STATION</p>
            <p className="text-[#D6A845]">GAMING ADDA</p>
            <p className="font-sans text-sm tracking-normal text-[#F4EFE4]/68 normal-case">
              Channamma Arcade, Vidya Nagar, Hubballi, Karnataka – 580031.
            </p>
          </div>

          <div className="mt-10 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={onBookExperience}
              className="nitro-btn inline-flex min-h-[52px] items-center gap-2.5 rounded-sm bg-[#F5C518] px-7 py-3.5 text-xs font-extrabold tracking-[0.12em] text-[#070709] uppercase hover:bg-[#ffcf2c] cursor-pointer"
            >
              <span>Book Your Experience</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="nitro-btn inline-flex min-h-[52px] items-center gap-2.5 rounded-sm border border-[#F4EFE4]/24 bg-[#111116]/90 px-6 py-3.5 text-xs font-bold tracking-[0.12em] text-[#F4EFE4] uppercase hover:border-[#F5C518] hover:text-[#F5C518]"
            >
              <MapPin className="h-4 w-4" aria-hidden="true" />
              <span>Get Directions</span>
            </a>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="nitro-btn inline-flex min-h-[52px] items-center gap-2.5 rounded-sm border border-[#F4EFE4]/24 bg-[#111116]/90 px-6 py-3.5 text-xs font-bold tracking-[0.12em] text-[#F4EFE4] uppercase hover:border-[#25D366] hover:text-[#25D366]"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              <span>WhatsApp</span>
            </a>
          </div>
        </div>
      </div>

      {/* Quiet Architectural Footer Strip */}
      <div className="relative border-t border-[#F4EFE4]/10 bg-[#070709]/95">
        <div className="nitro-wrap flex flex-col items-start justify-between gap-6 py-7 sm:flex-row sm:items-center">
          <div className="font-mono-tabular text-xs text-[#F4EFE4]/55">
            © {new Date().getFullYear()} THE NITRO STATION – GAMING ADDA · HUBBALLI
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#F4EFE4]/68">
            <button
              type="button"
              onClick={() => onNavigateTo('experiences')}
              className="hover:text-[#F5C518] cursor-pointer"
            >
              Experiences
            </button>
            <button
              type="button"
              onClick={() => onNavigateTo('games')}
              className="hover:text-[#F5C518] cursor-pointer"
            >
              Games
            </button>
            <button
              type="button"
              onClick={onOpenMyBookings}
              className="hover:text-[#F5C518] cursor-pointer"
            >
              Track Bookings
            </button>
            <a
              href={STORE_INFO.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#F5C518]"
            >
              {STORE_INFO.instagramHandle}
            </a>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 font-mono-tabular text-[11px] text-[#D6A845]/85 hover:text-[#F5C518] cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Staff Portal</span>
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
