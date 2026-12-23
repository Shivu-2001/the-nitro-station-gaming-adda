import React from 'react';
import { NITRO_IMAGES } from '../types';

interface BrandStoryChapterProps {
  scrollProgress: number;
  reducedMotion: boolean;
}

export const BrandStoryChapter: React.FC<BrandStoryChapterProps> = ({
  scrollProgress,
  reducedMotion,
}) => {
  // Local progress inside Chapter 7 (0.81 -> 0.92)
  const local = Math.max(0, Math.min(1, (scrollProgress - 0.79) / 0.14));
  const shiftX = reducedMotion ? 0 : (0.5 - local) * 48;
  const dawnOpacity = Math.max(0, Math.min(0.46, local * 0.52));
  const speedKmh = Math.round(140 + local * 188);

  return (
    <section
      id="horizon"
      className="relative flex min-h-[155vh] flex-col justify-center overflow-hidden px-6 py-28 lg:px-12"
    >
      {/* Subtle sunrise highway campaign backdrop blending harmoniously with the 3D dawn sky */}
      <div
        aria-hidden="true"
        style={{ opacity: dawnOpacity }}
        className="pointer-events-none absolute inset-0 transition-opacity duration-200"
      >
        <img
          src={NITRO_IMAGES.highwaySunrise}
          alt=""
          referrerPolicy="no-referrer"
          loading="lazy"
          className="h-full w-full object-cover object-center mix-blend-screen"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#050505] via-transparent to-[#050505]" />
      </div>

      {/* Motion-blur speed streaks */}
      {!reducedMotion && local > 0.08 && local < 0.98 && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          {[18, 34, 62, 78].map((topPct, idx) => (
            <span
              key={topPct}
              style={{
                top: `${topPct}%`,
                animationDelay: `${idx * 0.35}s`,
                background:
                  idx % 2 === 0
                    ? 'linear-gradient(90deg, transparent, rgba(0,168,255,0.45), transparent)'
                    : 'linear-gradient(90deg, transparent, rgba(255,90,31,0.5), transparent)',
              }}
              className="animate-highway-streak absolute left-0 h-[2px] w-72"
            />
          ))}
        </div>
      )}

      <div className="sticky top-28 z-10 mx-auto w-full max-w-[1440px]">
        <div className="max-w-4xl">
          <div className="mb-4 flex items-center gap-3 text-xs font-medium tracking-[0.18em] text-[#C4C8D0]">
            <span className="text-[#FF5A1F]">07</span>
            <span aria-hidden="true">/</span>
            <span>CINEMATIC BRAND STORY</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular text-white">{speedKmh} KM/H</span>
          </div>

          <h2
            style={{
              transform: `translate3d(${shiftX}px, 0, 0)`,
            }}
            className="font-display text-[clamp(3.2rem,8vw,7.2rem)] font-extrabold leading-[0.9] tracking-[-0.02em] text-white transition-transform duration-100"
          >
            THE ROAD NEVER{' '}
            <span className="text-[#FF5A1F]">ENDS.</span>
          </h2>

          <p
            style={{
              transform: `translate3d(${-shiftX * 0.6}px, 0, 0)`,
            }}
            className="mt-6 font-heading text-2xl font-semibold text-white/95 transition-transform duration-100 sm:text-4xl"
          >
            Neither should your ambition.
          </p>

          <p className="mt-5 max-w-xl text-base leading-relaxed text-[#D0D5DE]">
            From midnight ignition to the first amber light of dawn, Nitro fuels the drivers who
            measure distance not in kilometers, but in moments of pure momentum.
          </p>
        </div>
      </div>
    </section>
  );
};
