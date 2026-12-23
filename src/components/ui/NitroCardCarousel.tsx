import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight, ChevronLeft, ChevronRight, Disc3, LayoutGrid, Users } from 'lucide-react';
import { GameItem } from '../../../shared/types';
import { buildShowcaseGames, ShowcaseGameMeta } from '../../gaming/catalog';

interface NitroCardCarouselProps {
  dbGames: GameItem[];
  reducedMotion: boolean;
  onBookGame: (game: GameItem) => void;
  onOpenFullCatalogue: () => void;
}

type FilterKey = 'all' | 'ps5' | 'racing' | 'vr';

const FILTER_OPTIONS: { id: FilterKey; label: string }[] = [
  { id: 'all', label: 'All Games' },
  { id: 'ps5', label: 'PS5' },
  { id: 'racing', label: 'Racing Sim' },
  { id: 'vr', label: 'VR Arena' },
];

interface GameCoverCardProps {
  game: ShowcaseGameMeta;
  isActive: boolean;
  onClick: () => void;
}

const GameCoverCard: React.FC<GameCoverCardProps> = ({ game, isActive, onClick }) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Select ${game.name}`}
      aria-pressed={isActive}
      className={`group relative block w-[176px] overflow-hidden rounded-lg border text-left transition-all duration-200 sm:w-[208px] cursor-pointer ${
        isActive
          ? 'border-accent-bg ring-2 ring-accent-bg/30 shadow-lg'
          : 'border-border bg-card shadow-sm hover:border-border-strong'
      }`}
    >
      {/* Top Edition Strip */}
      <div className="flex h-7 items-center justify-between border-b border-border bg-surface px-2.5 text-[10px] font-bold tracking-[0.14em] text-primary">
        <span className="font-heading">{game.platform.toUpperCase()}</span>
        <span className="font-mono-tabular text-secondary">4K HDR</span>
      </div>

      {/* Cover Artwork Frame */}
      <div className="relative aspect-[2/3] w-full overflow-hidden bg-muted">
        {game.image && !imgFailed ? (
          <img
            src={game.image}
            alt={`${game.name} cover art`}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="nitro-photo-zoom h-full w-full object-cover object-center"
          />
        ) : (
          <div className="flex h-full w-full flex-col justify-between bg-yellow-subtle p-4 text-yellow-vivid">
            <div className="flex items-center justify-between text-[10px] font-semibold tracking-[0.12em]">
              <span>{game.studioLine}</span>
              <Disc3 className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <div>
              <div className="mb-2 h-0.5 w-8 bg-accent-bg" />
              <div className="font-heading text-lg font-bold leading-tight text-primary">
                {game.name}
              </div>
            </div>
          </div>
        )}
      </div>
    </button>
  );
};

export const NitroCardCarousel: React.FC<NitroCardCarouselProps> = ({
  dbGames,
  reducedMotion,
  onBookGame,
  onOpenFullCatalogue,
}) => {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [activeIndex, setActiveIndex] = useState(2);
  const [isHovered, setIsHovered] = useState(false);

  const allGames = useMemo(() => buildShowcaseGames(dbGames), [dbGames]);

  const games = useMemo(() => {
    if (filter === 'all') return allGames;
    return allGames.filter((g) => g.experience === filter);
  }, [allGames, filter]);

  const safeIndex = Math.min(activeIndex, Math.max(0, games.length - 1));
  const activeGame = games[safeIndex];

  const handleFilterChange = (next: FilterKey) => {
    setFilter(next);
    setActiveIndex(0);
  };

  const toPrev = () => setActiveIndex((prev) => Math.max(0, prev - 1));
  const toNext = () => setActiveIndex((prev) => Math.min(games.length - 1, prev + 1));

  const slideWidth = 224;

  return (
    <section
      id="games"
      aria-label="Playable games library"
      className="relative flex min-h-screen flex-col justify-center overflow-hidden border-t border-border bg-body py-20 text-primary lg:py-24"
    >
      <div className="nitro-wrap">
        {/* Top Row: Heading + Platform Filter */}
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <h2 className="font-heading text-[clamp(2rem,4.4vw,3.6rem)] font-bold leading-[1.04] tracking-[-0.02em] text-primary">
              Playable Games
            </h2>
            <p className="mt-3 max-w-xl text-base text-secondary">
              Thirteen headliners plus live floor rotations installed and ready across PS5,
              direct-drive racing rigs, and VR stations.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter games by station"
            className="inline-flex w-fit flex-wrap items-center gap-1 rounded-lg border border-border bg-surface p-1 shadow-sm"
          >
            {FILTER_OPTIONS.map((tab) => {
              const selected = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => handleFilterChange(tab.id)}
                  className={`rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    selected
                      ? 'bg-accent-bg text-on-accent'
                      : 'text-secondary hover:bg-muted hover:text-primary'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Arc-Based 3D Fan Deck */}
        <div
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          className="relative mt-10 flex w-full flex-col items-center justify-center overflow-hidden py-8 select-none"
        >
          <div
            className="relative flex h-[340px] items-center justify-start overflow-visible sm:h-[385px]"
            style={{ width: `${slideWidth}px` }}
          >
            <motion.div
              className="flex w-fit items-center"
              animate={{ x: -safeIndex * slideWidth }}
              transition={
                reducedMotion
                  ? { duration: 0 }
                  : { type: 'spring', bounce: 0.12, duration: 0.72 }
              }
            >
              {games.map((game, i) => {
                const isActive = safeIndex === i;
                const diff = i - safeIndex;
                const clampedDiff = Math.max(-4, Math.min(4, diff));
                const targetRotate = reducedMotion
                  ? 0
                  : isHovered
                    ? clampedDiff * 11
                    : clampedDiff * 4;
                const targetScale = isActive ? 1.04 : isHovered ? 0.78 : 0.85;
                const targetY = reducedMotion
                  ? 0
                  : isHovered
                    ? Math.abs(clampedDiff) * 16
                    : Math.abs(clampedDiff) * 6;
                const targetOpacity = Math.max(0.32, 1 - Math.abs(clampedDiff) * 0.22);

                return (
                  <motion.div
                    key={game.id}
                    className="flex shrink-0 flex-col items-center justify-center will-change-transform"
                    style={{ width: `${slideWidth}px` }}
                    animate={{
                      rotate: targetRotate,
                      scale: targetScale,
                      y: targetY,
                      opacity: targetOpacity,
                    }}
                    transition={
                      reducedMotion
                        ? { duration: 0 }
                        : { type: 'spring', bounce: 0.18, duration: 0.72 }
                    }
                  >
                    <GameCoverCard
                      game={game}
                      isActive={isActive}
                      onClick={() => setActiveIndex(i)}
                    />
                  </motion.div>
                );
              })}
            </motion.div>
          </div>

          {/* Dot Indicators + Prev / Next Controls */}
          <div className="z-20 mt-6 flex items-center gap-3 rounded-lg border border-border bg-surface px-3 py-2 shadow-sm">
            <button
              type="button"
              onClick={toPrev}
              disabled={safeIndex <= 0}
              aria-label="Previous game"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md text-primary transition-colors hover:bg-muted disabled:opacity-30 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-1.5 px-1">
              {games.map((g, i) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setActiveIndex(i)}
                  aria-label={`Focus ${g.name}`}
                  className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                    safeIndex === i
                      ? 'w-6 bg-accent-bg'
                      : 'w-2 bg-border-strong hover:bg-secondary'
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={toNext}
              disabled={safeIndex >= games.length - 1}
              aria-label="Next game"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md text-primary transition-colors hover:bg-muted disabled:opacity-30 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Selected Title Info Card */}
        {activeGame && (
          <div className="mt-8 grid grid-cols-1 items-center gap-6 rounded-xl border border-border bg-card p-6 shadow-sm sm:p-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-secondary">
                <span className="font-mono-tabular font-semibold text-accent">
                  {String(safeIndex + 1).padStart(2, '0')} / {String(games.length).padStart(2, '0')}
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeGame.studioLine}</span>
                <span aria-hidden="true">·</span>
                <span>{activeGame.genre}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
                  <Users className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  {activeGame.maxLocalPlayers > 1
                    ? `1–${activeGame.maxLocalPlayers} players`
                    : 'Single player'}
                </span>
              </div>

              <h3 className="font-heading mt-2 text-2xl font-bold text-primary sm:text-3xl">
                {activeGame.name}
              </h3>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-secondary sm:text-base">
                {activeGame.description}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 lg:col-span-5 lg:justify-end">
              <button
                type="button"
                onClick={() => onBookGame(activeGame)}
                className="nitro-btn inline-flex min-h-[46px] items-center gap-2 rounded-md bg-accent-bg px-6 py-3 text-sm font-semibold text-on-accent shadow-sm hover:opacity-92 cursor-pointer whitespace-nowrap"
              >
                <span>Book this game</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onOpenFullCatalogue}
                className="nitro-btn inline-flex min-h-[46px] items-center gap-2 rounded-md border border-border-strong bg-surface px-5 py-3 text-sm font-semibold text-primary hover:bg-muted cursor-pointer whitespace-nowrap"
              >
                <LayoutGrid className="h-4 w-4" aria-hidden="true" />
                <span>Browse all games</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
