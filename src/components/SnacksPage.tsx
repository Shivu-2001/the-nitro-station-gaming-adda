import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { SnackBeverageItem } from '../../shared/types';
import { ArrowLeft, Check, X, Info } from 'lucide-react';
import { FadeInSection } from './FadeInSection';
import { useModalScrollLock } from '../utils/modalScrollLock';

interface SnacksPageProps {
  snacks: SnackBeverageItem[];
  isLoading: boolean;
  error: string | null;
  onBackToHome: () => void;
}

export const SnacksPage: React.FC<SnacksPageProps> = ({
  snacks,
  isLoading,
  error,
  onBackToHome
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
    <div className="bg-[#131311]/45 text-[#FFFFFF] min-h-screen">
      {/* OBSIDIAN HEADER BAND */}
      <div className="relative bg-[#0C0C0A]/40 text-[#FFFFFF] border-b border-white/[0.08] overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 52% 60% at 15% 0%, rgba(241,84,25,0.10) 0%, transparent 64%), radial-gradient(ellipse 48% 55% at 85% 15%, rgba(119,231,254,0.08) 0%, transparent 66%)'
          }}
        />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <FadeInSection>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 text-left">
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={onBackToHome}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#77E7FE] hover:text-[#FFFFFF] transition-colors mb-1 cursor-pointer touch-manipulation"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Home</span>
                </button>
                <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold text-[#FFFFFF] tracking-tight">
                  Snacks &amp; Beverages
                </h2>
                <p className="text-[#C2C4C8] text-sm sm:text-base pt-1">
                  Refreshments and quick bites served right at your gaming station.
                </p>
              </div>

              {/* Category Filter Tabs */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0 self-start md:self-auto">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    aria-pressed={selectedCategory === cat}
                    className={`min-h-[42px] px-4 rounded-xl text-xs font-semibold uppercase tracking-wider whitespace-nowrap transition-all cursor-pointer touch-manipulation ${
                      selectedCategory === cat
                        ? 'bg-[#F15419] text-[#FFFFFF] shadow-[0_8px_20px_-8px_rgba(241,84,25,0.5)]'
                        : 'bg-[#202020] text-[#C2C4C8] hover:text-[#FFFFFF] hover:border-[#77E7FE]/40 border border-white/[0.08]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          </FadeInSection>
        </div>
      </div>

      {/* DARK CHARCOAL MENU SECTION */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8">
        {/* Loading State */}
        {isLoading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="rounded-2xl bg-[#202020] border border-white/[0.08] p-4 animate-pulse">
                <div className="h-44 bg-[#2A2A2A] rounded-xl mb-4" />
                <div className="h-5 bg-[#2A2A2A] rounded w-2/3 mb-2" />
                <div className="h-4 bg-[#2A2A2A] rounded w-1/3 mb-4" />
                <div className="h-10 bg-[#2A2A2A] rounded-xl" />
              </div>
            ))}
          </div>
        )}

        {/* Error State */}
        {error && !isLoading && (
          <div className="p-6 rounded-2xl bg-[#202020] border border-[#F15419]/50 text-center text-[#C2C4C8]">
            <p className="text-sm font-medium">{error}</p>
          </div>
        )}

        {/* Items Grid */}
        {!isLoading && !error && (
          <FadeInSection delayMs={80}>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6">
              {filteredItems.map((item) => {
                const isSelected = selectedItemId === item.id;

                return (
                  <article
                    key={item.id}
                    onClick={() => setActiveSnackModal(item)}
                    className={`group rounded-2xl bg-[#202020] text-[#FFFFFF] border transition-all duration-200 cursor-pointer overflow-hidden flex flex-col justify-between text-left ${
                      isSelected
                        ? 'border-[#77E7FE] ring-1 ring-[#77E7FE]/45 shadow-[0_20px_40px_-18px_rgba(119,231,254,0.22)]'
                        : 'border-white/[0.08] shadow-[0_14px_30px_-16px_rgba(0,0,0,0.75)] hover:border-[#77E7FE]/40 hover:-translate-y-1'
                    }`}
                  >
                    <div>
                      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#0C0C0A]">
                        <img
                          src={item.image}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#0C0C0A]/78 via-transparent to-transparent pointer-events-none" />
                        <span className="absolute bottom-3 left-3 text-sm font-bold text-[#F15419] bg-[#0C0C0A]/92 px-3 py-1 rounded-lg border border-[#F15419]/35 font-mono tabular-nums backdrop-blur-md">
                          ₹{item.price}
                        </span>

                        {!item.isAvailable && (
                          <span className="absolute top-3 right-3 text-[10px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-md bg-[#F15419] text-[#FFFFFF]">
                            Out of Stock
                          </span>
                        )}
                      </div>

                      <div className="p-4 sm:p-5 space-y-1.5">
                        <span className="text-[11px] font-semibold text-[#77E7FE] uppercase tracking-wider block font-mono">
                          {item.category}
                        </span>
                        <h3 className="font-display text-lg font-bold text-[#FFFFFF] line-clamp-1">
                          {item.name}
                        </h3>
                        <p className="text-xs sm:text-sm text-[#C2C4C8] leading-relaxed line-clamp-2">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    <div className="p-4 sm:p-5 pt-0 mt-2 flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveSnackModal(item);
                        }}
                        className="flex-1 min-h-[42px] rounded-xl text-xs font-semibold text-[#FFFFFF] bg-[#0C0C0A] hover:bg-[#141412] border border-white/[0.10] hover:border-[#77E7FE]/45 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Info className="w-3.5 h-3.5 text-[#77E7FE]" />
                        <span>Details</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedItemId(isSelected ? null : item.id);
                        }}
                        className={`flex-1 min-h-[42px] rounded-xl text-xs font-semibold uppercase tracking-wider transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                          isSelected
                            ? 'bg-[#77E7FE] text-[#0C0C0A]'
                            : 'bg-[#F15419] hover:bg-[#D8450E] text-[#FFFFFF]'
                        }`}
                      >
                        {isSelected ? (
                          <>
                            <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                            <span>Saved</span>
                          </>
                        ) : (
                          <span>Select</span>
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </FadeInSection>
        )}
      </div>

      {/* SNACK DETAIL MODAL */}
      {activeSnackModal && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeSnackModal.name}
          className="fixed inset-0 w-screen h-screen min-h-[100dvh] z-[99999] flex items-center justify-center p-3 sm:p-4 bg-[#000000]/82 backdrop-blur-md transition-all select-none overscroll-none"
          onClick={() => setActiveSnackModal(null)}
        >
          <div
            className="relative w-full max-w-sm bg-[#141412] text-[#FFFFFF] rounded-2xl border border-[#77E7FE]/30 shadow-2xl flex flex-col overflow-hidden antialiased select-auto pointer-events-auto my-auto text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-white/[0.08] flex items-center justify-between bg-[#0C0C0A]">
              <h3 className="font-display text-base font-bold text-[#FFFFFF]">{activeSnackModal.name}</h3>
              <button
                type="button"
                onClick={() => setActiveSnackModal(null)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#C2C4C8] hover:bg-[#202020] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-3.5 bg-[#141412]">
              <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#0C0C0A] border border-white/[0.08]">
                <img
                  src={activeSnackModal.image}
                  alt={activeSnackModal.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <span className="absolute bottom-2.5 left-2.5 text-sm font-bold px-3 py-1 rounded-lg bg-[#0C0C0A]/92 text-[#F15419] border border-[#F15419]/35 font-mono tabular-nums backdrop-blur-md">
                  ₹{activeSnackModal.price}
                </span>
              </div>
              <div>
                <span className="text-[11px] font-semibold uppercase text-[#77E7FE] tracking-wider block font-mono">
                  {activeSnackModal.category}
                </span>
                <p className="text-sm text-[#C2C4C8] mt-1.5 leading-relaxed">
                  {activeSnackModal.description}
                </p>
              </div>
            </div>

            <div className="p-4 border-t border-white/[0.08] bg-[#202020]">
              <button
                type="button"
                onClick={() => {
                  setSelectedItemId(activeSnackModal.id);
                  setActiveSnackModal(null);
                }}
                className="w-full min-h-[46px] rounded-xl font-semibold text-xs sm:text-sm text-[#FFFFFF] bg-[#F15419] hover:bg-[#D8450E] flex items-center justify-center gap-2 transition-colors cursor-pointer uppercase tracking-wider"
              >
                <Check className="w-4 h-4 text-[#FFFFFF]" />
                <span>Select Refreshment</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
