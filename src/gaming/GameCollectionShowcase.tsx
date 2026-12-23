import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { GameItem, GamingExperience } from '../../shared/types';
import RubberSegment from '../components/reactbits/RubberSegment';
import BorderGlow from '../components/reactbits/BorderGlow';
import { NitroButton } from '../components/ui/nitro-button';
import { computePanFromElement, soundSystem } from '../utils/soundEffects';
import { hapticSystem } from '../utils/haptics';
import { buildShowcaseGames, ShowcaseGameMeta } from './catalog';
import { useElementElasticOverscroll } from './useElasticOverscroll';

gsap.registerPlugin(ScrollTrigger);

interface GameCollectionShowcaseProps {
  dbGames: GameItem[];
  experiences?: GamingExperience[];
  hasLoaded?: boolean;
  reducedMotion: boolean;
  onBookGame: (game: GameItem) => void;
  onOpenFullCatalogue: () => void;
}

type CategoryFilter = 'all' | 'ps5' | 'racing' | 'vr';

const BASE_FILTER_TABS: { value: CategoryFilter; label: string }[] = [
  { value: 'all', label: 'All Titles' },
  { value: 'ps5', label: 'PS5' },
  { value: 'racing', label: 'Racing Sim' },
  { value: 'vr', label: 'VR Arena' },
];

const CARD_GAP_PX = 20;
// Steady, slightly brisk continuous glide speed (pixels per second)
const GLIDE_SPEED_PX_PER_SEC = 68;

