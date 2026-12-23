import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Trophy } from 'lucide-react';
import { SiteImage } from '../../shared/types';
import { BlurText } from '../components/ui/blur-text';
import { LeaderboardSkeleton } from '../components/ui/skeleton';
import GlareHover from '../components/reactbits/GlareHover';
import BorderGlow from '../components/reactbits/BorderGlow';
import RubberSegment from '../components/reactbits/RubberSegment';
import CountUp from '../components/reactbits/CountUp';
import { api } from '../services/api';
import { useRealtimeAvailability } from '../services/realtime';
import { computePanFromElement, soundSystem } from '../utils/soundEffects';
import { hapticSystem } from '../utils/haptics';
import { STORE_GALLERY_FRAMES } from './catalog';

gsap.registerPlugin(ScrollTrigger);

interface RealStoreShowcaseProps {
  siteImages?: SiteImage[];
  reducedMotion: boolean;
}

interface LeaderboardEntry {
  rank: number;
  customerName: string;
  lifetimeCredits: number;
  monthlyCredits: number;
  displayCredits: number;
  isChampion: boolean;
}

const LOUNGE_HIGHLIGHTS = [
  {
    index: '01',
    title: 'Calibrated 4K displays',
    copy: 'Every console lounge is tuned for crisp HDR contrast and low-latency motion.',
  },
  {
    index: '02',
    title: 'Dedicated sim and VR bays',
    copy: 'Separate physical zones so racers, console squads, and VR players never crowd each other.',
  },
  {
    index: '03',
    title: 'Comfortable lounge seating and ventilation',
    copy: 'Acoustic paneling, ergonomic seating, and chilled refreshments ready between matches.',
  },
] as const;

const BOARD_TABS = [
  { value: 'lifetime', label: 'All-Time' },
  { value: 'monthly', label: 'This Month' },
];

