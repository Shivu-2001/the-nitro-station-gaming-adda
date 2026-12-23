import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { cn } from '../../lib/utils';

gsap.registerPlugin(ScrollTrigger);

export type ParallaxDepth = 'far' | 'mid' | 'near';

interface DepthParallaxLayerProps {
  depth?: ParallaxDepth;
  perspectiveTilt?: boolean;
  className?: string;
  reducedMotion?: boolean;
  children: React.ReactNode;
}

const DEPTH_TRAVEL_DESKTOP: Record<ParallaxDepth, { fromY: number; toY: number }> = {
  far: { fromY: -44, toY: 44 },
  mid: { fromY: 28, toY: -28 },
  near: { fromY: 52, toY: -52 },
};

const DEPTH_TRAVEL_MOBILE: Record<ParallaxDepth, { fromY: number; toY: number }> = {
  far: { fromY: -18, toY: 18 },
  mid: { fromY: 12, toY: -12 },
  near: { fromY: 20, toY: -20 },
};

/**
 * Multi-layer spatial depth plane scrubbed cleanly via GSAP ScrollTrigger.
 * Separates background grids, midground imagery, and foreground panels into distinct Z-velocities.
 */
export const DepthParallaxLayer: React.FC<DepthParallaxLayerProps> = ({
  depth = 'mid',
  perspectiveTilt = false,
  className,
  reducedMotion = false,
  children,
}) => {
  const layerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = layerRef.current;
    if (!el) return;

    if (reducedMotion) {
      gsap.set(el, { y: 0, rotateX: 0, scale: 1, clearProps: 'transform' });
      return;
    }

    const mm = gsap.matchMedia();

    mm.add('(min-width: 768px)', () => {
      const { fromY, toY } = DEPTH_TRAVEL_DESKTOP[depth];
      gsap.fromTo(
        el,
        {
          y: fromY,
          ...(perspectiveTilt
            ? { rotateX: 6, scale: 0.96, transformPerspective: 1200 }
            : {}),
        },
        {
          y: toY,
          ...(perspectiveTilt ? { rotateX: 0, scale: 1 } : {}),
          ease: 'none',
          scrollTrigger: {
            trigger: el,
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.85,
          },
        }
      );
    });

    mm.add('(max-width: 767px)', () => {
      const { fromY, toY } = DEPTH_TRAVEL_MOBILE[depth];
      gsap.fromTo(
        el,
        { y: fromY },
        {
          y: toY,
          ease: 'none',
          scrollTrigger: {
            trigger: el,
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.7,
          },
        }
      );
    });

    return () => mm.revert();
  }, [depth, perspectiveTilt, reducedMotion]);

  return (
    <div ref={layerRef} className={cn('will-change-transform', className)}>
      {children}
    </div>
  );
};
