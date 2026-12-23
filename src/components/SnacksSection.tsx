import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { SnackBeverageItem } from '../../shared/types';
import { Coffee, UtensilsCrossed, Sparkles, CheckCircle2, XCircle, X, Check, Info } from 'lucide-react';
import { useModalScrollLock } from '../utils/modalScrollLock';

interface SnacksSectionProps {
  snacks: SnackBeverageItem[];
  isLoading: boolean;
  error: string | null;
}

export const SnacksSection: React.FC<SnacksSectionProps> = ({
  snacks,
  isLoading,
  error
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [activeSnackModal, setActiveSnackModal] = useState<SnackBeverageItem | null>(null);

  useModalScrollLock(Boolean(activeSnackModal));

  useEffect(() => {
    if (!activeSnackModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveSnackModal(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeSnackModal]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    snacks.forEach((s) => set.add(s.category));
    return ['All', ...Array.from(set)];
  }, [snacks]);

  const filteredItems = useMemo(() => {
    if (selectedCategory === 'All') return snacks;
    return snacks.filter((s) => s.category === selectedCategory);
  }, [snacks, selectedCategory]);

  return (
    <section id="snacks" className="py-16 md:py-24 bg-[#141011] border-t border-[#C9A96E]/20 relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-8 gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#C9A96E]">
              Refreshments Lounge
            </span>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-[#FAF7F2] tracking-tight mt-1">
              Snacks & Beverages
            </h2>
            <p className="text-[#A3988F] text-sm sm:text-base mt-2 max-w-2xl">
              Fuel your gaming sessions with chilled refreshments, iced coffee, energy drinks, and freshly prepared hot snacks delivered right to your station.
            </p>
          </div>

          {/* Category Filter Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-2 md:pb-0 scrollbar-none self-start md:self-auto">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-[#7A1224] text-[#FAF7F2] border border-[#C9A96E]/55 font-bold'
                    : 'bg-[#1D1618] text-[#D8CFC4] hover:bg-[#261D20] hover:text-[#FAF7F2] border border-[#2E2427]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Loading State */}
        {isLoading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="rounded-xl border border-[#2E2427] bg-[#1A1415] p-4 animate-pulse">
                <div className="h-40 bg-[#261D20] rounded-lg mb-4"></div>
                <div className="h-5 bg-[#261D20] rounded w-2/3 mb-2"></div>
                <div className="h-4 bg-[#261D20] rounded w-1/3 mb-4"></div>
                <div className="h-10 bg-[#261D20] rounded"></div>
              </div>
            ))}
          </div>
        )}

        {/* Error State */}
        {error && !isLoading && (
          <div className="p-6 rounded-xl bg-[#2A1016] border border-[#9E2A3B]/50 text-center">
            <p className="text-[#F2C6CD] text-sm">{error}</p>
          </div>
        )}

        {/* Snacks Grid */}
        {!isLoading && !error && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {filteredItems.map((item) => {
              const isSelected = selectedItemId === item.id;

              return (
                <div
                  key={item.id}
                  onClick={() => setActiveSnackModal(item)}
                  className={`group flex flex-col justify-between rounded-xl border transition-all duration-300 overflow-hidden shadow-md cursor-pointer ${
                    isSelected
                      ? 'border-[#C9A96E] bg-[#241216] ring-1 ring-[#C9A96E]/40'
                      : 'border-[#2E2427] bg-[#1A1415] hover:border-[#C9A96E]/60 hover:bg-[#1E1719]'
                  }`}
                >
                  {/* Product Image */}
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#110D0E]">
                    <img
                      src={item.image}
                      alt={item.name}
                      className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500 filter brightness-95"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#110D0E]/85 via-[#110D0E]/20 to-transparent" />

                    {/* Category Pill */}
                    <span className="absolute top-2.5 left-2.5 text-[10px] font-bold px-2 py-0.5 rounded bg-[#141011]/90 text-[#EAE0CE] border border-[#C9A96E]/30">
                      {item.category}
                    </span>

                    {/* Status Indicator */}
                    <div className="absolute top-2.5 right-2.5">
                      {isSelected ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#110D0E] bg-[#C9A96E] px-2 py-0.5 rounded-full shadow-sm">
                          <Check className="w-2.5 h-2.5" />
                          Selected
                        </span>
                      ) : item.isAvailable ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-300 bg-emerald-950 border border-emerald-800/80 px-2 py-0.5 rounded-full">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                          Available
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#E8A3AE] bg-[#2A1016] border border-[#9E2A3B]/50 px-2 py-0.5 rounded-full">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#C44558]"></span>
                          Out of Stock
                        </span>
                      )}
                    </div>

                    {item.servingSize && (
                      <span className="absolute bottom-2 left-2.5 text-[11px] font-medium text-[#D8CFC4] bg-[#141011]/90 px-2 py-0.5 rounded border border-[#2E2427]">
                        {item.servingSize}
                      </span>
                    )}
                  </div>

                  {/* Content */}
                  <div className="p-4 flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-[#FAF7F2] group-hover:text-[#DFC798] transition-colors line-clamp-1">
                        {item.name}
                      </h3>
                      <p className="text-xs text-[#A3988F] mt-1 line-clamp-2 leading-relaxed">
                        {item.description}
                      </p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-[#2E2427] flex items-center justify-between">
                      <div>
                        <span className="text-[10px] uppercase font-semibold text-[#7A6F69] block">
                          Price
                        </span>
                        <span className="text-base font-extrabold text-[#DFC798]">
                          ₹{item.price}
                        </span>
                      </div>

                      <span className="text-[11px] font-semibold text-[#DFC798] bg-[#241B15] px-2.5 py-1 rounded border border-[#C9A96E]/30">
                        {isSelected ? '✓ Selected' : 'View Details'}
                      </span>
                    </div>
                  </div>

                </div>
              );
            })}
          </div>
        )}

      </div>

      {/* Snack Selection Modal Overlay (Global Overlay System) */}
      {activeSnackModal && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeSnackModal.name}
          className="fixed inset-0 w-screen h-screen min-h-[100dvh] z-[999] flex items-center justify-center p-3 sm:p-4 md:p-6 bg-[#110D0E]/80 backdrop-blur-md transition-all select-none overscroll-none"
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            width: '100vw',
            height: '100dvh',
          }}
          onClick={() => setActiveSnackModal(null)}
        >
          <div
            className="relative w-full max-w-[96%] sm:max-w-md h-[92vh] max-h-[88vh] bg-[#FAF7F2] rounded-2xl sm:rounded-3xl border border-[#E5DCCB] shadow-2xl flex flex-col overflow-hidden antialiased select-auto pointer-events-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-[#E5DCCB] flex items-center justify-between bg-white shrink-0">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-8 h-8 rounded-xl bg-[#F7ECEE] border border-[#D9B4BC] flex items-center justify-center text-[#7A1224] shrink-0">
                  {activeSnackModal.category === 'Quick Bites' || activeSnackModal.category === 'Snacks' ? (
                    <UtensilsCrossed className="w-4 h-4" />
                  ) : (
                    <Coffee className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm sm:text-base font-bold text-[#181312] truncate">
                    {activeSnackModal.name}
                  </h3>
                  <p className="text-[11px] text-[#6B5F58] truncate">
                    {activeSnackModal.category} {activeSnackModal.servingSize ? `• ${activeSnackModal.servingSize}` : ''}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveSnackModal(null)}
                className="p-1.5 rounded-xl text-[#7A6F69] hover:text-[#181312] hover:bg-[#F3EEE5] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="flex-1 overflow-y-auto overscroll-contain min-h-0 p-4 sm:p-6 space-y-4 bg-[#FAF7F2]">
              <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#F3EEE5] shadow-sm border border-[#E5DCCB]">
                <img
                  src={activeSnackModal.image}
                  alt={activeSnackModal.name}
                  className="w-full h-full object-cover object-center"
                />
                <span className="absolute top-2.5 left-2.5 text-[10px] font-bold px-2 py-0.5 rounded-md bg-white/95 text-[#181312] border border-[#E5DCCB] shadow-sm">
                  {activeSnackModal.category}
                </span>
                <span className="absolute top-2.5 right-2.5 text-xs font-extrabold px-2.5 py-0.5 rounded-md bg-[#7A1224] text-[#FAF7F2] border border-[#C9A96E]/45 shadow-sm">
                  ₹{activeSnackModal.price}
                </span>
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#94743B] mb-1">
                  Item Description
                </h4>
                <p className="text-xs sm:text-sm text-[#5A504B] leading-relaxed">
                  {activeSnackModal.description}
                </p>
              </div>

              {activeSnackModal.servingSize && (
                <div className="p-3 rounded-xl bg-white border border-[#E5DCCB] flex items-center justify-between text-xs">
                  <span className="text-[#6B5F58] font-medium">Serving Size:</span>
                  <span className="font-bold text-[#181312]">{activeSnackModal.servingSize}</span>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="shrink-0 p-3.5 sm:p-4 border-t border-[#E5DCCB] bg-white flex items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedItemId(activeSnackModal.id);
                  setActiveSnackModal(null);
                }}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-[#FAF7F2] bg-[#7A1224] hover:bg-[#5E0D1B] border border-[#C9A96E]/40 transition-all cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{selectedItemId === activeSnackModal.id ? '✓ Selected (Saved)' : 'Select Snack'}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSnackModal(null)}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-[#5A504B] hover:bg-[#F3EEE5] border border-[#E5DCCB] transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </section>
  );
};
