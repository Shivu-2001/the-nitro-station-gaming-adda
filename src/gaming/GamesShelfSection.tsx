import React, { useMemo, useState } from 'react';
import { GameItem } from '../../shared/types';
import { CollectorGameShelf3D, ShelfFilter } from '../components/ui/CollectorGameShelf3D';
import { buildShowcaseGames } from './catalog';

interface GamesShelfSectionProps {
  dbGames: GameItem[];
  onBookGame: (game: GameItem) => void;
  onOpenFullCatalogue: () => void;
}

export const GamesShelfSection: React.FC<GamesShelfSectionProps> = ({
  dbGames,
  onBookGame,
  onOpenFullCatalogue,
}) => {
  const [activeFilter, setActiveFilter] = useState<ShelfFilter>('all');

  const showcaseGames = useMemo(() => buildShowcaseGames(dbGames), [dbGames]);

  return (
    <section
      id="games"
      className="relative bg-[#08080A] text-[#F6F2E9] py-24 sm:py-28 lg:py-36"
    >
      {/* Subtle Warm Gold Top Accent Hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#D4A843]/45 to-transparent"
      />

      <div className="mx-auto max-w-[1440px] px-6 sm:px-10 lg:px-14">
        <div className="flex flex-col justify-between gap-6 pb-10 lg:flex-row lg:items-end">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold tracking-[0.26em] text-[#D4A843]">
              03 · DISCOVER THE GAMES
            </p>
            <h2 className="font-orbitron mt-4 text-[clamp(2.15rem,5vw,4.4rem)] font-black leading-[1.0] tracking-[-0.02em] text-[#F6F2E9]">
              YOUR NEXT ADVENTURE
              <span className="mt-1 block text-[#F5C518]">STARTS HERE.</span>
            </h2>
          </div>

          <p className="max-w-md text-sm leading-relaxed text-[#A5A39D] sm:text-base">
            Drag, swipe, or click any 3D PS5 case on our interactive collector shelf to inspect
            the artwork, flip the box, and book your station directly.
          </p>
        </div>

        {/* Preserved & Enhanced Three.js 3D PS5 Collector Game Shelf */}
        <div data-cursor-label="DRAG">
          <CollectorGameShelf3D
            games={showcaseGames}
            activeFilter={activeFilter}
            onFilterChange={setActiveFilter}
            onBookGame={onBookGame}
            onViewAllGames={onOpenFullCatalogue}
          />
        </div>
      </div>
    </section>
  );
};
