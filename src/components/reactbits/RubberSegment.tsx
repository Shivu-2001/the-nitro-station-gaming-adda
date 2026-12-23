'use client';

import React, { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';

export type RubberSegmentSize = 'sm' | 'md' | 'lg';
export type RubberSegmentItem = string | { value: string; label: ReactNode; icon?: ReactNode };

export interface RubberSegmentProps {
  items: RubberSegmentItem[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string, index: number) => void;
  trackColor?: string;
  thumbColor?: string;
  textColor?: string;
  activeTextColor?: string;
  size?: RubberSegmentSize;
  radius?: number;
  inset?: number;
  equalSlots?: boolean;
  /** Compact padding & type on narrow phones so multi-tab bars never clip */
  responsiveFit?: boolean;
  stretch?: number;
  squash?: number;
  speed?: number;
  glide?: number;
  draggable?: boolean;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
}

type Slot = { l: number; r: number };
type Sample = [number, number];
type Drag = {
  id: number;
  x0: number;
  slot: number;
  onThumb: boolean;
  live: boolean;
  offset: number;
  w: number;
  hist: Sample[];
};

// Smooth viscous liquid mercury easing curves — zero bouncy jelly oscillation
const EASE_MERCURY_LEAD: [number, number, number, number] = [0.22, 1, 0.36, 1];
const EASE_MERCURY_TAIL: [number, number, number, number] = [0.34, 0.96, 0.42, 1];
const EASE_MERCURY_DRAG: [number, number, number, number] = [0.25, 1, 0.5, 1];

const FLICK = 105;
const DEADZONE = 4;
const SLOP = 10;
const RUBBER = 0.42;

const SIZES: Record<RubberSegmentSize, { height: number; font: number; pad: number; min: number }> = {
  sm: { height: 36, font: 12, pad: 12, min: 36 },
  md: { height: 42, font: 13, pad: 15, min: 36 },
  lg: { height: 44, font: 13.5, pad: 17, min: 42 },
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const rubber = (over: number, dim: number) => (over * dim * RUBBER) / (dim + RUBBER * Math.abs(over));
const project = (v: number, glide: number) => {
  const d = 1 - 0.1 * Math.pow(0.05, glide / 100);
  return ((v / 1000) * d) / (1 - d);
};
const velocityOf = (hist: Sample[], now: number) => {
  const recent = hist.filter(([t]) => now - t <= 100);
  if (recent.length < 2) return 0;
  const [t0, x0] = recent[0];
  const [t1, x1] = recent[recent.length - 1];
  return t1 - t0 >= 8 ? ((x1 - x0) / (t1 - t0)) * 1000 : 0;
};
const nearestSlot = (slots: Slot[], x: number) => {
  let best = 0;
  for (let i = 1; i < slots.length; i++) {
    if (Math.abs((slots[i].l + slots[i].r) / 2 - x) < Math.abs((slots[best].l + slots[best].r) / 2 - x)) {
      best = i;
    }
  }
  return best;
};

const RubberSegment: React.FC<RubberSegmentProps> = ({
  items,
  value,
  defaultValue,
  onChange,
  trackColor = '#27272a',
  thumbColor = '#fafafa',
  textColor = '#fafafa',
  activeTextColor = '#18181b',
  size = 'md',
  radius = 999,
  inset = 3,
  equalSlots = true,
  responsiveFit = false,
  speed = 1,
  glide = 72,
  draggable = true,
  disabled = false,
  className = '',
  'aria-label': ariaLabel = 'Segmented control',
}) => {
  const rawId = useId();
  const gooFilterId = `nitro-mercury-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const list = items.map((item) => (typeof item === 'string' ? { value: item, label: item } : item));
  const [inner, setInner] = useState<string | undefined>(defaultValue ?? list[0]?.value);
  const current = value !== undefined ? value : inner;
  const index = Math.max(
    0,
    list.findIndex((item) => item.value === current)
  );
  const reduce = useReducedMotion();

  const trackRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const slots = useRef<Slot[]>([]);
  const box = useRef<DOMRect | null>(null);
  const committed = useRef(index);
  const drag = useRef<Drag | null>(null);

  // Dual mercury droplets (lead flows immediately, tail trails & bridges through SVG goo filter)
  const leadL = useMotionValue(0);
  const leadR = useMotionValue(0);
  const tailL = useMotionValue(0);
  const tailR = useMotionValue(0);
  const bridgePinch = useMotionValue(0);
  const innerW = useMotionValue(0);

  const thumbRadius = Math.max(0, radius - inset);

  // Lead droplet geometry
  const leadX = useTransform(leadL, (l) => l);
  const leadWidth = useTransform([leadL, leadR], ([l, r]: number[]) => Math.max(0, r - l));

  // Trailing mercury droplet geometry (slightly inset vertically while stretching for realistic droplet neck)
  const tailX = useTransform(tailL, (l) => l);
  const tailWidth = useTransform([tailL, tailR], ([l, r]: number[]) => Math.max(0, r - l));
  const tailScaleY = useTransform(bridgePinch, (p) => 1 - p * 0.22);

  // Thin liquid meniscus bridge spanning between lead & tail during flow so metaball stays cohesive
  const bridgeX = useTransform([leadL, tailL], ([a, b]: number[]) => Math.min(a, b) + 6);
  const bridgeWidth = useTransform([leadL, leadR, tailL, tailR], ([al, ar, bl, br]: number[]) => {
    const left = Math.min(al, bl) + 6;
    const right = Math.max(ar, br) - 6;
    return Math.max(0, right - left);
  });
  const bridgeScaleY = useTransform(bridgePinch, (p) => (p <= 0.01 ? 0 : 0.42 + (1 - p) * 0.22));
  const bridgeOpacity = useTransform(bridgePinch, (p) => (p <= 0.01 ? 0 : Math.min(1, p * 1.6)));

  // Wet metallic specular sheen & crisp active text follow the smooth liquid hull
  const sheenClipPath = useTransform(() => {
    const l = Math.min(leadL.get(), tailL.get());
    const r = Math.max(leadR.get(), tailR.get());
    return `inset(0px ${Math.max(0, innerW.get() - r)}px 0px ${Math.max(0, l)}px round ${thumbRadius}px)`;
  });

  const textClipPath = useTransform(() => {
    const l = leadL.get();
    const r = leadR.get();
    return `inset(0px ${Math.max(0, innerW.get() - r)}px 0px ${Math.max(0, l)}px round ${thumbRadius}px)`;
  });

  const t = (seconds: number) => seconds / speed;

  const stopAll = () => {
    leadL.stop();
    leadR.stop();
    tailL.stop();
    tailR.stop();
    bridgePinch.stop();
  };

  const jumpTo = (i: number) => {
    const s = slots.current[i];
    if (!s) return;
    stopAll();
    leadL.jump(s.l);
    leadR.jump(s.r);
    tailL.jump(s.l);
    tailR.jump(s.r);
    bridgePinch.jump(0);
  };

  const measure = () => {
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    box.current = rect;
    slots.current = list.map((_, i) => {
      const el = itemRefs.current[i];
      if (!el) return { l: 0, r: 0 };
      const r = el.getBoundingClientRect();
      return { l: r.left - rect.left - inset, r: r.right - rect.left - inset };
    });
    innerW.set(rect.width - inset * 2);
    jumpTo(committed.current);
  };

  const listKey = list.map((item) => item.value).join('|');
  useLayoutEffect(() => {
    measure();
    const observer = new ResizeObserver(measure);
    if (trackRef.current) observer.observe(trackRef.current);
    if (typeof document !== 'undefined' && document.fonts) {
      document.fonts.ready.then(measure);
    }
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listKey, size, inset, equalSlots, responsiveFit]);

  useEffect(() => {
    if (!drag.current && committed.current !== index) {
      committed.current = index;
      jumpTo(index);
    }
  });

  useEffect(() => () => stopAll(), []);

  const commit = (i: number) => {
    committed.current = i;
    if (i === index) return;
    if (value === undefined) setInner(list[i].value);
    onChange?.(list[i].value, i);
  };

  const flowTo = (to: number, fromDrag = false) => {
    const target = slots.current[to];
    if (!target) return;
    if (reduce) {
      jumpTo(to);
      return;
    }

    const currentCenter = (leadL.get() + leadR.get()) / 2;
    const targetCenter = (target.l + target.r) / 2;
    const distance = Math.abs(targetCenter - currentCenter);
    const spanBoost = clamp(distance / 220, 0, 1);

    const leadDur = t(fromDrag ? 0.24 : 0.31 + spanBoost * 0.08);
    const tailDelay = t(fromDrag ? 0.025 : 0.068 + spanBoost * 0.022);
    const tailDur = t(fromDrag ? 0.3 : 0.38 + spanBoost * 0.09);

    // Lead droplet flows swiftly into the target slot
    animate(leadL, target.l, { duration: leadDur, ease: EASE_MERCURY_LEAD });
    animate(leadR, target.r, { duration: leadDur, ease: EASE_MERCURY_LEAD });

    // Trailing droplet detaches slightly, pulls a liquid bridge, and merges smoothly
    animate(tailL, target.l, { duration: tailDur, delay: tailDelay, ease: EASE_MERCURY_TAIL });
    animate(tailR, target.r, { duration: tailDur, delay: tailDelay, ease: EASE_MERCURY_TAIL });

    // Liquid bridge swells briefly while droplets separate, then dissolves as they merge
    if (distance > 10) {
      animate(bridgePinch, [0, 0.92, 0], {
        duration: tailDelay + tailDur,
        times: [0, 0.38, 1],
        ease: 'easeInOut',
      });
    } else {
      animate(bridgePinch, 0, { duration: 0.18, ease: 'easeOut' });
    }
  };

  const localX = (e: { clientX: number }) => e.clientX - (box.current ? box.current.left : 0) - inset;

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>, i: number) => {
    if (disabled || drag.current || e.button !== 0) return;
    box.current = trackRef.current?.getBoundingClientRect() ?? null;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    const x = localX(e);
    const onThumb = draggable && x >= leadL.get() && x <= leadR.get();
    drag.current = {
      id: e.pointerId,
      x0: x,
      slot: i,
      onThumb,
      live: false,
      offset: 0,
      w: 0,
      hist: [[e.timeStamp, x]],
    };
    if (onThumb) {
      stopAll();
    } else if (!reduce) {
      e.currentTarget.dataset.pressed = '';
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id || !d.onThumb) return;
    const x = localX(e);
    d.hist.push([e.timeStamp, x]);
    if (d.hist.length > 8) d.hist.shift();
    if (!d.live) {
      if (Math.abs(x - d.x0) < DEADZONE) return;
      d.live = true;
      d.offset = x - leadL.get();
      d.w = leadR.get() - leadL.get();
      if (trackRef.current) trackRef.current.dataset.held = '';
    }

    const width = innerW.get();
    const l = x - d.offset;
    const maxL = width - d.w;
    let nextL = clamp(l, 0, maxL);
    let nextR = nextL + d.w;

    if (!reduce) {
      if (l < 0) {
        const pulled = rubber(-l, d.w);
        nextL = 0;
        nextR = d.w - pulled * 0.5;
      } else if (l > maxL) {
        const pulled = rubber(l - maxL, d.w);
        nextR = width;
        nextL = maxL + pulled * 0.5;
      }
    }

    leadL.set(nextL);
    leadR.set(nextR);

    if (reduce) {
      tailL.set(nextL);
      tailR.set(nextR);
      bridgePinch.set(0);
    } else {
      // Viscous trailing droplet follows behind the dragged lead droplet
      animate(tailL, nextL, { duration: 0.14, ease: EASE_MERCURY_DRAG });
      animate(tailR, nextR, { duration: 0.14, ease: EASE_MERCURY_DRAG });
      const speedPx = Math.abs(velocityOf(d.hist, e.timeStamp));
      bridgePinch.set(clamp(speedPx / 1200, 0.2, 0.85));
    }
  };

  const release = () => {
    const d = drag.current as Drag;
    drag.current = null;
    if (trackRef.current) delete trackRef.current.dataset.held;
    const el = itemRefs.current[d.slot];
    if (el) delete el.dataset.pressed;
    return d;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    release();
    const x = localX(e);
    if (!d.live) {
      if (Math.abs(x - d.x0) <= SLOP && d.slot !== committed.current) {
        commit(d.slot);
        flowTo(d.slot, false);
      } else {
        flowTo(committed.current, true);
      }
      return;
    }
    const v = velocityOf(d.hist, e.timeStamp);
    const flick = Math.abs(v) > FLICK;
    let to = nearestSlot(slots.current, (leadL.get() + leadR.get()) / 2 + project(v, glide));
    if (flick && to === committed.current) {
      to = clamp(to + Math.sign(v), 0, list.length - 1);
    }
    commit(to);
    flowTo(to, true);
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    release();
    flowTo(committed.current, true);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    const last = list.length - 1;
    let next: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = Math.min(last, index + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = Math.max(0, index - 1);
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = last;
    if (next === null) return;
    e.preventDefault();
    if (next === index) return;
    commit(next);
    flowTo(next, false);
    itemRefs.current[next]?.focus();
  };

  const preset = SIZES[size] || SIZES.md;

  const responsiveVarsClass = responsiveFit
    ? 'w-full sm:w-auto [--rs-font:11.5px] min-[380px]:[--rs-font:12.5px] sm:[--rs-font:13px] [--rs-pad:8px] min-[380px]:[--rs-pad:11px] sm:[--rs-pad:15px] [--rs-min:0px] sm:[--rs-min:36px] gap-x-0.5 sm:gap-x-1'
    : 'gap-x-1';

  const gridColsClass = responsiveFit
    ? 'grid-flow-col auto-cols-[minmax(0,auto)] sm:auto-cols-max justify-between sm:justify-start'
    : 'grid-flow-col auto-cols-max';

  return (
    <div
      ref={trackRef}
      role="radiogroup"
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
      data-equal={equalSlots ? '' : undefined}
      data-draggable={draggable && !disabled ? '' : undefined}
      className={`group relative inline-grid ${gridColsClass} ${responsiveVarsClass} align-middle select-none touch-pan-y [font-family:inherit] [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none] p-[var(--rs-inset)] rounded-[var(--rs-radius)] [background:var(--rs-track)] data-[equal]:auto-cols-[minmax(max-content,1fr)] data-[held]:cursor-grabbing aria-disabled:pointer-events-none aria-disabled:opacity-50${className ? ` ${className}` : ''}`}
      style={
        {
          '--rs-track': trackColor,
          '--rs-thumb': thumbColor,
          '--rs-ink': textColor,
          '--rs-ink-active': activeTextColor,
          '--rs-radius': `${radius}px`,
          '--rs-inset': `${inset}px`,
          '--rs-thumb-radius': `${thumbRadius}px`,
          '--rs-h': `${preset.height}px`,
          ...(responsiveFit
            ? {}
            : {
                '--rs-font': `${preset.font}px`,
                '--rs-pad': `${preset.pad}px`,
                '--rs-min': `${preset.min}px`,
              }),
        } as CSSProperties
      }
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onLostPointerCapture={handlePointerCancel}
    >
      {/* Hidden scoped SVG gooey mercury metaball filter */}
      <svg
        aria-hidden="true"
        focusable="false"
        className="pointer-events-none absolute h-0 w-0 overflow-hidden"
      >
        <defs>
          <filter
            id={gooFilterId}
            x="-15%"
            y="-40%"
            width="130%"
            height="180%"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur in="SourceGraphic" stdDeviation="5.5" result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 21 -8.5"
              result="mercury"
            />
            <feComposite in="SourceGraphic" in2="mercury" operator="atop" />
          </filter>
        </defs>
      </svg>

      {/* Layer 1: Inactive option buttons */}
      {list.map((item, i) => (
        <button
          key={item.value}
          ref={(el) => {
            itemRefs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={i === index}
          tabIndex={i === index ? 0 : -1}
          disabled={disabled}
          className="relative z-[1] inline-flex h-[calc(var(--rs-h)-var(--rs-inset)*2)] min-w-[var(--rs-min)] items-center justify-center gap-1.5 m-0 border-0 bg-transparent px-[var(--rs-pad)] py-0 rounded-[var(--rs-thumb-radius)] [font:inherit] text-[length:var(--rs-font)] font-medium leading-none whitespace-nowrap outline-none transition-opacity duration-150 ease-out cursor-pointer [color:var(--rs-ink)] opacity-75 aria-checked:cursor-default group-data-[draggable]:aria-checked:cursor-grab group-data-[held]:cursor-grabbing data-[pressed]:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:[outline-color:var(--rs-thumb)] [@media(hover:hover)_and_(pointer:fine)]:[&[aria-checked=false]:hover]:opacity-95"
          onPointerDown={(e) => handlePointerDown(e, i)}
          onKeyDown={handleKeyDown}
        >
          {item.icon}
          {item.label}
        </button>
      ))}

      {/* Layer 2A: Gooey mercury droplet liquid canvas (SVG metaball filter strictly on background fluid) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[var(--rs-inset)] z-[2]"
        style={{
          filter: reduce ? undefined : `url(#${gooFilterId})`,
        }}
      >
        {/* Connecting liquid meniscus bridge */}
        <motion.div
          className="absolute inset-y-0 left-0 rounded-[var(--rs-thumb-radius)] will-change-transform"
          style={{
            x: bridgeX,
            width: bridgeWidth,
            scaleY: bridgeScaleY,
            opacity: bridgeOpacity,
            backgroundColor: 'var(--rs-thumb)',
          }}
        />

        {/* Viscous trailing mercury droplet */}
        <motion.div
          className="absolute inset-y-0 left-0 rounded-[var(--rs-thumb-radius)] will-change-transform"
          style={{
            x: tailX,
            width: tailWidth,
            scaleY: tailScaleY,
            backgroundColor: 'var(--rs-thumb)',
          }}
        />

        {/* Leading mercury droplet */}
        <motion.div
          className="absolute inset-y-0 left-0 rounded-[var(--rs-thumb-radius)] will-change-transform"
          style={{
            x: leadX,
            width: leadWidth,
            backgroundColor: 'var(--rs-thumb)',
          }}
        />
      </div>

      {/* Layer 2B: Subtle wet liquid-mercury specular gloss clipped cleanly to the active fluid */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[var(--rs-inset)] z-[2] will-change-[clip-path]"
        style={{
          clipPath: sheenClipPath,
          background:
            'linear-gradient(180deg, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0.06) 44%, rgba(0,0,0,0.12) 100%)',
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.45)',
        }}
      />

      {/* Layer 3: Razor-sharp unblurred active label overlay riding the liquid front */}
      <motion.div
        className={`pointer-events-none absolute inset-[var(--rs-inset)] z-[3] grid ${gridColsClass} ${responsiveFit ? 'gap-x-0.5 sm:gap-x-1' : 'gap-x-1'} group-data-[equal]:auto-cols-[minmax(max-content,1fr)] [color:var(--rs-ink-active)] will-change-[clip-path]`}
        aria-hidden="true"
        style={{
          clipPath: textClipPath,
        }}
      >
        {list.map((item) => (
          <span
            key={item.value}
            className="inline-flex h-[calc(var(--rs-h)-var(--rs-inset)*2)] min-w-[var(--rs-min)] items-center justify-center gap-1.5 m-0 border-0 bg-transparent px-[var(--rs-pad)] py-0 rounded-[var(--rs-thumb-radius)] [font:inherit] text-[length:var(--rs-font)] font-semibold leading-none whitespace-nowrap outline-none cursor-default [color:inherit]"
          >
            {item.icon}
            {item.label}
          </span>
        ))}
      </motion.div>
    </div>
  );
};

export default RubberSegment;
