import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';

interface NitroNavbarProps {
  activeChapterId: string;
  onNavigateTo: (sectionId: string) => void;
  onOpenExperiencePass: () => void;
}

const NAV_LINKS = [
  { id: 'story', label: 'Story' },
  { id: 'station', label: 'Station' },
  { id: 'fuels', label: 'Fuels' },
  { id: 'fueling', label: 'Fueling' },
  { id: 'why', label: 'Why Nitro' },
];

export const NitroNavbar: React.FC<NitroNavbarProps> = ({
  activeChapterId,
  onNavigateTo,
  onOpenExperiencePass,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLinkClick = (id: string) => {
    setMobileOpen(false);
    onNavigateTo(id);
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-40 border-b border-white/10 bg-[#050505]/90">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-6 lg:px-10">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="#hero"
          onClick={(e) => {
            e.preventDefault();
            handleLinkClick('hero');
          }}
          className="font-display text-2xl font-extrabold tracking-[0.06em] text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#00A8FF]"
        >
          NITRO <span className="text-[#00A8FF]">STATION</span>
        </a>

        {/* Zone 2: 5 Concise Single-Line Navigation Links */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-8">
          {NAV_LINKS.map((item) => {
            const isActive = activeChapterId === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleLinkClick(item.id);
                }}
                className={`relative py-1 text-sm font-medium transition-colors duration-200 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#00A8FF] ${
                  isActive ? 'text-white' : 'text-[#A0A0A0] hover:text-white'
                }`}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className={`absolute left-0 right-0 -bottom-0.5 h-[2px] bg-[#00A8FF] transition-transform duration-200 origin-left ${
                    isActive ? 'scale-x-100' : 'scale-x-0'
                  }`}
                />
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenExperiencePass}
            className="hidden sm:inline-flex items-center justify-center rounded-md bg-[#FF5A1F] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-200 hover:bg-[#e54b14] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00A8FF]"
          >
            Experience Nitro
          </button>
          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-white/15 bg-[#111111] text-white md:hidden cursor-pointer focus-visible:outline-2 focus-visible:outline-[#00A8FF]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="border-t border-white/10 bg-[#050505] px-6 py-5 md:hidden">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-3">
            {NAV_LINKS.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleLinkClick(item.id);
                }}
                className={`py-2 text-base font-medium transition-colors ${
                  activeChapterId === item.id ? 'text-[#00A8FF]' : 'text-[#A0A0A0] hover:text-white'
                }`}
              >
                {item.label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenExperiencePass();
              }}
              className="mt-2 w-full rounded-md bg-[#FF5A1F] px-5 py-3 text-sm font-semibold text-white hover:bg-[#e54b14] cursor-pointer"
            >
              Experience Nitro
            </button>
          </nav>
        </div>
      )}
    </header>
  );
};
