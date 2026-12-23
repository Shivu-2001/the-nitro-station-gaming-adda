import React, { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { motion } from 'motion/react';
import { GameItem } from '../../shared/types';
import { buildShowcaseGames, ShowcaseGameMeta, SUPPLIED_PHOTOS } from './catalog';
import { DrawnArrow } from './DrawnArrow';

gsap.registerPlugin(ScrollTrigger);

interface GamesShowcaseSectionProps {
  dbGames: GameItem[];
  reducedMotion: boolean;
  onBookGame: (game: GameItem) => void;
  onOpenFullCatalogue: () => void;
}

type CategoryFilter = 'all' | 'ps5' | 'racing' | 'vr';

const FILTER_TABS: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: 'All titles' },
  { id: 'ps5', label: 'PS5' },
  { id: 'racing', label: 'Racing sim' },
  { id: 'vr', label: 'VR' },
];

const GameArtTile: React.FC<{
  game: ShowcaseGameMeta;
  reducedMotion: boolean;
  onSelect: (game: GameItem) => void;
}> = ({ game, reducedMotion, onSelect }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [spot, setSpot] = useState({ x: 50, y: 50, active: false });

  const fallbackPhoto =
    game.experience === 'racing'
      ? SUPPLIED_PHOTOS.racing
      : game.experience === 'vr'
      ? SUPPLIED_PHOTOS.vr
      : SUPPLIED_PHOTOS.ps5;

  const imgSrc = !imgFailed && game.image ? game.image : fallbackPhoto;
  const playersText =
    game.maxLocalPlayers > 1 ? `1–${game.maxLocalPlayers} players` : 'Solo';

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (reducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setSpot({
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
      active: true,
    });
  };

  return (
    <button
      type="button"
      onClick={() => onSelect(game)}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setSpot((prev) => ({ ...prev, active: false }))}
      className="t-card-lift group relative flex flex-col gap-3 overflow-hidden rounded-[var(--r-lg)] border border-[var(--line)] bg-[var(--card)] p-3 text-left cursor-pointer"
    >
      {/* Subtle 21st.dev pointer-tracking radial sheen */}
      {!reducedMotion && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-200"
          style={{
            opacity: spot.active ? 1 : 0,
            background: `radial-gradient(240px circle at ${spot.x}% ${spot.y}%, rgba(201, 164, 90, 0.14), transparent 72%)`,
          }}
        />
      )}

      <div className="m-zoom relative aspect-[3/4] w-full overflow-hidden rounded-[var(--r-md)] bg-[var(--p-bg)]">
        <img
          src={imgSrc}
          alt={game.name}
          loading="eager"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>

      <div className="relative z-10 grid gap-1 px-1 pb-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[16px] font-medium text-[var(--ink)]">
            {game.name}
          </span>
          <span className="font-mono-tabular shrink-0 text-[13px] text-[var(--accent)]">
            {game.platform}
          </span>
        </div>
        <span className="text-[13px] text-[var(--muted)]">
          {game.genre || game.studioLine} · {playersText}
        </span>
      </div>
    </button>
  );
};

export const GamesShowcaseSection: React.FC<GamesShowcaseSectionProps> = ({
  dbGames,
  reducedMotion,
  onBookGame,
  onOpenFullCatalogue,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState<CategoryFilter>('all');

  const allGames = useMemo(() => buildShowcaseGames(dbGames), [dbGames]);

  const visibleGames = useMemo(() => {
    const filtered =
      filter === 'all'
        ? allGames
        : allGames.filter((g) => g.experience === filter);
    return filtered.slice(0, 8);
  }, [allGames, filter]);

  // Dealt Moment: line-carries-colour (inset ground transition swept bottom-to-top by 1px gold hairline)
  useEffect(() => {
    const root = sectionRef.current;
    const stage = stageRef.current;
    if (!root || !stage) return;

    const isDesktop = window.matchMedia('(min-width: 1024px)').matches;
    if (reducedMotion || !isDesktop) {
      root.classList.add('is-open');
      return;
    }

    root.classList.remove('is-open');

    const trigger = ScrollTrigger.create({
      trigger: root,
      start: 'top 94%',
      end: 'top 20%',
      scrub: true,
      onUpdate: (self) => {
        const progress = self.progress;
        const stageHeight = stage.getBoundingClientRect().height || 640;
        const cut = (1 - progress) * stageHeight;
        root.style.setProperty('--mo-cut', `${cut.toFixed(1)}px`);
        root.style.setProperty('--mo-below', `${(stageHeight - cut).toFixed(1)}px`);
        root.classList.toggle('is-open', progress >= 0.99);
      },
    });

    return () => {
      trigger.kill();
      root.classList.remove('is-open');
    };
  }, [reducedMotion]);

  return (
    <section
      id="games"
      ref={sectionRef}
      aria-labelledby="games-heading"
      className="taste-section ground-surface mo-lc"
      style={{ '--h': 1 } as React.CSSProperties}
    >
      <div ref={stageRef} className="mo-lc__stage" aria-hidden="true">
        <div className="mo-lc__cover" />
        <div className="mo-lc__line" />
      </div>

      <div className="taste-wrap gap-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="grid max-w-[720px] gap-3">
            <h2 id="games-heading">Games ready to play</h2>
            <p className="t-lead text-[var(--muted)]">
              Installed across our PS5 bays, racing cockpit, and VR floor. Pick any title to reserve your slot with it ready.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenFullCatalogue}
            className="t-btn t-btn--secondary"
          >
            <span>Browse all games</span>
            <DrawnArrow />
          </button>
        </div>

        {/* 21st.dev kinetic segmented filter bar with layoutId spring indicator */}
        <div
          role="tablist"
          aria-label="Filter games by platform"
          className="inline-flex w-fit flex-wrap items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--p-bg)] p-1"
        >
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`relative h-9 whitespace-nowrap rounded-full px-4 text-[14px] font-medium transition-colors cursor-pointer ${
                  active ? 'text-[var(--p-bg)]' : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="games-filter-pill"
                    transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                    className="absolute inset-0 rounded-full bg-[var(--ink)]"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {visibleGames.length > 0 ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 lg:gap-6">
            {visibleGames.map((game) => (
              <GameArtTile
                key={game.id}
                game={game}
                reducedMotion={reducedMotion}
                onSelect={onBookGame}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-[var(--r-lg)] border border-[var(--line)] bg-[var(--card)] p-8">
            <p className="text-[16px] text-[var(--ink)]">
              No titles are listed in this category right now.
            </p>
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="t-link mt-3 text-[15px] cursor-pointer"
            >
              Show all titles
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
