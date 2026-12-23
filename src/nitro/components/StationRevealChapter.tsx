import React, { useState } from 'react';
import { Lightbulb, Sparkles } from 'lucide-react';
import {
  NITRO_IMAGES,
  STATION_HOTSPOTS,
  StationLightingMode,
} from '../types';
import { ProjectedHotspot } from '../three/NitroWorldCanvas';

interface StationRevealChapterProps {
  lightingMode: StationLightingMode;
  onLightingModeChange: (mode: StationLightingMode) => void;
  hoveredDispenserId: string | null;
  projectedHotspots: ProjectedHotspot[];
  onHotspotHoverChange: (id: string | null) => void;
}

const LIGHTING_OPTIONS: { id: StationLightingMode; label: string; color: string }[] = [
  { id: 'midnight-blue', label: 'Electric Blue', color: '#00A8FF' },
  { id: 'nitro-amber', label: 'Nitro Orange', color: '#FF5A1F' },
  { id: 'stealth-carbon', label: 'Stealth Titanium', color: '#8C9BB0' },
];

export const StationRevealChapter: React.FC<StationRevealChapterProps> = ({
  lightingMode,
  onLightingModeChange,
  hoveredDispenserId,
  projectedHotspots,
  onHotspotHoverChange,
}) => {
  const [selectedHotspotId, setSelectedHotspotId] = useState<string>('canopy');

  const activeHotspot =
    STATION_HOTSPOTS.find((h) => h.id === selectedHotspotId) || STATION_HOTSPOTS[0];

  return (
    <section
      id="station"
      className="relative flex min-h-[155vh] flex-col justify-between px-6 py-28 lg:px-12"
    >
      {/* 3D-Projected Interactive Hotspots floating seamlessly over the live 3D Station */}
      <div className="pointer-events-none fixed inset-0 z-20 hidden md:block">
        {projectedHotspots.map((proj) => {
          if (!proj.visible) return null;
          const hs = STATION_HOTSPOTS.find((item) => item.id === proj.id);
          if (!hs) return null;
          const isSelected = selectedHotspotId === hs.id;

          return (
            <button
              key={hs.id}
              type="button"
              onClick={() => setSelectedHotspotId(hs.id)}
              onMouseEnter={() => {
                setSelectedHotspotId(hs.id);
                onHotspotHoverChange(hs.id);
              }}
              onMouseLeave={() => onHotspotHoverChange(null)}
              style={{
                transform: `translate3d(${proj.x}px, ${proj.y}px, 0) translate(-50%, -50%)`,
              }}
              className={`pointer-events-auto absolute top-0 left-0 flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors duration-150 cursor-pointer ${
                isSelected
                  ? 'border-[#00A8FF] bg-[#050505]/95 text-white'
                  : 'border-white/20 bg-[#0c0d10]/85 text-[#C4C8D0] hover:border-white/50 hover:text-white'
              }`}
            >
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: isSelected ? '#00A8FF' : '#FF5A1F' }}
              />
              <span className="whitespace-nowrap">{hs.category}</span>
            </button>
          );
        })}
      </div>

      {/* Main Architectural Narrative Overlay */}
      <div className="sticky top-24 mx-auto w-full max-w-[1440px]">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          {/* Top-Left Title & Lighting Control */}
          <div className="lg:col-span-5">
            <div className="mb-4 flex items-center gap-3 text-xs font-medium tracking-[0.18em] text-[#A0A0A0]">
              <span className="text-[#00A8FF]">03</span>
              <span aria-hidden="true">/</span>
              <span>EXPERIENCE NITRO</span>
            </div>

            <h2 className="font-display text-[clamp(2.5rem,4.8vw,4.5rem)] font-extrabold leading-[0.96] text-white">
              NOT JUST A STATION.
              <br />
              <span className="text-[#00A8FF]">A NEW STANDARD.</span>
            </h2>

            <p className="mt-5 max-w-md text-base leading-relaxed text-[#C4C8D0]">
              Discover a modern fueling environment designed around convenience, performance, and
              experience — framed in cantilevered titanium, acoustic glass, and adaptive lighting.
            </p>

            {/* Dynamic Station Lighting Controls */}
            <div className="mt-7">
              <div className="mb-2.5 flex items-center gap-2 text-xs font-medium text-[#A0A0A0]">
                <Lightbulb className="h-3.5 w-3.5 text-[#00A8FF]" />
                <span>Architectural Lighting Scene</span>
              </div>
              <div className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-white/10 bg-[#0b0c0f]/90 p-1">
                {LIGHTING_OPTIONS.map((opt) => {
                  const active = lightingMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onLightingModeChange(opt.id)}
                      className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-white/12 text-white'
                          : 'text-[#A0A0A0] hover:text-white'
                      }`}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: opt.color }}
                      />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {hoveredDispenserId && (
              <div className="mt-4 inline-flex items-center gap-2 text-xs font-medium text-[#00A8FF]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Inspecting 3D Dispenser {hoveredDispenserId.toUpperCase()}</span>
              </div>
            )}
          </div>

          {/* Right Column: Interactive Hotspot Inspector + Campaign Architectural Plate */}
          <div className="lg:col-span-4 lg:col-start-9 space-y-4">
            <div className="nitro-panel rounded-xl p-6">
              <div className="flex items-center justify-between gap-2 text-xs text-[#A0A0A0]">
                <span>{activeHotspot.category}</span>
                <span className="font-mono-tabular text-[#00A8FF]">{activeHotspot.metric}</span>
              </div>

              <h3 className="mt-2 font-heading text-xl font-bold text-white">
                {activeHotspot.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#A0A0A0]">
                {activeHotspot.summary}
              </p>

              {/* Selector tabs for mobile & keyboard accessibility */}
              <div className="mt-5 grid grid-cols-2 gap-1.5 border-t border-white/10 pt-4">
                {STATION_HOTSPOTS.map((hs) => {
                  const active = hs.id === activeHotspot.id;
                  return (
                    <button
                      key={hs.id}
                      type="button"
                      onClick={() => setSelectedHotspotId(hs.id)}
                      className={`rounded-md px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer truncate ${
                        active
                          ? 'bg-[#00A8FF]/18 text-white border border-[#00A8FF]/45'
                          : 'bg-white/[0.03] text-[#A0A0A0] border border-transparent hover:text-white'
                      }`}
                    >
                      {hs.category}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Architectural Campaign Reference Plate */}
            <figure className="nitro-panel overflow-hidden rounded-xl">
              <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#111111]">
                <img
                  src={NITRO_IMAGES.stationArchitecture}
                  alt="Cantilevered Nitro Station twilight architecture with illuminated bays"
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#050505]/90 via-[#050505]/30 to-transparent px-4 py-3">
                  <figcaption className="flex items-center justify-between text-xs text-[#C4C8D0]">
                    <span>Flagship Twilight Pavilion</span>
                    <span className="font-mono-tabular text-[#A0A0A0]">6 BAYS · 24/7</span>
                  </figcaption>
                </div>
              </div>
            </figure>
          </div>
        </div>
      </div>
    </section>
  );
};
