import React, { useEffect, useRef } from 'react';
import { Check, Fuel, RotateCcw, Zap } from 'lucide-react';
import { FUEL_PRODUCTS, FuelProductId } from '../types';

interface InteractiveFuelingChapterProps {
  selectedFuelId: FuelProductId;
  fuelingProgress: number; // 0..1
  isFuelingActive: boolean;
  onFuelingProgressChange: (next: number) => void;
  onFuelingActiveChange: (active: boolean) => void;
  onContinueToFeatures: () => void;
}

const FUELING_STAGES = [
  { id: 1, threshold: 0.05, label: 'Nozzle extends toward vehicle' },
  { id: 2, threshold: 0.38, label: 'Magnetic seal locks to tank port' },
  { id: 3, threshold: 0.45, label: 'Energy particles surge through pipe' },
  { id: 4, threshold: 0.72, label: 'Digital flow meter reaches peak charge' },
  { id: 5, threshold: 0.96, label: 'Vehicle lighting activates to full power' },
];

export const InteractiveFuelingChapter: React.FC<InteractiveFuelingChapterProps> = ({
  selectedFuelId,
  fuelingProgress,
  isFuelingActive,
  onFuelingProgressChange,
  onFuelingActiveChange,
  onContinueToFeatures,
}) => {
  const activeFuel =
    FUEL_PRODUCTS.find((f) => f.id === selectedFuelId) || FUEL_PRODUCTS[0];

  const progressRef = useRef(fuelingProgress);
  progressRef.current = fuelingProgress;

  // Smooth fueling simulation tick while active
  useEffect(() => {
    if (!isFuelingActive) return;

    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const next = Math.min(1, progressRef.current + dt * 0.24);
      onFuelingProgressChange(next);
      if (next >= 1) {
        onFuelingActiveChange(false);
        return;
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isFuelingActive, onFuelingProgressChange, onFuelingActiveChange]);

  const liters = (fuelingProgress * 64.0).toFixed(1);
  const chargePct = Math.round(fuelingProgress * 100);
  const pressureBar = fuelingProgress > 0.38 ? (7.8 + Math.sin(fuelingProgress * 12) * 0.4).toFixed(1) : '0.0';
  const isComplete = fuelingProgress >= 0.98;
  const nozzleConnected = fuelingProgress >= 0.38;

  const handleToggleFueling = () => {
    if (isComplete) {
      onFuelingProgressChange(0);
      onFuelingActiveChange(true);
    } else {
      onFuelingActiveChange(!isFuelingActive);
    }
  };

  const handleReset = () => {
    onFuelingActiveChange(false);
    onFuelingProgressChange(0);
  };

  return (
    <section
      id="fueling"
      className="relative flex min-h-[160vh] flex-col justify-center px-6 py-28 lg:px-12"
    >
      <div className="sticky top-24 mx-auto w-full max-w-[1440px]">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
          {/* Left area left open so the 3D sports car fuel port + animated nozzle + hose particles stay center stage */}
          <div className="hidden lg:col-span-6 lg:flex flex-col justify-end min-h-[420px] pointer-events-none">
            <div className="max-w-md">
              {isComplete ? (
                <div className="nitro-panel rounded-xl p-5" style={{ borderColor: activeFuel.accentHex }}>
                  <div className="text-xs font-semibold tracking-[0.16em]" style={{ color: activeFuel.accentHex }}>
                    FULL CHARGE COMPLETE
                  </div>
                  <div className="mt-1 font-display text-4xl font-extrabold text-white">
                    READY FOR WHAT&apos;S NEXT?
                  </div>
                </div>
              ) : (
                <div className="nitro-panel-subtle rounded-xl p-4">
                  <div className="text-xs text-[#A0A0A0]">
                    Bay 01 Robotic Arm · {nozzleConnected ? 'Tank Locked & Pumping' : 'Standby in Holster'}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Interactive Fueling Console */}
          <div className="lg:col-span-6 xl:col-span-5 xl:col-start-8">
            <div className="mb-4 flex items-center gap-3 text-xs font-medium tracking-[0.18em] text-[#A0A0A0]">
              <span style={{ color: activeFuel.accentHex }}>05</span>
              <span aria-hidden="true">/</span>
              <span>INTERACTIVE FUELING EXPERIENCE</span>
            </div>

            <h2 className="font-display text-[clamp(2.5rem,4.6vw,4.25rem)] font-extrabold leading-[0.96] text-white">
              READY FOR{' '}
              <span style={{ color: activeFuel.accentHex }}>WHAT&apos;S NEXT?</span>
            </h2>

            <p className="mt-4 text-sm leading-relaxed text-[#C4C8D0] sm:text-base">
              Engage the automated Nitro bay nozzle below or scrub the timeline to watch the
              nozzle lock onto the vehicle, particles surge through the transparent pipe, and
              full vehicle illumination ignite.
            </p>

            {/* Interactive Digital Fueling Meter Card */}
            <div className="nitro-panel mt-6 rounded-xl p-6">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div>
                  <div className="text-xs text-[#A0A0A0]">Active Formula</div>
                  <div className="mt-0.5 font-heading text-base font-bold text-white">
                    {activeFuel.name}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-[#A0A0A0]">Pressure</div>
                  <div className="mt-0.5 font-mono-tabular text-base font-bold text-white">
                    {pressureBar} BAR
                  </div>
                </div>
              </div>

              {/* Primary Digital Meter Readout */}
              <div className="mt-5 grid grid-cols-2 gap-6">
                <div>
                  <div className="text-xs text-[#A0A0A0]">Fuel Delivered</div>
                  <div
                    className="mt-1 font-mono-tabular text-4xl font-bold tracking-tight"
                    style={{ color: activeFuel.accentHex }}
                  >
                    {liters}
                    <span className="ml-1.5 text-sm font-medium text-[#A0A0A0]">L</span>
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#A0A0A0]">Vehicle Charge</div>
                  <div className="mt-1 font-mono-tabular text-4xl font-bold tracking-tight text-white">
                    {String(chargePct).padStart(2, '0')}
                    <span className="ml-1 text-sm font-medium text-[#A0A0A0]">%</span>
                  </div>
                </div>
              </div>

              {/* Synchronized Transparent Pipe Particle Bar */}
              <div className="mt-5">
                <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full transition-all duration-100"
                    style={{
                      width: `${chargePct}%`,
                      backgroundColor: activeFuel.accentHex,
                    }}
                  />
                  {(isFuelingActive || (nozzleConnected && !isComplete)) && (
                    <div
                      aria-hidden="true"
                      className="animate-fuel-flow absolute inset-y-0 left-0 w-1/2"
                      style={{
                        background:
                          'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.85) 50%, transparent 100%)',
                      }}
                    />
                  )}
                </div>

                {/* Interactive Manual Scrubber */}
                <div className="mt-3 flex items-center gap-3">
                  <label htmlFor="fueling-scrubber" className="text-xs text-[#A0A0A0] whitespace-nowrap">
                    Manual Scrub
                  </label>
                  <input
                    id="fueling-scrubber"
                    type="range"
                    min={0}
                    max={100}
                    value={chargePct}
                    onChange={(e) => {
                      onFuelingActiveChange(false);
                      onFuelingProgressChange(Number(e.target.value) / 100);
                    }}
                    className="h-1.5 w-full cursor-pointer accent-[#00A8FF]"
                  />
                </div>
              </div>

              {/* 5-Step Sequence Checklist */}
              <ol className="mt-5 space-y-2 border-t border-white/10 pt-4">
                {FUELING_STAGES.map((stage) => {
                  const reached = fuelingProgress >= stage.threshold;
                  return (
                    <li
                      key={stage.id}
                      className={`flex items-center justify-between text-xs transition-colors ${
                        reached ? 'text-white' : 'text-[#737884]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <span
                          className="flex h-4 w-4 items-center justify-center rounded-full border text-[10px] font-mono-tabular"
                          style={{
                            borderColor: reached ? activeFuel.accentHex : 'rgba(255,255,255,0.2)',
                            backgroundColor: reached ? activeFuel.accentHex : 'transparent',
                            color: reached ? '#050505' : '#A0A0A0',
                          }}
                        >
                          {reached ? <Check className="h-2.5 w-2.5 stroke-[3]" /> : stage.id}
                        </span>
                        <span>{stage.label}</span>
                      </span>
                    </li>
                  );
                })}
              </ol>

              {/* Primary Interactive Controls */}
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleToggleFueling}
                  style={{
                    backgroundColor: isComplete ? '#FF5A1F' : activeFuel.accentHex,
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-md px-5 py-3 text-sm font-bold tracking-[0.04em] text-[#050505] transition-opacity hover:opacity-90 whitespace-nowrap cursor-pointer"
                >
                  {isComplete ? (
                    <>
                      <Zap className="h-4 w-4" />
                      <span>Refuel Again</span>
                    </>
                  ) : isFuelingActive ? (
                    <>
                      <Fuel className="h-4 w-4" />
                      <span>Pause Fueling</span>
                    </>
                  ) : (
                    <>
                      <Fuel className="h-4 w-4" />
                      <span>Connect &amp; Start Fueling</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleReset}
                  aria-label="Reset fueling simulation"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-white/15 bg-[#111111] text-[#A0A0A0] transition-colors hover:border-white/40 hover:text-white cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </div>

              {isComplete && (
                <button
                  type="button"
                  onClick={onContinueToFeatures}
                  className="mt-3 w-full rounded-md border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs font-semibold tracking-[0.08em] text-white transition-colors hover:border-[#00A8FF] hover:text-[#00A8FF] cursor-pointer"
                >
                  VEHICLE CHARGED — CONTINUE JOURNEY
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
