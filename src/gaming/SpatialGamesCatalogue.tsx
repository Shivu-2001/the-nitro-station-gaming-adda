import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowLeft, ArrowRight, ArrowUpRight, Library } from 'lucide-react';
import { GameItem } from '../../shared/types';
import { buildShowcaseGames, ShowcaseGameMeta } from './catalog';

gsap.registerPlugin(ScrollTrigger);

interface SpatialGamesCatalogueProps {
  dbGames: GameItem[];
  reducedMotion: boolean;
  onBookGame: (game: GameItem) => void;
  onOpenFullCatalogue: () => void;
}

type StationFilter = 'all' | 'ps5' | 'racing' | 'vr';

const FILTER_OPTIONS: { id: StationFilter; label: string }[] = [
  { id: 'all', label: 'All Featured' },
  { id: 'ps5', label: 'PS5 Lounges' },
  { id: 'racing', label: 'Racing Sim' },
  { id: 'vr', label: 'VR Arena' },
];

export const SpatialGamesCatalogue: React.FC<SpatialGamesCatalogueProps> = ({
  dbGames,
  reducedMotion,
  onBookGame,
  onOpenFullCatalogue,
}) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const pinContainerRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const mobileScrollerRef = useRef<HTMLDivElement | null>(null);

  const [filter, setFilter] = useState<StationFilter>('all');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [scrollProgress, setScrollProgress] = useState(0);

  const allShowcaseGames = useMemo(() => buildShowcaseGames(dbGames), [dbGames]);

  const visibleGames = useMemo(() => {
    if (filter === 'all') return allShowcaseGames.slice(0, 13);
    const filtered = allShowcaseGames.filter((g) => g.experience === filter);
    return filtered.length > 0 ? filtered : allShowcaseGames.slice(0, 13);
  }, [allShowcaseGames, filter]);

  const safeIndex = Math.min(selectedIndex, Math.max(visibleGames.length - 1, 0));
  const activeGame: ShowcaseGameMeta | undefined = visibleGames[safeIndex];

  useEffect(() => {
    setSelectedIndex(0);
    setScrollProgress(0);
  }, [filter]);

  // Desktop pinned horizontal cinematic scroll + 3D perspective tilt via ScrollTrigger.matchMedia
  useLayoutEffect(() => {
    const pinContainer = pinContainerRef.current;
    const track = trackRef.current;
    if (!pinContainer || !track || reducedMotion) return;

    const mm = gsap.matchMedia();

    mm.add('(min-width: 1024px)', () => {
      const getTravelDistance = () => {
        const overflow = track.scrollWidth - window.innerWidth + 140;
        return Math.max(overflow, 0);
      };

      const cards = Array.from(track.querySelectorAll<HTMLElement>('.spatial-game-card'));

      const updatePerspective = () => {
        const viewportCenter = window.innerWidth * 0.5;
        let closestIdx = 0;
        let closestDist = Infinity;

        cards.forEach((card, idx) => {
          const rect = card.getBoundingClientRect();
          const cardCenter = rect.left + rect.width * 0.5;
          const normalized = gsap.utils.clamp(-1.35, 1.35, (cardCenter - viewportCenter) / (window.innerWidth * 0.42));
          const absNorm = Math.abs(normalized);

          if (absNorm < closestDist) {
            closestDist = absNorm;
            closestIdx = idx;
          }

          const rotateY = normalized * -17;
          const scale = 1.03 - Math.min(absNorm, 1) * 0.13;
          const translateZ = (1 - Math.min(absNorm, 1)) * 36;
          const opacity = 1 - Math.min(absNorm, 1.2) * 0.42;

          card.style.transform = `perspective(1200px) rotateY(${rotateY.toFixed(2)}deg) translateZ(${translateZ.toFixed(1)}px) scale(${scale.toFixed(3)})`;
          card.style.opacity = opacity.toFixed(3);
        });

        setSelectedIndex((prev) => (prev === closestIdx ? prev : closestIdx));
      };

      const tween = gsap.to(track, {
        x: () => -getTravelDistance(),
        ease: 'none',
        scrollTrigger: {
          trigger: pinContainer,
          pin: true,
          scrub: 0.75,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          end: () => `+=${Math.max(getTravelDistance() * 1.15, 720)}`,
          onUpdate: (self) => {
            setScrollProgress(self.progress);
            updatePerspective();
          },
          onRefresh: updatePerspective,
        },
      });

      updatePerspective();

      return () => {
        tween.kill();
        cards.forEach((card) => {
          card.style.transform = '';
          card.style.opacity = '';
        });
      };
    });

    return () => {
      mm.revert();
    };
  }, [visibleGames.length, filter, reducedMotion]);

  const handleStep = (delta: number) => {
    const next = Math.max(0, Math.min(visibleGames.length - 1, safeIndex + delta));
    setSelectedIndex(next);
    if (mobileScrollerRef.current) {
      const target = mobileScrollerRef.current.children[next] as HTMLElement | undefined;
      target?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', inline: 'center', block: 'nearest' });
    }
  };

  const renderPosterCard = (game: ShowcaseGameMeta, idx: number, isDesktopTrack: boolean) => {
    const isActive = idx === safeIndex;
    const hasValidImg = Boolean(game.image) && !failedImages[game.id];

    return (
      <article
        key={`${game.id}-${idx}`}
        onClick={() => setSelectedIndex(idx)}
        className={`${
          isDesktopTrack
            ? 'spatial-game-card w-[270px] xl:w-[300px] shrink-0 will-change-transform'
            : 'w-[240px] sm:w-[270px] shrink-0 snap-center'
        } group relative cursor-pointer select-none`}
      >
        <div
          className={`relative aspect-[2/3] w-full overflow-hidden border transition-colors duration-300 ${
            isActive
              ? 'border-[#F5C518]/80 shadow-[0_24px_70px_-18px_rgba(245,197,24,0.28)]'
              : 'border-[#F4EFE4]/14 hover:border-[#F4EFE4]/38'
          }`}
          style={{ backgroundColor: game.coverSecondary || '#111116' }}
        >
          {hasValidImg ? (
            <img
              src={game.image}
              alt={`${game.name} game cover artwork`}
              loading="eager"
              onError={() =>
                setFailedImages((prev) => ({
                  ...prev,
                  [game.id]: true,
                }))
              }
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
            />
          ) : (
            /* Collector-grade bespoke typographic cover when no external artwork is available */
            <div
              className="flex h-full w-full flex-col justify-between p-6"
              style={{
                background: `radial-gradient(circle at 72% 24%, ${game.coverAccent}55 0%, ${game.coverSecondary} 62%, #070709 100%)`,
              }}
            >
              <div className="flex items-center justify-between font-mono-tabular text-[10px] tracking-[0.22em] text-[#F4EFE4]/72 uppercase">
                <span>{game.studioLine}</span>
                <span>{game.platform}</span>
              </div>
              <div>
                <div
                  className="mb-3 h-[2px] w-10"
                  style={{ backgroundColor: game.coverAccent }}
                />
                <div className="font-display text-2xl font-black leading-[1.04] tracking-[-0.02em] text-[#F4EFE4]">
                  {game.name}
                </div>
                <div className="mt-3 font-mono-tabular text-[10px] tracking-[0.18em] text-[#F4EFE4]/65 uppercase">
                  {game.editionTag}
                </div>
              </div>
            </div>
          )}

          {/* Directional readability scrim */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(7,7,9,0.22) 0%, rgba(7,7,9,0.0) 42%, rgba(7,7,9,0.92) 100%)',
            }}
          />

          {/* Top-left catalog index */}
          <div className="absolute top-3.5 left-4 right-4 flex items-center justify-between font-mono-tabular text-[10px] tracking-[0.2em] text-[#F4EFE4]/82 uppercase">
            <span>{String(idx + 1).padStart(2, '0')}</span>
            <span style={{ color: isActive ? '#F5C518' : 'rgba(244,239,228,0.68)' }}>
              {game.platform}
            </span>
          </div>

          {/* Bottom title overlay */}
          <div className="absolute right-4 bottom-4 left-4">
            <div className="font-mono-tabular text-[10px] tracking-[0.16em] text-[#D6A845] uppercase">
              {game.studioLine}
            </div>
            <h3 className="mt-1 font-display text-lg font-extrabold leading-tight tracking-[-0.01em] text-[#F4EFE4]">
              {game.name}
            </h3>
            <div className="mt-2 flex items-center justify-between border-t border-[#F4EFE4]/15 pt-2.5 text-[11px] text-[#F4EFE4]/72">
              <span className="truncate">{game.genre || game.editionTag}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onBookGame(game);
                }}
                className="ml-2 inline-flex shrink-0 items-center gap-1 font-mono-tabular text-[10px] font-bold tracking-[0.14em] text-[#F5C518] uppercase hover:text-[#ffcf2c] cursor-pointer"
              >
                <span>Play</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </article>
    );
  };

  return (
    <section
      id="games"
      ref={sectionRef}
      aria-label="Interactive games catalogue"
      className="relative z-20 border-t border-[#F4EFE4]/10 bg-[#070709] text-[#F4EFE4]"
    >
      {/* Pinned Desktop Stage Wrapper (Unpinned natural flow on mobile/reduced-motion) */}
      <div
        ref={pinContainerRef}
        className="flex flex-col justify-between py-20 lg:min-h-[100svh] lg:py-16"
      >
        {/* Top Editorial Header & Station Filter Controls */}
        <div className="nitro-wrap">
          <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
            <div>
              <p className="font-mono-tabular text-xs tracking-[0.24em] text-[#F5C518] uppercase">
                ACT 04 · THE GAMES LIBRARY
              </p>
              <h2 className="mt-3 font-display text-[clamp(2rem,4.6vw,3.9rem)] font-black leading-[0.98] tracking-[-0.025em] text-[#F4EFE4]">
                YOUR NEXT ADVENTURE
                <span className="block text-[#D6A845]">STARTS HERE.</span>
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-x-7 gap-y-3">
              <div role="tablist" aria-label="Filter games by station" className="flex flex-wrap items-center gap-6">
                {FILTER_OPTIONS.map((opt) => {
                  const selected = filter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setFilter(opt.id)}
                      className={`border-b-2 pb-1.5 font-mono-tabular text-xs tracking-[0.14em] uppercase transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#F5C518] text-[#F5C518]'
                          : 'border-transparent text-[#F4EFE4]/58 hover:text-[#F4EFE4]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={onOpenFullCatalogue}
                className="nitro-btn inline-flex min-h-[42px] items-center gap-2 rounded-sm border border-[#F4EFE4]/20 bg-[#111116] px-4 py-2 font-mono-tabular text-[11px] font-semibold tracking-[0.14em] text-[#F4EFE4] uppercase hover:border-[#F5C518] hover:text-[#F5C518] cursor-pointer"
              >
                <Library className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Full Catalogue ({Math.max(dbGames.length, 13)})</span>
              </button>
            </div>
          </div>
        </div>

        {/* Desktop Pinned Horizontal 3D Perspective Filmstrip */}
        <div className="relative my-8 hidden overflow-hidden py-6 lg:block">
          <div
            ref={trackRef}
            className="flex items-center gap-8 pl-[8vw] pr-[12vw] will-change-transform"
          >
            {visibleGames.map((game, idx) => renderPosterCard(game, idx, true))}
          </div>
        </div>

        {/* Mobile / Tablet Touch-Swipe Horizontal Showcase */}
        <div className="relative my-8 lg:hidden">
          <div
            ref={mobileScrollerRef}
            className="no-scrollbar flex snap-x snap-mandatory gap-5 overflow-x-auto px-6 py-4"
          >
            {visibleGames.map((game, idx) => renderPosterCard(game, idx, false))}
          </div>
        </div>

        {/* Bottom Spotlight Bar — Active Game Details, Progress & Direct Booking */}
        <div className="nitro-wrap">
          <div className="grid grid-cols-1 items-center gap-6 border-t border-[#F4EFE4]/12 pt-6 lg:grid-cols-12">
            <div className="lg:col-span-6">
              {activeGame && (
                <div>
                  <div className="flex flex-wrap items-center gap-3 font-mono-tabular text-[11px] tracking-[0.18em] text-[#D6A845] uppercase">
                    <span>
                      {String(safeIndex + 1).padStart(2, '0')} /{' '}
                      {String(visibleGames.length).padStart(2, '0')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{activeGame.editionTag}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeGame.platform}</span>
                  </div>
                  <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#F4EFE4]/78">
                    <strong className="font-display font-bold text-[#F4EFE4]">
                      {activeGame.name}:
                    </strong>{' '}
                    {activeGame.description}
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 lg:col-span-6 lg:justify-end">
              {/* Subtle scroll progress bar on desktop */}
              <div className="hidden h-[2px] w-36 overflow-hidden bg-[#F4EFE4]/15 xl:block">
                <div
                  className="h-full bg-[#F5C518] transition-all duration-150"
                  style={{
                    width: `${Math.max(8, Math.round((scrollProgress || (safeIndex + 1) / Math.max(visibleGames.length, 1)) * 100))}%`,
                  }}
                />
              </div>

              <div className="flex items-center gap-2 lg:hidden">
                <button
                  type="button"
                  onClick={() => handleStep(-1)}
                  disabled={safeIndex === 0}
                  aria-label="Previous game"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-sm border border-[#F4EFE4]/18 bg-[#111116] text-[#F4EFE4] disabled:opacity-35 cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleStep(1)}
                  disabled={safeIndex >= visibleGames.length - 1}
                  aria-label="Next game"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-sm border border-[#F4EFE4]/18 bg-[#111116] text-[#F4EFE4] disabled:opacity-35 cursor-pointer"
                >
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              {activeGame && (
                <button
                  type="button"
                  onClick={() => onBookGame(activeGame)}
                  className="nitro-btn inline-flex min-h-[48px] items-center gap-2 rounded-sm bg-[#F5C518] px-6 py-3 text-xs font-extrabold tracking-[0.1em] text-[#070709] uppercase hover:bg-[#ffcf2c] cursor-pointer"
                >
                  <span>Book {activeGame.name}</span>
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
