import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { GamingExperience, PricingTier, SiteImage } from '../../shared/types';
import RubberSegment from '../components/reactbits/RubberSegment';
import GlareHover from '../components/reactbits/GlareHover';
import DecryptedText from '../components/reactbits/DecryptedText';
import { NitroButton } from '../components/ui/nitro-button';
import { EXPERIENCE_CHAPTERS } from './catalog';
import { computePanFromElement, soundSystem } from '../utils/soundEffects';
import { hapticSystem } from '../utils/haptics';

type StaticExperienceChapter = (typeof EXPERIENCE_CHAPTERS)[number];

gsap.registerPlugin(ScrollTrigger);

interface ExperiencesJourneyProps {
  experiences?: GamingExperience[];
  pricingTiers?: PricingTier[];
  siteImages?: SiteImage[];
  hasLoaded?: boolean;
  reducedMotion: boolean;
  onScrollToY?: (y: number) => void;
  onBookExperience?: (experienceId: string) => void;
}

interface LiveExperienceChapter {
  id: string;
  number: string;
  category: 'ps5' | 'racing' | 'vr';
  kicker: string;
  shortLabel: string;
  headline: string;
  description: string;
  specs: string[];
  rateLabel: string;
  ctaLabel: string;
  image: string | null;
  isCustomImage?: boolean;
  imageAlt: string;
  accent: string;
  buttonVariant: 'amber' | 'ember' | 'cyan';
  glareColor: string;
  layoutVariant: 'split-left' | 'cinema-wide' | 'split-right';
  surfaceClass: string;
}

function findStaticChapterMatch(exp: GamingExperience): StaticExperienceChapter | undefined {
  const slug = (exp.slug || '').toLowerCase();
  const id = (exp.id || '').toLowerCase();
  const name = (exp.name || '').toLowerCase();
  if (id === 'exp_ps5' || slug.includes('ps5') || name.includes('playstation') || name.includes('ps5')) {
    return EXPERIENCE_CHAPTERS.find((c) => c.category === 'ps5');
  }
  if (id === 'exp_racing_sim' || slug.includes('racing') || name.includes('racing') || name.includes('sim')) {
    return EXPERIENCE_CHAPTERS.find((c) => c.category === 'racing');
  }
  if (id === 'exp_vr' || slug.includes('vr') || name.includes('vr') || name.includes('virtual')) {
    return EXPERIENCE_CHAPTERS.find((c) => c.category === 'vr');
  }
  return undefined;
}

function formatUnitShort(unit?: string, durationMinutes?: number): string {
  if (unit) {
    const lower = unit.toLowerCase();
    if (lower.includes('30')) return '30 mins';
    if (lower.includes('hour') || lower.includes('hr')) return 'hr';
    return unit;
  }
  if (durationMinutes === 30) return '30 mins';
  return 'hr';
}

