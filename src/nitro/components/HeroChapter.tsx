import React from 'react';
import { motion } from 'motion/react';
import { ArrowDown, ArrowUpRight, Compass } from 'lucide-react';

interface HeroChapterProps {
  onExploreExperience: () => void;
  onDiscoverStation: () => void;
  reducedMotion: boolean;
}

const HEADLINE_WORDS = ['POWER', 'YOUR', 'NEXT', 'JOURNEY'];

export const HeroChapter: React.FC<HeroChapterProps> = ({
  onExploreExperience,
  onDiscoverStation,
  reducedMotion,
}) => {
  let letterIndex = 0;

  return (
    <section
      id="hero"
      className="relative flex min-h-screen flex-col justify-between px-6 pt-28 pb-10 lg:px-12"
    >
      {/* Measured contrast scrim on left & bottom so 3D hypercar dominates right/center */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050505]/85 via-[#050505]/35 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#050505] via-[#050505]/45 to-transparent"
      />

      {/* Top Spacer */}
      <div className="relative z-10 mx-auto w-full max-w-[1440px]">
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          className="flex items-center gap-3 text-xs font-medium tracking-[0.18em] text-[#A0A0A0]"
        >
          <span className="text-[#00A8FF]">01</span>
          <span aria-hidden="true">/</span>
          <span>ENTER THE NITRO WORLD</span>
          <span aria-hidden="true">·</span>
          <span>FLAGSHIP PERFORMANCE STATION</span>
        </motion.div>
      </div>

      {/* Main Hero Copy Block — Left-anchored to keep 3D hypercar unobstructed */}
      <div className="relative z-10 mx-auto my-auto w-full max-w-[1440px] py-10">
        <div className="max-w-2xl">
          <h1
            aria-label="Power Your Next Journey"
            className="font-display text-[clamp(3.25rem,7.2vw,6.25rem)] font-extrabold leading-[0.94] tracking-[-0.02em] text-white"
          >
            {HEADLINE_WORDS.map((word, wIdx) => (
              <span key={word} className="inline-block mr-[0.26em] whitespace-nowrap">
                {word.split('').map((char) => {
                  const idx = letterIndex++;
                  const isAccentWord = wIdx === 3;
                  return (
                    <motion.span
                      key={`${word}-${idx}`}
                      initial={reducedMotion ? false : { opacity: 0, y: 28 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.55,
                        delay: reducedMotion ? 0 : 0.14 + idx * 0.026,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className={`inline-block ${isAccentWord ? 'text-[#00A8FF]' : 'text-white'}`}
                    >
                      {char}
                    </motion.span>
                  );
                })}
              </span>
            ))}
          </h1>

          <motion.p
            initial={reducedMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: reducedMotion ? 0 : 0.72, ease: [0.16, 1, 0.3, 1] }}
            className="mt-6 max-w-lg text-base leading-relaxed text-[#C4C8D0] sm:text-lg"
          >
            Fuel the performance. Experience the power. Discover a new generation of Nitro.
          </motion.p>

          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: reducedMotion ? 0 : 0.88, ease: [0.16, 1, 0.3, 1] }}
            className="mt-9 flex flex-wrap items-center gap-4"
          >
            <button
              type="button"
              onClick={onExploreExperience}
              className="inline-flex items-center gap-2.5 rounded-md bg-[#FF5A1F] px-6 py-3.5 text-sm font-semibold tracking-[0.06em] text-white transition-colors duration-200 hover:bg-[#e54b14] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00A8FF]"
            >
              <span>EXPLORE EXPERIENCE</span>
              <ArrowUpRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onDiscoverStation}
              className="inline-flex items-center gap-2.5 rounded-md border border-white/20 bg-[#111111]/90 px-6 py-3.5 text-sm font-semibold tracking-[0.06em] text-white transition-colors duration-200 hover:border-[#00A8FF] hover:text-[#00A8FF] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00A8FF]"
            >
              <Compass className="h-4 w-4" />
              <span>DISCOVER OUR STATION</span>
            </button>
          </motion.div>
        </div>
      </div>

      {/* Bottom Scroll Indicator & Subtle Atmospheric Context */}
      <div className="relative z-10 mx-auto flex w-full max-w-[1440px] items-end justify-between gap-6">
        <div className="hidden sm:flex items-center gap-6 text-xs text-[#A0A0A0]">
          <span>Interactive 3D Stage</span>
          <span aria-hidden="true">·</span>
          <span>102 RON Performance Synthesis</span>
          <span aria-hidden="true">·</span>
          <span>Scroll to Drive</span>
        </div>

        <button
          type="button"
          onClick={onDiscoverStation}
          className="group ml-auto flex items-center gap-3 text-xs font-medium tracking-[0.16em] text-[#A0A0A0] transition-colors hover:text-white cursor-pointer"
        >
          <span>SCROLL TO BEGIN</span>
          <span className="relative flex h-10 w-[2px] overflow-hidden bg-white/15">
            <span className="animate-scroll-line h-5 w-full bg-[#00A8FF]" />
          </span>
          <ArrowDown className="h-4 w-4 text-[#00A8FF] transition-transform duration-200 group-hover:translate-y-0.5" />
        </button>
      </div>
    </section>
  );
};
