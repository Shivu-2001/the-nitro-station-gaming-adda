import React, { useEffect, useRef, useState } from 'react';

interface NitroCursorProps {
  disabled: boolean;
}

const TRAIL_COUNT = 8;

/**
 * Multi-layer desktop custom cursor with organic spring-damped trailing particles,
 * connected energy segments, magnetic pull on [data-magnetic], and contextual labels.
 * Disabled automatically on touch devices, modals, or prefers-reduced-motion.
 */
export const NitroCursor: React.FC<NitroCursorProps> = ({ disabled }) => {
  const [enabled, setEnabled] = useState(false);
  const [hoverLabel, setHoverLabel] = useState<string>('');
  const [isInteractive, setIsInteractive] = useState(false);

  const headRef = useRef<HTMLDivElement | null>(null);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const svgPathRef = useRef<SVGPathElement | null>(null);
  const nodeRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    if (disabled) {
      setEnabled(false);
      document.body.classList.remove('nitro-cursor-enabled');
      return;
    }

    const isFine = window.matchMedia('(pointer: fine)').matches;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!isFine || reduced) {
      setEnabled(false);
      document.body.classList.remove('nitro-cursor-enabled');
      return;
    }

    setEnabled(true);
    document.body.classList.add('nitro-cursor-enabled');

    let targetX = window.innerWidth * 0.5;
    let targetY = window.innerHeight * 0.5;
    let headX = targetX;
    let headY = targetY;
    let ringX = targetX;
    let ringY = targetY;
    let visible = false;

    const trail = Array.from({ length: TRAIL_COUNT }, () => ({ x: targetX, y: targetY }));
    let activeMagneticEl: HTMLElement | null = null;

    const resetMagnetic = () => {
      if (activeMagneticEl) {
        activeMagneticEl.style.transform = '';
        activeMagneticEl = null;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      visible = true;
      targetX = e.clientX;
      targetY = e.clientY;

      const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      const labeledEl = el?.closest('[data-cursor-label]') as HTMLElement | null;
      const nextLabel = labeledEl?.getAttribute('data-cursor-label') || '';
      setHoverLabel(nextLabel);

      const interactiveEl = el?.closest('a, button, [role="button"], input, select') as HTMLElement | null;
      setIsInteractive(Boolean(interactiveEl || labeledEl));

      const magEl = el?.closest('[data-magnetic="true"]') as HTMLElement | null;
      if (magEl !== activeMagneticEl) {
        resetMagnetic();
        activeMagneticEl = magEl;
      }

      if (activeMagneticEl) {
        const rect = activeMagneticEl.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = (e.clientX - cx) * 0.16;
        const dy = (e.clientY - cy) * 0.16;
        activeMagneticEl.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      }
    };

    const onPointerLeave = () => {
      visible = false;
      resetMagnetic();
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave);

    let rafId = 0;
    const render = () => {
      headX += (targetX - headX) * 0.36;
      headY += (targetY - headY) * 0.36;

      ringX += (targetX - ringX) * 0.18;
      ringY += (targetY - ringY) * 0.18;

      // Chain trailing particles organically
      trail[0].x += (headX - trail[0].x) * 0.42;
      trail[0].y += (headY - trail[0].y) * 0.42;
      for (let i = 1; i < TRAIL_COUNT; i++) {
        const prev = trail[i - 1];
        const curr = trail[i];
        curr.x += (prev.x - curr.x) * 0.38;
        curr.y += (prev.y - curr.y) * 0.38;
      }

      const opacityStr = visible ? '1' : '0';

      if (headRef.current) {
        headRef.current.style.opacity = opacityStr;
        headRef.current.style.transform = `translate3d(${headX}px, ${headY}px, 0) translate(-50%, -50%)`;
      }

      if (ringRef.current) {
        ringRef.current.style.opacity = opacityStr;
        ringRef.current.style.transform = `translate3d(${ringX}px, ${ringY}px, 0) translate(-50%, -50%)`;
      }

      // Update multi-segment trailing particles + connected curved path
      let d = `M ${headX.toFixed(1)} ${headY.toFixed(1)}`;
      for (let i = 0; i < TRAIL_COUNT; i++) {
        const pt = trail[i];
        d += ` L ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
        const node = nodeRefs.current[i];
        if (node) {
          const ratio = 1 - i / TRAIL_COUNT;
          node.style.opacity = visible ? String((ratio * 0.65).toFixed(2)) : '0';
          node.style.transform = `translate3d(${pt.x}px, ${pt.y}px, 0) translate(-50%, -50%) scale(${(
            0.35 +
            ratio * 0.75
          ).toFixed(2)})`;
        }
      }

      if (svgPathRef.current) {
        svgPathRef.current.setAttribute('d', d);
        svgPathRef.current.style.opacity = visible ? '0.45' : '0';
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      resetMagnetic();
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('mouseleave', onPointerLeave);
      document.body.classList.remove('nitro-cursor-enabled');
    };
  }, [disabled]);

  if (!enabled) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[9999] overflow-hidden select-none"
    >
      {/* Connected multi-segment energy tail */}
      <svg className="absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id="nitro-cursor-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#F5C518" />
            <stop offset="55%" stopColor="#FF5514" />
            <stop offset="100%" stopColor="#D4A843" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          ref={svgPathRef}
          fill="none"
          stroke="url(#nitro-cursor-grad)"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ opacity: 0 }}
        />
      </svg>

      {/* 8 Visible Organic Trailing Particles */}
      {Array.from({ length: TRAIL_COUNT }).map((_, i) => (
        <div
          key={i}
          ref={(el) => {
            nodeRefs.current[i] = el;
          }}
          style={{
            opacity: 0,
            backgroundColor: i % 2 === 0 ? '#F5C518' : '#FF5514',
          }}
          className="absolute top-0 left-0 h-2.5 w-2.5 rounded-full will-change-transform"
        />
      ))}

      {/* Outer Contextual Halo Ring */}
      <div
        ref={ringRef}
        style={{ opacity: 0 }}
        className={`absolute top-0 left-0 flex items-center justify-center rounded-full border transition-[width,height,background-color,border-color] duration-200 will-change-transform ${
          hoverLabel
            ? 'h-16 w-16 border-[#F5C518] bg-[#08080A]/85'
            : isInteractive
            ? 'h-11 w-11 border-[#FF5514] bg-[#FF5514]/10'
            : 'h-8 w-8 border-[#D4A843]/70 bg-transparent'
        }`}
      >
        {hoverLabel && (
          <span className="font-orbitron text-[9px] font-bold tracking-[0.14em] text-[#F5C518]">
            {hoverLabel}
          </span>
        )}
      </div>

      {/* Crisp Precision Center Core */}
      <div
        ref={headRef}
        style={{ opacity: 0 }}
        className="absolute top-0 left-0 h-2 w-2 rounded-full bg-[#F5C518] will-change-transform"
      />
    </div>
  );
};