export const RealStoreShowcase: React.FC<RealStoreShowcaseProps> = ({
  siteImages = [],
  reducedMotion,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const standingsRef = useRef<HTMLDivElement>(null);

  const [boardType, setBoardType] = useState<'lifetime' | 'monthly'>('lifetime');
  const [lifetimeTop, setLifetimeTop] = useState<LeaderboardEntry[]>([]);
  const [monthlyTop, setMonthlyTop] = useState<LeaderboardEntry[]>([]);
  const [isLoadingLeaderboard, setIsLoadingLeaderboard] = useState<boolean>(true);

  const loadLeaderboard = useCallback(async () => {
    try {
      const [lifeData, monthData] = await Promise.all([
        api.getLeaderboard('lifetime'),
        api.getLeaderboard('monthly'),
      ]);
      setLifetimeTop((Array.isArray(lifeData) ? lifeData : []).slice(0, 6));
      setMonthlyTop((Array.isArray(monthData) ? monthData : []).slice(0, 6));
    } catch {
      // Silently omit leaderboard if unavailable
    } finally {
      setIsLoadingLeaderboard(false);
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

  // Curtain wipe photography reveals + highlight stagger + store section spatial cue
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    if (reducedMotion) {
      const audioTrigger = ScrollTrigger.create({
        trigger: section,
        start: 'top 76%',
        end: 'bottom 20%',
        onEnter: () => soundSystem.playSectionCue('store'),
        onEnterBack: () => soundSystem.playSectionCue('store'),
      });
      return () => audioTrigger.kill();
    }

    const ctx = gsap.context(() => {
      const leadCurtain = section.querySelector('[data-lead-curtain]');
      const leadImg = section.querySelector('[data-lead-img]');
      if (leadCurtain) {
        gsap.fromTo(
          leadCurtain,
          { clipPath: 'inset(100% 0% 0% 0% round 16px)' },
          {
            clipPath: 'inset(0% 0% 0% 0% round 16px)',
            duration: 1.05,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: leadCurtain,
              start: 'top 86%',
              end: 'bottom 8%',
              toggleActions: 'restart none restart reset',
              onEnter: () => soundSystem.playSectionCue('store'),
              onEnterBack: () => soundSystem.playSectionCue('store'),
            },
          }
        );
      }

      if (leadImg && leadCurtain) {
        gsap.fromTo(
          leadImg,
          { scale: 1.15 },
          {
            scale: 1,
            duration: 1.15,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: leadCurtain,
              start: 'top 86%',
              end: 'bottom 8%',
              toggleActions: 'restart none restart reset',
            },
          }
        );
      }

      const highlightsWrap = section.querySelector('[data-highlights-wrap]');
      const highlights = section.querySelectorAll('[data-highlight-item]');
      if (highlightsWrap && highlights.length > 0) {
        gsap.fromTo(
          highlights,
          { y: 20, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.68,
            stagger: 0.11,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: highlightsWrap,
              start: 'top 88%',
              end: 'bottom 8%',
              toggleActions: 'restart none restart reset',
            },
          }
        );
      }

      const zoneCurtains = section.querySelectorAll('[data-zone-curtain]');
      zoneCurtains.forEach((curtain, idx) => {
        const img = curtain.querySelector('[data-zone-img]');
        gsap.fromTo(
          curtain,
          { clipPath: 'inset(100% 0% 0% 0% round 16px)' },
          {
            clipPath: 'inset(0% 0% 0% 0% round 16px)',
            duration: 0.92,
            delay: idx * 0.08,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: curtain,
              start: 'top 90%',
              end: 'bottom 8%',
              toggleActions: 'restart none restart reset',
            },
          }
        );

        if (img) {
          gsap.fromTo(
            img,
            { scale: 1.14 },
            {
              scale: 1,
              duration: 1.05,
              delay: idx * 0.08,
              ease: 'power3.out',
              scrollTrigger: {
                trigger: curtain,
                start: 'top 90%',
                end: 'bottom 8%',
                toggleActions: 'restart none restart reset',
              },
            }
          );
        }
      });
    }, section);

    return () => ctx.revert();
  }, [reducedMotion]);

  const resolvedGalleryFrames = useMemo(() => {
    return STORE_GALLERY_FRAMES.map((frame) => {
      const custom = siteImages.find(
        (img) =>
          img.active &&
          img.isCustomUploaded &&
          img.imageUrl &&
          (img.itemId === frame.id || img.id === `img_store_${frame.id.replace(/-/g, '_')}`)
      );
      return {
        ...frame,
        image: custom?.imageUrl || frame.image,
        isCustomImage: Boolean(custom?.imageUrl),
      };
    });
  }, [siteImages]);

  const [leadFrame, ...zoneFrames] = resolvedGalleryFrames;
  const activeEntries = boardType === 'lifetime' ? lifetimeTop : monthlyTop;
  const hasAnyStandings = lifetimeTop.length > 0 || monthlyTop.length > 0;

  // Replayable staggered rise on Live Hubballi Standings rows
  useEffect(() => {
    const standings = standingsRef.current;
    if (!standings || reducedMotion || !hasAnyStandings) return;

    const ctx = gsap.context(() => {
      const rows = standings.querySelectorAll('[data-standings-row]');
      if (rows.length > 0) {
        gsap.fromTo(
          rows,
          { y: 14, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.56,
            stagger: 0.06,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: standings,
              start: 'top 88%',
              end: 'bottom 8%',
              toggleActions: 'restart none restart reset',
            },
          }
        );
      }
    }, standings);

    return () => ctx.revert();
  }, [hasAnyStandings, reducedMotion]);

  return (
    <section
      id="store"
      ref={sectionRef}
      aria-label="The real store"
      className="relative overflow-x-clip border-b border-rule bg-paper-2 py-12 text-ink sm:py-16 md:py-24 lg:py-28"
    >
      <div className="nitro-wrap relative z-10">
        {/* Section header with optical BlurText reveal */}
        <div className="max-w-[560px]">
          <h2 className="font-syne text-[clamp(1.85rem,3.6vw,3rem)] font-bold leading-[1.08] tracking-[-0.025em] text-ink">
            <BlurText
              text="Real space."
              as="span"
              reducedMotion={reducedMotion}
              className="block"
            />
            <BlurText
              text="Real hardware."
              as="span"
              reducedMotion={reducedMotion}
              baseDelay={0.14}
              className="block"
            />
          </h2>

          <p className="mt-3 max-w-[52ch] font-space text-[13.5px] leading-relaxed text-muted sm:text-sm">
            Walk through the doors at Channamma Arcade in Vidya Nagar, Hubballi
            and every photograph below is the exact room waiting for your squad.
          </p>
        </div>

        {/* Authentic showroom photography gallery with React Bits GlareHover */}
        <div className="mt-10 flex flex-col gap-10 sm:mt-14 sm:gap-12">
          <div className="grid grid-cols-1 items-center gap-8 sm:gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="min-w-0 lg:col-span-7">
              <figure className="flex flex-col gap-3.5">
                <div
                  data-lead-curtain
                  onClick={(e) => {
                    soundSystem.playStoreInteract(
                      computePanFromElement(e.currentTarget)
                    );
                    hapticSystem.storeFrame(e.currentTarget);
                  }}
                  className="m-zoom aspect-[16/10] w-full cursor-pointer overflow-hidden border-0 bg-transparent"
                >
                  {leadFrame.isCustomImage ? (
                    <img
                      data-lead-img
                      src={leadFrame.image}
                      alt="Photograph of the main gaming lounge floor at Channamma Arcade, Hubballi"
                      className="h-full w-full border-0 bg-transparent object-contain"
                      decoding="async"
                    />
                  ) : (
                    <GlareHover
                      width="100%"
                      height="100%"
                      background="transparent"
                      borderRadius="0px"
                      borderColor="transparent"
                      glareColor="#FEF3C7"
                      glareOpacity={0.22}
                      glareSize={30}
                      transitionDuration={720}
                      className="!border-0"
                    >
                      <img
                        data-lead-img
                        src={leadFrame.image}
                        alt="Photograph of the main gaming lounge floor at Channamma Arcade, Hubballi"
                        className="h-full w-full border-0 bg-transparent object-cover"
                        decoding="async"
                      />
                    </GlareHover>
                  )}
                </div>
                <figcaption className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
                  <span className="font-space text-sm font-semibold text-ink">
                    <span className="mr-2 font-mono-tabular text-xs text-accent">
                      {leadFrame.index}
                    </span>
                    {leadFrame.title}
                  </span>
                  <span className="font-space text-xs text-muted">
                    Actual store interior
                  </span>
                </figcaption>
              </figure>
            </div>

            <div
              data-highlights-wrap
              className="flex min-w-0 flex-col divide-y divide-rule border-y border-rule lg:col-span-5"
            >
              {LOUNGE_HIGHLIGHTS.map((item) => (
                <div
                  key={item.index}
                  data-highlight-item
                  className="flex flex-col gap-1 py-5"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono-tabular text-xs font-semibold text-accent">
                      {item.index}
                    </span>
                    <h3 className="font-syne text-[15px] font-bold text-ink">
                      {item.title}
                    </h3>
                  </div>
                  <p className="pl-6 font-space text-[13.5px] leading-relaxed text-muted sm:text-sm">
                    {item.copy}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* 3 Zone photos with curtain wipes & subtle optical GlareHover */}
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8">
            {zoneFrames.map((frame) => {
              const glareTint = frame.id.includes('sim')
                ? '#FED7AA'
                : frame.id.includes('vr')
                  ? '#BAE6FD'
                  : '#FEF3C7';

              return (
                <figure key={frame.id} className="flex min-w-0 flex-col gap-3.5">
                  <div
                    data-zone-curtain
                    onClick={(e) => {
                      const pan = computePanFromElement(e.currentTarget);
                      if (frame.id.includes('sim')) {
                        soundSystem.playRacingRev(pan, e.currentTarget);
                      } else if (frame.id.includes('vr')) {
                        soundSystem.playVrInteract(pan);
                        hapticSystem.zonePulse('vr', e.currentTarget);
                      } else if (frame.id.includes('ps5')) {
                        soundSystem.playPs5Interact(pan);
                        hapticSystem.zonePulse('ps5', e.currentTarget);
                      } else {
                        soundSystem.playStoreInteract(pan);
                        hapticSystem.storeFrame(e.currentTarget);
                      }
                    }}
                    className="m-zoom aspect-[4/3] w-full cursor-pointer overflow-hidden border-0 bg-transparent"
                  >
                    {frame.isCustomImage ? (
                      <img
                        data-zone-img
                        src={frame.image}
                        alt={`Store photograph of ${frame.title}`}
                        className="h-full w-full border-0 bg-transparent object-contain"
                        loading="eager"
                        decoding="async"
                      />
                    ) : (
                      <GlareHover
                        width="100%"
                        height="100%"
                        background="transparent"
                        borderRadius="0px"
                        borderColor="transparent"
                        glareColor={glareTint}
                        glareOpacity={0.22}
                        glareSize={28}
                        transitionDuration={680}
                        className="!border-0"
                      >
                        <img
                          data-zone-img
                          src={frame.image}
                          alt={`Store photograph of ${frame.title}`}
                          className="h-full w-full border-0 bg-transparent object-cover"
                          loading="eager"
                          decoding="async"
                        />
                      </GlareHover>
                    )}
                  </div>
                  <figcaption className="flex flex-col gap-1 px-0.5">
                    <span className="font-space text-sm font-semibold text-ink">
                      <span className="mr-2 font-mono-tabular text-xs text-accent">
                        {frame.index}
                      </span>
                      {frame.title}
                    </span>
                    <p className="font-space text-[13.5px] leading-relaxed text-muted sm:text-sm">
                      {frame.caption}
                    </p>
                  </figcaption>
                </figure>
              );
            })}
          </div>
        </div>

        {/* Live Hubballi standings upgraded with BorderGlow + RubberSegment + CountUp */}
        {isLoadingLeaderboard ? (
          <LeaderboardSkeleton />
        ) : (
          hasAnyStandings && (
            <div ref={standingsRef} className="mt-12 sm:mt-20">
              <BorderGlow
                backgroundColor="#12182B"
                borderRadius={20}
                glowColor="38 90 55"
                glowRadius={28}
                glowIntensity={0.6}
                fillOpacity={0.22}
                colors={['#F59E0B', '#F97316', '#38BDF8']}
                className="w-full"
              >
                <div className="p-4 sm:p-8">
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                    <div className="flex min-w-0 flex-col gap-1">
                      <div className="flex items-center gap-2 font-space text-xs font-medium text-accent sm:text-[13px]">
                        <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Live Hubballi standings</span>
                      </div>
                      <h3 className="font-syne text-base font-bold tracking-[-0.015em] text-ink sm:text-lg">
                        Top players on the floor
                      </h3>
                    </div>

                    <div className="no-scrollbar -my-2.5 max-w-full self-start overflow-x-auto py-2.5 sm:self-auto">
                      <RubberSegment
                        items={BOARD_TABS}
                        value={boardType}
                        onChange={(val) => {
                          const next = val as 'lifetime' | 'monthly';
                          soundSystem.playFilterTick(next === 'lifetime' ? 1 : 3, 0);
                          hapticSystem.filterDetent();
                          setBoardType(next);
                        }}
                        trackColor="#0A101E"
                        thumbColor="#F59E0B"
                        textColor="#94A3B8"
                        activeTextColor="#0A0E17"
                        size="sm"
                        equalSlots={false}
                        radius={999}
                        inset={3}
                        aria-label="Leaderboard timeframe"
                        className="border border-rule"
                      />
                    </div>
                  </div>

                  {activeEntries.length > 0 ? (
                    <div className="mt-6 overflow-x-auto">
                      <table className="w-full min-w-[320px] border-collapse text-left">
                        <thead>
                          <tr className="border-b border-rule font-space text-xs font-medium text-muted">
                            <th className="pb-3 pr-4 font-medium">Rank</th>
                            <th className="pb-3 pr-4 font-medium">Player</th>
                            <th className="pb-3 pr-4 font-medium">Status</th>
                            <th className="pb-3 text-right font-medium">Credits</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-rule font-space text-[13px]">
                          {activeEntries.map((entry, idx) => {
                            const creditVal =
                              entry.displayCredits ?? entry.lifetimeCredits;
                            return (
                              <tr
                                key={`${boardType}-${entry.customerName}-${idx}`}
                                data-standings-row
                                className="transition-colors hover:bg-paper-4/60"
                              >
                                <td className="py-3 pr-4 font-mono-tabular text-xs font-bold text-accent-bright">
                                  #{String(entry.rank || idx + 1).padStart(2, '0')}
                                </td>
                                <td className="py-3 pr-4 font-semibold text-ink">
                                  {entry.customerName}
                                </td>
                                <td className="py-3 pr-4 font-space text-[13px] text-cyan">
                                  {entry.isChampion
                                    ? 'Floor champion'
                                    : 'Active regular'}
                                </td>
                                <td className="py-3 text-right font-mono-tabular font-semibold text-ink">
                                  {reducedMotion ? (
                                    creditVal.toLocaleString()
                                  ) : (
                                    <CountUp
                                      to={creditVal}
                                      from={0}
                                      separator=","
                                      duration={0.85}
                                      delay={idx * 0.05}
                                      mode="count"
                                      repeatOnScroll
                                    />
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="mt-5 font-space text-[13px] text-muted">
                      No entries recorded for this period yet.
                    </p>
                  )}
                </div>
              </BorderGlow>
            </div>
          )
        )}
      </div>
    </section>
  );
};
