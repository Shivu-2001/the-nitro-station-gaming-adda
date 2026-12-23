import React, {
  CSSProperties,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  forwardRef,
} from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowUpRight } from 'lucide-react';

export interface MultiplaneChapter {
  id: string;
  experienceId: string;
  number: string;
  name: string;
  headline: string;
  summary: string;
  specs: string[];
  rate: string;
  ctaLabel: string;
  accent: string;
  src: string;
  alt: string;
}

export interface MultiplaneScrollStageHandle {
  scrollToChapter: (index: number, behavior?: ScrollBehavior) => void;
}

interface MultiplaneScrollStageProps {
  chapters: readonly MultiplaneChapter[];
  scrollLength?: number;
  reducedMotion: boolean;
  onBookExperience: (experienceId: string) => void;
}

const SMOOTHING_HALF_LIFE = 0.06;
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

function clampUnit(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(v: number, start: number, end: number): number {
  const t = clampUnit((v - start) / Math.max(0.0001, end - start));
  return t * t * (3 - 2 * t);
}

export const MultiplaneScrollStage = forwardRef<
  MultiplaneScrollStageHandle,
  MultiplaneScrollStageProps
>(function MultiplaneScrollStage(
  { chapters, scrollLength = 2.4, reducedMotion, onBookExperience },
  ref
) {
  const trackRef = useRef<HTMLElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const artRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<ScrollTrigger | null>(null);

  const [activeIndex, setActiveIndex] = useState(0);
  const [stageProgress, setStageProgress] = useState(0);

  const total = chapters.length;

  const stopForIndex = (idx: number): number => {
    if (total <= 1) return 0;
    return clampUnit(idx / (total - 1));
  };

  useImperativeHandle(ref, () => ({
    scrollToChapter(index: number, behavior: ScrollBehavior = 'smooth') {
      const clampedIdx = Math.max(0, Math.min(total - 1, index));
      if (reducedMotion || !triggerRef.current) {
        setActiveIndex(clampedIdx);
        return;
      }
      const tr = triggerRef.current;
      const targetProgress = stopForIndex(clampedIdx);
      const top = tr.start + targetProgress * (tr.end - tr.start);
      window.scrollTo({ top, behavior });
    },
  }));

  useIsoLayoutEffect(() => {
    const root = trackRef.current;
    const pin = viewportRef.current;
    const art = artRef.current;
    if (!root || !pin || !art) return;

    const layers = Array.from(art.children) as HTMLElement[];

    if (reducedMotion || total <= 1) {
      delete root.dataset.pinned;
      layers.forEach((layer, idx) => {
        layer.style.transform = 'none';
        layer.style.opacity = idx === activeIndex ? '1' : '0';
      });
      return;
    }

    root.dataset.pinned = 'true';
    gsap.registerPlugin(ScrollTrigger);

    let shown = -1;
    let goal = 0;
    let glideFrame = 0;
    let lastTime = 0;
    let lastReportedIdx = -1;
    let lastReportedP = -1;

    const posePlanes = (rawProgress: number) => {
      const p = clampUnit(rawProgress);
      const span = 1 / Math.max(1, total - 1);

      for (let i = 0; i < layers.length; i++) {
        const layer = layers[i];
        if (i === 0) {
          const exitT = smoothstep(p, 0, span * 0.92);
          const scale = 1 + exitT * 0.08;
          layer.style.transform = `translate3d(0, ${(-exitT * 2.5).toFixed(3)}%, 0) scale(${scale.toFixed(5)})`;
          layer.style.opacity = '1';
          continue;
        }

        const enterStart = (i - 1) * span + span * 0.1;
        const enterEnd = i * span;
        const entered = smoothstep(p, enterStart, enterEnd);

        const leaveStart = i * span + span * 0.16;
        const leaveEnd = Math.min(1, (i + 1) * span);
        const left = i < total - 1 ? smoothstep(p, leaveStart, leaveEnd) : 0;

        const approaching = 1 - entered;
        const y = approaching * 18 - left * 3.5;
        const scale = 1 + approaching * 0.1 + left * 0.06;
        const opacity = clampUnit(entered / 0.35);

        layer.style.transform = `translate3d(0, ${y.toFixed(3)}%, 0) scale(${scale.toFixed(5)})`;
        layer.style.opacity = opacity.toFixed(4);
      }

      const idx = Math.min(total - 1, Math.max(0, Math.round(p * (total - 1))));
      if (idx !== lastReportedIdx) {
        lastReportedIdx = idx;
        setActiveIndex(idx);
      }
      if (Math.abs(p - lastReportedP) > 0.015) {
        lastReportedP = p;
        setStageProgress(p);
      }
    };

    const glide = (now: number) => {
      const seconds = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      shown += (goal - shown) * (1 - 0.5 ** (seconds / SMOOTHING_HALF_LIFE));
      if (Math.abs(goal - shown) < 0.0003) shown = goal;
      posePlanes(shown);
      glideFrame = shown === goal ? 0 : window.requestAnimationFrame(glide);
    };

    const snap = (progress: number) => {
      window.cancelAnimationFrame(glideFrame);
      glideFrame = 0;
      goal = shown = progress;
      posePlanes(progress);
    };

    const follow = (progress: number) => {
      goal = progress;
      if (shown < 0) {
        snap(progress);
        return;
      }
      if (glideFrame) return;
      lastTime = performance.now();
      glideFrame = window.requestAnimationFrame(glide);
    };

    triggerRef.current = ScrollTrigger.create({
      trigger: root,
      start: 'top top',
      end: () => '+=' + Math.max(1, root.offsetHeight - pin.offsetHeight),
      onRefresh: (self) => snap(self.progress),
      onUpdate: (self) => follow(self.progress),
    });

    snap(triggerRef.current.progress);

    return () => {
      window.cancelAnimationFrame(glideFrame);
      triggerRef.current?.kill();
      triggerRef.current = null;
      delete root.dataset.pinned;
    };
  }, [total, scrollLength, reducedMotion]);

  useEffect(() => {
    if (!reducedMotion || !artRef.current) return;
    const layers = Array.from(artRef.current.children) as HTMLElement[];
    layers.forEach((layer, idx) => {
      layer.style.transform = 'none';
      layer.style.opacity = idx === activeIndex ? '1' : '0';
    });
  }, [activeIndex, reducedMotion]);

  const current = chapters[activeIndex] || chapters[0];

  const handleSelectStop = (idx: number) => {
    if (reducedMotion || !triggerRef.current) {
      setActiveIndex(idx);
      return;
    }
    const tr = triggerRef.current;
    const top = tr.start + stopForIndex(idx) * (tr.end - tr.start);
    window.scrollTo({ top, behavior: 'smooth' });
  };

  return (
    <section
      id="experiences"
      ref={trackRef}
      aria-label="The three gaming experiences"
      className="msh-stage border-t border-border bg-muted text-primary"
      style={{ '--msh-length': scrollLength } as CSSProperties}
    >
      <div ref={viewportRef} className="msh-viewport">
        {/* Stacked Multiplane Photographic Environment */}
        <div ref={artRef} className="msh-art">
          {chapters.map((chapter, idx) => (
            <div key={chapter.id} className="msh-plane">
              <img
                src={chapter.src}
                alt={chapter.alt}
                referrerPolicy="no-referrer"
                draggable={false}
                decoding="async"
                loading={idx < 2 ? 'eager' : 'lazy'}
              />
            </div>
          ))}
        </div>

        {/* Contrast scrim over photography */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/75 via-black/45 to-black/20"
        />

        {/* Butter-framed floating card + depth controls */}
        <div className="relative z-10 flex h-full flex-col justify-between pt-24 pb-10 sm:pb-12">
          <div className="nitro-wrap flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <span className="inline-flex w-fit items-center rounded-md border border-yellow-ring bg-yellow-subtle px-3 py-1 text-xs font-semibold tracking-[0.08em] text-yellow-vivid shadow-sm">
              THREE EXPERIENCES
            </span>

            <div
              role="tablist"
              aria-label="Jump between experience planes"
              className="flex flex-wrap items-center gap-2"
            >
              {chapters.map((ch, idx) => {
                const isSelected = idx === activeIndex;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => handleSelectStop(idx)}
                    className={`nitro-btn inline-flex min-h-[40px] items-center gap-2 rounded-md border px-3.5 py-2 text-xs font-semibold whitespace-nowrap shadow-sm cursor-pointer ${
                      isSelected
                        ? 'border-accent-bg bg-accent-bg text-on-accent'
                        : 'border-border bg-surface/95 text-primary hover:bg-muted'
                    }`}
                  >
                    <span className="font-mono-tabular">{ch.number}</span>
                    <span>{ch.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Chapter Butter Surface Card */}
          <div className="nitro-wrap my-auto">
            <div className="max-w-2xl rounded-xl border border-border bg-surface/96 p-7 text-primary shadow-lg backdrop-blur-sm sm:p-9">
              <p className="font-mono-tabular text-xs font-semibold tracking-[0.12em] text-accent">
                {current.number} / {String(total).padStart(2, '0')} · {current.name}
              </p>

              <h3 className="font-heading mt-3 text-[clamp(1.9rem,4.2vw,3.4rem)] font-bold leading-[1.04] tracking-[-0.02em] text-primary">
                {current.headline}
              </h3>

              <p className="mt-4 text-base leading-relaxed text-secondary">
                {current.summary}
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-2">
                {current.specs.map((spec) => (
                  <span
                    key={spec}
                    className="rounded-md border border-border bg-muted px-3 py-1 text-xs font-medium text-primary"
                  >
                    {spec}
                  </span>
                ))}
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={() => onBookExperience(current.experienceId)}
                  className="nitro-btn inline-flex min-h-[46px] items-center gap-2 rounded-md bg-accent-bg px-6 py-3 text-sm font-semibold text-on-accent shadow-sm hover:opacity-92 cursor-pointer whitespace-nowrap"
                >
                  <span>{current.ctaLabel}</span>
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <span className="font-mono-tabular text-base font-bold text-primary">
                  {current.rate}
                </span>
              </div>
            </div>
          </div>

          {/* Bottom Depth Scrub Indicator */}
          <div className="nitro-wrap flex items-center justify-between gap-6">
            <div className="h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-surface/40">
              <div
                style={{
                  transform: `scaleX(${Math.max(0.08, reducedMotion ? (activeIndex + 1) / total : stageProgress)})`,
                }}
                className="h-full w-full origin-left bg-accent-bg will-change-transform"
              />
            </div>
            <span className="hidden rounded-md bg-surface/92 px-3 py-1 font-mono-tabular text-xs font-medium text-primary shadow-sm sm:inline">
              Scroll or select experience
            </span>
          </div>
        </div>
      </div>
    </section>
  );
});
