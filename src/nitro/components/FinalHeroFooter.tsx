import React from 'react';
import { ArrowUpRight, Mail, MapPin, Phone } from 'lucide-react';
import { CHAPTERS } from '../types';

interface FinalHeroFooterProps {
  onOpenExperiencePass: () => void;
  onNavigateTo: (sectionId: string) => void;
}

export const FinalHeroFooter: React.FC<FinalHeroFooterProps> = ({
  onOpenExperiencePass,
  onNavigateTo,
}) => {
  return (
    <div id="final" className="relative z-10">
      {/* Final Closing Hero Banner over the Dawn-Illuminated 3D Nitro Station */}
      <section className="relative flex min-h-screen flex-col justify-end px-6 pt-32 pb-20 lg:px-12">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050505] via-[#050505]/45 to-transparent"
        />

        <div className="relative z-10 mx-auto w-full max-w-[1440px]">
          <div className="max-w-3xl">
            <div className="mb-4 flex items-center gap-3 text-xs font-medium tracking-[0.18em] text-[#C4C8D0]">
              <span className="text-[#FF5A1F]">08</span>
              <span aria-hidden="true">/</span>
              <span>YOUR JOURNEY STARTS HERE</span>
            </div>

            <h2 className="font-display text-[clamp(3.2rem,7.2vw,6.4rem)] font-extrabold leading-[0.92] text-white">
              FUEL YOUR <span className="text-[#FF5A1F]">AMBITION.</span>
            </h2>

            <p className="mt-5 max-w-xl text-lg leading-relaxed text-[#D0D5DE] sm:text-xl">
              Your next journey begins with Nitro Station. Step inside the future of automotive
              performance fueling.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onOpenExperiencePass}
                className="inline-flex items-center gap-2.5 rounded-md bg-[#FF5A1F] px-7 py-4 text-sm font-bold tracking-[0.08em] text-white transition-colors duration-200 hover:bg-[#e54b14] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00A8FF]"
              >
                <span>EXPERIENCE NITRO</span>
                <ArrowUpRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => onNavigateTo('hero')}
                className="inline-flex items-center gap-2 rounded-md border border-white/20 bg-[#111111]/90 px-6 py-4 text-sm font-semibold tracking-[0.06em] text-white transition-colors duration-200 hover:border-[#00A8FF] hover:text-[#00A8FF] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>REPLAY JOURNEY</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Structured Quiet Automotive Footer */}
      <footer className="border-t border-white/10 bg-[#050505] px-6 py-16 lg:px-12">
        <div className="mx-auto max-w-[1440px]">
          <div className="grid grid-cols-1 gap-12 md:grid-cols-2 lg:grid-cols-12">
            {/* Brand & Statement */}
            <div className="lg:col-span-4">
              <div className="font-display text-2xl font-extrabold tracking-[0.06em] text-white">
                NITRO <span className="text-[#00A8FF]">STATION</span>
              </div>
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#A0A0A0]">
                Next-generation architectural fueling pavilion engineered for high-compression
                performance vehicles, precision flow chemistry, and elevated driver hospitality.
              </p>
              <div className="mt-6 flex items-center gap-5 text-xs font-medium text-[#A0A0A0]">
                <a
                  href="#final"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenExperiencePass();
                  }}
                  className="transition-colors hover:text-white"
                >
                  Instagram
                </a>
                <span aria-hidden="true">·</span>
                <a
                  href="#final"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenExperiencePass();
                  }}
                  className="transition-colors hover:text-white"
                >
                  YouTube
                </a>
                <span aria-hidden="true">·</span>
                <a
                  href="#final"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenExperiencePass();
                  }}
                  className="transition-colors hover:text-white"
                >
                  X / Motorsport
                </a>
                <span aria-hidden="true">·</span>
                <a
                  href="#final"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenExperiencePass();
                  }}
                  className="transition-colors hover:text-white"
                >
                  LinkedIn
                </a>
              </div>
            </div>

            {/* Footer Navigation */}
            <div className="lg:col-span-3">
              <h3 className="text-xs font-semibold tracking-[0.16em] text-white">
                EXPERIENCE CHAPTERS
              </h3>
              <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm text-[#A0A0A0]">
                {CHAPTERS.map((chapter) => (
                  <li key={chapter.id}>
                    <a
                      href={`#${chapter.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigateTo(chapter.id);
                      }}
                      className="transition-colors hover:text-[#00A8FF]"
                    >
                      {chapter.index}. {chapter.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* Flagship Location */}
            <div className="lg:col-span-3">
              <h3 className="text-xs font-semibold tracking-[0.16em] text-white">
                FLAGSHIP STATION
              </h3>
              <div className="mt-4 space-y-3 text-sm text-[#A0A0A0]">
                <div className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#00A8FF]" />
                  <span>
                    Nitro Flagship Pavilion, Sector 09
                    <br />
                    Apex Expressway Corridor, North Gate
                  </span>
                </div>
                <div className="text-xs text-[#80848E]">
                  Open 24 Hours · 6 High-Flow Bays · Glass Hospitality Lounge
                </div>
              </div>
            </div>

            {/* Direct Contact */}
            <div className="lg:col-span-2">
              <h3 className="text-xs font-semibold tracking-[0.16em] text-white">CONTACT</h3>
              <div className="mt-4 space-y-3 text-sm text-[#A0A0A0]">
                <a
                  href="mailto:concierge@nitrostation.auto"
                  className="flex items-center gap-2.5 transition-colors hover:text-white"
                >
                  <Mail className="h-4 w-4 shrink-0 text-[#FF5A1F]" />
                  <span className="truncate">concierge@nitrostation.auto</span>
                </a>
                <a
                  href="tel:+18005550198"
                  className="flex items-center gap-2.5 font-mono-tabular transition-colors hover:text-white"
                >
                  <Phone className="h-4 w-4 shrink-0 text-[#FF5A1F]" />
                  <span>+1 (800) 555-0198</span>
                </a>
              </div>
            </div>
          </div>

          <div className="mt-14 flex flex-col items-start justify-between gap-4 border-t border-white/10 pt-6 text-xs text-[#737884] sm:flex-row sm:items-center">
            <span>© {new Date().getFullYear()} Nitro Station Performance Group. All rights reserved.</span>
            <div className="flex items-center gap-4">
              <span>Safety Standards</span>
              <span aria-hidden="true">·</span>
              <span>Fuel Purity Spec</span>
              <span aria-hidden="true">·</span>
              <span>Privacy Policy</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
