import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

interface SplitCharsProps {
  text: string;
  className?: string;
  charClassName?: string;
  /** Selector data attribute placed on each inner character span for GSAP targeting */
  charAttr?: string;
}

/**
 * Renders text split into words and individually clipped characters so GSAP can animate
 * letter-by-letter masked rises, Z-depth perspective shifts, and tracking choreography
 * without breaking word wrapping or screen-reader semantics.
 */
export const SplitChars: React.FC<SplitCharsProps> = ({
  text,
  className = '',
  charClassName = '',
  charAttr = 'data-kchar',
}) => {
  const words = text.split(' ');
  const attrObj: Record<string, string> = { [charAttr]: 'true' };

  return (
    <span className={className} aria-label={text}>
      {words.map((word, wIdx) => (
        <span
          key={`${word}-${wIdx}`}
          aria-hidden="true"
          className="inline-flex whitespace-nowrap"
        >
          {word.split('').map((ch, cIdx) => (
            <span
              key={`${wIdx}-${cIdx}`}
              className="inline-block overflow-hidden py-[0.06em] align-top"
            >
              <span
                {...attrObj}
                className={`inline-block will-change-transform ${charClassName}`}
              >
                {ch}
              </span>
            </span>
          ))}
          {wIdx < words.length - 1 && (
            <span className="inline-block w-[0.28em]" aria-hidden="true">
              &nbsp;
            </span>
          )}
        </span>
      ))}
    </span>
  );
};

interface ScrollKineticHeadlineProps {
  as?: 'h2' | 'h3';
  id?: string;
  lines: Array<{
    text: string;
    className?: string;
  }>;
  variant?: 'mask-rise' | 'tracking-whip' | 'depth-unfold';
  reducedMotion: boolean;
  className?: string;
}

/**
 * Self-choreographed ScrollTrigger headline component so every section's major headline
 * has a distinct kinetic typography treatment (masked vertical rise, horizontal tracking
 * whip, or 3D perspective depth unfold) instead of generic static text or plain fades.
 */
export const ScrollKineticHeadline: React.FC<ScrollKineticHeadlineProps> = ({
  as = 'h2',
  id,
  lines,
  variant = 'mask-rise',
  reducedMotion,
  className = '',
}) => {
  const containerRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || reducedMotion) return;

    const ctx = gsap.context(() => {
      const chars = el.querySelectorAll('[data-scroll-char]');
      const lineMasks = el.querySelectorAll('[data-scroll-line]');

      if (variant === 'mask-rise') {
        gsap.fromTo(
          chars,
          { yPercent: 118, rotateX: -48, opacity: 0 },
          {
            yPercent: 0,
            rotateX: 0,
            opacity: 1,
            duration: 0.82,
            stagger: 0.018,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: el,
              start: 'top 86%',
              once: true,
            },
          }
        );
      } else if (variant === 'tracking-whip') {
        gsap.fromTo(
          lineMasks,
          {
            clipPath: 'inset(0 100% 0 0)',
            x: -36,
            letterSpacing: '0.16em',
            opacity: 0,
          },
          {
            clipPath: 'inset(0 0% 0 0)',
            x: 0,
            letterSpacing: '-0.02em',
            opacity: 1,
            duration: 0.95,
            stagger: 0.14,
            ease: 'expo.out',
            scrollTrigger: {
              trigger: el,
              start: 'top 86%',
              once: true,
            },
          }
        );
      } else {
        // depth-unfold: Z-axis perspective lift + clipped vertical reveal
        gsap.fromTo(
          lineMasks,
          {
            clipPath: 'inset(100% 0 0 0)',
            y: 44,
            rotateX: 28,
            scale: 0.94,
            opacity: 0,
          },
          {
            clipPath: 'inset(0% 0 0 0)',
            y: 0,
            rotateX: 0,
            scale: 1,
            opacity: 1,
            duration: 0.9,
            stagger: 0.14,
            ease: 'power4.out',
            scrollTrigger: {
              trigger: el,
              start: 'top 86%',
              once: true,
            },
          }
        );
      }
    }, containerRef);

    return () => ctx.revert();
  }, [reducedMotion, variant]);

  const Tag = as;

  return (
    <Tag
      ref={containerRef}
      id={id}
      className={className}
      style={{ perspective: '900px' }}
    >
      {lines.map((line, idx) => (
        <span
          key={`${line.text}-${idx}`}
          data-scroll-line="true"
          className={`block will-change-transform ${line.className || ''}`}
        >
          {variant === 'mask-rise' ? (
            <SplitChars text={line.text} charAttr="data-scroll-char" />
          ) : (
            line.text
          )}
        </span>
      ))}
    </Tag>
  );
};
