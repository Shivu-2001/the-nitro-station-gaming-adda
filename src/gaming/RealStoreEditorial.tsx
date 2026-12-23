import React, { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { motion } from 'motion/react';
import { RefreshCw } from 'lucide-react';
import { BusinessSettings } from '../../shared/types';
import { api } from '../services/api';
import { useRealtimeAvailability } from '../services/realtime';
import { STORE_INFO, SUPPLIED_PHOTOS } from './catalog';
import { DrawnArrow } from './DrawnArrow';
import { ScrollKineticHeadline } from './KineticText';

gsap.registerPlugin(ScrollTrigger);

interface RealStoreEditorialProps {
  settings: BusinessSettings | null;
  reducedMotion: boolean;
  onBookExperience: (experienceId?: string) => void;
}

interface LeaderboardEntry {
  rank: number;
  customerName: string;
  lifetimeCredits: number;
  monthlyCredits: number;
  displayCredits: number;
  isChampion: boolean;
}

const REAL_STORE_FRAMES = [
  {
    id: 'ps5-floor',
    label: 'PS5 Lounges',
    image: SUPPLIED_PHOTOS.ps5,
    alt: 'Real PlayStation 5 lounges at The Nitro Station in Hubballi',
  },
  {
    id: 'racing-floor',
    label: 'Racing Cockpit',
    image: SUPPLIED_PHOTOS.racing,
    alt: 'Real force-feedback racing simulator bay at The Nitro Station in Hubballi',
  },
  {
    id: 'vr-floor',
    label: 'VR Arena',
    image: SUPPLIED_PHOTOS.vr,
    alt: 'Real virtual reality gaming floor at The Nitro Station in Hubballi',
  },
] as const;

export const RealStoreEditorial: React.FC<RealStoreEditorialProps> = ({
  settings,
  reducedMotion,
  onBookExperience,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const heroPhotoRef = useRef<HTMLDivElement>(null);
  const heroImgRef = useRef<HTMLImageElement>(null);

  // Live backend player leaderboard state
  const [boardType, setBoardType] = useState<'lifetime' | 'monthly'>('lifetime');
  const [lifetimeTop, setLifetimeTop] = useState<LeaderboardEntry[]>([]);
  const [monthlyTop, setMonthlyTop] = useState<LeaderboardEntry[]>([]);
  const [loadingBoard, setLoadingBoard] = useState(true);
  const [boardError, setBoardError] = useState<string | null>(null);

  const loadLeaderboard = useCallback(async () => {
    try {
      setBoardError(null);
      const [lifeData, monthData] = await Promise.all([
        api.getLeaderboard('lifetime'),
        api.getLeaderboard('monthly'),
      ]);
      setLifetimeTop((Array.isArray(lifeData) ? lifeData : []).slice(0, 5));
      setMonthlyTop((Array.isArray(monthData) ? monthData : []).slice(0, 5));
    } catch (err: any) {
      setBoardError(err?.message || 'Unable to load rankings.');
    } finally {
      setLoadingBoard(false);
    }
  }, []);

  useEffect(() => {
    loadLeaderboard();
  }, [loadLeaderboard]);

  useRealtimeAvailability((msg) => {
    if (
      msg.type === 'CREDIT_EARNED' ||
      msg.type === 'SESSION_COMPLETED' ||
      msg.type === 'BOOKING_STATUS_CHANGED'
    ) {
      loadLeaderboard();
    }
  });

  // Scroll-controlled cinematic photographic reveal on the main store image
  useEffect(() => {
    if (reducedMotion || !sectionRef.current || !heroPhotoRef.current || !heroImgRef.current) {
      return;
    }

    const ctx = gsap.context(() => {
      gsap.fromTo(
        heroPhotoRef.current,
        { clipPath: 'inset(6% 4% 6% 4% round 20px)' },
        {
          clipPath: 'inset(0% 0% 0% 0% round 16px)',
          ease: 'none',
          scrollTrigger: {
            trigger: heroPhotoRef.current,
            start: 'top 85%',
            end: 'top 25%',
            scrub: 0.7,
          },
        }
      );

      gsap.fromTo(
        heroImgRef.current,
        { scale: 1.14 },
        {
          scale: 1.0,
          ease: 'none',
          scrollTrigger: {
            trigger: heroPhotoRef.current,
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.7,
          },
        }
      );
    }, sectionRef);

    return () => ctx.revert();
  }, [reducedMotion]);

  const activeEntries = boardType === 'lifetime' ? lifetimeTop : monthlyTop;
  const displayAddress = settings?.address?.fullFormatted || STORE_INFO.fullAddress;

  return (
    <section
      id="the-store"
      ref={sectionRef}
      aria-labelledby="real-store-heading"
      className="relative bg-[#F5F1E8] py-20 text-[#09090B] sm:py-28"
    >
      <div className="nitro-wrap">
        {/* Editorial Destination Header on Warm White */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-8">
            <p className="font-mono-tabular text-xs font-semibold tracking-[0.26em] text-[#9E721D]">
              SECTION 04 · THE REAL NITRO STATION · HUBBALLI
            </p>
            <ScrollKineticHeadline
              id="real-store-heading"
              variant="depth-unfold"
              reducedMotion={reducedMotion}
              className="font-orbitron mt-3 text-[clamp(26px,4vw,56px)] font-black leading-[1.04] tracking-[-0.02em] text-[#09090B]"
              lines={[
                { text: 'NOT JUST A PLACE TO PLAY.' },
                { text: 'A PLACE TO EXPERIENCE.', className: 'text-[#FF5412]' },
              ]}
            />
          </div>

          <div className="grid gap-1.5 border-t border-[#09090B]/15 pt-4 lg:col-span-4 lg:border-t-0 lg:pt-0 lg:text-right">
            <p className="font-orbitron text-sm font-bold tracking-[0.12em] text-[#09090B]">
              THE NITRO STATION – GAMING ADDA
            </p>
            <p className="text-sm text-[#4A463E]">{displayAddress}</p>
            <p className="font-mono-tabular text-xs font-medium text-[#9E721D]">
              {STORE_INFO.openingHours}
            </p>
          </div>
        </div>

        {/* Panoramic Hero Photograph of the Actual Hubballi Store */}
        <div
          ref={heroPhotoRef}
          className="m-zoom relative mt-10 aspect-[16/9] w-full overflow-hidden rounded-[16px] bg-[#151519] shadow-[0_32px_90px_rgba(9,9,11,0.16)] sm:mt-12 md:aspect-[21/10]"
        >
          <img
            ref={heroImgRef}
            src={SUPPLIED_PHOTOS.showroomHero}
            alt="Main gaming hall at The Nitro Station, Channamma Arcade, Hubballi"
            loading="eager"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-center will-change-transform"
          />
        </div>

        {/* Asymmetric 3-Photo Authentic Store Strip (No captions under images) */}
        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-3">
          {REAL_STORE_FRAMES.map((frame) => (
            <div
              key={frame.id}
              className="m-zoom relative aspect-[4/3] overflow-hidden rounded-[14px] bg-[#151519]"
            >
              <img
                src={frame.image}
                alt={frame.alt}
                loading="eager"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
          ))}
        </div>

        {/* Editorial Location Facts + Live Floor Leaderboard (Real Backend API) */}
        <div className="mt-14 grid grid-cols-1 gap-10 border-t border-[#09090B]/15 pt-10 lg:grid-cols-12">
          {/* Left 5 cols: Real Hubballi Address & Direct Visit Actions */}
          <div className="flex flex-col justify-between gap-6 lg:col-span-5">
            <div>
              <p className="font-mono-tabular text-xs font-semibold tracking-[0.22em] text-[#9E721D]">
                DESTINATION
              </p>
              <h3 className="font-orbitron mt-2 text-2xl font-bold text-[#09090B]">
                Channamma Arcade, Vidya Nagar
              </h3>
              <p className="mt-3 text-[15px] leading-relaxed text-[#4A463E]">
                Channamma Arcade, Prashant Colony, Vidya Nagar, Hubballi, Karnataka – 580031. Walk in solo or book bays for your whole squad any day from 11:00 AM onwards.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <a
                href={STORE_INFO.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="nitro-btn nitro-btn--light-solid"
              >
                <span>Get Directions</span>
                <DrawnArrow />
              </a>
              <button
                type="button"
                onClick={() => onBookExperience()}
                className="nitro-btn nitro-btn--light-outline"
              >
                <span>Reserve a Bay</span>
              </button>
            </div>
          </div>

          {/* Right 7 cols: Live Hubballi Floor Rankings (Preserved Live API Integration) */}
          <div className="rounded-[16px] border border-[#09090B]/12 bg-[#ECE6D8] p-6 sm:p-7 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-mono-tabular text-xs font-semibold tracking-[0.2em] text-[#9E721D]">
                  LIVE FLOOR STANDINGS
                </p>
                <h3 className="font-orbitron mt-1 text-xl font-bold text-[#09090B]">
                  Hubballi Leaderboard
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-full border border-[#09090B]/15 bg-[#F5F1E8] p-1">
                  {(['lifetime', 'monthly'] as const).map((period) => {
                    const active = boardType === period;
                    return (
                      <button
                        key={period}
                        type="button"
                        onClick={() => setBoardType(period)}
                        className="relative rounded-full px-3.5 py-1.5 text-xs font-medium whitespace-nowrap"
                      >
                        {active && (
                          <motion.span
                            layoutId="store-leaderboard-pill"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-full bg-[#09090B]"
                          />
                        )}
                        <span
                          className={`relative z-10 ${
                            active ? 'text-[#F5F1E8]' : 'text-[#4A463E]'
                          }`}
                        >
                          {period === 'lifetime' ? 'All-time' : 'This month'}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={loadLeaderboard}
                  aria-label="Refresh live rankings"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#09090B]/15 bg-[#F5F1E8] text-[#09090B] transition-colors hover:border-[#09090B]/40"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="mt-5">
              {loadingBoard ? (
                <div className="grid gap-2.5 py-4">
                  {[1, 2, 3].map((row) => (
                    <div
                      key={row}
                      className="h-10 rounded-lg bg-[#09090B]/[0.06]"
                    />
                  ))}
                </div>
              ) : boardError ? (
                <div className="flex items-center justify-between border-t border-[#09090B]/12 py-5 text-sm text-[#4A463E]">
                  <span>{boardError}</span>
                  <button
                    type="button"
                    onClick={loadLeaderboard}
                    className="font-semibold text-[#09090B] underline underline-offset-4"
                  >
                    Retry
                  </button>
                </div>
              ) : activeEntries.length === 0 ? (
                <div className="border-t border-[#09090B]/12 py-5 text-sm text-[#4A463E]">
                  No completed sessions recorded for this period yet. Play on the floor to claim rank #01.
                </div>
              ) : (
                <ul className="divide-y divide-[#09090B]/12 border-y border-[#09090B]/12">
                  {activeEntries.map((entry) => (
                    <li
                      key={`${boardType}-${entry.rank}-${entry.customerName}`}
                      className="flex items-center justify-between gap-4 py-3"
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <span
                          className={`font-mono-tabular w-7 text-xs font-semibold ${
                            entry.rank === 1 ? 'text-[#FF5412]' : 'text-[#6A655B]'
                          }`}
                        >
                          {String(entry.rank).padStart(2, '0')}
                        </span>
                        <span className="truncate text-[15px] font-semibold text-[#09090B]">
                          {entry.customerName}
                        </span>
                      </div>
                      <span className="font-mono-tabular shrink-0 text-sm font-semibold text-[#09090B]">
                        {entry.displayCredits.toLocaleString('en-IN')} pts
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
