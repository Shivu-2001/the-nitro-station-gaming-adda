import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GameItem, GamingExperience, PublicAdsPayload } from '../../shared/types';
import { Monitor, Gauge, Glasses, Users, ArrowLeft, Search, Check, X, CalendarCheck } from 'lucide-react';
import { FadeInSection } from './FadeInSection';
import { useModalScrollLock } from '../utils/modalScrollLock';
import { pulseElementShake, triggerVrHaptic } from '../utils/vrFeedback';
import { hapticSystem } from '../utils/haptics';
import { soundSystem, computePanFromElement } from '../utils/soundEffects';
import { GamesCatalogueSkeleton } from './ui/skeleton';
import { useWindowElasticOverscroll } from '../gaming/useElasticOverscroll';
import { ConfigurableAdSlot } from './ads/ConfigurableAdSlot';

interface AvailableGamesPageProps {
  games: GameItem[];
  experiences?: GamingExperience[];
  isLoading: boolean;
  error: string | null;
  initialCategory?: 'ps5' | 'racing' | 'vr';
  publicAds?: PublicAdsPayload | null;
  onOpenBooking: (experienceId?: string, gameId?: string) => void;
  onBackToHome: () => void;
}

interface Bordered3DGameCardProps {
  game: GameItem;
  isSelected: boolean;
  onSelect: (e: React.MouseEvent<HTMLElement>) => void;
  onBook: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onHoverVr?: (e: React.PointerEvent<HTMLElement>) => void;
}