export const GameCollectionShowcase: React.FC<GameCollectionShowcaseProps> = ({
  dbGames,
  experiences = [],
  hasLoaded = false,
  reducedMotion,
  onBookGame,
  onOpenFullCatalogue,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const railTrackRef = useRef<HTMLDivElement>(null);
  const spotlightBarRef = useRef<HTMLDivElement>(null);

  useElementElasticOverscroll(railRef, railTrackRef, {
    axis: 'x',
    disabled: reducedMotion,
    maxPull: 48,
  });

  const [activeFilter, setActiveFilter] = useState<CategoryFilter>('all');
  const [selectedId, setSelectedId] = useState<string>('');
  const [failedCovers, setFailedCovers] = useState<Record<string, boolean>>({});

  const lastRailStepRef = useRef<number>(0);
  const lastRailScrollLeftRef = useRef<number>(0);
  const suppressRailSoundUntilRef = useRef<number>(0);

  // Continuous smooth glide & instant-stop-on-touch coordination refs
  const isTouchingRef = useRef<boolean>(false);
  const isHoveredRef = useRef<boolean>(false);
  const isInViewRef = useRef<boolean>(false);
  const autoResumeAtRef = useRef<number>(0);
  const subPixelCarryRef = useRef<number>(0);

  const pauseAutoGlide = useCallback((cooldownMs = 3000) => {
    subPixelCarryRef.current = 0;
    autoResumeAtRef.current = Math.max(
      autoResumeAtRef.current,
      performance.now() + cooldownMs
    );
  }, []);

  const activeExperienceCategories = useMemo(() => {
    if (!hasLoaded) return new Set<CategoryFilter>(['ps5', 'racing', 'vr']);
    const activeExps = experiences.filter((e) => e.isActive !== false);
    const cats = new Set<CategoryFilter>();
    activeExps.forEach((e) => {
      const slug = `${e.id} ${e.slug} ${e.name}`.toLowerCase();
      if (slug.includes('ps5') || slug.includes('playstation')) cats.add('ps5');
      if (slug.includes('racing') || slug.includes('sim')) cats.add('racing');
      if (slug.includes('vr') || slug.includes('virtual')) cats.add('vr');
    });
    return cats;
  }, [experiences, hasLoaded]);

  const filterTabs = useMemo(() => {
    if (!hasLoaded) return BASE_FILTER_TABS;
    return BASE_FILTER_TABS.filter(
      (tab) => tab.value === 'all' || activeExperienceCategories.has(tab.value)
    );
  }, [hasLoaded, activeExperienceCategories]);

  useEffect(() => {
    if (activeFilter !== 'all' && !filterTabs.some((t) => t.value === activeFilter)) {
      setActiveFilter('all');
    }
  }, [activeFilter, filterTabs]);

  const allGames = useMemo(() => {
    const built = buildShowcaseGames(dbGames, hasLoaded);
    if (!hasLoaded) return built;
    const activeExpIds = new Set(experiences.filter((e) => e.isActive !== false).map((e) => e.id));
    if (activeExpIds.size === 0 && experiences.length === 0) return built;
    return built.filter(
      (g) =>
        activeExpIds.has(g.experienceId) ||
        activeExperienceCategories.has(g.experience)
    );
  }, [dbGames, hasLoaded, experiences, activeExperienceCategories]);

  const filteredGames = useMemo(() => {
    if (activeFilter === 'all') return allGames;
    return allGames.filter((g) => g.experience === activeFilter);
  }, [allGames, activeFilter]);

  const shouldLoop = filteredGames.length >= 2;
  // Repeat enough full copies so even short filtered categories or ultrawide displays loop seamlessly through all games
  const repeatSets = useMemo(() => {
    if (!shouldLoop) return 1;
    if (filteredGames.length <= 4) return 4;
    if (filteredGames.length <= 8) return 3;
    return 2;
  }, [filteredGames.length, shouldLoop]);

  const renderedCards = useMemo(() => {
    if (!shouldLoop) {
      return filteredGames.map((game) => ({
        key: game.id,
        game,
        isClone: false,
      }));
    }
    const items: Array<{ key: string; game: ShowcaseGameMeta; isClone: boolean }> = [];
    for (let copy = 0; copy < repeatSets; copy += 1) {
      filteredGames.forEach((game) => {
        items.push({
          key: `${game.id}-${copy}`,
          game,
          isClone: copy > 0,
        });
      });
    }
    return items;
  }, [filteredGames, shouldLoop, repeatSets]);

  const selectedGame: ShowcaseGameMeta | undefined = useMemo(() => {
    return filteredGames.find((g) => g.id === selectedId) || filteredGames[0];
  }, [filteredGames, selectedId]);

  useEffect(() => {
    if (filteredGames.length > 0 && !filteredGames.some((g) => g.id === selectedId)) {
      setSelectedId(filteredGames[0].id);
    }
  }, [filteredGames, selectedId]);

  useEffect(() => {
    const rail = railRef.current;
    suppressRailSoundUntilRef.current = performance.now() + 450;
    lastRailStepRef.current = 0;
    lastRailScrollLeftRef.current = 0;
    pauseAutoGlide(1600);
    if (rail && rail.scrollLeft > 2) {
      rail.scrollTo({
        left: 0,
        behavior: reducedMotion ? 'auto' : 'smooth',
      });
    }
  }, [activeFilter, reducedMotion, pauseAutoGlide]);

  // Measure single card stride + exact width of one full loop set
  const measureMetrics = useCallback(() => {
    const rail = railRef.current;
    if (!rail) return { cardStep: 224, singleSetWidth: 0 };
    const firstCard = rail.querySelector<HTMLElement>('[data-game-card]');
    const cardW = firstCard && firstCard.offsetWidth > 0 ? firstCard.offsetWidth : 204;
    const cardStep = cardW + CARD_GAP_PX;
    const singleSetWidth = shouldLoop ? cardStep * filteredGames.length : 0;
    return { cardStep, singleSetWidth };
  }, [filteredGames.length, shouldLoop]);

  // Continuous smooth 60fps glide — active immediately on mount (before scrolling into view) & loops all games seamlessly
  useEffect(() => {
    const rail = railRef.current;
    if (!rail || reducedMotion || !shouldLoop) return;

    isInViewRef.current = true;

    let cachedSetWidth = measureMetrics().singleSetWidth;
    const syncMetrics = () => {
      cachedSetWidth = measureMetrics().singleSetWidth;
    };
    syncMetrics();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(syncMetrics);
      ro.observe(rail);
    }

    let rafId = 0;
    let lastTime = 0;

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);

      if (
        document.hidden ||
        isTouchingRef.current ||
        isHoveredRef.current ||
        now < autoResumeAtRef.current
      ) {
        lastTime = now;
        subPixelCarryRef.current = 0;
        return;
      }

      if (lastTime === 0) {
        lastTime = now;
        return;
      }

      if (cachedSetWidth <= 8) {
        syncMetrics();
      }

      const dt = Math.min(48, Math.max(0, now - lastTime));
      lastTime = now;

      const maxScroll = rail.scrollWidth - rail.clientWidth;
      if (maxScroll <= 8 || cachedSetWidth <= 8) return;

      // Accumulate sub-pixel increments so 120Hz/144Hz screens glide smoothly without rounding stalls
      subPixelCarryRef.current += (GLIDE_SPEED_PX_PER_SEC * dt) / 1000;
      const wholePx = Math.floor(subPixelCarryRef.current);
      if (wholePx < 1) return;
      subPixelCarryRef.current -= wholePx;

      suppressRailSoundUntilRef.current = now + 120;

      let nextLeft = rail.scrollLeft + wholePx;
      while (nextLeft >= cachedSetWidth) {
        nextLeft -= cachedSetWidth;
      }
      rail.scrollLeft = nextLeft;
      lastRailScrollLeftRef.current = rail.scrollLeft;
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, [reducedMotion, shouldLoop, measureMetrics]);

  // Manual rail scroll audio & haptic detent feedback
  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;

    let cachedCardStep = measureMetrics().cardStep;
    const syncStep = () => {
      cachedCardStep = measureMetrics().cardStep;
    };

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(syncStep);
      ro.observe(rail);
    }

    const onRailScroll = () => {
      const now = performance.now();
      const scrollLeft = rail.scrollLeft;
      const delta = scrollLeft - lastRailScrollLeftRef.current;
      lastRailScrollLeftRef.current = scrollLeft;

      if (now < suppressRailSoundUntilRef.current) return;
      if (Math.abs(delta) < 1) return;

      // Extend pause slightly while user's native swipe inertia is still coasting
      autoResumeAtRef.current = Math.max(autoResumeAtRef.current, now + 1800);

      const nextStep = Math.round(scrollLeft / cachedCardStep);
      if (nextStep !== lastRailStepRef.current) {
        const direction: 1 | -1 = nextStep > lastRailStepRef.current ? 1 : -1;
        lastRailStepRef.current = nextStep;
        soundSystem.playGameRailTick(nextStep, direction);
        hapticSystem.railNotch();
      }
    };

    rail.addEventListener('scroll', onRailScroll, { passive: true });
    return () => {
      ro?.disconnect();
      rail.removeEventListener('scroll', onRailScroll);
    };
  }, [measureMetrics]);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    if (reducedMotion) {
      const audioTrigger = ScrollTrigger.create({
        trigger: section,
        start: 'top 76%',
        end: 'bottom 20%',
        onEnter: () => soundSystem.playSectionCue('vault'),
        onEnterBack: () => soundSystem.playSectionCue('vault'),
      });
      return () => audioTrigger.kill();
    }

    const ctx = gsap.context(() => {
      const maskLines = headingRef.current?.querySelectorAll('[data-mask-line]');
      if (maskLines && maskLines.length > 0) {
        gsap.fromTo(
          maskLines,
          { yPercent: 110, opacity: 0 },
          {
            yPercent: 0,
            opacity: 1,
            duration: 0.85,
            stagger: 0.12,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: headingRef.current,
              start: 'top 86%',
              end: 'bottom 8%',
              toggleActions: 'restart none restart reset',
              onEnter: () => soundSystem.playSectionCue('vault'),
              onEnterBack: () => soundSystem.playSectionCue('vault'),
            },
          }
        );
      }

      if (railRef.current) {
        gsap.fromTo(
          railRef.current,
          { y: 22, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.72,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: railRef.current,
              start: 'top 88%',
              end: 'bottom 8%',
              toggleActions: 'restart none restart reset',
            },
          }
        );
      }

      if (spotlightBarRef.current) {
        gsap.fromTo(
          spotlightBarRef.current,
          { y: 18, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.68,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: spotlightBarRef.current,
              start: 'top 90%',
              end: 'bottom 8%',
              toggleActions: 'restart none restart reset',
            },
          }
        );
      }
    }, section);

    return () => ctx.revert();
  }, [reducedMotion]);

  const scrollRail = (direction: -1 | 1, el?: HTMLElement | null) => {
    const rail = railRef.current;
    if (!rail) return;
    pauseAutoGlide(3400);
    const { cardStep, singleSetWidth } = measureMetrics();

    if (shouldLoop && singleSetWidth > 0) {
      if (direction < 0 && rail.scrollLeft <= cardStep * 0.5) {
        suppressRailSoundUntilRef.current = performance.now() + 180;
        rail.scrollLeft = rail.scrollLeft + singleSetWidth;
      } else if (direction > 0 && rail.scrollLeft >= singleSetWidth) {
        suppressRailSoundUntilRef.current = performance.now() + 180;
        rail.scrollLeft = rail.scrollLeft - singleSetWidth;
      }
    }

    soundSystem.playNavClick(direction * 0.35);
    hapticSystem.navTap(el);
    rail.scrollBy({
      left: direction * cardStep,
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  };

  return (
    <section
      id="games"
      ref={sectionRef}
      aria-label="Game collection"
      className="relative overflow-x-clip border-b border-rule bg-paper py-12 text-ink sm:py-16 md:py-24 lg:py-28"
    >
      <div className="nitro-wrap relative z-10">
        {/* Section header */}
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-[560px]">
            <h2
              ref={headingRef}
              className="font-syne text-[clamp(1.85rem,3.6vw,3rem)] font-bold leading-[1.08] tracking-[-0.025em] text-ink"
            >
              <span className="block overflow-hidden">
                <span data-mask-line className="block will-change-transform">
                  Worlds ready
                </span>
              </span>
              <span className="block overflow-hidden">
                <span data-mask-line className="block will-change-transform">
                  to launch.
                </span>
              </span>
            </h2>

            <p className="mt-3 max-w-[52ch] font-space text-[13.5px] leading-relaxed text-muted sm:text-sm">
              {allGames.length} playable {allGames.length === 1 ? 'title' : 'titles'} pre-installed, updated, and ready
              the moment you sit down. Pick a cover below to reserve a bay with it
              loaded.
            </p>
          </div>

          <div className="shrink-0">
            <NitroButton
              variant="cyan"
              size="md"
              magnetic
              specular={false}
              reducedMotion={reducedMotion}
              showArrow
              data-haptic="adaptiveTrigger"
              onClick={(e) => {
                soundSystem.playHeroCta();
                hapticSystem.adaptiveTrigger(e.currentTarget, 'cyan');
                onOpenFullCatalogue();
              }}
              className="w-full sm:w-auto"
            >
              Browse Full Library
            </NitroButton>
          </div>
        </div>

        {/* Full-fit mobile gooey liquid-mercury platform filter + rail scroll controls */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <div className="no-scrollbar min-w-0 max-w-full w-full overflow-x-auto sm:w-auto">
            <RubberSegment
              key={filterTabs.map((t) => t.value).join('|')}
              items={filterTabs}
              value={activeFilter}
              onChange={(val, idx) => {
                const next = val as CategoryFilter;
                if (next === 'all') {
                  soundSystem.playFilterTick(idx, 0);
                  hapticSystem.filterDetent();
                } else {
                  soundSystem.playZoneInteract(next, 0);
                  if (next !== 'racing') {
                    hapticSystem.zonePulse(next);
                  }
                }
                setActiveFilter(next);
              }}
              trackColor="#0D1322"
              thumbColor="#38BDF8"
              textColor="#94A3B8"
              activeTextColor="#07111E"
              size="md"
              equalSlots={false}
              responsiveFit
              radius={999}
              inset={3}
              aria-label="Filter games by platform"
              className="border border-rule shadow-[0_8px_24px_-12px_rgba(56,189,248,0.3)]"
            />
          </div>

          <div className="hidden items-center gap-2 sm:flex">
            <button
              type="button"
              onClick={(e) => scrollRail(-1, e.currentTarget)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-rule bg-paper-2 text-ink-2 transition-[border-color,color,transform] duration-200 hover:border-cyan/60 hover:text-cyan active:scale-95 cursor-pointer"
              aria-label="Previous game"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={(e) => scrollRail(1, e.currentTarget)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-rule bg-paper-2 text-ink-2 transition-[border-color,color,transform] duration-200 hover:border-cyan/60 hover:text-cyan active:scale-95 cursor-pointer"
              aria-label="Next game"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Flat 2D Horizontal Game Rail — continuous brisk smooth glide, instant stop on touch */}
        <div
          ref={railRef}
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse') {
              isHoveredRef.current = true;
            }
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse') {
              isHoveredRef.current = false;
              pauseAutoGlide(1200);
            }
          }}
          onPointerDown={() => {
            isTouchingRef.current = true;
            pauseAutoGlide(3200);
          }}
          onPointerUp={() => {
            isTouchingRef.current = false;
            pauseAutoGlide(2800);
          }}
          onPointerCancel={() => {
            isTouchingRef.current = false;
            pauseAutoGlide(2800);
          }}
          onTouchStart={() => {
            isTouchingRef.current = true;
            pauseAutoGlide(3200);
          }}
          onTouchEnd={() => {
            isTouchingRef.current = false;
            pauseAutoGlide(2800);
          }}
          onTouchCancel={() => {
            isTouchingRef.current = false;
            pauseAutoGlide(2800);
          }}
          onWheel={(e) => {
            if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) {
              pauseAutoGlide(2600);
            }
          }}
          onFocusCapture={() => {
            isTouchingRef.current = true;
          }}
          onBlurCapture={() => {
            isTouchingRef.current = false;
            pauseAutoGlide(2000);
          }}
          onKeyDown={(e) => {
            if (!filteredGames.length) return;
            const currentIdx = Math.max(
              0,
              filteredGames.findIndex((g) => g.id === selectedGame?.id)
            );
            if (e.key === 'ArrowRight') {
              e.preventDefault();
              const nextIdx = (currentIdx + 1) % filteredGames.length;
              setSelectedId(filteredGames[nextIdx].id);
              scrollRail(1);
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault();
              const prevIdx = (currentIdx - 1 + filteredGames.length) % filteredGames.length;
              setSelectedId(filteredGames[prevIdx].id);
              scrollRail(-1);
            } else if (e.key === 'Home') {
              e.preventDefault();
              pauseAutoGlide(3200);
              setSelectedId(filteredGames[0].id);
              railRef.current?.scrollTo({ left: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
            } else if (e.key === 'End') {
              e.preventDefault();
              pauseAutoGlide(3200);
              setSelectedId(filteredGames[filteredGames.length - 1].id);
            }
          }}
          role="region"
          aria-roledescription="carousel"
          aria-label="Playable games gallery — use left and right arrow keys to browse"
          className="no-scrollbar mt-7 overflow-x-auto overscroll-x-contain pb-6 pt-4 [perspective:1200px] [touch-action:pan-x_pan-y] [-webkit-overflow-scrolling:touch]"
        >
          <div ref={railTrackRef} className="flex w-max items-center gap-4 px-2 sm:gap-5">
            {renderedCards.map(({ key, game, isClone }) => {
              const isSelected = selectedGame?.id === game.id;
              const hasCoverUrl = Boolean(game.image) && !failedCovers[game.id];
              const isCustomPng = Boolean(game.image && game.image.startsWith('/site-images/'));

              return (
                <article
                  key={key}
                  data-game-card
                  aria-hidden={isClone || undefined}
                  className={`group flex w-[164px] shrink-0 flex-col gap-3 transition-[transform,opacity] duration-300 ease-out sm:w-[200px] lg:w-[224px] ${
                    isSelected
                      ? 'z-20 opacity-100 [transform:translateZ(24px)_scale(1.03)]'
                      : 'z-10 opacity-85 hover:opacity-100 [transform:translateZ(-12px)_scale(0.96)] hover:[transform:translateZ(8px)_scale(1.0)]'
                  }`}
                >
                  {/* Staged depth cover artwork — subtle elevation for the focused title */}
                  <button
                    type="button"
                    tabIndex={isClone ? -1 : 0}
                    aria-label={`Select ${game.name}`}
                    aria-pressed={isSelected}
                    onClick={(e) => {
                      pauseAutoGlide(3600);
                      soundSystem.playGameCardClick(
                        computePanFromElement(e.currentTarget)
                      );
                      hapticSystem.cardSelect(e.currentTarget);
                      setSelectedId(game.id);
                    }}
                    className={`relative aspect-[2/3] w-full overflow-hidden rounded-xl border bg-[#0D0D10] p-1 text-left transition-[transform,box-shadow,border-color] duration-250 ease-out active:scale-[0.985] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 ${
                      isSelected
                        ? 'border-amber-400/80 shadow-[0_20px_44px_-12px_rgba(0,0,0,0.85)] ring-1 ring-amber-300/45'
                        : 'border-amber-400/35 hover:border-amber-300/70 shadow-[0_12px_28px_-14px_rgba(0,0,0,0.72)]'
                    }`}
                  >
                    <div
                      className={`relative h-full w-full overflow-hidden rounded-lg border transition-colors duration-250 ${
                        isSelected
                          ? 'border-amber-300/45'
                          : 'border-amber-300/20 group-hover:border-amber-300/35'
                      }`}
                    >
                      {hasCoverUrl ? (
                        <img
                          src={game.image}
                          alt={`${game.name} cover art`}
                          referrerPolicy="no-referrer"
                          decoding="async"
                          draggable={false}
                          onError={() =>
                            setFailedCovers((prev) => ({
                              ...prev,
                              [game.id]: true,
                            }))
                          }
                          className={`h-full w-full border-0 bg-transparent transition-transform duration-300 ease-out [@media(hover:hover)_and_(pointer:fine)]:group-hover:scale-[1.035] ${
                            isCustomPng ? 'object-contain' : 'object-cover'
                          }`}
                        />
                      ) : (
                        <div
                          className="flex h-full w-full flex-col justify-between p-4 text-ink"
                          style={{
                            background: `linear-gradient(155deg, ${game.coverSecondary} 0%, var(--color-paper) 62%, ${game.coverAccent} 165%)`,
                          }}
                        >
                          <span className="font-space text-xs font-medium text-ink-2">
                            {game.studioLine}
                          </span>
                          <span className="font-syne text-base font-bold leading-tight text-ink">
                            {game.name}
                          </span>
                          <span className="font-space text-xs text-muted">
                            {game.platform}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Omit scrim overlay on transparent custom uploads so cutouts float cleanly */}
                    {!isCustomPng && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/75 via-black/25 to-transparent"
                      />
                    )}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-2.5 bottom-2.5 flex items-center justify-between gap-2 text-[11px] font-medium text-white/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]"
                    >
                      <span className="truncate font-space">{game.platform}</span>
                      <span className="shrink-0 font-mono-tabular text-white/80">
                        {game.maxLocalPlayers > 1 ? `1–${game.maxLocalPlayers}P` : 'Solo'}
                      </span>
                    </div>
                  </button>

                  {/* Clean unboxed title & genre caption with subtle active accent indicator */}
                  <div className="flex flex-col gap-0.5 px-0.5">
                    <h3
                      className={`line-clamp-1 font-syne text-sm font-bold leading-snug transition-colors ${
                        isSelected ? 'text-accent' : 'text-ink'
                      }`}
                    >
                      {game.name}
                    </h3>
                    <p className="line-clamp-1 font-space text-xs text-muted">
                      {game.genre}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        {/* Selected game spotlight bar upgraded with React Bits BorderGlow + Flagship Specular CTA */}
        {selectedGame && (
          <div ref={spotlightBarRef} className="mt-6 sm:mt-8">
            <BorderGlow
              backgroundColor="#0E1424"
              borderRadius={20}
              glowColor="38 92 55"
              glowRadius={28}
              glowIntensity={0.65}
              fillOpacity={0.28}
              colors={[selectedGame.coverAccent, '#F59E0B', '#38BDF8']}
              className="w-full"
            >
              <div className="flex flex-col justify-between gap-5 p-4 sm:p-6 md:flex-row md:items-center">
                <div className="flex min-w-0 flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs sm:text-[13px]">
                    <span className="font-space font-semibold text-accent-bright">
                      {selectedGame.studioLine}
                    </span>
                    <span className="text-muted" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono-tabular text-xs text-muted">
                      {selectedGame.editionTag}
                    </span>
                  </div>

                  <h3 className="font-syne text-base font-bold tracking-[-0.015em] text-ink sm:text-lg">
                    {selectedGame.name}
                  </h3>

                  <p className="max-w-[60ch] font-space text-[13.5px] leading-relaxed text-ink-2 sm:text-sm">
                    {selectedGame.description}
                  </p>
                </div>

                <div className="shrink-0">
                  <NitroButton
                    variant="ember"
                    size="md"
                    magnetic
                    specular
                    reducedMotion={reducedMotion}
                    showArrow
                    data-haptic="adaptiveTrigger"
                    onClick={(e) => {
                      soundSystem.playZoneInteract(
                        selectedGame.experience,
                        computePanFromElement(e.currentTarget),
                        e.currentTarget
                      );
                      if (selectedGame.experience !== 'racing') {
                        hapticSystem.zonePulse(selectedGame.experience, e.currentTarget);
                      }
                      onBookGame(selectedGame);
                    }}
                    className="w-full md:w-auto"
                  >
                    Play {selectedGame.name}
                  </NitroButton>
                </div>
              </div>
            </BorderGlow>
          </div>
        )}
      </div>
    </section>
  );
};
