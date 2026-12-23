import React from 'react';

interface StoryChapterProps {
  scrollProgress: number;
}

export const StoryChapter: React.FC<StoryChapterProps> = ({ scrollProgress }) => {
  // Local progress inside Chapter 2 (0.13 -> 0.27)
  const local = Math.max(0, Math.min(1, (scrollProgress - 0.12) / 0.16));

  const line1Vis = Math.max(0, Math.min(1, (local - 0.08) / 0.22));
  const line2Vis = Math.max(0, Math.min(1, (local - 0.30) / 0.22));
  const line3Vis = Math.max(0, Math.min(1, (local - 0.52) / 0.24));

  // Simulated highway telemetry synced cleanly to scroll progression
  const simulatedSpeed = Math.round(68 + Math.sin(local * Math.PI) * 174);
  const distToStation = Math.max(0.1, Number((2.4 - local * 2.3).toFixed(1)));

  return (
    <section
      id="story"
      className="relative flex min-h-[155vh] flex-col justify-center px-6 py-28 lg:px-12"
    >
      <div className="sticky top-24 mx-auto w-full max-w-[1440px]">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-end">
          {/* Narrative Left Column */}
          <div className="lg:col-span-6">
            <div className="mb-4 flex items-center gap-3 text-xs font-medium tracking-[0.18em] text-[#A0A0A0]">
              <span className="text-[#FF5A1F]">02</span>
              <span aria-hidden="true">/</span>
              <span>THE BEGINNING OF POWER</span>
            </div>

            <h2 className="font-display text-[clamp(2.6rem,5.2vw,4.75rem)] font-extrabold leading-[0.96] text-white">
              EVERY JOURNEY STARTS WITH A{' '}
              <span className="text-[#FF5A1F]">SPARK.</span>
            </h2>

            <div className="mt-8 space-y-5 border-t border-white/10 pt-8">
              <p
                style={{
                  opacity: 0.28 + line1Vis * 0.72,
                  transform: `translate3d(0, ${(1 - line1Vis) * 14}px, 0)`,
                }}
                className="text-xl font-medium text-white transition-transform duration-150 sm:text-2xl"
              >
                Every road has a destination.
              </p>
              <p
                style={{
                  opacity: 0.22 + line2Vis * 0.78,
                  transform: `translate3d(0, ${(1 - line2Vis) * 14}px, 0)`,
                }}
                className="text-xl font-medium text-white transition-transform duration-150 sm:text-2xl"
              >
                Every engine has a heartbeat.
              </p>
              <p
                style={{
                  opacity: 0.18 + line3Vis * 0.82,
                  transform: `translate3d(0, ${(1 - line3Vis) * 14}px, 0)`,
                }}
                className="max-w-xl text-base leading-relaxed text-[#C4C8D0] transition-transform duration-150 sm:text-lg"
              >
                And every great journey deserves exceptional performance — engineered for drivers
                who demand instant ignition from the first mile to the horizon.
              </p>
            </div>
          </div>

          {/* Minimal Scroll-Synced Approach Telemetry Panel (Bottom Right — keeps central car open) */}
          <div className="lg:col-span-4 lg:col-start-9">
            <div className="nitro-panel rounded-xl p-6">
              <div className="flex items-center justify-between text-xs text-[#A0A0A0]">
                <span>Highway Approach</span>
                <span className="font-mono-tabular text-[#00A8FF]">BAY 01 AHEAD</span>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-6 border-t border-white/10 pt-5">
                <div>
                  <div className="text-xs text-[#A0A0A0]">Cruise Velocity</div>
                  <div className="mt-1 font-mono-tabular text-3xl font-bold text-white">
                    {simulatedSpeed}
                    <span className="ml-1 text-xs font-normal text-[#A0A0A0]">km/h</span>
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#A0A0A0]">Station Distance</div>
                  <div className="mt-1 font-mono-tabular text-3xl font-bold text-[#FF5A1F]">
                    {distToStation.toFixed(1)}
                    <span className="ml-1 text-xs font-normal text-[#A0A0A0]">km</span>
                  </div>
                </div>
              </div>

              {/* Scroll-driven approach bar */}
              <div className="mt-5">
                <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full bg-gradient-to-r from-[#00A8FF] to-[#FF5A1F]"
                    style={{ width: `${Math.round(local * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
