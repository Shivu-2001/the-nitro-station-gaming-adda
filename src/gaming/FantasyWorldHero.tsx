import React, { useEffect, useMemo, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { BusinessSettings, GamingExperience, PricingTier, SiteImage } from '../../shared/types';
import ShinyText from '../components/reactbits/ShinyText';
import DecryptedText from '../components/reactbits/DecryptedText';
import { NitroButton } from '../components/ui/nitro-button';
import { HERO_ART, STORE_INFO } from './catalog';
import { soundSystem } from '../utils/soundEffects';
import { hapticSystem } from '../utils/haptics';
import { safeMatchMedia } from '../utils/safeBrowser';

gsap.registerPlugin(ScrollTrigger);

interface FantasyWorldHeroProps {
  settings?: BusinessSettings | null;
  experiences?: GamingExperience[];
  pricingTiers?: PricingTier[];
  siteImages?: SiteImage[];
  hasLoaded?: boolean;
  hasTopBanner?: boolean;
  reducedMotion: boolean;
  onExploreExperiences: () => void;
  onBookSession: () => void;
}

export const FantasyWorldHero: React.FC<FantasyWorldHeroProps> = ({
  settings,
  experiences = [],
  pricingTiers = [],
  siteImages = [],
  hasLoaded = false,
  hasTopBanner = false,
  reducedMotion,
  onExploreExperiences,
  onBookSession,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const bgCameraRef = useRef<HTMLDivElement>(null);
  const tiltLayerRef = useRef<HTMLDivElement>(null);
  const scrollCopyWrapRef = useRef<HTMLDivElement>(null);
  const introKickerRef = useRef<HTMLDivElement>(null);
  const introTitleRef = useRef<HTMLHeadingElement>(null);
  const introTaglineRef = useRef<HTMLParagraphElement>(null);
  const introActionsRef = useRef<HTMLDivElement>(null);
  const introMetaRef = useRef<HTMLDivElement>(null);

  // Preserved hero background & scroll choreography + crisp masked display entrance
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    let ctx: gsap.Context | null = null;
    try {
      ctx = gsap.context(() => {
        ScrollTrigger.create({
          trigger: section,
          start: 'top 35%',
          end: 'bottom 45%',
          onEnter: () => {
            soundSystem.setObservedWorld('hero');
          },
          onEnterBack: () => {
            soundSystem.playSectionCue('hero');
          },
        });

        const entranceNodes = [
          introKickerRef.current,
          introTitleRef.current,
          introTaglineRef.current,
          introActionsRef.current,
          introMetaRef.current,
        ];

        if (reducedMotion) {
          gsap.set(entranceNodes, { opacity: 1, y: 0, clearProps: 'transform' });
          return;
        }

        const introTl = gsap.timeline({ defaults: { ease: 'expo.out' } });

        if (tiltLayerRef.current) {
          introTl.fromTo(
            tiltLayerRef.current,
            { scale: 1.07, opacity: 0.72 },
            { scale: 1, opacity: 1, duration: 1.4 },
            0
          );
        }

        if (introKickerRef.current) {
          introTl.fromTo(
            introKickerRef.current,
            { y: 14, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.7 },
            0.12
          );
        }

        if (introTitleRef.current) {
          introTl.fromTo(
            introTitleRef.current,
            { y: 32, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.95 },
            0.22
          );
        }

        if (introTaglineRef.current) {
          introTl.fromTo(
            introTaglineRef.current,
            { y: 18, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.78 },
            0.44
          );
        }

        if (introActionsRef.current) {
          introTl.fromTo(
            introActionsRef.current,
            { y: 16, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.75 },
            0.58
          );
        }

        if (introMetaRef.current) {
          introTl.fromTo(
            introMetaRef.current,
            { y: 12, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.7 },
            0.72
          );
        }

        const isDesktopSmooth = !(safeMatchMedia('(pointer: coarse)')?.matches ?? false);

        if (bgCameraRef.current) {
          gsap.fromTo(
            bgCameraRef.current,
            { scale: 1, yPercent: 0 },
            {
              scale: 1.12,
              yPercent: 7,
              ease: 'none',
              immediateRender: false,
              scrollTrigger: {
                trigger: section,
                start: 'top top',
                end: 'bottom top',
                scrub: isDesktopSmooth ? 0.12 : 0.45,
              },
            }
          );
        }

        if (scrollCopyWrapRef.current) {
          gsap.fromTo(
            scrollCopyWrapRef.current,
            { y: 0, opacity: 1 },
            {
              y: -58,
              opacity: 0.14,
              ease: 'none',
              immediateRender: false,
              scrollTrigger: {
                trigger: section,
                start: 'top top',
                end: '72% top',
                scrub: isDesktopSmooth ? 0.12 : 0.4,
              },
            }
          );
        }
      }, section);
    } catch {
      // Keep hero content visible even if GSAP fails
    }

    return () => {
      try {
        ctx?.revert();
      } catch {
        // Ignore teardown errors
      }
    };
  }, [reducedMotion]);

  // Viewport-aware, self-sleeping desktop pointer parallax
  useEffect(() => {
    if (reducedMotion) return;
    const isFinePointer =
      safeMatchMedia('(hover: hover) and (pointer: fine)')?.matches ?? false;
    if (!isFinePointer) return;

    const section = sectionRef.current;
    const tiltLayer = tiltLayerRef.current;
    if (!section || !tiltLayer) return;

    let rafId = 0;
    let isVisible = true;
    let lastTime = 0;
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastTime = 0;
    };

    const tick = (now: number) => {
      if (!isVisible || document.hidden) {
        stopLoop();
        return;
      }
      const dt = lastTime ? Math.min(32, now - lastTime) : 16.667;
      lastTime = now;
      const alpha = 1 - Math.pow(1 - 0.08, dt / 16.667);

      currentX += (targetX - currentX) * alpha;
      currentY += (targetY - currentY) * alpha;

      const settled =
        Math.abs(targetX - currentX) < 0.04 && Math.abs(targetY - currentY) < 0.04;
      if (settled) {
        currentX = targetX;
        currentY = targetY;
      }

      tiltLayer.style.transform = `translate3d(${currentX.toFixed(2)}px, ${currentY.toFixed(2)}px, 0) scale(1.03)`;

      if (settled) {
        stopLoop();
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const ensureRunning = () => {
      if (!rafId && isVisible && !document.hidden) {
        lastTime = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isVisible) return;
      const nx = (e.clientX / window.innerWidth - 0.5) * 2;
      const ny = (e.clientY / window.innerHeight - 0.5) * 2;
      targetX = nx * -12;
      targetY = ny * -8;
      ensureRunning();
    };

    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (entries) => {
          isVisible = Boolean(entries[0]?.isIntersecting);
          if (!isVisible) stopLoop();
        },
        { threshold: 0 }
      );
      io.observe(section);
    }

    const onVisibility = () => {
      if (document.hidden) stopLoop();
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      io?.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('visibilitychange', onVisibility);
      stopLoop();
      if (tiltLayer) {
        tiltLayer.style.transform = '';
      }
    };
  }, [reducedMotion]);

  const heroContent = useMemo(() => {
    const rawName = (settings?.businessName || 'The Nitro Station – Gaming Adda').trim();
    const parts = rawName.split(/\s*[–—]\s*/);
    const primaryBrand = (parts[0] || 'The Nitro Station').trim();
    const brandKicker = (parts[1] || 'Gaming Adda').trim();

    const words = primaryBrand.split(/\s+/).filter(Boolean);
    let titleTop = primaryBrand;
    let titleBottom = '';
    if (words.length >= 2) {
      titleTop = words.slice(0, -1).join(' ');
      titleBottom = words[words.length - 1];
    }

    const localityParts = [settings?.address?.locality, settings?.address?.city].filter(Boolean);
    const cityLine =
      localityParts.length > 0 ? localityParts.join(', ') : STORE_INFO.cityLine;

    const defaultLead =
      'PS5 4K lounges, pro racing sim, and 360° VR. Ready when you walk in.';
    const rawTagline = (settings?.tagline || '').trim();
    const isDefaultTagline =
      !rawTagline ||
      rawTagline.toLowerCase() === 'enter the game. own the victory.' ||
      rawTagline.toLowerCase() === 'enter the game, exit the reality.';
    const rawShortDesc = (settings?.shortDescription || '').trim();
    const lowerShortDesc = rawShortDesc.toLowerCase();
    const isVerboseDefaultDesc =
      !rawShortDesc ||
      lowerShortDesc.startsWith('hubli’s premier modern gaming') ||
      lowerShortDesc.startsWith("hubli's premier modern gaming");
    const leadCopy = isDefaultTagline
      ? isVerboseDefaultDesc
        ? defaultLead
        : rawShortDesc
      : rawTagline;

    const activeExps = experiences.filter((e) => e.isActive !== false);
    const experienceBadges = hasLoaded
      ? activeExps.map((e) => e.name)
      : ['PS5 4K HDR 120Hz', 'Direct-Drive Racing Sim', '360° Room-Scale VR'];

    const activeExpIds = new Set(activeExps.map((e) => e.id));
    const candidateRates: number[] = [];
    pricingTiers
      .filter((t) => t.isActive !== false && (!hasLoaded || activeExpIds.size === 0 || activeExpIds.has(t.experienceId)))
      .forEach((t) => {
        const val = Number(t.price ?? t.ratePerUnit);
        if (Number.isFinite(val) && val > 0) candidateRates.push(val);
      });
    activeExps.forEach((e) => {
      const val = Number(e.basePrice ?? e.pricingReference?.amount);
      if (Number.isFinite(val) && val > 0) candidateRates.push(val);
    });
    const minRate = candidateRates.length > 0 ? Math.min(...candidateRates) : 120;
    const currency = settings?.currencySymbol || '₹';
    const openingHours = settings?.openingTimeFormatted || STORE_INFO.openingHours;

    return {
      fullBrand: rawName,
      brandKicker,
      titleTop,
      titleBottom,
      cityLine,
      leadCopy,
      experienceBadges,
      openingHours,
      minRateLabel: `From ${currency}${minRate}`,
    };
  }, [settings, experiences, pricingTiers, hasLoaded]);

  return (
    <section
      id="hero"
      ref={sectionRef}
      aria-label={heroContent.fullBrand}
      className="relative min-h-[100dvh] md:min-h-[clamp(540px,82dvh,740px)] w-full overflow-x-clip bg-paper"
    >
      {/* Full-bleed borderless fantasy gaming universe background (live synced with custom Admin hero uploads) */}
      <div
        ref={bgCameraRef}
        className="pointer-events-none absolute inset-0 will-change-transform"
        aria-hidden="true"
      >
        <div ref={tiltLayerRef} className="h-full w-full will-change-transform">
          {(() => {
            const customDesktop = siteImages.find(
              (img) =>
                img.active &&
                img.isCustomUploaded &&
                img.imageUrl &&
                (img.id === 'img_home_hero' || img.itemId === 'hero-desktop')
            )?.imageUrl;
            const customMobile = siteImages.find(
              (img) =>
                img.active &&
                img.isCustomUploaded &&
                img.imageUrl &&
                (img.id === 'img_home_hero_mobile' || img.itemId === 'hero-mobile')
            )?.imageUrl;

            return (
              <>
                <img
                  src={customDesktop || HERO_ART.desktop}
                  alt="Immersed gamer seated inside a dark architectural gaming sanctuary opening into a luminous fantasy universe of floating islands, glowing monoliths, and sunlit citadel spires"
                  className="nitro-hero-bg-img hidden h-full w-full border-0 bg-transparent object-cover object-center md:block"
                  loading="eager"
                  decoding="async"
                />

                <img
                  src={customMobile || customDesktop || HERO_ART.mobile}
                  alt="Gamer holding a controller inside a dark gaming lounge looking out onto sunlit floating islands and a fantasy citadel"
                  className="nitro-hero-bg-img block h-full w-full border-0 bg-transparent object-cover object-bottom md:hidden"
                  loading="eager"
                  decoding="async"
                />
              </>
            );
          })()}
        </div>
      </div>

      {/* Measured contrast scrims: strong behind text block & bottom strip, clear over seated gamer */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-paper/94 via-paper/70 via-[44%] to-paper/15 md:bg-gradient-to-r md:from-paper/94 md:via-paper/60 md:to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-paper-2 via-paper-2/82 to-transparent"
      />

      {/* Editorial Hero Composition */}
      <div
        className={`nitro-wrap relative z-10 flex min-h-[100dvh] md:min-h-[clamp(540px,82dvh,740px)] flex-col justify-between pb-[clamp(16px,3dvh,32px)] ${
          hasTopBanner
            ? 'pt-[clamp(14px,3dvh,36px)]'
            : 'pt-[calc(var(--nav-h)+clamp(10px,2.2dvh,40px))] md:pt-[calc(var(--nav-h)+clamp(16px,3dvh,36px))]'
        }`}
      >
        <div
          ref={scrollCopyWrapRef}
          className="flex min-w-0 max-w-[680px] flex-col items-start gap-[clamp(10px,1.5dvh,18px)] md:my-auto"
        >
          {/* Quiet unboxed venue kicker with React Bits DecryptedText reveal */}
          <div
            ref={introKickerRef}
            className="flex flex-wrap items-center gap-2 text-xs font-semibold text-ink sm:text-[13px]"
          >
            <span className="nitro-hero-text-shadow text-accent-bright">
              {reducedMotion ? (
                <span>{heroContent.brandKicker}</span>
              ) : (
                <DecryptedText
                  key={heroContent.brandKicker}
                  text={heroContent.brandKicker}
                  animateOn="view"
                  sequential
                  revealDirection="start"
                  speed={42}
                  maxIterations={8}
                  scrambleColor="#38BDF8"
                  className="font-space font-semibold text-accent-bright"
                  encryptedClassName="font-mono-tabular text-cyan/80"
                />
              )}
            </span>
            <span className="text-ink-2" aria-hidden="true">
              /
            </span>
            <span className="nitro-hero-text-shadow font-space text-ink">
              {heroContent.cityLine}
            </span>
          </div>

          {/* Sculpted Outfit display lockup with React Bits metallic ShinyText */}
          <h1
            ref={introTitleRef}
            className="nitro-hero-title-shadow flex min-w-0 max-w-full flex-col items-start break-words font-syne font-extrabold leading-[0.94] tracking-[-0.038em] text-ink"
          >
            <span className="max-w-full text-[clamp(2.95rem,12.5vw,5.75rem)] leading-[0.92]">
              <ShinyText
                text={heroContent.titleTop}
                color="#F59E0B"
                shineColor="#FFFBEB"
                speed={2.4}
                delay={3.5}
                angle={112}
                shineWidth={26}
                softness={0.65}
                glow={0.35}
                trigger="loop"
                followPointer
                disabled={reducedMotion}
              />
            </span>
            {heroContent.titleBottom && (
              <span className="max-w-full text-[clamp(2.65rem,11vw,5rem)] leading-[0.95] text-ink">
                {heroContent.titleBottom}
              </span>
            )}
          </h1>

          <p
            ref={introTaglineRef}
            className="nitro-hero-text-shadow max-w-[38ch] font-space text-[14.5px] font-medium leading-[1.45] text-ink sm:max-w-[44ch] sm:text-[15.5px]"
          >
            {heroContent.leadCopy}
          </p>

          {/* Primary + Secondary React Bits Specular/Magnetic CTA pair */}
          <div
            ref={introActionsRef}
            className="flex w-full flex-col gap-2.5 pt-1 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:gap-3"
          >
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
                onBookSession();
              }}
              className="w-full sm:w-auto"
            >
              Book a Session
            </NitroButton>

            <NitroButton
              variant="ghost"
              size="md"
              magnetic
              specular
              reducedMotion={reducedMotion}
              showArrow
              data-haptic="adaptiveTrigger"
              onClick={(e) => {
                soundSystem.playNavClick();
                hapticSystem.adaptiveTrigger(e.currentTarget, 'cyan');
                onExploreExperiences();
              }}
              className="w-full sm:w-auto"
            >
              Explore Experiences
            </NitroButton>
          </div>
        </div>

        {/* Clean unboxed venue metadata strip (zero pill clutter) */}
        <div
          ref={introMetaRef}
          className="mt-[clamp(12px,2.5dvh,28px)] flex flex-col gap-2 border-t border-rule-strong/65 pt-3 text-xs sm:flex-row sm:items-center sm:justify-between sm:text-[13px]"
        >
          <div className="nitro-hero-text-shadow flex flex-wrap items-center gap-x-2.5 gap-y-1 font-space font-medium text-ink">
            {heroContent.experienceBadges.map((label, idx) => (
              <React.Fragment key={`${label}-${idx}`}>
                {idx > 0 && (
                  <span className="text-ink-2" aria-hidden="true">
                    /
                  </span>
                )}
                <span>{label}</span>
              </React.Fragment>
            ))}
          </div>

          <div className="nitro-hero-text-shadow flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono-tabular text-xs font-medium text-ink-2">
            <span>Open {heroContent.openingHours}</span>
            <span aria-hidden="true">/</span>
            <span className="font-semibold text-accent-bright">{heroContent.minRateLabel}</span>
          </div>
        </div>
      </div>
    </section>
  );
};
