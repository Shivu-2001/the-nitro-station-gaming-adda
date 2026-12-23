import React, { useEffect, useMemo, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Tag, Star } from 'lucide-react';
import { GamingExperience, PricingTier, PublicOffer } from '../../shared/types';
import { ScrollDriftHeading } from '../components/ui/scroll-drift-heading';
import { NitroButton } from '../components/ui/nitro-button';
import BorderGlow from '../components/reactbits/BorderGlow';
import CountUp from '../components/reactbits/CountUp';
import { computePanFromElement, soundSystem } from '../utils/soundEffects';
import { hapticSystem } from '../utils/haptics';
import { formatDateIN } from '../utils/dateFormat';
import { PRICING_CATALOG } from './catalog';
import { LiveAvailabilityStrip } from './LiveAvailabilityStrip';

gsap.registerPlugin(ScrollTrigger);

interface BookExperienceSectionProps {
  experiences?: GamingExperience[];
  pricingTiers?: PricingTier[];
  offers?: PublicOffer[];
  hasLoaded?: boolean;
  reducedMotion: boolean;
  onBookExperience: (experienceId?: string, offerCode?: string) => void;
  onOpenMyBookings: () => void;
}

interface LivePricingCard {
  id: string;
  index: string;
  name: string;
  numericRate: number;
  rateFormatted: string;
  unit: string;
  twoPlayerRate?: number;
  savingsText?: string;
  isPopular?: boolean;
  note: string;
  accent: string;
  glowColor: string;
  colors: string[];
  zone: 'ps5' | 'racing' | 'vr';
}

const TIER_PALETTES: Array<{
  accent: string;
  glowColor: string;
  colors: string[];
  zone: 'ps5' | 'racing' | 'vr';
}> = [
  {
    accent: '#F59E0B',
    glowColor: '38 92 56',
    colors: ['#F59E0B', '#FBBF24', '#F97316'],
    zone: 'ps5',
  },
  {
    accent: '#F97316',
    glowColor: '24 94 55',
    colors: ['#F97316', '#FB923C', '#F59E0B'],
    zone: 'racing',
  },
  {
    accent: '#38BDF8',
    glowColor: '198 92 60',
    colors: ['#38BDF8', '#7DD3FC', '#0EA5E9'],
    zone: 'vr',
  },
];

function resolvePaletteForExp(exp: GamingExperience, idx: number) {
  const hay = `${exp.id} ${exp.slug} ${exp.name}`.toLowerCase();
  if (hay.includes('racing') || hay.includes('sim')) return TIER_PALETTES[1];
  if (hay.includes('vr') || hay.includes('virtual')) return TIER_PALETTES[2];
  if (hay.includes('ps5') || hay.includes('playstation')) return TIER_PALETTES[0];
  return TIER_PALETTES[idx % TIER_PALETTES.length];
}

function formatUnitDisplay(unitLabel?: string, durationMinutes?: number): string {
  if (unitLabel) {
    const clean = unitLabel.trim();
    if (clean.toLowerCase().startsWith('per ')) return clean;
    return `per ${clean}`;
  }
  if (durationMinutes === 30) return 'per player / 30 mins';
  if (durationMinutes && durationMinutes !== 60) return `per player / ${durationMinutes} mins`;
  return 'per player / hour';
}

