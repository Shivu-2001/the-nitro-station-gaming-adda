import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { cn } from '../../lib/utils';

gsap.registerPlugin(ScrollTrigger);

interface ScrollDriftHeadingProps {
  topLine: string;
  bottomLine: string;
  as?: 'h2' | 'h3';
  align?: 'left' | 'center';
  reverse?: boolean;
  bottomAccentClassName?: string;
  className?: string;
  reducedMotion?: boolean;
}

/**
 * Scroll-scrubbed kinetic editorial heading in Space Grotesk Bold.
 * Top line and bottom line glide in opposite horizontal directions as the user scrolls,
 * with responsive amplitude clamping so lines never clip or overlap on mobile or desktop.
 */
export const ScrollDriftHeading: React.FC<ScrollDriftHeadingProps> = ({
  topLine,
  bottomLine,
  as = 'h2',
  align = 'left',
  reverse = false,
  bottomAccentClassName,
  className,
  reducedMotion = false,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const topLineRef = useRef<HTMLSpanElement>(null);
  const bottomLineRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const line1 = topLineRef.current;
    const line2 = bottomLineRef.current;
    if (!container || !line1 || !line2) return;

    if (reducedMotion) {
      gsap.set([line1, line2], { x: 0, opacity: 1, clearProps: 'transform' });
      return;
    }

    const dir = reverse ? -1 : 1;
    const mm = gsap.matchMedia();

    mm.add('(min-width: 768px)', () => {
      const distance = align === 'center' ? 24 : 18;

      gsap.fromTo(
        line1,
        { x: distance * dir, opacity: 0.72 },
        {
          x: -distance * dir,
          opacity: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: container,
            start: 'top 92%',
            end: 'bottom 15%',
            scrub: 0.15,
          },
        }
      );

      gsap.fromTo(
        line2,
        { x: -distance * dir, opacity: 0.72 },
        {
          x: distance * dir,
          opacity: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: container,
            start: 'top 92%',
            end: 'bottom 15%',
            scrub: 0.15,
          },
        }
      );
    });

    mm.add('(max-width: 767px)', () => {
      const distance = 8;

      gsap.fromTo(
        line1,
        { x: distance * dir, opacity: 0.8 },
        {
          x: -distance * dir,
          opacity: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: container,
            start: 'top 92%',
            end: 'bottom 20%',
            scrub: 0.35,
          },
        }
      );

      gsap.fromTo(
        line2,
        { x: -distance * dir, opacity: 0.8 },
        {
          x: distance * dir,
          opacity: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: container,
            start: 'top 92%',
            end: 'bottom 20%',
            scrub: 0.35,
          },
        }
      );
    });

    return () => mm.revert();
  }, [align, reducedMotion, reverse]);

  const Tag = as;

  return (
    <div
      ref={containerRef}
      className={cn(
        'overflow-visible',
        align === 'center' ? 'text-center' : 'text-left'
      )}
    >
      <Tag
        className={cn(
          'font-syne font-bold leading-[1.12] tracking-[-0.025em] text-ink',
          className
        )}
      >
        <span
          ref={topLineRef}
          className="block will-change-transform"
        >
          {topLine}
        </span>
        <span
          ref={bottomLineRef}
          className={cn(
            'block will-change-transform',
            bottomAccentClassName
          )}
        >
          {bottomLine}
        </span>
      </Tag>
    </div>
  );
};
