import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { GameItem } from '../../shared/types';
import { buildShowcaseGames, ShowcaseGameMeta, SUPPLIED_PHOTOS } from './catalog';
import { DrawnArrow } from './DrawnArrow';
import { ScrollKineticHeadline } from './KineticText';

interface GameDiscoveryReelProps {
  dbGames: GameItem[];
  reducedMotion: boolean;
  onBookGame: (game: GameItem) => void;
  onOpenFullCatalogue: () => void;
}

type FilterKey = 'all' | 'ps5' | 'racing' | 'vr';

const FILTER_OPTIONS: { id: FilterKey; label: string }[] = [
  { id: 'all', label: 'All titles' },
  { id: 'ps5', label: 'PS5' },
  { id: 'racing', label: 'Racing Sim' },
  { id: 'vr', label: 'VR' },
];

// Explicit order of the 11 iconic titles named in the creative brief, followed by other active titles
const PRIORITY_ORDER = [
  'fc 26',
  'nba 2k26',
  'tekken 8',
  'gta v',
  'god of war',
  'spider-man 2',
  'the last of us',
  'red dead redemption 2',
  'forza horizon 5',
  'gran turismo',
  'resident evil 4',
];

const PerspectivePosterCard: React.FC<{
  game: ShowcaseGameMeta;
  isSelected: boolean;
  offsetFromSelected: number;
  reducedMotion: boolean;
  onFocus: () => void;
  onBook: () => void;
}> = ({ game, isSelected, offsetFromSelected, reducedMotion, onFocus, onBook }) => {
  const [imgFailed, setImgFailed] = useState(false);

  const fallbackPhoto =
    game.experience === 'racing'
      ? SUPPLIED_PHOTOS.racing
      : game.experience === 'vr'
      ? SUPPLIED_PHOTOS.vr
      : SUPPLIED_PHOTOS.ps5;

  const coverSrc = !imgFailed && game.image ? game.image : fallbackPhoto;

  // Perspective 3D depth angle & scale based on distance from active centered item
  const clampedOffset = Math.max(-3, Math.min(3, offsetFromSelected));
  const rotateY = reducedMotion ? 0 : clampedOffset * -10;
  const scale = isSelected ? 1.0 : Math.max(0.86, 1 - Math.abs(clampedOffset) * 0.055);
  const opacity = isSelected ? 1 : Math.max(0.55, 1 - Math.abs(clampedOffset) * 0.16);

  return (
    <div
      className="shrink-0 snap-center py-6"
      style={{
        perspective: '1100px',
      }}
    >
      <button
        type="button"
        data-cursor-mode="artwork"
        data-cursor-label={isSelected ? 'PLAY' : 'VIEW'}
        onClick={() => {
          if (isSelected) {
            onBook();
          } else {
            onFocus();
          }
        }}
        className="group relative block w-[228px] text-left focus-visible:outline-none sm:w-[260px] md:w-[280px]"
        style={{
          transform: `rotateY(${rotateY}deg) scale(${scale})`,
          opacity,
          transformStyle: 'preserve-3d',
          transition: reducedMotion
            ? 'none'
            : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 320ms ease',
        }}
      >
        <div
          className={`m-zoom relative aspect-[2/3] w-full overflow-hidden rounded-[14px] border bg-[#151519] transition-colors duration-300 ${
            isSelected
              ? 'border-[#F5C518] shadow-[0_28px_70px_rgba(0,0,0,0.75)]'
              : 'border-white/12 group-hover:border-[#D6A845]/55'
          }`}
        >
          <img
            src={coverSrc}
            alt={`${game.name} cover artwork`}
            loading="eager"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />

          {/* Subtle bottom gradient strictly for legibility of title on cover */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-[#09090B]/95 via-[#09090B]/50 to-transparent"
          />

          <div className="absolute inset-x-4 bottom-4 flex flex-col gap-1">
            <span className="font-mono-tabular text-[11px] tracking-[0.14em] text-[#D6A845]">
              {game.studioLine} · {game.platform}
            </span>
            <h3 className="font-orbitron text-[16px] font-bold leading-tight text-[#F5F1E8] sm:text-[18px]">
              {game.name}
            </h3>
          </div>
        </div>
      </button>
    </div>
  );
};

export const GameDiscoveryReel: React.FC<GameDiscoveryReelProps> = ({
  dbGames,
  reducedMotion,
  onBookGame,
  onOpenFullCatalogue,
}) => {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const railRef = useRef<HTMLDivElement>(null);
  const dragState = useRef<{
    active: boolean;
    startX: number;
    startScrollLeft: number;
    moved: boolean;
  }>({ active: false, startX: 0, startScrollLeft: 0, moved: false });

  const orderedGames = useMemo(() => {
    const merged = buildShowcaseGames(dbGames);
    const ranked = [...merged].sort((a, b) => {
      const idxA = PRIORITY_ORDER.indexOf(a.name.toLowerCase());
      const idxB = PRIORITY_ORDER.indexOf(b.name.toLowerCase());
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.sortOrder - b.sortOrder;
    });
    return ranked;
  }, [dbGames]);

  const visibleGames = useMemo(() => {
    if (filter === 'all') return orderedGames.slice(0, 14);
    return orderedGames.filter((g) => g.experience === filter).slice(0, 14);
  }, [orderedGames, filter]);

  useEffect(() => {
    setSelectedIndex(0);
    if (railRef.current) {
      railRef.current.scrollTo({ left: 0, behavior: 'auto' });
    }
  }, [filter]);

  const activeGame = visibleGames[Math.min(selectedIndex, Math.max(0, visibleGames.length - 1))];

  const scrollToIndex = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(visibleGames.length - 1, idx));
      setSelectedIndex(clamped);
      const rail = railRef.current;
      if (!rail) return;
      const child = rail.children[clamped] as HTMLElement | undefined;
      if (!child) return;
      const targetLeft =
        child.offsetLeft - rail.clientWidth / 2 + child.clientWidth / 2;
      rail.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: reducedMotion ? 'auto' : 'smooth',
      });
    },
    [visibleGames.length, reducedMotion]
  );

  // Sync active index cleanly as the user drags or scrolls horizontally
  const handleRailScroll = () => {
    const rail = railRef.current;
    if (!rail || visibleGames.length === 0) return;
    const centerX = rail.scrollLeft + rail.clientWidth / 2;
    let closestIdx = 0;
    let minDist = Infinity;
    for (let i = 0; i < rail.children.length; i++) {
      const el = rail.children[i] as HTMLElement;
      const elCenter = el.offsetLeft + el.clientWidth / 2;
      const d = Math.abs(centerX - elCenter);
      if (d < minDist) {
        minDist = d;
        closestIdx = i;
      }
    }
    setSelectedIndex((prev) => (prev === closestIdx ? prev : closestIdx));
  };

  // Mouse drag support on desktop (touch scroll works natively on mobile)
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' || !railRef.current) return;
    dragState.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: railRef.current.scrollLeft,
      moved: false,
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState.current.active || !railRef.current) return;
    const dx = e.clientX - dragState.current.startX;
    if (Math.abs(dx) > 6) {
      dragState.current.moved = true;
    }
    railRef.current.scrollLeft = dragState.current.startScrollLeft - dx * 1.15;
  };

  const onPointerUp = () => {
    dragState.current.active = false;
  };

  return (
    <section
      id="games"
      aria-labelledby="games-heading"
      className="relative overflow-hidden border-t border-white/[0.08] bg-[#151519] py-20 text-[#F5F1E8] sm:py-28"
    >
      <div className="nitro-wrap">
        {/* Header & Platform Segmented Filter */}
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="font-mono-tabular text-xs font-medium tracking-[0.26em] text-[#D6A845]">
              SECTION 03 · GAME DISCOVERY · {orderedGames.length} INSTALLED TITLES
            </p>
            <ScrollKineticHeadline
              id="games-heading"
              variant="tracking-whip"
              reducedMotion={reducedMotion}
              className="font-orbitron mt-3 text-[clamp(26px,3.8vw,52px)] font-extrabold leading-[1.06] text-[#F5F1E8]"
              lines={[
                { text: 'YOUR NEXT ADVENTURE' },
                { text: 'STARTS HERE.', className: 'text-[#F5C518]' },
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Segmented platform filter tabs with motion layoutId pill */}
            <div
              role="tablist"
              aria-label="Filter games by platform"
              className="inline-flex items-center rounded-full border border-white/12 bg-[#09090B] p-1"
            >
              {FILTER_OPTIONS.map((opt) => {
                const active = filter === opt.id;
                return (
                  <button
                    key={opt.id}
                    role="tab"
                    aria-selected={active}
                    type="button"
                    onClick={() => setFilter(opt.id)}
                    className="relative rounded-full px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors sm:px-4"
                  >
                    {active && (
                      <motion.span
                        layoutId="discovery-filter-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-full bg-[#F5C518]"
                      />
                    )}
                    <span
                      className={`relative z-10 ${
                        active ? 'font-semibold text-[#09090B]' : 'text-[#F5F1E8]/75 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="hidden items-center gap-2 sm:flex">
              <button
                type="button"
                onClick={() => scrollToIndex(selectedIndex - 1)}
                disabled={selectedIndex <= 0}
                aria-label="Scroll to previous game"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#09090B] text-[#F5F1E8] transition-colors hover:border-[#F5C518] disabled:opacity-30"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollToIndex(selectedIndex + 1)}
                disabled={selectedIndex >= visibleGames.length - 1}
                aria-label="Scroll to next game"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#09090B] text-[#F5F1E8] transition-colors hover:border-[#F5C518] disabled:opacity-30"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Horizontal Perspective Cinematic Reel (Touch + Drag + Snap) */}
      <div className="relative mt-8">
        <div
          ref={railRef}
          onScroll={handleRailScroll}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerUp}
          className="no-scrollbar flex cursor-grab snap-x snap-mandatory items-center gap-5 overflow-x-auto px-[calc(50vw-130px)] active:cursor-grabbing sm:gap-7 sm:px-[calc(50vw-140px)]"
        >
          {visibleGames.map((game, idx) => (
            <PerspectivePosterCard
              key={game.id}
              game={game}
              isSelected={idx === selectedIndex}
              offsetFromSelected={idx - selectedIndex}
              reducedMotion={reducedMotion}
              onFocus={() => {
                if (!dragState.current.moved) scrollToIndex(idx);
              }}
              onBook={() => {
                if (!dragState.current.moved) onBookGame(game);
              }}
            />
          ))}
        </div>
      </div>

      {/* Focused Title Details & Instant Booking Bar */}
      <div className="nitro-wrap mt-6">
        {activeGame && (
          <div className="flex flex-col justify-between gap-6 border-t border-white/12 pt-7 md:flex-row md:items-center">
            <div className="max-w-[62ch]">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-tabular text-xs text-[#D6A845]">
                <span>{String(selectedIndex + 1).padStart(2, '0')} / {String(visibleGames.length).padStart(2, '0')}</span>
                <span aria-hidden="true">·</span>
                <span>{activeGame.platform}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {activeGame.maxLocalPlayers > 1
                    ? `1–${activeGame.maxLocalPlayers} Players`
                    : 'Solo'}
                </span>
                {activeGame.genre && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{activeGame.genre}</span>
                  </>
                )}
              </div>

              <div className="overflow-hidden">
                <AnimatePresence mode="wait">
                  <motion.h3
                    key={activeGame.id}
                    initial={reducedMotion ? false : { y: 24, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={reducedMotion ? undefined : { y: -18, opacity: 0 }}
                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    className="font-orbitron mt-2 text-2xl font-bold text-[#F5F1E8] sm:text-3xl"
                  >
                    {activeGame.name}
                  </motion.h3>
                </AnimatePresence>
              </div>

              <p className="mt-2 text-sm leading-relaxed text-[#9A958C] sm:text-[15px]">
                {activeGame.description}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onBookGame(activeGame)}
                className="nitro-btn nitro-btn--yellow"
              >
                <span>Reserve for {activeGame.name}</span>
                <DrawnArrow />
              </button>

              <button
                type="button"
                onClick={onOpenFullCatalogue}
                className="nitro-btn nitro-btn--dark-outline"
              >
                <span>All {orderedGames.length} Games</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
