import React from 'react';
import { Gamepad2, MapPin, Phone, Instagram } from 'lucide-react';
import { BusinessSettings } from '../../shared/types';

interface FooterProps {
  settings: BusinessSettings | null;
  onNavigate: (view: 'home' | 'experiences' | 'games' | 'snacks' | 'location') => void;
  onOpenBooking: () => void;
  onOpenAdmin?: () => void;
  onOpenTracker?: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  settings,
  onNavigate,
  onOpenAdmin,
  onOpenTracker
}) => {
  const businessName = settings?.businessName || 'The Nitro Station – Gaming Adda';
  const address =
    settings?.address?.fullFormatted ||
    'Shop No. 6, Channamma Arcade, Prashant Layout, Vidyanagar, Hubli – 580031, Karnataka, India';
  const phone = settings?.phone || '8088147099';
  const instagram = settings?.instagram || '@the_nitro_station';
  const instagramUrl = settings?.instagramUrl || 'https://instagram.com/the_nitro_station';

  return (
    <footer className="bg-[#0C0C0A]/65 border-t border-white/[0.08] text-[#C2C4C8] text-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-10 text-left">

          {/* Brand */}
          <div className="space-y-3.5">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#202020] border border-white/[0.10] flex items-center justify-center shrink-0">
                <Gamepad2 className="w-4.5 h-4.5 text-[#F15419]" />
              </div>
              <span className="font-display font-bold text-base text-[#FFFFFF] tracking-tight">
                THE <span className="text-[#F15419]">NITRO</span> STATION
              </span>
            </div>
            <p className="text-[#77E7FE] font-semibold text-[11px] tracking-[0.2em] uppercase">
              Enter The Game. Exit The Reality.
            </p>
            <p className="text-[#CBD5E1] text-sm leading-relaxed max-w-xs">
              Hubballi gaming lounge featuring PS5 booths, a direct-drive racing simulator, and a room-scale VR station.
            </p>
          </div>

          {/* Navigation */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-[0.18em] text-[#FFFFFF] mb-4">
              Navigation
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('home')}
                  className="text-[#C2C4C8] hover:text-[#77E7FE] transition-colors cursor-pointer"
                >
                  Home
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('experiences')}
                  className="text-[#C2C4C8] hover:text-[#77E7FE] transition-colors cursor-pointer"
                >
                  Gaming Experiences
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('games')}
                  className="text-[#C2C4C8] hover:text-[#77E7FE] transition-colors cursor-pointer"
                >
                  Available Games
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('snacks')}
                  className="text-[#C2C4C8] hover:text-[#77E7FE] transition-colors cursor-pointer"
                >
                  Snacks &amp; Beverages
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('location')}
                  className="text-[#C2C4C8] hover:text-[#77E7FE] transition-colors cursor-pointer"
                >
                  Location &amp; Contact
                </button>
              </li>
              {onOpenTracker && (
                <li>
                  <button
                    type="button"
                    onClick={onOpenTracker}
                    className="text-[#77E7FE] hover:text-[#F15419] font-semibold transition-colors cursor-pointer"
                  >
                    My Bookings &amp; Rewards
                  </button>
                </li>
              )}
            </ul>
          </div>

          {/* Store Information */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-[0.18em] text-[#FFFFFF] mb-4">
              Store Information
            </h4>
            <div className="space-y-3.5 text-sm">
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#F15419] shrink-0 mt-1" />
                <span className="text-[#C2C4C8] leading-snug">{address}</span>
              </div>

              <div className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-[#77E7FE] shrink-0" />
                <a
                  href={`tel:${phone}`}
                  className="text-[#FFFFFF] hover:text-[#F15419] font-medium font-mono tabular-nums transition-colors"
                >
                  +91 {phone}
                </a>
              </div>

              <div className="flex items-center gap-2.5">
                <Instagram className="w-4 h-4 text-[#77E7FE] shrink-0" />
                <a
                  href={instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#C2C4C8] hover:text-[#FFFFFF] font-medium transition-colors"
                >
                  {instagram}
                </a>
              </div>
            </div>
          </div>

        </div>

        {/* Bottom Copyright Row */}
        <div className="pt-6 mt-10 border-t border-white/[0.08] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#84878D]">
          <p>© {new Date().getFullYear()} {businessName}. All rights reserved.</p>
          <div className="flex items-center gap-3">
            <p>Vidyanagar, Hubli – 580031</p>
            {onOpenAdmin && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="text-[#C2C4C8] hover:text-[#77E7FE] transition-colors font-medium cursor-pointer"
                >
                  Staff / Admin Portal
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
};