export const ExperiencesJourney: React.FC<ExperiencesJourneyProps> = ({
  experiences = [],
  pricingTiers = [],
  siteImages = [],
  hasLoaded = false,
  reducedMotion,
  onScrollToY,
  onBookExperience,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const pinnedStageRef = useRef<HTMLDivElement>(null);
  const pinTriggerRef = useRef<ScrollTrigger | null>(null);
  const progressBarRef = useRef<HTMLSpanElement>(null);
  const mobileRootRef = useRef<HTMLDivElement>(null);

  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const frameRefs = useRef<(HTMLDivElement | null)[]>([]);
  const imgRefs = useRef<(HTMLImageElement | null)[]>([]);
  const copyRefs = useRef<(HTMLDivElement | null)[]>([]);

  const activeChapterRef = useRef<number>(0);
  const [activeChapter, setActiveChapter] = useState<number>(0);

  const chapters: LiveExperienceChapter[] = useMemo(() => {
    const activeExps = experiences.filter((e) => e.isActive !== false);

    // Pre-fetch fallback before backend loads (zero flash)
    if (!hasLoaded && activeExps.length === 0) {
      return EXPERIENCE_CHAPTERS.map((chap, idx) => ({
        id: chap.id,
        number: `0${idx + 1}`,
        category: chap.category,
        kicker:
          chap.category === 'ps5'
            ? 'Console lounge'
            : chap.category === 'racing'
              ? 'Motorsport rig'
              : 'Room-scale VR',
        shortLabel:
          chap.category === 'ps5'
            ? 'PS5 Lounge'
            : chap.category === 'racing'
              ? 'Racing Sim'
              : 'VR Arena',
        headline: chap.headline,
        description: chap.description,
        specs: [...chap.specs],
        rateLabel:
          chap.category === 'ps5'
            ? '₹120 / hr'
            : chap.category === 'racing'
              ? '₹199 / hr'
              : '₹150 / 30 mins',
        ctaLabel:
          chap.category === 'ps5'
            ? 'Reserve PS5 Bay'
            : chap.category === 'racing'
              ? 'Reserve Racing Rig'
              : 'Reserve VR Arena',
        image: chap.image,
        imageAlt: `${chap.label} experience setup`,
        accent: chap.accent,
        buttonVariant:
          chap.category === 'ps5' ? 'amber' : chap.category === 'racing' ? 'ember' : 'cyan',
        glareColor:
          chap.category === 'ps5' ? '#FDE68A' : chap.category === 'racing' ? '#FED7AA' : '#BAE6FD',
        layoutVariant:
          chap.category === 'racing'
            ? 'split-right'
            : 'split-left',
        surfaceClass:
          idx % 3 === 0 ? 'bg-paper-2' : idx % 3 === 1 ? 'bg-paper-3' : 'bg-paper',
      }));
    }

    const paletteCycle: Array<{
      accent: string;
      variant: 'amber' | 'ember' | 'cyan';
      glare: string;
      layout: 'split-left' | 'cinema-wide' | 'split-right';
      category: 'ps5' | 'racing' | 'vr';
    }> = [
      { accent: '#F59E0B', variant: 'amber', glare: '#FDE68A', layout: 'split-left', category: 'ps5' },
      { accent: '#F97316', variant: 'ember', glare: '#FED7AA', layout: 'split-right', category: 'racing' },
      { accent: '#38BDF8', variant: 'cyan', glare: '#BAE6FD', layout: 'split-left', category: 'vr' },
    ];

    return activeExps.map((exp, idx) => {
      const staticMatch = findStaticChapterMatch(exp);
      const fallbackTheme = paletteCycle[idx % paletteCycle.length];
      const category = staticMatch?.category || fallbackTheme.category;
      const accent = staticMatch?.accent || fallbackTheme.accent;
      const buttonVariant =
        category === 'ps5' ? 'amber' : category === 'racing' ? 'ember' : 'cyan';
      const glareColor =
        category === 'ps5' ? '#FDE68A' : category === 'racing' ? '#FED7AA' : '#BAE6FD';
      const layoutVariant =
        category === 'racing'
          ? 'split-right'
          : 'split-left';

      const expTiers = pricingTiers
        .filter((t) => t.isActive !== false && t.experienceId === exp.id)
        .sort((a, b) => (a.price ?? a.ratePerUnit) - (b.price ?? b.ratePerUnit));
      const lowestTier = expTiers[0];
      const rateAmount =
        lowestTier?.price ??
        lowestTier?.ratePerUnit ??
        exp.basePrice ??
        exp.pricingReference?.amount ??
        0;
      const rateUnit = formatUnitShort(
        lowestTier?.unitLabel || exp.pricingReference?.unit,
        lowestTier?.durationMinutes || exp.defaultDurationMinutes
      );
      const rateLabel = rateAmount > 0 ? `₹${rateAmount} / ${rateUnit}` : exp.pricingReference?.formatted || '';

      const rawSpecs =
        exp.highlights && exp.highlights.length > 0
          ? exp.highlights
          : exp.features && exp.features.length > 0
            ? exp.features
            : exp.hardware && exp.hardware.length > 0
              ? exp.hardware
              : staticMatch
                ? [...staticMatch.specs]
                : [];

      const specs = rawSpecs.slice(0, 4);
      const shortLabel =
        exp.name.length <= 18
          ? exp.name
          : category === 'ps5' && exp.name.toLowerCase().includes('playstation 5')
            ? 'PS5 Lounge'
            : category === 'racing' && exp.name.toLowerCase().includes('racing')
              ? 'Racing Sim'
              : category === 'vr' && exp.name.toLowerCase().includes('vr')
                ? 'VR Arena'
                : exp.name.split(/\s+/).slice(0, 2).join(' ');

      const kicker =
        exp.tagline?.trim() ||
        (category === 'ps5'
          ? 'Console lounge'
          : category === 'racing'
            ? 'Motorsport rig'
            : 'Room-scale VR');

      const customSiteImg = siteImages.find(
        (img) =>
          img.active &&
          img.isCustomUploaded &&
          img.imageUrl &&
          (img.itemId === exp.id ||
            img.id === `img_exp_${exp.id}` ||
            (exp.id === 'exp_racing_sim' && img.id === 'img_exp_racing'))
      )?.imageUrl;
      const customExpUpload =
        customSiteImg ||
        (exp.image && exp.image.startsWith('/site-images/') ? exp.image : null);

      return {
        id: exp.id,
        number: String(idx + 1).padStart(2, '0'),
        category,
        kicker,
        shortLabel,
        headline: exp.name,
        description: exp.description || staticMatch?.description || '',
        specs,
        rateLabel,
        ctaLabel: `Reserve ${shortLabel}`,
        // Automatically sync custom Admin lossless uploads; preserve curated default artwork otherwise
        image: customExpUpload || (staticMatch ? staticMatch.image : null),
        isCustomImage: Boolean(customExpUpload),
        imageAlt: `${exp.name} setup at the lounge`,
        accent,
        buttonVariant,
        glareColor,
        layoutVariant,
        surfaceClass:
          idx % 3 === 0 ? 'bg-paper-2' : idx % 3 === 1 ? 'bg-paper-3' : 'bg-paper',
      };
    });
  }, [experiences, pricingTiers, siteImages, hasLoaded]);

  const chapterSignature = useMemo(
    () => chapters.map((c) => `${c.id}:${c.isCustomImage ? 1 : 0}`).join('|'),
    [chapters]
  );

  // Clamp activeChapter cleanly if Admin disables an experience while user is viewing
  useEffect(() => {
    if (activeChapter >= chapters.length && chapters.length > 0) {
      activeChapterRef.current = 0;
      setActiveChapter(0);
    }
  }, [activeChapter, chapters.length]);

  const chapterSegmentItems = useMemo(
    () =>
      chapters.map((chap) => ({
        value: chap.id,
        label: (
          <span className="inline-flex items-center gap-1.5">
            <span
              className="font-mono-tabular text-xs font-semibold"
              style={{ color: chap.accent }}
            >
              {chap.number}
            </span>
            <span className="whitespace-nowrap">{chap.shortLabel}</span>
          </span>
        ),
      })),
    [chapters]
  );

  const chapterProgressMarks = useMemo(() => {
    const count = chapters.length;
    if (count <= 1) return [0];
    return chapters.map((_, idx) => {
      if (idx === 0) return 0.04;
      if (idx === count - 1) return 0.94;
      return idx / (count - 1);
    });
  }, [chapters]);

  const jumpToChapter = useCallback(
    (index: number, el?: HTMLElement | null) => {
      const targetChapter = chapters[index];
      if (targetChapter) {
        soundSystem.playZoneInteract(targetChapter.category, computePanFromElement(el), el);
        if (targetChapter.category !== 'racing') {
          hapticSystem.zonePulse(targetChapter.category, el);
        }
      }
      const st = pinTriggerRef.current;
      if (!st) {
        setActiveChapter(index);
        return;
      }
      const targetProgress = chapterProgressMarks[index] ?? 0;
      const targetY = st.start + (st.end - st.start) * targetProgress;
      if (onScrollToY) {
        onScrollToY(targetY);
      } else {
        window.scrollTo({
          top: targetY,
          behavior: 'smooth',
        });
      }
    },
    [chapters, chapterProgressMarks, onScrollToY]
  );

  const useDesktopPin = !reducedMotion && chapters.length >= 2;

  useLayoutEffect(() => {
    const section = sectionRef.current;
    if (!section || reducedMotion || chapters.length === 0) return;

    const mm = gsap.matchMedia();

    // DESKTOP (>= 1024px): Dynamic Pinned Cinema Stage when 2+ active experiences
    if (chapters.length >= 2) {
      mm.add('(min-width: 1024px)', () => {
        const stage = pinnedStageRef.current;
        if (!stage) return;

        const count = chapters.length;
        const slides = slideRefs.current.slice(0, count);
        const frames = frameRefs.current.slice(0, count);
        const imgs = imgRefs.current.slice(0, count);
        const copies = copyRefs.current.slice(0, count);

        if (frames[0]) {
          if (chapters[0]?.isCustomImage) {
            gsap.set(frames[0], { clipPath: 'none' });
            gsap.fromTo(
              frames[0],
              { opacity: 0.92, y: 20, scale: 0.97 },
              {
                opacity: 1,
                y: 0,
                scale: 1,
                ease: 'power2.out',
                scrollTrigger: {
                  trigger: stage,
                  start: 'top 86%',
                  end: 'top 22%',
                  scrub: 0.15,
                },
              }
            );
          } else {
            gsap.fromTo(
              frames[0],
              { clipPath: 'inset(100% 0% 0% 0% round 16px)' },
              {
                clipPath: 'inset(0% 0% 0% 0% round 16px)',
                ease: 'power2.out',
                scrollTrigger: {
                  trigger: stage,
                  start: 'top 86%',
                  end: 'top 14%',
                  scrub: 0.15,
                },
              }
            );
          }
        }

        slides.forEach((slide, idx) => {
          if (!slide) return;
          const isCutout = Boolean(chapters[idx]?.isCustomImage);
          if (idx === 0) {
            gsap.set(slide, { autoAlpha: 1 });
            if (copies[idx]) gsap.set(copies[idx], { y: 0, opacity: 1 });
            if (imgs[idx]) gsap.set(imgs[idx], { scale: isCutout ? 1 : 1.06 });
            if (frames[idx] && isCutout) {
              gsap.set(frames[idx], { clipPath: 'none', opacity: 1, x: 0, y: 0, scale: 1 });
            }
          } else {
            gsap.set(slide, { autoAlpha: 0 });
            if (frames[idx]) {
              if (isCutout) {
                gsap.set(frames[idx], {
                  clipPath: 'none',
                  opacity: 0,
                  x: idx % 2 === 1 ? -28 : 28,
                  y: 12,
                  scale: 0.96,
                });
              } else {
                gsap.set(frames[idx], {
                  clipPath:
                    idx % 2 === 1
                      ? 'inset(0% 100% 0% 0% round 16px)'
                      : 'inset(100% 0% 0% 0% round 16px)',
                });
              }
            }
            if (imgs[idx]) gsap.set(imgs[idx], { scale: isCutout ? 1 : 1.1 });
            if (copies[idx]) gsap.set(copies[idx], { y: 24, opacity: 0 });
          }
        });

        const setProgressScaleX = progressBarRef.current
          ? gsap.quickSetter(progressBarRef.current, 'scaleX')
          : null;
        if (progressBarRef.current) {
          gsap.set(progressBarRef.current, { scaleX: 0.04, transformOrigin: 'left center' });
        }

        const tl = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: {
            trigger: stage,
            start: 'top top',
            end: `+=${Math.max(140, (count - 1) * 120)}%`,
            pin: true,
            pinSpacing: true,
            anticipatePin: 1,
            scrub: 0.15,
            invalidateOnRefresh: true,
            onEnter: () => {
              soundSystem.playSectionCue(chapters[0]?.category || 'ps5');
            },
            onEnterBack: () => {
              soundSystem.playSectionCue(chapters[count - 1]?.category || 'vr');
            },
            onUpdate: (self) => {
              const p = self.progress;
              const nextIdx = Math.min(count - 1, Math.floor(p * count));
              if (activeChapterRef.current !== nextIdx) {
                activeChapterRef.current = nextIdx;
                setActiveChapter(nextIdx);
                const zone = chapters[nextIdx]?.category || 'ps5';
                soundSystem.playSectionCue(zone);
                if (zone !== 'racing') {
                  hapticSystem.stopTurboHaptic();
                  hapticSystem.chapterSnap();
                }
              }
              if (setProgressScaleX) {
                setProgressScaleX(Math.max(0.04, p));
              }
            },
          },
        });

        pinTriggerRef.current = tl.scrollTrigger || null;

        const slice = 1 / count;
        for (let i = 0; i < count; i++) {
          const startAt = i * slice;
          const fadeOutAt = startAt + slice * 0.62;
          const exitDoneAt = startAt + slice * 0.96;
          const isCutout = Boolean(chapters[i]?.isCustomImage);

          if (i > 0) {
            tl.set(slides[i], { autoAlpha: 1 }, Math.max(0, startAt - slice * 0.08));
            if (frames[i]) {
              if (isCutout) {
                tl.to(
                  frames[i],
                  {
                    opacity: 1,
                    x: 0,
                    y: 0,
                    scale: 1,
                    duration: slice * 0.34,
                    ease: 'power3.out',
                  },
                  startAt
                );
              } else {
                tl.to(
                  frames[i],
                  {
                    clipPath: 'inset(0% 0% 0% 0% round 16px)',
                    duration: slice * 0.36,
                    ease: 'power3.out',
                  },
                  startAt
                );
              }
            }
            if (copies[i]) {
              tl.to(
                copies[i],
                { y: 0, opacity: 1, duration: slice * 0.32, ease: 'power2.out' },
                startAt + slice * 0.06
              );
            }
          }

          if (imgs[i] && !isCutout) {
            tl.to(imgs[i], { scale: 1.0, duration: slice * 0.55 }, startAt);
          }

          if (i < count - 1) {
            if (copies[i]) {
              tl.to(
                copies[i],
                { y: -24, opacity: 0, duration: slice * 0.28, ease: 'power2.in' },
                fadeOutAt
              );
            }
            if (frames[i]) {
              if (isCutout) {
                tl.to(
                  frames[i],
                  {
                    opacity: 0,
                    x: i % 2 === 0 ? 24 : -24,
                    y: -14,
                    scale: 0.96,
                    duration: slice * 0.3,
                    ease: 'power2.inOut',
                  },
                  fadeOutAt
                );
              } else {
                tl.to(
                  frames[i],
                  {
                    clipPath:
                      i % 2 === 0
                        ? 'inset(0% 0% 100% 0% round 16px)'
                        : 'inset(0% 0% 0% 100% round 16px)',
                    duration: slice * 0.32,
                    ease: 'power2.inOut',
                  },
                  fadeOutAt
                );
              }
            }
            tl.set(slides[i], { autoAlpha: 0 }, exitDoneAt);
          } else {
            tl.to({}, { duration: slice * 0.35 }, startAt + slice * 0.65);
          }
        }

        return () => {
          pinTriggerRef.current = null;
        };
      });
    }

    // MOBILE / TABLET (< 1024px) & SINGLE-ITEM DESKTOP: Unpinned chapter reveals
    mm.add(chapters.length === 1 ? '(min-width: 0px)' : '(max-width: 1023px)', () => {
      const root = mobileRootRef.current;
      if (!root) return;

      const frames = root.querySelectorAll<HTMLElement>('[data-mob-exp-frame]');
      frames.forEach((frame, idx) => {
        const cat = chapters[idx]?.category || 'ps5';
        const isCutoutMob = Boolean(chapters[idx]?.isCustomImage);
        if (isCutoutMob) {
          gsap.set(frame, { clipPath: 'none' });
          gsap.fromTo(
            frame,
            { opacity: 0, y: 20, scale: 0.97 },
            {
              opacity: 1,
              y: 0,
              scale: 1,
              duration: 0.65,
              ease: 'power3.out',
              scrollTrigger: {
                trigger: frame,
                start: 'top 90%',
                end: 'bottom 8%',
                toggleActions: 'play none none none',
                onEnter: () => {
                  soundSystem.playSectionCue(cat);
                  if (cat !== 'racing') hapticSystem.chapterSnap();
                },
                onEnterBack: () => {
                  soundSystem.playSectionCue(cat);
                  if (cat !== 'racing') hapticSystem.chapterSnap();
                },
              },
            }
          );
          return;
        }
        gsap.fromTo(
          frame,
          { clipPath: 'inset(100% 0% 0% 0% round 16px)' },
          {
            clipPath: 'inset(0% 0% 0% 0% round 16px)',
            duration: 0.85,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: frame,
              start: 'top 88%',
              end: 'bottom 8%',
              toggleActions: 'restart none restart reset',
              onEnter: () => {
                soundSystem.playSectionCue(cat);
                if (cat !== 'racing') hapticSystem.chapterSnap();
              },
              onEnterBack: () => {
                soundSystem.playSectionCue(cat);
                if (cat !== 'racing') hapticSystem.chapterSnap();
              },
            },
          }
        );
      });
    });

    const refreshId = window.requestAnimationFrame(() => {
      try {
        ScrollTrigger.refresh();
      } catch {
        // Ignore refresh errors
      }
    });

    return () => {
      window.cancelAnimationFrame(refreshId);
      try {
        mm.revert();
      } catch {
        // Ignore teardown errors
      }
    };
  }, [reducedMotion, chapterSignature, chapters.length]);

  if (hasLoaded && chapters.length === 0) {
    return (
      <section
        id="experiences"
        ref={sectionRef}
        aria-label="Gaming Experiences"
        className="relative border-b border-rule bg-paper-2 py-16 text-ink sm:py-20"
      >
        <div className="nitro-wrap">
          <p className="font-space text-xs font-medium text-muted">Experiences</p>
          <h2 className="mt-2 font-syne text-2xl font-bold tracking-[-0.02em] text-ink sm:text-3xl">
            Gaming zones are temporarily paused.
          </h2>
          <p className="mt-2 max-w-[52ch] font-space text-sm leading-relaxed text-muted">
            All arena stations are currently paused for maintenance or schedule updates. Check back shortly or contact the store desk.
          </p>
        </div>
      </section>
    );
  }

  const activeChapterObj = chapters[activeChapter] || chapters[0];
  const totalPadded = String(chapters.length).padStart(2, '0');

  const renderArtworkBox = (chap: LiveExperienceChapter, imgRefCb?: (el: HTMLImageElement | null) => void) => {
    if (chap.image) {
      // Custom uploaded PNGs/WebPs render borderless with silhouette-following ambient rim glow
      if (chap.isCustomImage) {
        const glowClass =
          chap.category === 'racing'
            ? 'nitro-exp-glow-racing'
            : chap.category === 'vr'
              ? 'nitro-exp-glow-vr'
              : 'nitro-exp-glow-ps5';
        const imgEl = (
          <img
            ref={imgRefCb}
            src={chap.image}
            alt={chap.imageAlt}
            referrerPolicy="no-referrer"
            className={`nitro-exp-glow ${glowClass} block h-full w-full select-none border-0 bg-transparent object-contain object-center`}
            loading="eager"
            decoding="sync"
            fetchPriority="high"
          />
        );
        if (chap.category === 'racing') {
          return (
            <span className="nitro-racing-cutout-scale absolute inset-0">
              {imgEl}
            </span>
          );
        }
        if (chap.category === 'ps5') {
          return (
            <span className="nitro-ps5-cutout-scale absolute inset-0">
              {imgEl}
            </span>
          );
        }
        if (chap.category === 'vr') {
          return (
            <span className="nitro-vr-cutout-scale absolute inset-0">
              {imgEl}
            </span>
          );
        }
        return imgEl;
      }

      return (
        <GlareHover
          width="100%"
          height="100%"
          background="transparent"
          borderRadius="0px"
          borderColor="transparent"
          glareColor={chap.glareColor}
          glareOpacity={0.22}
          glareSize={30}
          transitionDuration={700}
          className="!border-0"
        >
          <img
            ref={imgRefCb}
            src={chap.image}
            alt={chap.imageAlt}
            className="h-full w-full border-0 bg-transparent object-cover object-center will-change-transform"
            loading="eager"
            decoding="async"
          />
        </GlareHover>
      );
    }

    // Architectural fallback panel for brand-new custom Admin experiences (keeps images untouched)
    return (
      <div className="flex h-full w-full flex-col justify-between bg-paper-3 p-8">
        <div className="flex items-center justify-between border-b border-rule pb-4">
          <span
            className="font-mono-tabular text-xs font-semibold"
            style={{ color: chap.accent }}
          >
            Zone {chap.number}
          </span>
          {chap.rateLabel && (
            <span className="font-mono-tabular text-xs font-semibold text-ink">
              {chap.rateLabel}
            </span>
          )}
        </div>
        <div className="my-auto py-6">
          <p className="font-syne text-2xl font-bold tracking-[-0.02em] text-ink sm:text-3xl">
            {chap.headline}
          </p>
          <p className="mt-2 max-w-[44ch] font-space text-sm text-muted">
            {chap.kicker}
          </p>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-rule pt-4 font-space text-xs text-ink-2">
          {chap.specs.slice(0, 3).map((spec) => (
            <span key={spec}>{spec}</span>
          ))}
        </div>
      </div>
    );
  };

  return (
    <section
      id="experiences"
      ref={sectionRef}
      aria-label="Gaming Experiences"
      className="relative bg-paper-2 text-ink"
    >
      {/* =====================================================================
          DESKTOP PINNED CINEMA STAGE (>= 1024px, motion enabled, 2+ active zones)
          ===================================================================== */}
      {useDesktopPin && (
        <div className="hidden lg:block">
          <div
            ref={pinnedStageRef}
            className="relative flex h-[100dvh] min-h-0 w-full flex-col justify-between overflow-hidden border-b border-rule bg-paper-2"
          >
            {/* Top Pinned Chapter Control Bar with React Bits RubberSegment */}
            <div className="nitro-wrap relative z-20 flex min-w-0 shrink-0 items-center justify-between gap-4 border-b border-rule pb-[clamp(8px,1.5dvh,16px)] pt-[calc(var(--nav-h)+clamp(8px,1.8dvh,18px))] xl:gap-6">
              <div className="flex shrink-0 items-center gap-3">
                <span className="font-space text-xs font-medium text-muted">
                  Experiences
                </span>
                <span className="h-[1px] w-6 bg-rule-strong" aria-hidden="true" />
                <span
                  className="font-mono-tabular text-xs font-semibold transition-colors duration-300"
                  style={{ color: activeChapterObj.accent }}
                >
                  {String(activeChapter + 1).padStart(2, '0')} / {totalPadded}
                </span>
              </div>

              <div className="no-scrollbar -my-2 min-w-0 max-w-full overflow-x-auto py-2">
                <RubberSegment
                  key={chapterSignature}
                  items={chapterSegmentItems}
                  value={activeChapterObj.id}
                  onChange={(_, idx) => jumpToChapter(idx)}
                  trackColor="#0D1322"
                  thumbColor="#1B253C"
                  textColor="#94A3B8"
                  activeTextColor="#F8FAFC"
                  size="sm"
                  equalSlots={false}
                  radius={999}
                  inset={3}
                  aria-label="Jump to experience chapter"
                  className="border border-rule"
                />
              </div>
            </div>

            {/* Central Stacked Cinema Viewport */}
            <div className="nitro-wrap relative z-10 min-h-0 flex-1 py-[clamp(8px,1.5dvh,16px)]">
              <div className="relative h-full min-h-0 w-full">
                {chapters.map((chap, idx) => {
                  const isActive = activeChapter === idx;
                  const isWide = chap.layoutVariant === 'cinema-wide';
                  const isRight = chap.layoutVariant === 'split-right';

                  if (isWide) {
                    return (
                      <div
                        key={chap.id}
                        ref={(el) => {
                          slideRefs.current[idx] = el;
                        }}
                        aria-hidden={!isActive}
                        className={`absolute inset-0 flex min-h-0 flex-col justify-center gap-[clamp(10px,2.2dvh,24px)] ${
                          isActive ? 'pointer-events-auto' : 'pointer-events-none'
                        }`}
                      >
                        <div
                          ref={(el) => {
                            frameRefs.current[idx] = el;
                          }}
                          onClick={(e) => {
                            soundSystem.playZoneInteract(
                              chap.category,
                              computePanFromElement(e.currentTarget),
                              e.currentTarget
                            );
                          }}
                          className="relative aspect-[21/9] max-h-[clamp(130px,36dvh,400px)] min-h-0 w-full cursor-pointer overflow-hidden border-0 bg-transparent will-change-[clip-path]"
                        >
                          {renderArtworkBox(chap, (el) => {
                            imgRefs.current[idx] = el;
                          })}
                        </div>

                        <div
                          ref={(el) => {
                            copyRefs.current[idx] = el;
                          }}
                          className="grid min-h-0 grid-cols-12 items-start gap-6 will-change-transform xl:gap-10"
                        >
                          <div className="col-span-5 flex min-w-0 flex-col gap-[clamp(6px,1.4dvh,14px)]">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <span
                                className="font-space text-xs font-semibold xl:text-[13px]"
                                style={{ color: chap.accent }}
                              >
                                {chap.kicker}
                              </span>
                              <span
                                className="h-[1px] w-8 xl:w-10"
                                style={{ backgroundColor: `${chap.accent}B3` }}
                                aria-hidden="true"
                              />
                              {chap.rateLabel && (
                                <span className="font-mono-tabular text-xs font-semibold text-ink-2">
                                  {chap.rateLabel}
                                </span>
                              )}
                            </div>

                            <h2 className="font-syne text-[clamp(1.45rem,3vw,2.75rem)] font-bold leading-[1.06] tracking-[-0.025em] text-ink">
                              {chap.headline}
                            </h2>

                            {onBookExperience && (
                              <div className="pt-1">
                                <NitroButton
                                  variant={chap.buttonVariant}
                                  size="md"
                                  magnetic
                                  specular={false}
                                  reducedMotion={reducedMotion}
                                  showArrow
                                  data-haptic="adaptiveTrigger"
                                  onClick={(e) => {
                                    soundSystem.playZoneInteract(
                                      chap.category,
                                      computePanFromElement(e.currentTarget),
                                      e.currentTarget
                                    );
                                    onBookExperience(chap.id);
                                  }}
                                >
                                  {chap.ctaLabel}
                                </NitroButton>
                              </div>
                            )}
                          </div>

                          <div className="col-span-7 flex min-w-0 flex-col gap-[clamp(8px,1.6dvh,16px)]">
                            <p className="max-w-[56ch] font-space text-[clamp(12.5px,1.2vw,14px)] leading-[1.5] text-muted">
                              {chap.description}
                            </p>

                            {chap.specs.length > 0 && (
                              <div className="grid grid-cols-3 gap-4 border-t border-rule pt-[clamp(8px,1.5dvh,16px)]">
                                {chap.specs.slice(0, 3).map((spec, sIdx) => (
                                  <div key={`${spec}-${sIdx}`} className="flex min-w-0 flex-col gap-0.5">
                                    <span
                                      className="font-mono-tabular text-xs font-semibold"
                                      style={{ color: chap.accent }}
                                    >
                                      0{sIdx + 1}
                                    </span>
                                    <span className="font-space text-[12.5px] font-medium leading-snug text-ink-2 xl:text-sm">
                                      {spec}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  }

                  const copyCol = (
                    <div
                      ref={(el) => {
                        copyRefs.current[idx] = el;
                      }}
                      className="col-span-5 flex min-w-0 flex-col gap-[clamp(6px,1.25dvh,13px)] will-change-transform"
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        {idx === 0 ? (
                          <DecryptedText
                            key={chap.kicker}
                            text={chap.kicker}
                            animateOn="view"
                            sequential
                            speed={38}
                            maxIterations={7}
                            scrambleColor={chap.accent}
                            className="font-space text-xs font-semibold xl:text-[13px]"
                            encryptedClassName="font-mono-tabular text-xs opacity-60"
                          />
                        ) : (
                          <span
                            className="font-space text-xs font-semibold xl:text-[13px]"
                            style={{ color: chap.accent }}
                          >
                            {chap.kicker}
                          </span>
                        )}
                        <span
                          className="h-[1px] w-8"
                          style={{ backgroundColor: `${chap.accent}8C` }}
                          aria-hidden="true"
                        />
                        {chap.rateLabel && (
                          <span className="font-mono-tabular text-xs font-semibold text-ink-2">
                            {chap.rateLabel}
                          </span>
                        )}
                      </div>

                      <h2 className="font-syne text-[clamp(1.5rem,3vw,2.75rem)] font-bold leading-[1.06] tracking-[-0.025em] text-ink">
                        {chap.headline}
                      </h2>

                      <p className="max-w-[44ch] font-space text-[clamp(12.5px,1.2vw,14px)] leading-[1.48] text-muted">
                        {chap.description}
                      </p>

                      {chap.specs.length > 0 && (
                        <ul className="mt-0 flex flex-col divide-y divide-rule border-y border-rule">
                          {chap.specs.map((spec, sIdx) => (
                            <li
                              key={`${spec}-${sIdx}`}
                              className="flex items-center justify-between gap-3 py-[clamp(4px,0.75dvh,7px)] font-space text-[12.5px] font-medium text-ink-2 xl:text-sm"
                            >
                              <span className="min-w-0 truncate">{spec}</span>
                              <span
                                className="shrink-0 font-mono-tabular text-xs font-semibold"
                                style={{ color: chap.accent }}
                              >
                                0{sIdx + 1}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {onBookExperience && (
                        <div className="pt-1">
                          <NitroButton
                            variant={chap.buttonVariant}
                            size="md"
                            magnetic
                            specular={false}
                            reducedMotion={reducedMotion}
                            showArrow
                            data-haptic="adaptiveTrigger"
                            onClick={(e) => {
                              soundSystem.playZoneInteract(
                                chap.category,
                                computePanFromElement(e.currentTarget)
                              );
                              if (chap.category !== 'racing') {
                                hapticSystem.zonePulse(chap.category, e.currentTarget);
                              }
                              onBookExperience(chap.id);
                            }}
                          >
                            {chap.ctaLabel}
                          </NitroButton>
                        </div>
                      )}
                    </div>
                  );

                  const mediaCol = (
                    <div className="col-span-7 flex h-full min-h-0 min-w-0 items-center justify-center px-3 xl:px-5">
                      <div
                        ref={(el) => {
                          frameRefs.current[idx] = el;
                        }}
                        onClick={(e) => {
                          soundSystem.playZoneInteract(
                            chap.category,
                            computePanFromElement(e.currentTarget)
                          );
                          if (chap.category !== 'racing') {
                            hapticSystem.zonePulse(chap.category, e.currentTarget);
                          }
                        }}
                        className={`group relative cursor-pointer border-0 bg-transparent ${
                          chap.isCustomImage
                            ? 'aspect-[3/2] w-full max-w-[740px] max-h-[clamp(260px,62dvh,620px)] overflow-visible will-change-transform'
                            : 'aspect-[3/2] w-full max-h-[clamp(230px,62dvh,644px)] overflow-hidden will-change-[clip-path]'
                        }`}
                      >
                        {renderArtworkBox(chap, (el) => {
                          imgRefs.current[idx] = el;
                        })}
                      </div>
                    </div>
                  );

                  return (
                    <div
                      key={chap.id}
                      ref={(el) => {
                        slideRefs.current[idx] = el;
                      }}
                      aria-hidden={!isActive}
                      className={`absolute inset-0 grid grid-cols-12 items-center gap-6 xl:gap-8 ${
                        isActive ? 'pointer-events-auto' : 'pointer-events-none'
                      }`}
                    >
                      {isRight ? (
                        <>
                          {mediaCol}
                          {copyCol}
                        </>
                      ) : (
                        <>
                          {copyCol}
                          {mediaCol}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Bottom Scrubber Track */}
            <div className="nitro-wrap relative z-20 flex shrink-0 items-center justify-between gap-4 pb-[clamp(10px,2dvh,22px)] pt-1">
              <span className="font-space text-[11px] text-muted xl:text-xs">
                Scroll to move through active zones, or use the selector above.
              </span>
              <div className="h-[2px] w-40 shrink-0 overflow-hidden rounded-full bg-rule xl:w-52">
                <span
                  ref={progressBarRef}
                  className="block h-full w-full will-change-transform transition-colors duration-300"
                  style={{ backgroundColor: activeChapterObj.accent }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MOBILE / TABLET, SINGLE-EXPERIENCE, & REDUCED-MOTION VERTICAL STACK
          ===================================================================== */}
      <div
        ref={mobileRootRef}
        className={useDesktopPin ? 'block lg:hidden' : 'block'}
      >
        {chapters.map((chap) => {
          const isRight = chap.layoutVariant === 'split-right';
          return (
            <div
              key={chap.id}
              className={`overflow-x-clip border-b border-rule ${
                chap.category === 'racing' && chap.isCustomImage
                  ? 'pt-9 pb-3 sm:pt-12 sm:pb-5 md:pt-14 md:pb-6'
                  : 'py-9 sm:py-12 md:py-14'
              } ${chap.surfaceClass}`}
            >
              <div className="nitro-wrap grid grid-cols-1 items-center gap-4 sm:gap-6 lg:grid-cols-12 lg:gap-8">
                <div
                  className={`flex min-w-0 flex-col gap-2.5 sm:gap-3 lg:col-span-5 ${
                    isRight ? 'lg:order-2' : 'lg:order-1'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className="font-mono-tabular text-xs font-semibold"
                      style={{ color: chap.accent }}
                    >
                      {chap.number}
                    </span>
                    <span
                      className="h-[1px] w-7"
                      style={{ backgroundColor: `${chap.accent}8C` }}
                      aria-hidden="true"
                    />
                    <span className="font-space text-xs font-medium text-ink-2">
                      {chap.kicker}
                    </span>
                    {chap.rateLabel && (
                      <span className="font-mono-tabular text-xs font-semibold text-ink">
                        {chap.rateLabel}
                      </span>
                    )}
                  </div>

                  <h2 className="font-syne text-[clamp(1.85rem,5vw,2.75rem)] font-bold leading-[1.06] tracking-[-0.025em] text-ink">
                    {chap.headline}
                  </h2>

                  <p className="max-w-[52ch] font-space text-[13.5px] leading-[1.52] text-muted sm:text-sm">
                    {chap.description}
                  </p>

                  {chap.specs.length > 0 && (
                    <ul className="mt-0 flex flex-col divide-y divide-rule border-y border-rule">
                      {chap.specs.map((spec, sIdx) => (
                        <li
                          key={`${spec}-${sIdx}`}
                          className="flex items-center justify-between gap-3 py-2 font-space text-[13px] font-medium text-ink-2 sm:text-sm"
                        >
                          <span>{spec}</span>
                          <span
                            className="font-mono-tabular text-xs font-semibold"
                            style={{ color: chap.accent }}
                          >
                            0{sIdx + 1}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {onBookExperience && (
                    <div className="pt-1">
                      <NitroButton
                        variant={chap.buttonVariant}
                        size="md"
                        specular={false}
                        showArrow
                        onClick={(e) => {
                          soundSystem.playZoneInteract(
                            chap.category,
                            computePanFromElement(e.currentTarget),
                            e.currentTarget
                          );
                          if (chap.category !== 'racing') {
                            hapticSystem.zonePulse(chap.category, e.currentTarget);
                          }
                          onBookExperience(chap.id);
                        }}
                        className="w-full sm:w-auto"
                      >
                        {chap.ctaLabel}
                      </NitroButton>
                    </div>
                  )}
                </div>

                <div
                  className={`min-w-0 lg:col-span-7 ${
                    isRight ? 'lg:order-1' : 'lg:order-2'
                  }`}
                >
                  <div
                    data-mob-exp-frame
                    onClick={(e) => {
                      soundSystem.playZoneInteract(
                        chap.category,
                        computePanFromElement(e.currentTarget),
                        e.currentTarget
                      );
                      if (chap.category !== 'racing') {
                        hapticSystem.zonePulse(chap.category, e.currentTarget);
                      }
                    }}
                    className={`group relative cursor-pointer border-0 bg-transparent ${
                      chap.isCustomImage
                        ? chap.category === 'racing'
                          ? 'relative mx-auto aspect-[3/2] w-full overflow-visible mt-1 mb-0'
                          : 'relative mx-auto aspect-[3/2] w-full overflow-visible my-2'
                        : 'aspect-[3/2] w-full overflow-hidden'
                    }`}
                  >
                    {renderArtworkBox(chap)}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
