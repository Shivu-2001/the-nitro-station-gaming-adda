import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { GamingExperience } from '../../shared/types';
import {
  Monitor,
  Gauge,
  Glasses,
  CheckCircle2,
  ArrowRight,
  Check,
  X,
  CalendarCheck,
  Info
} from 'lucide-react';
import { FadeInSection } from './FadeInSection';
import { useModalScrollLock } from '../utils/modalScrollLock';

import ps5ShowroomImg from '../assets/images/exp_ps5_showroom_1795117427188.jpg';
import racingShowroomImg from '../assets/images/exp_racing_showroom_1795117426581.jpg';
import vrShowroomImg from '../assets/images/exp_vr_showroom_1795117472793.jpg';

interface ExperiencesPageProps {
  experiences: GamingExperience[];
  isLoading: boolean;
  error: string | null;
  onOpenBooking: (experienceId?: string, gameId?: string) => void;
  onViewGamesForExperience: (experienceSlug: 'ps5' | 'racing' | 'vr') => void;
}

export const ExperiencesPage: React.FC<ExperiencesPageProps> = ({
  experiences,
  isLoading,
  error,
  onOpenBooking,
  onViewGamesForExperience
}) => {
  const [selectedSlug, setSelectedSlug] = useState<string>('ps5-gaming');
  const [activeExpModal, setActiveExpModal] = useState<GamingExperience | null>(null);

  useModalScrollLock(Boolean(activeExpModal));

  useEffect(() => {
    if (!activeExpModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveExpModal(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeExpModal]);

  const getSlugKey = (slug: string): 'ps5' | 'racing' | 'vr' => {
    if (slug.includes('racing')) return 'racing';
    if (slug.includes('vr')) return 'vr';
    return 'ps5';
  };

  const getFallbackImage = (slug: string): string => {
    const key = getSlugKey(slug);
    if (key === 'racing') return racingShowroomImg;
    if (key === 'vr') return vrShowroomImg;
    return ps5ShowroomImg;
  };

  const resolveExperienceImage = (exp: GamingExperience): string => {
    if (exp.image && !exp.image.includes('unsplash.com')) {
      return exp.image;
    }
    return getFallbackImage(exp.slug);
  };

  const getIcon = (slug: string) => {
    const key = getSlugKey(slug);
    if (key === 'racing') return <Gauge className="w-5 h-5 text-[#F15419]" />;
    if (key === 'vr') return <Glasses className="w-5 h-5 text-[#77E7FE]" />;
    return <Monitor className="w-5 h-5 text-[#77E7FE]" />;
  };

  return (
    <div className="bg-transparent text-[#FFFFFF] min-h-screen">
      {/* OBSIDIAN SHOWROOM HEADER */}
      <div className="relative bg-[#0C0C0A]/40 border-b border-white/[0.08] overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 56% 62% at 18% 0%, rgba(241,84,25,0.12) 0%, transparent 64%), radial-gradient(ellipse 52% 58% at 84% 12%, rgba(119,231,254,0.09) 0%, transparent 66%)'
          }}
        />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <FadeInSection>
            <div className="max-w-2xl text-left space-y-2.5">
              <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#77E7FE] block">
                Curated Gaming Stations
              </span>
              <h2
                className="font-display text-3xl sm:text-5xl font-bold text-[#FFFFFF] tracking-tight"
                style={{ textWrap: 'balance' }}
              >
                Gaming Experiences
              </h2>
              <p className="text-[#C2C4C8] text-sm sm:text-base pt-1 leading-relaxed">
                Explore hardware specifications across our PlayStation 5, Racing Simulator, and VR setups, then reserve your preferred bay.
              </p>
            </div>
          </FadeInSection>
        </div>
      </div>

      {/* Loading State */}
      {isLoading && (
        <div className="bg-[#131311]/45 py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="rounded-2xl bg-[#202020] border border-white/[0.08] p-6 animate-pulse grid grid-cols-1 lg:grid-cols-12 gap-6"
              >
                <div className="lg:col-span-7 aspect-[16/10] bg-[#2A2A2A] rounded-xl" />
                <div className="lg:col-span-5 space-y-4 my-auto">
                  <div className="h-7 bg-[#2A2A2A] rounded w-1/2" />
                  <div className="h-4 bg-[#2A2A2A] rounded w-full" />
                  <div className="h-12 bg-[#2A2A2A] rounded-xl" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Error State */}
      {error && !isLoading && (
        <div className="bg-[#131311]/45 py-16 px-4">
          <div className="max-w-3xl mx-auto p-6 rounded-2xl bg-[#202020] border border-[#F15419]/50 text-center text-[#C2C4C8]">
            <p className="text-sm font-medium">{error}</p>
          </div>
        </div>
      )}

      {/* LAYERED TONAL DARK CINEMATIC EXPERIENCE BANDS */}
      {!isLoading && !error && (
        <div>
          {experiences.map((exp, idx) => {
            const slugKey = getSlugKey(exp.slug);
            const isSelected = selectedSlug === exp.slug;
            const imgSrc = resolveExperienceImage(exp);
            const isObsidianBand = idx % 2 === 1;

            return (
              <section
                key={exp.id}
                className={`py-14 sm:py-20 border-b border-white/[0.08] ${
                  isObsidianBand
                    ? 'bg-[#0C0C0A]/30 text-[#FFFFFF]'
                    : 'bg-[#131311]/45 text-[#FFFFFF]'
                }`}
              >
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                  <FadeInSection delayMs={60}>
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center text-left">
                      {/* Large Cinematic Image Frame */}
                      <div
                        className={`lg:col-span-7 ${isObsidianBand ? 'lg:order-2' : 'lg:order-1'}`}
                      >
                        <div
                          onClick={() => setActiveExpModal(exp)}
                          className={`group relative aspect-[16/10] w-full rounded-2xl overflow-hidden bg-[#0C0C0A] border cursor-pointer transition-all duration-300 ${
                            isSelected
                              ? 'border-[#77E7FE] shadow-[0_24px_54px_-18px_rgba(119,231,254,0.22)]'
                              : 'border-white/[0.10] shadow-[0_20px_48px_-20px_rgba(0,0,0,0.8)] hover:border-[#77E7FE]/45'
                          }`}
                        >
                          <img
                            src={imgSrc}
                            alt={exp.name}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              const fallback = getFallbackImage(exp.slug);
                              if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                            }}
                            className="w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-[1.04]"
                          />
                          <div
                            aria-hidden="true"
                            className="absolute inset-0 pointer-events-none"
                            style={{
                              background:
                                'radial-gradient(ellipse 65% 65% at 14% 18%, rgba(241,84,25,0.18) 0%, transparent 56%), radial-gradient(ellipse 65% 65% at 88% 82%, rgba(119,231,254,0.16) 0%, transparent 58%)'
                            }}
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#0C0C0A]/88 via-transparent to-transparent pointer-events-none" />

                          <div className="absolute bottom-4 left-4 right-4 sm:bottom-5 sm:left-5 sm:right-5 flex flex-wrap items-center justify-between gap-2.5">
                            <span className="text-base sm:text-lg font-bold text-[#F15419] bg-[#0C0C0A]/92 px-4 py-1.5 rounded-lg border border-[#F15419]/35 font-mono tabular-nums backdrop-blur-md">
                              {exp.pricingReference.formatted}
                            </span>

                            {isSelected ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0C0C0A] bg-[#77E7FE] px-3.5 py-1.5 rounded-lg shadow-sm">
                                <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                                <span>Selected</span>
                              </span>
                            ) : (
                              <span className="text-xs font-semibold text-[#77E7FE] bg-[#0C0C0A]/88 px-3.5 py-1.5 rounded-lg border border-[#77E7FE]/30 backdrop-blur-md">
                                {exp.availableEquipmentCount}{' '}
                                {exp.availableEquipmentCount === 1 ? 'Station' : 'Stations'} Ready
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Editorial Content & Action Block */}
                      <div
                        className={`lg:col-span-5 space-y-5 ${isObsidianBand ? 'lg:order-1' : 'lg:order-2'}`}
                      >
                        <div className="flex items-center gap-3.5">
                          <span className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 bg-[#202020] border border-white/[0.10]">
                            {getIcon(exp.slug)}
                          </span>
                          <div>
                            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#77E7FE] block">
                              {exp.tagline}
                            </span>
                            <h3 className="font-display text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight text-[#FFFFFF]">
                              {exp.name}
                            </h3>
                          </div>
                        </div>

                        <p className="text-sm sm:text-base leading-relaxed text-[#C2C4C8]">
                          {exp.description}
                        </p>

                        {/* Hardware Highlights */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-white/[0.08]">
                          {exp.features.slice(0, 4).map((feat, fIdx) => (
                            <div
                              key={fIdx}
                              className="flex items-start gap-2 text-xs sm:text-sm font-medium text-[#FFFFFF]/90"
                            >
                              <CheckCircle2 className="w-4 h-4 text-[#77E7FE] shrink-0 mt-0.5" />
                              <span>{feat}</span>
                            </div>
                          ))}
                        </div>

                        {/* Actions */}
                        <div className="pt-2 flex flex-col sm:flex-row gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSlug(exp.slug);
                              onOpenBooking(exp.id);
                            }}
                            className="flex-1 min-h-[50px] px-6 rounded-xl font-semibold text-sm text-[#FFFFFF] bg-[#F15419] hover:bg-[#D8450E] shadow-[0_12px_26px_-10px_rgba(241,84,25,0.5)] transition-all cursor-pointer active:scale-[0.98] touch-manipulation flex items-center justify-center gap-2 uppercase tracking-wider"
                          >
                            <CalendarCheck className="w-4 h-4 text-[#FFFFFF] shrink-0" />
                            <span>Book {exp.name}</span>
                          </button>

                          <div className="flex gap-2.5">
                            <button
                              type="button"
                              onClick={() => setActiveExpModal(exp)}
                              className="min-h-[50px] px-4 rounded-xl font-semibold text-xs sm:text-sm transition-colors cursor-pointer flex items-center justify-center gap-1.5 border text-[#FFFFFF] bg-[#202020] hover:bg-[#2A2A2A] border-white/[0.10] hover:border-[#77E7FE]/45"
                            >
                              <Info className="w-4 h-4 text-[#77E7FE] shrink-0" />
                              <span>Specs</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => onViewGamesForExperience(slugKey)}
                              className="min-h-[50px] px-4 rounded-xl font-semibold text-xs sm:text-sm transition-colors cursor-pointer flex items-center justify-center gap-1.5 border text-[#FFFFFF] bg-[#202020] hover:bg-[#2A2A2A] border-white/[0.10] hover:border-[#77E7FE]/45"
                            >
                              <span>Games</span>
                              <ArrowRight className="w-4 h-4 text-[#77E7FE] shrink-0" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </FadeInSection>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* EXPERIENCE SPECIFICATION MODAL */}
      {activeExpModal && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeExpModal.name}
          className="fixed inset-0 w-screen h-screen min-h-[100dvh] z-[99999] flex items-center justify-center p-3 sm:p-5 bg-[#000000]/82 backdrop-blur-md transition-all select-none overscroll-none"
          onClick={() => setActiveExpModal(null)}
        >
          <div
            className="relative w-full max-w-lg sm:max-w-xl max-h-[88dvh] bg-[#141412] text-[#FFFFFF] rounded-2xl border border-white/[0.12] shadow-[0_28px_64px_rgba(0,0,0,0.9)] flex flex-col overflow-hidden antialiased select-auto pointer-events-auto my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between bg-[#0C0C0A] shrink-0">
              <div className="flex items-center gap-3 min-w-0 flex-1 text-left">
                <div className="w-10 h-10 rounded-xl bg-[#202020] border border-white/[0.10] flex items-center justify-center shrink-0">
                  {getIcon(activeExpModal.slug)}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-base sm:text-lg font-bold text-[#FFFFFF] truncate">
                    {activeExpModal.name}
                  </h3>
                  <p className="text-xs font-medium text-[#77E7FE] truncate font-mono">
                    {activeExpModal.pricingReference.formatted} · {activeExpModal.availableEquipmentCount} Stations Active
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveExpModal(null)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#C2C4C8] hover:bg-[#202020] hover:text-[#FFFFFF] transition-colors cursor-pointer shrink-0"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="flex-1 overflow-y-auto overscroll-contain min-h-0 p-5 space-y-5 bg-[#141412] text-left">
              <div className="relative aspect-[16/10] w-full rounded-xl overflow-hidden bg-[#0C0C0A] border border-white/[0.08]">
                <img
                  src={resolveExperienceImage(activeExpModal)}
                  alt={activeExpModal.name}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const fallback = getFallbackImage(activeExpModal.slug);
                    if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                  }}
                  className="w-full h-full object-cover object-center"
                />
                <span className="absolute bottom-3 left-3 text-xs font-bold px-3 py-1 rounded-lg bg-[#0C0C0A]/92 text-[#F15419] border border-[#F15419]/35 font-mono tabular-nums backdrop-blur-md">
                  {activeExpModal.pricingReference.formatted}
                </span>
              </div>

              <div>
                <span className="text-xs font-semibold text-[#77E7FE] block uppercase tracking-[0.16em]">
                  {activeExpModal.tagline}
                </span>
                <p className="text-sm text-[#C2C4C8] mt-1.5 leading-relaxed">
                  {activeExpModal.description}
                </p>
              </div>

              <div className="space-y-2.5 pt-4 border-t border-white/[0.08]">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#84878D]">
                  Included Rig Hardware &amp; Features
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm text-[#FFFFFF]/90">
                  {activeExpModal.features.map((feat, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#77E7FE] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="shrink-0 p-4 sm:p-5 border-t border-white/[0.08] bg-[#202020] flex flex-col-reverse sm:flex-row items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const slugKey = getSlugKey(activeExpModal.slug);
                  setActiveExpModal(null);
                  onViewGamesForExperience(slugKey);
                }}
                className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl text-xs font-semibold text-[#FFFFFF] bg-[#0C0C0A] hover:bg-[#141412] border border-white/[0.12] hover:border-[#77E7FE]/45 transition-colors cursor-pointer uppercase tracking-wider"
              >
                View Games
              </button>

              <button
                type="button"
                onClick={() => {
                  const exp = activeExpModal;
                  setSelectedSlug(exp.slug);
                  setActiveExpModal(null);
                  onOpenBooking(exp.id);
                }}
                className="w-full sm:w-auto min-h-[46px] px-6 rounded-xl font-semibold text-xs sm:text-sm text-[#FFFFFF] bg-[#F15419] hover:bg-[#D8450E] shadow-[0_10px_24px_-8px_rgba(241,84,25,0.5)] transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] uppercase tracking-wider"
              >
                <CalendarCheck className="w-4 h-4 text-[#FFFFFF]" />
                <span>Book This Setup</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
