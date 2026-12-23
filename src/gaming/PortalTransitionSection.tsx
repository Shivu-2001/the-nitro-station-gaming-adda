import React from 'react';
import { SUPPLIED_PHOTOS } from './catalog';

interface PortalTransitionSectionProps {
  portalProgress: number; // 0..1 across Section 02
  reducedMotion: boolean;
}

/**
 * ACT II – THE ESCAPE / ENTER THE EXPERIENCE
 * Multi-layer photographic depth composition driven by scroll position:
 * - Outer architectural letterbox frame expands into full-bleed cinema scope
 * - Primary showroom photography glides forward with perspective pitch
 * - Asymmetric foreground depth plates travel at distinct parallax speeds
 */
export const PortalTransitionSection: React.FC<PortalTransitionSectionProps> = ({
  portalProgress,
  reducedMotion,
}) => {
  const p = Math.max(0, Math.min(1, portalProgress));

  // Expanding dimensional aperture: cinema letterbox -> full-bleed viewport
  const openT = Math.min(1, p * 1.55);
  const insetX = reducedMotion ? 0 : Math.max(0, (1 - openT) * 14);
  const insetY = reducedMotion ? 0 : Math.max(0, (1 - openT) * 16);

  // Forward camera zoom & subtle perspective tilt across the real showroom environment
  const mainScale = reducedMotion ? 1.04 : 1.28 - p * 0.22;
  const mainY = reducedMotion ? 0 : (0.5 - p) * 48;
  const perspectiveTilt = reducedMotion ? 0 : (1 - openT) * 6;

  // Secondary foreground depth layers moving independently for real spatial separation
  const leftPlateX = reducedMotion ? 0 : -40 + p * 65;
  const leftPlateY = reducedMotion ? 0 : 95 - p * 165;
  const leftPlateOpacity = reducedMotion ? 0.9 : Math.max(0, Math.min(1, (p - 0.14) * 2.6)) * Math.max(0, 1 - (p - 0.72) * 3.5);

  const rightPlateX = reducedMotion ? 0 : 48 - p * 68;
  const rightPlateY = reducedMotion ? 0 : 120 - p * 190;
  const rightPlateOpacity = reducedMotion ? 0.9 : Math.max(0, Math.min(1, (p - 0.22) * 2.6)) * Math.max(0, 1 - (p - 0.76) * 3.6);

  // Staged narrative cross-fade: Phase 1 (ordinary world disappears) -> Phase 2 (gaming universe awakens)
  const phase1Opacity = reducedMotion ? 0 : Math.max(0, 1 - Math.abs(p - 0.2) * 3.2);
  const phase2Opacity = reducedMotion ? 1 : Math.max(0, Math.min(1, (p - 0.42) * 2.8));
  const phase2Y = reducedMotion ? 0 : Math.max(0, (1 - Math.min(1, (p - 0.42) * 2.5)) * 34);

  return (
    <section
      id="portal"
      className="relative h-[185vh] bg-[#070709] text-[#F4EFE4]"
    >
      <div
        className="sticky top-0 flex h-screen w-full items-center justify-center overflow-hidden"
        style={{ perspective: '1400px' }}
      >
        {/* Spatial Expanding Viewport Frame */}
        <div
          style={{
            clipPath: `inset(${insetY}% ${insetX}% round ${Math.round(insetX * 0.6)}px)`,
            transform: `rotateX(${perspectiveTilt}deg)`,
          }}
          className="relative h-full w-full overflow-hidden bg-[#0E0E12] will-change-transform"
        >
          {/* Depth Plane 01: Full-Bleed Real Gaming Environment */}
          <img
            src={SUPPLIED_PHOTOS.showroomHero}
            alt="Inside The Nitro Station gaming arena in Hubballi"
            referrerPolicy="no-referrer"
            style={{
              transform: `scale(${mainScale}) translate3d(0, ${mainY}px, 0)`,
            }}
            className="h-full w-full object-cover object-center will-change-transform"
          />

          {/* Cinematic Warm Gold & Shadow Atmospheric Grading */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#070709] via-[#070709]/45 to-[#070709]/70"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 68% 50% at 50% 52%, rgba(214, 168, 69, 0.16) 0%, rgba(255, 84, 18, 0.08) 44%, transparent 74%)',
            }}
          />

          {/* Depth Plane 02 (Desktop & Tablet): Foreground Left Parallax Plate */}
          <div
            aria-hidden="true"
            style={{
              opacity: leftPlateOpacity,
              transform: `translate3d(${leftPlateX}px, ${leftPlateY}px, 0)`,
            }}
            className="pointer-events-none absolute bottom-14 left-8 hidden w-[260px] overflow-hidden border border-white/15 bg-[#070709] shadow-2xl lg:block xl:left-14 xl:w-[300px] will-change-transform"
          >
            <div className="aspect-[16/10] w-full overflow-hidden">
              <img
                src={SUPPLIED_PHOTOS.ps5}
                alt=""
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="flex items-center justify-between px-3.5 py-2.5 text-[11px] tracking-[0.16em] text-[#E6DFCF]/80">
              <span>PS5 LOUNGES</span>
              <span className="font-mono-tabular text-[#F5C518]">4K · 120HZ</span>
            </div>
          </div>

          {/* Depth Plane 03 (Desktop & Tablet): Foreground Right Parallax Plate */}
          <div
            aria-hidden="true"
            style={{
              opacity: rightPlateOpacity,
              transform: `translate3d(${rightPlateX}px, ${rightPlateY}px, 0)`,
            }}
            className="pointer-events-none absolute top-24 right-8 hidden w-[250px] overflow-hidden border border-white/15 bg-[#070709] shadow-2xl lg:block xl:right-14 xl:w-[290px] will-change-transform"
          >
            <div className="aspect-[16/10] w-full overflow-hidden">
              <img
                src={SUPPLIED_PHOTOS.racing}
                alt=""
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="flex items-center justify-between px-3.5 py-2.5 text-[11px] tracking-[0.16em] text-[#E6DFCF]/80">
              <span>SIM COCKPIT</span>
              <span className="font-mono-tabular text-[#FF5412]">DIRECT DRIVE</span>
            </div>
          </div>

          {/* Staged Story Copy — Phase 1: Leaving the Ordinary World */}
          <div
            style={{ opacity: phase1Opacity }}
            className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center px-6 text-center"
          >
            <div className="max-w-3xl">
              <p className="text-xs font-semibold tracking-[0.28em] text-[#D6A845]">
                02 · THE ESCAPE
              </p>
              <h2 className="font-orbitron mt-4 text-[clamp(2rem,5.4vw,4.6rem)] font-black leading-[1.0] tracking-[-0.02em] text-[#F4EFE4]">
                THE ORDINARY WORLD
                <span className="mt-1 block text-[#F4EFE4]/45">DISAPPEARS HERE.</span>
              </h2>
            </div>
          </div>

          {/* Staged Story Copy — Phase 2: Entering the Gaming Universe */}
          <div
            style={{
              opacity: phase2Opacity,
              transform: `translate3d(0, ${phase2Y}px, 0)`,
            }}
            className="relative z-10 mx-auto flex h-full max-w-[1440px] flex-col justify-end px-6 pb-16 sm:px-10 sm:pb-20 lg:px-14 will-change-transform"
          >
            <div className="max-w-3xl">
              <p className="text-xs font-semibold tracking-[0.26em] text-[#FF5412]">
                ENTER THE EXPERIENCE
              </p>
              <h2 className="font-orbitron mt-3 text-[clamp(2.2rem,5.8vw,5.1rem)] font-black leading-[0.98] tracking-[-0.02em] text-[#F4EFE4]">
                A NEW WORLD
                <span className="mt-1 block text-[#F5C518]">OPENS BEFORE YOU.</span>
              </h2>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-[#E6DFCF]/85 sm:text-lg">
                Every frame, sound wave, and tactile impulse is calibrated to pull you deeper inside
                the moment—whether you are claiming injury-time winners, braking late into Eau Rouge,
                or stepping untethered into virtual space.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