export const BookExperienceSection: React.FC<BookExperienceSectionProps> = ({
  experiences = [],
  pricingTiers = [],
  offers = [],
  hasLoaded = false,
  reducedMotion,
  onBookExperience,
  onOpenMyBookings,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const cardsGridRef = useRef<HTMLDivElement>(null);

  const liveCards: LivePricingCard[] = useMemo(() => {
    const activeExps = experiences.filter((e) => e.isActive !== false);

    if (!hasLoaded && activeExps.length === 0) {
      return PRICING_CATALOG.map((item, idx) => {
        const pal = TIER_PALETTES[idx % TIER_PALETTES.length];
        const numericRate = parseInt(item.rate.replace(/[^\d]/g, ''), 10) || 120;
        return {
          id: item.id,
          index: item.index,
          name: item.name,
          numericRate,
          rateFormatted: item.rate,
          unit: item.unit,
          note: item.note,
          accent: item.accent,
          glowColor: pal.glowColor,
          colors: pal.colors,
          zone: pal.zone,
        };
      });
    }

    return activeExps.map((exp, idx) => {
      const pal = resolvePaletteForExp(exp, idx);
      const matchingTiers = pricingTiers
        .filter((t) => t.isActive !== false && t.experienceId === exp.id)
        .sort((a, b) => (a.price ?? a.ratePerUnit) - (b.price ?? b.ratePerUnit));

      const primaryTier =
        matchingTiers.find((t) => t.isPopular) || matchingTiers[0];
      const numericRate =
        Number(
          primaryTier?.price ??
            primaryTier?.ratePerUnit ??
            exp.basePrice ??
            exp.pricingReference?.amount ??
            0
        ) || 0;

      const unit = formatUnitDisplay(
        primaryTier?.unitLabel || exp.pricingReference?.unit,
        primaryTier?.durationMinutes || exp.defaultDurationMinutes
      );

      const twoPlayerRate =
        primaryTier?.twoPlayerPrice && primaryTier.twoPlayerPrice > 0
          ? primaryTier.twoPlayerPrice
          : undefined;

      const note =
        primaryTier?.description?.trim() ||
        exp.description?.trim() ||
        exp.tagline?.trim() ||
        'Dedicated high-spec gaming bay with instant desk confirmation.';

      return {
        id: exp.id,
        index: String(idx + 1).padStart(2, '0'),
        name: exp.name,
        numericRate,
        rateFormatted: `₹${numericRate}`,
        unit,
        twoPlayerRate,
        savingsText: primaryTier?.savingsText?.trim() || undefined,
        isPopular: Boolean(primaryTier?.isPopular),
        note,
        accent: pal.accent,
        glowColor: pal.glowColor,
        colors: pal.colors,
        zone: pal.zone,
      };
    });
  }, [experiences, pricingTiers, hasLoaded]);

  const hasPopularCard = useMemo(() => liveCards.some((c) => c.isPopular), [liveCards]);

  const experienceNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const exp of experiences) {
      map.set(exp.id, exp.name);
    }
    return map;
  }, [experiences]);

  const formatOfferScope = (offer: PublicOffer): string => {
    if (!offer.applicableExperienceIds || offer.applicableExperienceIds.length === 0) {
      return 'Applies to all gaming zones';
    }
    const names = offer.applicableExperienceIds
      .map((id) => experienceNameMap.get(id))
      .filter((n): n is string => Boolean(n));
    return names.length > 0 ? `For ${names.join(', ')}` : 'Selected gaming zones';
  };

  const cardsSignature = useMemo(
    () => liveCards.map((c) => `${c.id}:${c.numericRate}`).join('|'),
    [liveCards]
  );

  // Pricing section spatial cue + scrubbed 3D card fan-in (desktop) / replayable rise (mobile)
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const audioTrigger = ScrollTrigger.create({
      trigger: section,
      start: 'top 76%',
      end: 'bottom 20%',
      onEnter: () => soundSystem.playSectionCue('pricing'),
      onEnterBack: () => soundSystem.playSectionCue('pricing'),
    });

    if (reducedMotion || !cardsGridRef.current || liveCards.length === 0) {
      return () => audioTrigger.kill();
    }

    const ctx = gsap.context(() => {
      const cards = cardsGridRef.current?.querySelectorAll<HTMLElement>('[data-fan-card]');
      if (!cards || cards.length === 0) return;

      const mm = gsap.matchMedia();

      mm.add('(min-width: 1024px)', () => {
        const fanOffsets = [
          { x: 34, y: 38, rotateY: 14, scale: 0.93 },
          { x: 0, y: 50, rotateY: 0, scale: 0.9 },
          { x: -34, y: 38, rotateY: -14, scale: 0.93 },
        ];

        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: cardsGridRef.current,
            start: 'top 90%',
            end: 'top 42%',
            scrub: 0.15,
          },
        });

        cards.forEach((card, idx) => {
          const offset = fanOffsets[idx % fanOffsets.length];
          tl.fromTo(
            card,
            {
              x: offset.x,
              y: offset.y,
              rotateY: offset.rotateY,
              scale: offset.scale,
              opacity: 0.25,
              transformPerspective: 1200,
            },
            {
              x: 0,
              y: 0,
              rotateY: 0,
              scale: 1,
              opacity: 1,
              ease: 'power2.out',
              duration: 1,
            },
            0
          );
        });
      });

      mm.add('(max-width: 1023px)', () => {
        gsap.fromTo(
          cards,
          { y: 26, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.68,
            stagger: 0.1,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: cardsGridRef.current,
              start: 'top 88%',
              end: 'bottom 8%',
              toggleActions: 'restart none restart reset',
            },
          }
        );
      });
    }, section);

    const rafId = window.requestAnimationFrame(() => {
      try {
        ScrollTrigger.refresh();
      } catch {
        // Ignore refresh errors
      }
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      audioTrigger.kill();
      ctx.revert();
    };
  }, [reducedMotion, cardsSignature, liveCards.length]);

  const gridColumnsClass =
    liveCards.length === 1
      ? 'grid-cols-1 max-w-xl'
      : liveCards.length === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  return (
    <section
      id="book"
      ref={sectionRef}
      aria-label="Book your experience"
      className="relative overflow-x-clip border-b border-rule bg-paper py-12 text-ink sm:py-16 md:py-24 lg:py-28"
    >
      <div className="nitro-wrap relative z-10">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div className="max-w-[560px]">
            <ScrollDriftHeading
              topLine="Reserve"
              bottomLine="your bay."
              reducedMotion={reducedMotion}
              className="text-[clamp(1.85rem,3.6vw,3rem)] leading-[1.08]"
            />

            <p className="mt-3 max-w-[52ch] font-space text-[13.5px] leading-relaxed text-muted sm:text-sm">
              Hourly rates published upfront with no hidden fees. Pick your zone and time slot below — confirmation syncs straight to the store desk.
            </p>
          </div>

          <button
            type="button"
            onClick={(e) => {
              soundSystem.playNavClick(computePanFromElement(e.currentTarget));
              hapticSystem.navTap(e.currentTarget);
              onOpenMyBookings();
            }}
            className="self-start text-left whitespace-normal font-space text-[13px] font-semibold text-cyan underline decoration-cyan/40 underline-offset-4 transition-colors hover:text-cyan-bright hover:decoration-cyan-bright cursor-pointer sm:whitespace-nowrap lg:self-end"
          >
            Check My Bookings &amp; Rewards
          </button>
        </div>

        {/* Live station availability strip synced directly from desk floor status */}
        <LiveAvailabilityStrip onSelectZone={(expId) => onBookExperience(expId)} />

        {/* Live Active Offers strip synced from Admin Offers (snacks stay inside booking modal) */}
        {offers.length > 0 && (
          <div
            aria-label="Active promotional offers"
            className="mt-8 rounded-2xl border border-rule bg-paper-2 p-5 sm:mt-10 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-3.5">
              <div className="flex items-center gap-2.5">
                <Tag className="h-4 w-4 text-accent" strokeWidth={1.6} aria-hidden="true" />
                <h3 className="font-syne text-sm font-bold tracking-[-0.01em] text-ink sm:text-[15px]">
                  Active offers
                </h3>
              </div>
              <span className="font-mono-tabular text-xs text-muted">
                {offers.length} {offers.length === 1 ? 'offer' : 'offers'} available
              </span>
            </div>

            <div className="mt-4 divide-y divide-rule">
              {offers.map((offer) => {
                const discountLabel =
                  offer.discountType === 'percentage'
                    ? `${offer.discountValue}% off`
                    : `₹${offer.discountValue} off`;
                const validUntilText = offer.validUntil
                  ? `Valid until ${formatDateIN(offer.validUntil)}`
                  : '';

                return (
                  <div
                    key={offer.id}
                    className="flex flex-col justify-between gap-4 py-4 first:pt-1 last:pb-0 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span className="font-mono-tabular text-sm font-bold text-accent-bright">
                          {discountLabel}
                        </span>
                        <span className="font-syne text-sm font-bold text-ink sm:text-[15px]">
                          {offer.title}
                        </span>
                      </div>

                      {offer.description && (
                        <p className="max-w-[60ch] font-space text-[13px] leading-relaxed text-muted">
                          {offer.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 font-mono-tabular text-xs text-ink-2">
                        <span>Code: {offer.code}</span>
                        <span className="font-space font-medium text-cyan">
                          {formatOfferScope(offer)}
                        </span>
                        {offer.minBookingAmount > 0 && (
                          <span className="text-muted">Min ₹{offer.minBookingAmount}</span>
                        )}
                        {offer.maxDiscountAmount && offer.discountType === 'percentage' ? (
                          <span className="text-muted">Up to ₹{offer.maxDiscountAmount}</span>
                        ) : null}
                        {validUntilText && (
                          <span className="text-muted">{validUntilText}</span>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0">
                      <NitroButton
                        variant="amber"
                        size="sm"
                        magnetic
                        specular={false}
                        reducedMotion={reducedMotion}
                        showArrow
                        onClick={(e) => {
                          soundSystem.playHeroCta();
                          hapticSystem.adaptiveTrigger(e.currentTarget, 'amber');
                          onBookExperience(offer.applicableExperienceIds?.[0], offer.code);
                        }}
                        className="w-full sm:w-auto"
                      >
                        Book with {offer.code}
                      </NitroButton>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Dynamic interactive React Bits BorderGlow pricing cards for all active experiences */}
        {liveCards.length > 0 ? (
          <div
            ref={cardsGridRef}
            className={`mt-10 grid gap-6 sm:mt-12 lg:mt-14 lg:gap-8 ${gridColumnsClass}`}
          >
            {liveCards.map((tier, idx) => {
              const isFeatured = Boolean(tier.isPopular);
              const isAnimatedGlow = !reducedMotion && (hasPopularCard ? isFeatured : idx === 0);

              return (
                <div
                  key={tier.id}
                  data-fan-card
                  onMouseEnter={(e) => {
                    soundSystem.playHoverTick(computePanFromElement(e.currentTarget));
                    hapticSystem.trigger('microTick', {
                      skipVisual: true,
                      fromGesture: false,
                    });
                  }}
                  className={`group h-full min-w-0 will-change-transform ${
                    isFeatured ? 'relative z-10 lg:-translate-y-3 lg:scale-[1.03]' : 'relative z-0'
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      soundSystem.playZoneInteract(
                        tier.id,
                        computePanFromElement(e.currentTarget),
                        e.currentTarget
                      );
                      if (tier.zone !== 'racing') {
                        hapticSystem.zonePulse(tier.zone, e.currentTarget);
                      }
                      onBookExperience(tier.id);
                    }}
                    className="block h-full w-full rounded-[20px] text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan focus-visible:outline-offset-3"
                  >
                    <div
                      className={`h-full w-full transition-transform duration-200 will-change-transform group-hover:-translate-y-1.5 group-active:translate-y-0 ${
                        isFeatured ? 'shadow-2xl rounded-[20px]' : ''
                      }`}
                    >
                      <BorderGlow
                        backgroundColor={isFeatured ? '#141B30' : '#0F1526'}
                        borderRadius={20}
                        glowColor={tier.glowColor}
                        glowRadius={isFeatured ? 42 : 30}
                        glowIntensity={isFeatured ? 1 : 0.72}
                        fillOpacity={isFeatured ? 0.52 : 0.32}
                        animated={isAnimatedGlow}
                        colors={tier.colors}
                        className="h-full w-full"
                      >
                        <div className="relative flex h-full min-w-0 flex-col justify-between gap-5 overflow-hidden rounded-[20px] p-5 sm:gap-6 sm:p-6 lg:p-7">
                          {isFeatured && (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[var(--color-accent)] via-[var(--color-accent-bright)] to-[var(--color-ember)]"
                            />
                          )}

                          <div className="flex flex-col gap-4">
                            <div className="flex items-center justify-between gap-3">
                              <span
                                className="font-mono-tabular text-xs font-semibold"
                                style={{ color: tier.accent }}
                              >
                                {tier.index}
                              </span>
                              <div className="flex items-center gap-2.5">
                                {isFeatured ? (
                                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-accent)] px-2.5 py-1 font-space text-xs font-bold leading-none text-[var(--color-accent-ink)] shadow-sm">
                                    <Star className="h-3 w-3 fill-current" strokeWidth={2} aria-hidden="true" />
                                    Popular choice
                                  </span>
                                ) : (
                                  <span
                                    aria-hidden="true"
                                    className="h-[2px] w-9 origin-right rounded-full transition-transform duration-300 group-hover:scale-x-125"
                                    style={{ backgroundColor: tier.accent }}
                                  />
                                )}
                              </div>
                            </div>

                            <h3
                              className={`font-syne tracking-[-0.02em] text-ink ${
                                isFeatured
                                  ? 'text-lg font-extrabold sm:text-[19px]'
                                  : 'text-base font-bold sm:text-[17px]'
                              }`}
                            >
                              {tier.name}
                            </h3>

                            <div className="flex flex-col gap-1.5">
                              <div className="flex items-baseline gap-2">
                                <span
                                  className={`font-syne font-mono-tabular font-extrabold tracking-[-0.03em] ${
                                    isFeatured
                                      ? 'text-2xl text-[var(--color-accent-bright)] sm:text-[32px] leading-none'
                                      : 'text-xl text-ink sm:text-2xl'
                                  }`}
                                >
                                  {reducedMotion ? (
                                    tier.rateFormatted
                                  ) : (
                                    <CountUp
                                      key={`${tier.id}-${tier.numericRate}`}
                                      from={tier.numericRate}
                                      to={tier.numericRate * 2}
                                      direction="down"
                                      prefix="₹"
                                      duration={1.05}
                                      delay={idx * 0.1}
                                      mode="roll"
                                      easing="spring"
                                      repeatOnScroll
                                      replayOnHover
                                    />
                                  )}
                                </span>
                                <span className="font-space text-xs text-muted sm:text-[13px]">
                                  {tier.unit}
                                </span>
                              </div>

                              {tier.twoPlayerRate && (
                                <span className="font-mono-tabular text-xs text-ink-2">
                                  2 players: ₹{tier.twoPlayerRate}
                                </span>
                              )}

                              {tier.savingsText && (
                                <span className="font-space text-xs font-semibold text-accent-bright">
                                  {tier.savingsText}
                                </span>
                              )}
                            </div>

                            <p
                              className={`font-space text-[13px] leading-relaxed sm:text-sm ${
                                isFeatured ? 'text-ink-2' : 'text-muted'
                              }`}
                            >
                              {tier.note}
                            </p>
                          </div>

                          {isFeatured ? (
                            <div className="flex items-center justify-between rounded-xl bg-[var(--color-accent)] px-4 py-3 font-space text-[13px] font-bold text-[var(--color-accent-ink)] transition-colors duration-150 group-hover:bg-[var(--color-accent-bright)]">
                              <span>Book {tier.name.split(' ')[0]} now</span>
                              <svg className="m-arrow" viewBox="0 0 14 14" aria-hidden="true">
                                <line
                                  className="m-arrow__stem"
                                  x1="1"
                                  y1="7"
                                  x2="11"
                                  y2="7"
                                />
                                <polyline
                                  className="m-arrow__head"
                                  points="7,3 11,7 7,11"
                                />
                              </svg>
                            </div>
                          ) : (
                            <div
                              className="flex items-center justify-between border-t border-rule pt-4 font-space text-[13px] font-semibold transition-colors"
                              style={{ color: tier.accent }}
                            >
                              <span>Select {tier.name.split(' ')[0]} slot</span>
                              <svg className="m-arrow" viewBox="0 0 14 14" aria-hidden="true">
                                <line
                                  className="m-arrow__stem"
                                  x1="1"
                                  y1="7"
                                  x2="11"
                                  y2="7"
                                />
                                <polyline
                                  className="m-arrow__head"
                                  points="7,3 11,7 7,11"
                                />
                              </svg>
                            </div>
                          )}
                        </div>
                      </BorderGlow>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mt-10 rounded-2xl border border-rule bg-paper-2 p-6">
            <p className="font-space text-sm text-muted">
              No active booking zones are currently open. Please contact the store desk for upcoming availability.
            </p>
          </div>
        )}

        <div className="mt-12 flex flex-col items-start justify-between gap-5 border-t border-rule pt-8 sm:flex-row sm:items-center">
          <p className="max-w-[54ch] font-space text-[13.5px] leading-relaxed text-muted sm:text-sm">
            Group bookings, extra DualSense controllers, and session add-ons can
            all be customized inside the live booking sheet.
          </p>

          <NitroButton
            variant="amber"
            size="md"
            magnetic
            specular
            reducedMotion={reducedMotion}
            showArrow
            data-haptic="adaptiveTrigger"
            onClick={(e) => {
              soundSystem.playHeroCta();
              hapticSystem.adaptiveTrigger(e.currentTarget, 'amber');
              onBookExperience();
            }}
            className="w-full sm:w-auto"
          >
            Book Your Experience
          </NitroButton>
        </div>
      </div>
    </section>
  );
};
