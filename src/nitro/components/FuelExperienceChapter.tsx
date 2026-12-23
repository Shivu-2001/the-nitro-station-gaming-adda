import React, { useState } from 'react';
import { ArrowRight, Flame, Gauge } from 'lucide-react';
import { FUEL_PRODUCTS, FuelProductId, NITRO_IMAGES } from '../types';

interface FuelExperienceChapterProps {
  selectedFuelId: FuelProductId;
  onSelectFuel: (id: FuelProductId) => void;
  onProceedToFueling: () => void;
}

export const FuelExperienceChapter: React.FC<FuelExperienceChapterProps> = ({
  selectedFuelId,
  onSelectFuel,
  onProceedToFueling,
}) => {
  const [hoveredFuelId, setHoveredFuelId] = useState<FuelProductId | null>(null);

  const displayFuel =
    FUEL_PRODUCTS.find((f) => f.id === (hoveredFuelId ?? selectedFuelId)) || FUEL_PRODUCTS[0];

  return (
    <section
      id="fuels"
      className="relative flex min-h-[155vh] flex-col justify-center px-6 py-28 lg:px-12"
    >
      <div className="sticky top-24 mx-auto w-full max-w-[1440px]">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
          {/* Left Zone intentionally kept open so the live rotating 3D Dispenser & glass particle conduit shine */}
          <div className="hidden lg:col-span-5 lg:flex flex-col justify-end min-h-[420px] pointer-events-none">
            <div className="pointer-events-auto max-w-xs nitro-panel-subtle rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#A0A0A0]">
                <span>Bay 01 Live Conduit</span>
                <span
                  className="font-mono-tabular font-semibold"
                  style={{ color: displayFuel.accentHex }}
                >
                  {displayFuel.specs.ratingValue}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#A0A0A0]">
                Hover or select any grade on the right to morph the 3D dispenser spectrum and
                conduit flow speed in real time.
              </p>
            </div>
          </div>

          {/* Right Interactive Product Showcase Column */}
          <div className="lg:col-span-7">
            <div className="mb-4 flex items-center gap-3 text-xs font-medium tracking-[0.18em] text-[#A0A0A0]">
              <span style={{ color: displayFuel.accentHex }}>04</span>
              <span aria-hidden="true">/</span>
              <span>NITRO FUEL EXPERIENCE</span>
            </div>

            <h2 className="font-display text-[clamp(2.5rem,4.8vw,4.5rem)] font-extrabold leading-[0.96] text-white">
              ENGINEERED FOR{' '}
              <span style={{ color: displayFuel.accentHex }}>EVERY JOURNEY.</span>
            </h2>

            {/* Horizontal Product Category Selector Strip */}
            <div
              role="tablist"
              aria-label="Nitro fuel product categories"
              className="mt-7 grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4"
            >
              {FUEL_PRODUCTS.map((product) => {
                const isSelected = selectedFuelId === product.id;
                const isHovered = hoveredFuelId === product.id;
                const isLit = isSelected || isHovered;
                return (
                  <button
                    key={product.id}
                    role="tab"
                    aria-selected={isSelected}
                    type="button"
                    onClick={() => onSelectFuel(product.id)}
                    onMouseEnter={() => {
                      setHoveredFuelId(product.id);
                      onSelectFuel(product.id);
                    }}
                    onMouseLeave={() => setHoveredFuelId(null)}
                    style={{
                      borderColor: isLit ? product.accentHex : 'rgba(255,255,255,0.1)',
                      boxShadow: isLit
                        ? `0 0 28px -10px rgba(${product.accentRgb}, 0.65)`
                        : 'none',
                    }}
                    className="group relative flex flex-col justify-between rounded-xl border bg-[#0d0e12]/90 p-4 text-left transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#00A8FF]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: product.accentHex }}
                      />
                      <span className="font-mono-tabular text-[11px] text-[#A0A0A0] whitespace-nowrap">
                        {product.specs.ratingValue}
                      </span>
                    </div>

                    <div className="mt-4">
                      <div className="font-heading text-sm font-bold text-white">
                        {product.name}
                      </div>
                      <div className="mt-1 text-xs text-[#A0A0A0]">{product.grade}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Product Engineering Detail Panel */}
            <div
              className="nitro-panel mt-5 rounded-xl p-6 transition-colors duration-200"
              style={{ borderColor: `rgba(${displayFuel.accentRgb}, 0.35)` }}
            >
              <div className="grid grid-cols-1 gap-6 md:grid-cols-12 md:items-center">
                <div className="md:col-span-7">
                  <div className="flex items-center gap-2 text-xs text-[#A0A0A0]">
                    <Flame className="h-3.5 w-3.5" style={{ color: displayFuel.accentHex }} />
                    <span>{displayFuel.grade}</span>
                    <span aria-hidden="true">·</span>
                    <span>Zero-Vapor Delivery</span>
                  </div>

                  <h3 className="mt-2 font-heading text-2xl font-bold text-white">
                    {displayFuel.name}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#C4C8D0]">
                    {displayFuel.description}
                  </p>

                  {/* Precision Spec Strip */}
                  <div className="mt-5 grid grid-cols-2 gap-4 border-t border-white/10 pt-5 sm:grid-cols-4">
                    <div>
                      <div className="text-[11px] text-[#A0A0A0]">
                        {displayFuel.specs.ratingLabel}
                      </div>
                      <div
                        className="mt-0.5 font-mono-tabular text-sm font-bold"
                        style={{ color: displayFuel.accentHex }}
                      >
                        {displayFuel.specs.ratingValue}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#A0A0A0]">Flow Rate</div>
                      <div className="mt-0.5 font-mono-tabular text-sm font-bold text-white">
                        {displayFuel.specs.flowRate}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#A0A0A0]">Output Gain</div>
                      <div className="mt-0.5 font-mono-tabular text-sm font-bold text-white">
                        {displayFuel.specs.efficiencyGain}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#A0A0A0]">Purity</div>
                      <div className="mt-0.5 font-mono-tabular text-sm font-bold text-white">
                        {displayFuel.specs.depositControl}
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 flex flex-wrap items-center gap-4">
                    <button
                      type="button"
                      onClick={onProceedToFueling}
                      style={{ backgroundColor: displayFuel.accentHex }}
                      className="inline-flex items-center gap-2 rounded-md px-5 py-2.5 text-xs font-bold tracking-[0.06em] text-[#050505] transition-opacity duration-200 hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Gauge className="h-4 w-4" />
                      <span>TEST THIS GRADE IN BAY 01</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Macro Industrial Dispenser Visual */}
                <div className="md:col-span-5">
                  <div className="relative aspect-[4/3] overflow-hidden rounded-lg border border-white/10 bg-[#111111]">
                    <img
                      src={NITRO_IMAGES.dispenserDetail}
                      alt="Precision matte carbon and brushed titanium Nitro fuel nozzle with illuminated glass energy conduit"
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background: `linear-gradient(135deg, rgba(${displayFuel.accentRgb}, 0.16) 0%, transparent 55%, rgba(5,5,5,0.7) 100%)`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
