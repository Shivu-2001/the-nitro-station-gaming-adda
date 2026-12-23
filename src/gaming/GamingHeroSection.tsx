import React, { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react';
import { STORE_INFO, SUPPLIED_PHOTOS } from './catalog';
import { DrawnArrow } from './DrawnArrow';

interface GamingHeroSectionProps {
  reducedMotion: boolean;
  onBookSession: (experienceId?: string) => void;
  onBrowseGames: () => void;
}

interface TourSlide {
  id: string;
  experienceId?: string;
  label: string;
  rate: string;
  image: string;
  alt: string;
  objectPosition: string;
}

const FLOOR_TOUR_SLIDES: TourSlide[] = [
  {
    id: 'main-floor',
    label: 'Main floor',
    rate: 'Channamma Arcade, Vidya Nagar',
    image: SUPPLIED_PHOTOS.showroomHero,
    alt: 'Main gaming floor at The Nitro Station in Vidya Nagar, Hubballi with warm lighting and console bays',
    objectPosition: '50% 48%',
  },
  {
    id: 'ps5-bays',
    experienceId: 'exp_ps5',
    label: 'PS5 bays',
    rate: '₹120 / hour · 1 to 4 players',
    image: SUPPLIED_PHOTOS.ps5,
    alt: 'PlayStation 5 console lounge bays with large 4K displays at The Nitro Station',
    objectPosition: '50% 45%',
  },
  {
    id: 'racing-rig',
    experienceId: 'exp_racing_sim',
    label: 'Racing rig',
    rate: '₹199 / hour · Force-feedback wheel',
    image: SUPPLIED_PHOTOS.racing,
    alt: 'Force-feedback racing simulator cockpit with bucket seat and pedal set at The Nitro Station',
    objectPosition: '50% 42%',
  },
  {
    id: 'vr-zone',
    experienceId: 'exp_vr',
    label: 'VR zone',
    rate: '₹150 / 30 min · 360-degree motion bay',
    image: SUPPLIED_PHOTOS.vr,
    alt: 'Open room-scale virtual reality gaming bay at The Nitro Station in Hubballi',
    objectPosition: '50% 45%',
  },
];

const SLIDE_DURATION_MS = 4500;

export const GamingHeroSection: React.FC<GamingHeroSectionProps> = ({
  reducedMotion,
  onBookSession,
  onBrowseGames,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const posterRef = useRef<HTMLImageElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const playBtnRef = useRef<HTMLButtonElement>(null);

  const [isTourOpen, setIsTourOpen] = useState(false);
  const [isTourPlaying, setIsTourPlaying] = useState(true);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [spotlight, setSpotlight] = useState({ x: 64, y: 38, active: false });

  // Single-load GSAP entrance animation (Taste Skill data-enter)
  useEffect(() => {
    if (reducedMotion) return;
    const ctx = gsap.context(() => {
      if (posterRef.current) {
        gsap.fromTo(
          posterRef.current,
          { scale: 1.045 },
          { scale: 1, duration: 1.05, ease: 'power3.out', clearProps: 'transform' }
        );
      }
      if (cardRef.current) {
        const targets = cardRef.current.querySelectorAll('[data-hero-enter]');
        gsap.fromTo(
          targets,
          { opacity: 0, y: 12 },
          {
            opacity: 1,
            y: 0,
            duration: 0.65,
            stagger: 0.07,
            ease: 'power3.out',
            clearProps: 'opacity,transform',
          }
        );
      }
      if (playBtnRef.current) {
        gsap.fromTo(
          playBtnRef.current,
          { opacity: 0, y: 10 },
          {
            opacity: 1,
            y: 0,
            duration: 0.6,
            delay: 0.25,
            ease: 'power3.out',
            clearProps: 'opacity,transform',
          }
        );
      }
    }, sectionRef);

    return () => ctx.revert();
  }, [reducedMotion]);

  // Interactive floor tour playback when user activates the play control
  useEffect(() => {
    if (!isTourOpen || !isTourPlaying || reducedMotion) return;
    const timer = window.setInterval(() => {
      setActiveSlideIndex((prev) => (prev + 1) % FLOOR_TOUR_SLIDES.length);
    }, SLIDE_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [isTourOpen, isTourPlaying, reducedMotion]);

  // Escape key closes interactive floor tour
  useEffect(() => {
    if (!isTourOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsTourOpen(false);
      } else if (e.key === 'ArrowRight') {
        setActiveSlideIndex((prev) => (prev + 1) % FLOOR_TOUR_SLIDES.length);
      } else if (e.key === 'ArrowLeft') {
        setActiveSlideIndex(
          (prev) => (prev - 1 + FLOOR_TOUR_SLIDES.length) % FLOOR_TOUR_SLIDES.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isTourOpen]);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (reducedMotion || !frameRef.current) return;
      const rect = frameRef.current.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top) / rect.height) * 100;
      setSpotlight({ x, y, active: true });
    },
    [reducedMotion]
  );

  const handlePointerLeave = useCallback(() => {
    setSpotlight((prev) => ({ ...prev, active: false }));
  }, []);

  const currentSlide = isTourOpen
    ? FLOOR_TOUR_SLIDES[activeSlideIndex]
    : FLOOR_TOUR_SLIDES[0];

  const handleOpenTour = () => {
    setActiveSlideIndex(0);
    setIsTourPlaying(!reducedMotion);
    setIsTourOpen(true);
  };

  return (
    <section
      id="top"
      ref={sectionRef}
      className="hero hero--film ground-base"
      aria-labelledby="hero-heading"
    >
      <div className="taste-wrap">
        <div
          ref={frameRef}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          className="hero__media"
        >
          {/* Authentic Hubballi floor photograph — zero scrim or gradient overlay */}
          <img
            ref={posterRef}
            key={currentSlide.id}
            src={currentSlide.image}
            alt={currentSlide.alt}
            fetchPriority="high"
            style={{ objectPosition: currentSlide.objectPosition }}
            className="hero__poster"
          />

          {/* Subtle dealt cursor-spotlight warm light-leak (desktop fine pointer only) */}
          {!reducedMotion && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[1] transition-opacity duration-300"
              style={{
                opacity: spotlight.active ? 1 : 0,
                background: `radial-gradient(460px circle at ${spotlight.x}% ${spotlight.y}%, rgba(201, 164, 90, 0.14), transparent 68%)`,
              }}
            />
          )}

          {!isTourOpen ? (
            <div className="hero__over">
              {/* Dealt solid inverse-ground box at frame's lower-left */}
              <div ref={cardRef} className="hero__card">
                <h1 id="hero-heading" data-hero-enter>
                  PS5, racing sim and VR gaming in Hubballi
                </h1>
                <p className="hero__lead" data-hero-enter>
                  Sessions from ₹120 an hour at Channamma Arcade, Vidya Nagar. {STORE_INFO.openingHours}.
                </p>
                <div className="btn-row" data-hero-enter>
                  <button
                    type="button"
                    onClick={() => onBookSession()}
                    className="t-btn t-btn--primary"
                  >
                    <span>Book a session</span>
                    <DrawnArrow />
                  </button>
                  <button
                    type="button"
                    onClick={onBrowseGames}
                    className="t-btn t-btn--secondary"
                  >
                    Browse all games
                  </button>
                </div>
              </div>

              {/* Dealt right-foot play control wired to interactive 4-room tour reel */}
              <button
                ref={playBtnRef}
                type="button"
                onClick={handleOpenTour}
                className="ly-play"
                aria-label="Watch interactive floor tour of The Nitro Station"
              >
                <span className="ly-play__disc" aria-hidden="true">
                  <Play className="ml-0.5 h-5 w-5 fill-current" />
                </span>
                <span className="ly-play__label">
                  Tour the floor
                  <small>Four real rooms in Vidya Nagar · 0:18</small>
                </span>
              </button>
            </div>
          ) : (
            /* Active Interactive Floor Tour Reel inside the cinema frame */
            <div className="relative z-10 flex flex-1 flex-col justify-between p-4 sm:p-6">
              {/* Top reel bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-3 rounded-[var(--r-md)] bg-[var(--p-inv-bg)] px-4 py-2.5 text-[var(--p-inv-ink)]">
                  <span className="font-mono-tabular text-[13px] font-medium text-[var(--p-inv-muted)]">
                    0{activeSlideIndex + 1} / 0{FLOOR_TOUR_SLIDES.length}
                  </span>
                  <span className="text-[15px] font-medium">{currentSlide.label}</span>
                  <span className="hidden text-[14px] text-[var(--p-inv-muted)] sm:inline">
                    · {currentSlide.rate}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setIsTourOpen(false)}
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--p-inv-bg)] px-4 text-[14px] font-medium text-[var(--p-inv-ink)] transition-colors hover:bg-[var(--p-accent)] cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  <span>Close tour</span>
                </button>
              </div>

              {/* Bottom tour controls (solid inverse-ground bar, zero scrim) */}
              <div className="flex flex-col gap-3 rounded-[var(--r-md)] bg-[var(--p-inv-bg)] p-4 text-[var(--p-inv-ink)] sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsTourPlaying((prev) => !prev)}
                    aria-label={isTourPlaying ? 'Pause floor tour' : 'Play floor tour'}
                    className="inline-grid h-10 w-10 place-items-center rounded-full bg-[var(--p-inv-ink)] text-[var(--p-inv-bg)] cursor-pointer"
                  >
                    {isTourPlaying ? (
                      <Pause className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden="true" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setActiveSlideIndex(
                        (prev) =>
                          (prev - 1 + FLOOR_TOUR_SLIDES.length) % FLOOR_TOUR_SLIDES.length
                      )
                    }
                    aria-label="Previous room"
                    className="inline-grid h-10 w-10 place-items-center rounded-full border border-black/15 text-[var(--p-inv-ink)] hover:border-black/40 cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setActiveSlideIndex((prev) => (prev + 1) % FLOOR_TOUR_SLIDES.length)
                    }
                    aria-label="Next room"
                    className="inline-grid h-10 w-10 place-items-center rounded-full border border-black/15 text-[var(--p-inv-ink)] hover:border-black/40 cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <div className="ml-1 flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Floor rooms">
                    {FLOOR_TOUR_SLIDES.map((slide, idx) => (
                      <button
                        key={slide.id}
                        type="button"
                        role="tab"
                        aria-selected={idx === activeSlideIndex}
                        onClick={() => setActiveSlideIndex(idx)}
                        className={`rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
                          idx === activeSlideIndex
                            ? 'bg-[var(--p-inv-ink)] text-[var(--p-inv-bg)]'
                            : 'bg-black/6 text-[var(--p-inv-ink)] hover:bg-black/12'
                        }`}
                      >
                        {slide.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsTourOpen(false);
                    onBookSession(currentSlide.experienceId);
                  }}
                  className="t-btn t-btn--primary self-start sm:self-auto"
                  style={{
                    background: 'var(--p-inv-action)',
                    color: 'var(--p-inv-action-ink)',
                  }}
                >
                  <span>Book a session</span>
                  <DrawnArrow />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