const Bordered3DGameCard: React.FC<Bordered3DGameCardProps> = ({
  game,
  isSelected,
  onSelect,
  onBook,
  onHoverVr,
}) => {
  const cardRef = useRef<HTMLElement>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch') return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rx = (0.5 - py) * 10;
    const ry = (px - 0.5) * 10;
    el.style.setProperty('--gx', `${px * 100}%`);
    el.style.setProperty('--gy', `${py * 100}%`);
    el.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-4px)`;
  };

  const handlePointerLeave = () => {
    const el = cardRef.current;
    if (!el) return;
    el.style.transform = 'perspective(900px) rotateX(0deg) rotateY(0deg) translateY(0px)';
  };

  const adj = Number(game.hourlyPriceAdjustment || 0);
  const hasAdj = Number.isFinite(adj) && adj !== 0;

  return (
    <article
      ref={cardRef}
      onPointerEnter={onHoverVr}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={onSelect}
      style={{
        transform: 'perspective(900px) rotateX(0deg) rotateY(0deg) translateY(0px)',
        transformStyle: 'preserve-3d',
      }}
      className={`group relative rounded-2xl bg-[#121210] text-[#FFFFFF] border transition-[transform,border-color,box-shadow] duration-200 ease-out will-change-transform cursor-pointer p-3 sm:p-3.5 flex flex-col justify-between text-left overflow-hidden ${
        isSelected
          ? 'border-[#FACC15] shadow-[0_22px_42px_-16px_rgba(250,204,21,0.28)]'
          : 'border-amber-400/35 hover:border-amber-300/70 shadow-[0_18px_36px_-18px_rgba(0,0,0,0.88)]'
      }`}
    >
      {/* Pointer-reactive sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
        style={{
          background:
            'radial-gradient(280px circle at var(--gx, 50%) var(--gy, 25%), rgba(250, 204, 21, 0.14), transparent 70%)',
        }}
      />

      <div className="relative z-10" style={{ transform: 'translateZ(18px)' }}>
        {/* Styled double-edged dark-gold framed artwork */}
        <div
          className={`relative rounded-xl border p-1.5 mb-3.5 transition-colors duration-200 bg-[#0A0A09] ${
            isSelected
              ? 'border-[#FACC15]/80'
              : 'border-amber-400/30 group-hover:border-amber-300/65'
          }`}
        >
          {/* Corner framing ticks */}
          <span aria-hidden="true" className="pointer-events-none absolute top-0 left-0 h-2.5 w-2.5 rounded-tl-xl border-t-2 border-l-2 border-[#FACC15]/75" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 h-2.5 w-2.5 rounded-br-xl border-b-2 border-r-2 border-amber-400/65" />

          <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-amber-300/20 bg-[#141418] flex items-center justify-center">
            {game.image && !imgFailed ? (
              <img
                src={game.image}
                alt={game.name}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="relative z-10 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105 select-none"
                onError={() => setImgFailed(true)}
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-[#1C1A14] to-[#0D0D0A] p-3 text-center">
                <Monitor className="h-5 w-5 text-amber-300/65" />
                <span className="text-[11px] font-medium text-[#94A3B8] line-clamp-1">{game.name}</span>
              </div>
            )}

            {isSelected && (
              <span className="absolute top-2 right-2 z-20 text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#FACC15] text-[#0C0C0A] shadow-sm flex items-center gap-1">
                <Check className="w-3 h-3 stroke-[2.75]" />
                <span>Selected</span>
              </span>
            )}
          </div>
        </div>

        {/* Metadata (unboxed with typographic separators) */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
          <span className="text-xs font-medium text-[#77E7FE] font-mono">
            {game.genre}
          </span>
          <span className="text-xs font-medium text-[#C2C4C8] flex items-center gap-1 shrink-0 font-mono tabular-nums">
            <Users className="w-3 h-3 text-[#77E7FE]/80" />
            <span>{game.maxLocalPlayers > 1 ? `${game.maxLocalPlayers}P` : '1P'}</span>
          </span>
        </div>

        <h4 className="font-display text-sm sm:text-[15px] font-bold text-[#FFFFFF] line-clamp-2 leading-snug">
          {game.name}
        </h4>
        <p className="text-[13px] text-[#C2C4C8] mt-1 line-clamp-2 leading-relaxed">
          {game.description}
        </p>
      </div>

      <div
        className="relative z-10 pt-3 mt-3 border-t border-white/[0.08] flex items-center justify-between gap-2"
        style={{ transform: 'translateZ(12px)' }}
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
          <span className="text-xs font-medium text-[#B4B9C4] font-mono whitespace-nowrap">
            {game.platform || (game.experience === 'racing' ? 'SIM' : game.experience.toUpperCase())}
          </span>
          {hasAdj && (
            <span
              className={`text-xs font-mono font-semibold tabular-nums whitespace-nowrap ${
                adj > 0 ? 'text-[#FACC15]' : 'text-emerald-400'
              }`}
            >
              {adj > 0 ? `+₹${adj}/hr` : `−₹${Math.abs(adj)}/hr`}
            </span>
          )}
        </div>

        <button
          type="button"
          data-haptic="adaptiveTrigger"
          onClick={onBook}
          className="min-h-[32px] px-3.5 py-1 rounded-lg text-xs font-semibold text-[#FFFFFF] bg-[#F15419] hover:bg-[#D8450E] active:scale-95 transition-[background-color,transform] duration-150 cursor-pointer shrink-0"
        >
          Book
        </button>
      </div>
    </article>
  );
};

export const AvailableGamesPage: React.FC<AvailableGamesPageProps> = ({
  games,
  experiences = [],
  isLoading,
  error,
  initialCategory = 'ps5',
  publicAds = null,
  onOpenBooking,
  onBackToHome
}) => {
  const activeExperiences = experiences.filter((e) => e.isActive !== false);
  const findExpForCategory = (cat: 'ps5' | 'racing' | 'vr') =>
    activeExperiences.find((e) => {
      const hay = `${e.id} ${e.slug} ${e.name}`.toLowerCase();
      if (cat === 'ps5') return hay.includes('ps5') || hay.includes('playstation');
      if (cat === 'racing') return hay.includes('racing') || hay.includes('sim');
      return hay.includes('vr') || hay.includes('virtual');
    });

  const ps5Exp = findExpForCategory('ps5');
  const racingExp = findExpForCategory('racing');
  const vrExp = findExpForCategory('vr');
  const hasExplicitExperiences = experiences.length > 0;

  const showPs5 = !hasExplicitExperiences || Boolean(ps5Exp);
  const showRacing = !hasExplicitExperiences || Boolean(racingExp);
  const showVr = !hasExplicitExperiences || Boolean(vrExp);

  const [selectedCategory, setSelectedCategory] = useState<'ps5' | 'racing' | 'vr'>(() => {
    if (initialCategory === 'ps5' && showPs5) return 'ps5';
    if (initialCategory === 'racing' && showRacing) return 'racing';
    if (initialCategory === 'vr' && showVr) return 'vr';
    if (showPs5) return 'ps5';
    if (showRacing) return 'racing';
    return 'vr';
  });
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
  const [activeGameModal, setActiveGameModal] = useState<GameItem | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  React.useEffect(() => {
    if (selectedCategory === 'ps5' && !showPs5) {
      if (showRacing) setSelectedCategory('racing');
      else if (showVr) setSelectedCategory('vr');
    } else if (selectedCategory === 'racing' && !showRacing) {
      if (showPs5) setSelectedCategory('ps5');
      else if (showVr) setSelectedCategory('vr');
    } else if (selectedCategory === 'vr' && !showVr) {
      if (showPs5) setSelectedCategory('ps5');
      else if (showRacing) setSelectedCategory('racing');
    }
  }, [selectedCategory, showPs5, showRacing, showVr]);

  // Lock body scroll and background interactions when Game Detail/Selection Modal is open
  useModalScrollLock(Boolean(activeGameModal));

  const pageElasticRef = useRef<HTMLDivElement>(null);
  useWindowElasticOverscroll(pageElasticRef, {
    locked: Boolean(activeGameModal),
    maxPull: 74,
  });

  // Close on Escape key
  React.useEffect(() => {
    if (!activeGameModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveGameModal(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeGameModal]);

  // Counts for each experience category
  const activeGamesList = games.filter((g) => g.isActive !== false && !g.isArchived);
  const ps5Count = activeGamesList.filter((g) => g.experience === 'ps5').length;
  const racingCount = activeGamesList.filter((g) => g.experience === 'racing').length;
  const vrCount = activeGamesList.filter((g) => g.experience === 'vr').length;

  // Filter games strictly for the selected experience
  const categoryGames = activeGamesList.filter((g) => g.experience === selectedCategory);

  const displayGames = categoryGames.filter((g) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      g.name.toLowerCase().includes(q) ||
      g.genre.toLowerCase().includes(q) ||
      g.description.toLowerCase().includes(q)
    );
  });

  return (
    <div ref={pageElasticRef} className="bg-[#131311]/45 text-[#FFFFFF] min-h-screen">
      {/* OBSIDIAN CATALOGUE HEADER */}
      <div className="relative overflow-hidden border-b border-white/[0.08] bg-[#0C0C0A]/40 text-[#FFFFFF]">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 12% 18%, rgba(241, 84, 25, 0.12), transparent 46%), radial-gradient(circle at 88% 12%, rgba(119, 231, 254, 0.09), transparent 44%)',
          }}
        />
        <div className="relative z-10 mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          <FadeInSection>
            <div className="flex flex-col justify-between gap-5 border-b border-white/[0.08] pb-6 text-left sm:flex-row sm:items-end">
              <div>
                <button
                  type="button"
                  onClick={(e) => {
                    hapticSystem.navTap(e.currentTarget);
                    onBackToHome();
                  }}
                  className="mb-2.5 inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-[#77E7FE] transition-colors hover:text-[#FFFFFF] touch-manipulation"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to Home</span>
                </button>
                <h2 className="font-display text-[clamp(1.85rem,3.6vw,3rem)] leading-[1.08] font-bold text-[#FFFFFF] tracking-tight">
                  Available Games
                </h2>
                <p className="mt-2 max-w-xl text-[13.5px] leading-relaxed text-[#C2C4C8] sm:text-sm">
                  Explore pre-installed titles across PlayStation 5, direct-drive racing simulator, and room-scale VR arenas.
                </p>
              </div>

              <button
                type="button"
                data-haptic="adaptiveTrigger"
                onClick={(e) => {
                  hapticSystem.adaptiveTrigger(e.currentTarget, 'ember');
                  const targetExpId =
                    selectedCategory === 'ps5'
                      ? ps5Exp?.id || 'exp_ps5'
                      : selectedCategory === 'racing'
                      ? racingExp?.id || 'exp_racing_sim'
                      : vrExp?.id || 'exp_vr';
                  onOpenBooking(targetExpId);
                }}
                className="self-start rounded-xl bg-[#F15419] px-4 py-2 text-[13px] font-bold text-[#FFFFFF] transition-colors hover:bg-[#D8450E] active:scale-[0.98] sm:self-auto min-h-[36px] cursor-pointer touch-manipulation"
              >
                Book A Slot
              </button>
            </div>
          </FadeInSection>

          {/* STATION SETUP SELECTOR TILES */}
          <FadeInSection delayMs={80}>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* PS5 Tile */}
              {showPs5 && (
                <button
                  type="button"
                  onClick={(e) => {
                    hapticSystem.zonePulse('ps5', e.currentTarget);
                    setSelectedCategory('ps5');
                  }}
                  aria-pressed={selectedCategory === 'ps5'}
                  className={`p-3 sm:p-3.5 rounded-2xl border text-left transition-colors duration-200 cursor-pointer flex items-center justify-between ${
                    selectedCategory === 'ps5'
                      ? 'bg-[#202020] border-[#77E7FE] text-[#FFFFFF] shadow-[0_12px_28px_-14px_rgba(119,231,254,0.32)]'
                      : 'bg-[#161614] border-white/[0.08] text-[#FFFFFF] hover:border-[#77E7FE]/40 hover:bg-[#202020]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
                        selectedCategory === 'ps5'
                          ? 'bg-[#77E7FE] text-[#0C0C0A]'
                          : 'bg-[#0C0C0A] border border-white/[0.08] text-[#C2C4C8]'
                      }`}
                    >
                      <Monitor className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-[13.5px] font-bold tracking-tight">{ps5Exp?.name || 'PS5 Gaming'}</h4>
                      <span
                        className={`text-xs font-medium font-mono ${
                          selectedCategory === 'ps5' ? 'text-[#77E7FE]' : 'text-[#B4B9C4]'
                        }`}
                      >
                        {ps5Count} Games
                      </span>
                    </div>
                  </div>
                  {selectedCategory === 'ps5' && (
                    <span className="w-5 h-5 rounded-full bg-[#77E7FE] text-[#0C0C0A] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 stroke-[2.75]" />
                    </span>
                  )}
                </button>
              )}

              {/* Racing Tile */}
              {showRacing && (
                <button
                  type="button"
                  onClick={(e) => {
                    soundSystem.playZoneInteract(
                      'racing',
                      computePanFromElement(e.currentTarget),
                      e.currentTarget
                    );
                    setSelectedCategory('racing');
                  }}
                  aria-pressed={selectedCategory === 'racing'}
                  className={`p-3 sm:p-3.5 rounded-2xl border text-left transition-colors duration-200 cursor-pointer flex items-center justify-between ${
                    selectedCategory === 'racing'
                      ? 'bg-[#202020] border-[#77E7FE] text-[#FFFFFF] shadow-[0_12px_28px_-14px_rgba(119,231,254,0.32)]'
                      : 'bg-[#161614] border-white/[0.08] text-[#FFFFFF] hover:border-[#77E7FE]/40 hover:bg-[#202020]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
                        selectedCategory === 'racing'
                          ? 'bg-[#77E7FE] text-[#0C0C0A]'
                          : 'bg-[#0C0C0A] border border-white/[0.08] text-[#C2C4C8]'
                      }`}
                    >
                      <Gauge className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-[13.5px] font-bold tracking-tight">{racingExp?.name || 'Racing Sim'}</h4>
                      <span
                        className={`text-xs font-medium font-mono ${
                          selectedCategory === 'racing' ? 'text-[#77E7FE]' : 'text-[#B4B9C4]'
                        }`}
                      >
                        {racingCount} Games
                      </span>
                    </div>
                  </div>
                  {selectedCategory === 'racing' && (
                    <span className="w-5 h-5 rounded-full bg-[#77E7FE] text-[#0C0C0A] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 stroke-[2.75]" />
                    </span>
                  )}
                </button>
              )}

              {/* VR Tile */}
              {showVr && (
                <button
                  type="button"
                  onPointerEnter={(e) => {
                    triggerVrHaptic('hover', { element: e.currentTarget, fromGesture: false });
                    pulseElementShake(e.currentTarget, 'hover');
                  }}
                  onClick={(e) => {
                    triggerVrHaptic('shelf', { element: e.currentTarget, fromGesture: true });
                    pulseElementShake(e.currentTarget, 'burst');
                    setSelectedCategory('vr');
                  }}
                  aria-pressed={selectedCategory === 'vr'}
                  className={`p-3 sm:p-3.5 rounded-2xl border text-left transition-colors duration-200 cursor-pointer flex items-center justify-between ${
                    selectedCategory === 'vr'
                      ? 'bg-[#202020] border-[#77E7FE] text-[#FFFFFF] shadow-[0_12px_28px_-14px_rgba(119,231,254,0.32)]'
                      : 'bg-[#161614] border-white/[0.08] text-[#FFFFFF] hover:border-[#77E7FE]/40 hover:bg-[#202020]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
                        selectedCategory === 'vr'
                          ? 'bg-[#77E7FE] text-[#0C0C0A]'
                          : 'bg-[#0C0C0A] border border-white/[0.08] text-[#C2C4C8]'
                      }`}
                    >
                      <Glasses className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-[13.5px] font-bold tracking-tight">{vrExp?.name || 'VR Gaming'}</h4>
                      <span
                        className={`text-xs font-medium font-mono ${
                          selectedCategory === 'vr' ? 'text-[#77E7FE]' : 'text-[#B4B9C4]'
                        }`}
                      >
                        {vrCount} Games
                      </span>
                    </div>
                  </div>
                  {selectedCategory === 'vr' && (
                    <span className="w-5 h-5 rounded-full bg-[#77E7FE] text-[#0C0C0A] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 stroke-[2.75]" />
                    </span>
                  )}
                </button>
              )}
            </div>
          </FadeInSection>
        </div>
      </div>

      {/* DARK CHARCOAL CATALOG GRID */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8">
        {/* Search Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full max-w-md">
            <Search className="w-4 h-4 text-[#77E7FE] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search game titles or genres..."
              className="w-full min-h-[38px] pl-10 pr-3.5 py-2 rounded-xl bg-[#202020] border border-white/[0.10] text-[#FFFFFF] placeholder-[#B4B9C4] text-sm font-medium focus:outline-none focus:border-[#77E7FE] focus:ring-2 focus:ring-[#77E7FE]/25 transition-all"
            />
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#B4B9C4] font-mono">
            Showing <span className="text-[#77E7FE]">{displayGames.length}</span> {displayGames.length === 1 ? 'Title' : 'Titles'}
          </p>
        </div>

        {/* Loading State */}
        {isLoading && <GamesCatalogueSkeleton count={8} />}

        {error && !isLoading && (
          <div className="p-5 rounded-2xl bg-[#202020] border border-[#F15419]/50 text-center text-[#FFFFFF]">
            <p className="text-sm font-medium text-[#C2C4C8]">{error}</p>
          </div>
        )}

        {!isLoading && !error && displayGames.length === 0 && (
          <div className="py-12 text-center text-[#B4B9C4]">
            <p className="text-sm font-medium">No game titles found matching your search.</p>
          </div>
        )}

        {!isLoading && displayGames.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5 sm:gap-6">
            {displayGames.map((game) => {
              const isSelected = selectedGameId === game.id;
              const isVrGame = game.experience === 'vr';

              return (
                <Bordered3DGameCard
                  key={game.id}
                  game={game}
                  isSelected={isSelected}
                  onHoverVr={(e) => {
                    if (isVrGame) {
                      triggerVrHaptic('hover', { element: e.currentTarget, fromGesture: false });
                      pulseElementShake(e.currentTarget, 'hover');
                    }
                  }}
                  onSelect={(e) => {
                    if (isVrGame) {
                      triggerVrHaptic('open', { element: e.currentTarget, fromGesture: true });
                      pulseElementShake(e.currentTarget, 'burst');
                    } else {
                      hapticSystem.cardSelect(e.currentTarget);
                    }
                    setSelectedGameId(game.id);
                    setActiveGameModal(game);
                  }}
                  onBook={(e) => {
                    e.stopPropagation();
                    if (isVrGame) {
                      triggerVrHaptic('select', { element: e.currentTarget, fromGesture: true });
                      pulseElementShake(e.currentTarget, 'burst');
                    } else {
                      hapticSystem.adaptiveTrigger(e.currentTarget, 'ember');
                    }
                    setSelectedGameId(game.id);
                    onOpenBooking(game.experience, game.id);
                  }}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Safe Configurable Footer Placement on Full Games Catalogue */}
      <ConfigurableAdSlot placement="games_catalogue_footer" publicAds={publicAds} />

      {/* GAME DETAIL MODAL PORTAL */}
      {activeGameModal && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeGameModal.name}
          className="fixed inset-0 w-screen h-screen min-h-[100dvh] z-[99999] flex items-center justify-center p-3 sm:p-4 bg-[#07090F]/90 select-none overscroll-none"
          onClick={() => setActiveGameModal(null)}
        >
          <div
            data-lenis-prevent
            className={`relative w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain bg-[#141412] text-[#FFFFFF] rounded-2xl border border-amber-400/40 shadow-[0_28px_64px_rgba(0,0,0,0.9)] flex flex-col antialiased select-auto pointer-events-auto my-auto text-left ${
              activeGameModal.experience === 'vr' ? 'vr-shake-burst' : ''
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-3.5 sm:p-4 border-b border-white/[0.08] flex items-center justify-between bg-[#0C0C0A]">
              <h3 className="font-display text-base font-bold text-[#FFFFFF]">{activeGameModal.name}</h3>
              <button
                type="button"
                onClick={() => setActiveGameModal(null)}
                className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-xl text-[#C2C4C8] hover:bg-[#202020] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 sm:p-4 space-y-3.5 bg-[#141412]">
              <div className="rounded-xl border border-amber-400/35 bg-[#0A0A09] p-1.5">
                <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-amber-300/20 bg-[#141418] flex items-center justify-center">
                  <img
                    src={activeGameModal.image}
                    alt={activeGameModal.name}
                    referrerPolicy="no-referrer"
                    className="relative z-10 w-full h-full object-cover"
                  />
                </div>
              </div>
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#77E7FE] font-mono">
                    {activeGameModal.genre} ·{' '}
                    {activeGameModal.maxLocalPlayers > 1 ? `${activeGameModal.maxLocalPlayers} Players` : '1 Player'}
                  </span>
                  {Boolean(activeGameModal.hourlyPriceAdjustment) && (
                    <span
                      className={`text-xs font-mono font-bold tabular-nums ${
                        (activeGameModal.hourlyPriceAdjustment || 0) > 0 ? 'text-[#FACC15]' : 'text-emerald-400'
                      }`}
                    >
                      {(activeGameModal.hourlyPriceAdjustment || 0) > 0
                        ? `+₹${activeGameModal.hourlyPriceAdjustment}/hr`
                        : `−₹${Math.abs(activeGameModal.hourlyPriceAdjustment || 0)}/hr`}
                    </span>
                  )}
                </div>
                <p className="text-[13.5px] text-[#C2C4C8] mt-1.5 leading-relaxed">{activeGameModal.description}</p>
              </div>
            </div>

            <div className="p-3.5 sm:p-4 border-t border-white/[0.08] bg-[#202020]">
              <button
                type="button"
                data-haptic="adaptiveTrigger"
                onClick={(e) => {
                  const g = activeGameModal;
                  if (g.experience === 'vr') {
                    triggerVrHaptic('select', { element: e.currentTarget, fromGesture: true });
                  } else {
                    hapticSystem.adaptiveTrigger(e.currentTarget, 'ember');
                  }
                  setActiveGameModal(null);
                  onOpenBooking(g.experience, g.id);
                }}
                className="w-full min-h-[40px] rounded-xl font-semibold text-[13px] text-[#FFFFFF] bg-[#F15419] hover:bg-[#D8450E] shadow-[0_10px_24px_-8px_rgba(241,84,25,0.5)] transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer uppercase tracking-wider"
              >
                <CalendarCheck className="w-4 h-4 text-[#FFFFFF]" />
                <span>Book This Game</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
