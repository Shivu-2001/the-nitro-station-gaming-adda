import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Gamepad2, Menu, ShieldCheck, Sparkles, Volume2, VolumeX, X } from 'lucide-react';
import { NitroButton } from '../components/ui/nitro-button';
import {
  computePanFromElement,
  soundSystem,
  type SoundZone,
  useSoundState,
} from '../utils/soundEffects';
import { hapticSystem, useHapticState } from '../utils/haptics';
import { skipNextScrollRestore } from '../utils/modalScrollLock';
import { BusinessSettings } from '../../shared/types';
import { STORE_INFO } from './catalog';
import { PWAInstallButton } from '../components/PWAInstallButton';

interface NitroHeaderProps {
  settings?: BusinessSettings | null;
  onNavigateTo: (sectionId: string) => void;
  onBookSession?: (experienceId?: string) => void;
  onOpenMyBookings: () => void;
  onOpenAdmin?: () => void;
  onMobileMenuChange?: (open: boolean) => void;
  showMotionToggle?: boolean;
  animationsEnabled?: boolean;
  onToggleAnimations?: () => void;
  reducedMotion?: boolean;
}

const NAV_ITEMS = [
  { id: 'experiences', label: 'Experiences' },
  { id: 'games', label: 'Games' },
  { id: 'store', label: 'The Store' },
  { id: 'book', label: 'Pricing' },
  { id: 'location', label: 'Location' },
] as const;

export const NitroHeader: React.FC<NitroHeaderProps> = ({
  settings,
  onNavigateTo,
  onBookSession,
  onOpenMyBookings,
  onOpenAdmin,
  onMobileMenuChange,
  showMotionToggle = false,
  animationsEnabled = true,
  onToggleAnimations,
  reducedMotion = false,
}) => {
  const brandName = settings?.businessName?.trim() || STORE_INFO.brandName;
  const [brandPrimary, brandSecondary] = useMemo(() => {
    const parts = brandName.split(/\s*([–—])\s*/);
    if (parts.length >= 3) {
      return [parts[0].trim(), `${parts[1]} ${parts.slice(2).join(' ').trim()}`];
    }
    return [brandName, ''];
  }, [brandName]);
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { enabled: soundEnabled, toggleMute } = useSoundState();
  const {
    strength: hapticStrength,
    enabled: hapticEnabled,
    bars: hapticBars,
    label: hapticLabel,
    connectedGamepads,
    primaryGamepadName,
    cycleStrength,
  } = useHapticState();

  useEffect(() => {
    let rafId = 0;
    let lastValue = window.scrollY > 36;
    setScrolled(lastValue);

    const check = () => {
      rafId = 0;
      const next = window.scrollY > 36;
      if (next !== lastValue) {
        lastValue = next;
        setScrolled(next);
      }
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(check);
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    onMobileMenuChange?.(mobileOpen);
    return () => {
      if (mobileOpen) onMobileMenuChange?.(false);
    };
  }, [mobileOpen, onMobileMenuChange]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const handleLink = (sectionId: string, el?: HTMLElement | null) => {
    const zoneMap: Record<string, SoundZone> = {
      hero: 'hero',
      bottom: 'location',
      experiences: 'ps5',
      games: 'vault',
      store: 'store',
      book: 'pricing',
      location: 'location',
    };
    const targetZone = zoneMap[sectionId];
    if (targetZone) {
      soundSystem.setObservedWorld(targetZone);
    }
    soundSystem.playNavClick(computePanFromElement(el));
    hapticSystem.navTap(el);
    if (mobileOpen) {
      skipNextScrollRestore();
      setMobileOpen(false);
    }
    onNavigateTo(sectionId);
  };

  const hapticTitle =
    connectedGamepads > 0
      ? `PS5 Haptics: ${hapticLabel} (${primaryGamepadName || 'Controller'} connected). Click to cycle.`
      : `PS5 Haptics: ${hapticLabel}. Click to cycle between Balanced, Strong, Subtle, and Off.`;

  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      <header
        data-fixed-header
        className={`fixed inset-x-0 top-0 z-50 h-[var(--nav-h)] overflow-x-clip border-0 transition-[background-color,backdrop-filter] duration-300 ${
          scrolled || mobileOpen
            ? 'bg-paper/88 backdrop-blur-xl'
            : 'bg-gradient-to-b from-paper/80 via-paper/30 to-transparent'
        }`}
      >
        <div className="nitro-wrap flex h-full min-w-0 items-center justify-between gap-2 sm:gap-3 lg:gap-4 xl:gap-8">
          {/* Zone 1: Full two-line brand lockup on mobile, single-line on sm+ */}
          <button
            type="button"
            onClick={(e) => handleLink('bottom', e.currentTarget)}
            className="flex min-w-0 shrink items-center text-left transition-colors hover:text-cyan active:scale-[0.98] cursor-pointer sm:whitespace-nowrap"
            aria-label={`${brandName} — scroll to bottom`}
            title={`${brandName} — go to bottom`}
          >
            {brandSecondary ? (
              <span className="flex min-w-0 flex-col leading-[1.15] font-syne font-bold tracking-[-0.02em] text-ink transition-colors hover:text-cyan sm:hidden">
                <span className="truncate text-[13.5px]">{brandPrimary}</span>
                <span className="truncate text-[12px] text-ink-2">{brandSecondary}</span>
              </span>
            ) : (
              <span className="truncate font-syne text-[13.5px] font-bold tracking-[-0.02em] text-ink transition-colors hover:text-cyan sm:hidden">
                {brandName}
              </span>
            )}
            <span className="hidden truncate font-syne text-[15px] font-bold tracking-[-0.02em] text-ink transition-colors hover:text-cyan sm:inline lg:text-[14px] xl:text-base">
              {brandName}
            </span>
          </button>

          {/* Zone 2: 5 clean single-line text nav links */}
          <nav
            className="hidden shrink-0 items-center gap-3.5 lg:flex xl:gap-6 2xl:gap-7"
            aria-label="Primary navigation"
          >
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={(e) => handleLink(item.id, e.currentTarget)}
                className="nitro-nav-link cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Sensory micro-controls + Bookings */}
          <div className="hidden shrink-0 items-center gap-1.5 lg:flex xl:gap-2.5">
            {showMotionToggle && onToggleAnimations && (
              <button
                type="button"
                onClick={(e) => {
                  soundSystem.playFilterTick(
                    animationsEnabled ? 1 : 3,
                    computePanFromElement(e.currentTarget)
                  );
                  hapticSystem.filterDetent(e.currentTarget);
                  onToggleAnimations();
                }}
                aria-label={
                  animationsEnabled
                    ? 'Disable site animations'
                    : 'Enable site animations (overrides system reduced motion)'
                }
                aria-pressed={animationsEnabled}
                title={
                  animationsEnabled
                    ? 'Site animations enabled (click to pause)'
                    : 'System reduced motion is active. Click to turn animations on.'
                }
                className={`inline-flex h-9 w-9 items-center justify-center rounded-full border cursor-pointer transition-[background-color,border-color,color,transform] duration-200 active:scale-95 ${
                  animationsEnabled
                    ? 'border-cyan/60 bg-paper-2/90 text-cyan hover:border-cyan'
                    : 'border-accent/65 bg-paper-2/90 text-accent-bright hover:border-accent'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}

            {/* Compact Tactile PS5 DualSense Haptic Control */}
            <button
              type="button"
              data-haptic="none"
              onClick={(e) => {
                soundSystem.playFilterTick(
                  hapticBars,
                  computePanFromElement(e.currentTarget)
                );
                cycleStrength(e.currentTarget);
              }}
              aria-label={`Haptic feedback: ${hapticLabel}. Click to change strength.`}
              aria-pressed={hapticEnabled}
              title={hapticTitle}
              className={`group relative inline-flex h-9 items-center gap-1.5 rounded-full border px-2.5 cursor-pointer transition-[background-color,border-color,color,transform] duration-200 active:scale-95 ${
                hapticEnabled
                  ? 'border-rule-strong bg-paper-2/85 text-ink-2 hover:border-accent/65 hover:text-accent-bright'
                  : 'border-rule bg-paper-2/55 text-muted hover:border-rule-strong hover:text-ink-2'
              }`}
            >
              <Gamepad2
                className={`h-3.5 w-3.5 transition-colors ${
                  hapticEnabled ? 'text-accent' : 'text-muted'
                }`}
                aria-hidden="true"
              />
              <span className="flex h-3 items-end gap-[2.5px]" aria-hidden="true">
                {[1, 2, 3].map((barIdx) => {
                  const active = hapticBars >= barIdx;
                  const heightClass =
                    barIdx === 1 ? 'h-[42%]' : barIdx === 2 ? 'h-[72%]' : 'h-full';
                  return (
                    <span
                      key={barIdx}
                      className={`w-[2.5px] rounded-full transition-colors duration-200 ${heightClass} ${
                        active
                          ? hapticStrength === 'strong'
                            ? 'bg-ember'
                            : 'bg-accent'
                          : 'bg-rule-strong'
                      }`}
                    />
                  );
                })}
              </span>
            </button>

            {/* Compact 3D Spatial Audio Toggle */}
            <button
              type="button"
              onClick={(e) => {
                hapticSystem.filterDetent(e.currentTarget);
                toggleMute();
              }}
              aria-label={soundEnabled ? 'Mute website audio' : 'Enable website audio'}
              aria-pressed={soundEnabled}
              title={
                soundEnabled
                  ? '3D Spatial Sound On (Click to Mute)'
                  : 'Sound Muted (Click to Enable)'
              }
              className={`group inline-flex h-9 items-center gap-1.5 rounded-full border px-2.5 cursor-pointer transition-[background-color,border-color,color,transform] duration-200 active:scale-95 ${
                soundEnabled
                  ? 'border-rule-strong bg-paper-2/85 text-ink-2 hover:border-cyan/60 hover:text-cyan'
                  : 'border-rule bg-paper-2/55 text-muted hover:border-rule-strong hover:text-ink-2'
              }`}
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="h-3.5 w-3.5 text-cyan" aria-hidden="true" />
                  <span className="flex h-2.5 items-end gap-[2px]" aria-hidden="true">
                    <span className="nitro-eq-bar-1 h-full w-[2px] origin-bottom rounded-full bg-accent" />
                    <span className="nitro-eq-bar-2 h-full w-[2px] origin-bottom rounded-full bg-cyan" />
                    <span className="nitro-eq-bar-3 h-full w-[2px] origin-bottom rounded-full bg-accent" />
                  </span>
                </>
              ) : (
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>

            <PWAInstallButton compact />

            {onOpenAdmin && (
              <button
                type="button"
                onClick={(e) => {
                  soundSystem.playNavClick(computePanFromElement(e.currentTarget));
                  hapticSystem.navTap(e.currentTarget);
                  onOpenAdmin();
                }}
                aria-label="Open Staff Portal"
                title="Staff Portal Sign In"
                className="px-1.5 whitespace-nowrap font-space text-[12.5px] font-medium text-ink-2 transition-colors hover:text-ink cursor-pointer shrink-0 xl:px-2 xl:text-[13.5px]"
              >
                Staff Portal
              </button>
            )}

            <button
              type="button"
              onClick={(e) => {
                soundSystem.playNavClick(computePanFromElement(e.currentTarget));
                hapticSystem.navTap(e.currentTarget);
                onOpenMyBookings();
              }}
              className="px-1.5 whitespace-nowrap font-space text-[12.5px] font-medium text-ink-2 transition-colors hover:text-ink cursor-pointer shrink-0 xl:px-2 xl:text-[13.5px]"
            >
              My Bookings
            </button>
          </div>

          {/* Mobile & Tablet Compact Controls */}
          <div className="flex shrink-0 items-center gap-1.5 lg:hidden">
            {onOpenAdmin && (
              <button
                type="button"
                onClick={(e) => {
                  soundSystem.playNavClick(computePanFromElement(e.currentTarget));
                  hapticSystem.navTap(e.currentTarget);
                  onOpenAdmin();
                }}
                aria-label="Open Staff Portal"
                title="Staff Portal"
                className="hidden sm:inline-flex h-9 items-center rounded-full border border-rule bg-paper-2/85 px-2.5 font-space text-xs font-medium text-ink-2 whitespace-nowrap shrink-0 transition-colors hover:border-rule-strong hover:text-ink cursor-pointer"
              >
                <span>Staff</span>
              </button>
            )}

            {showMotionToggle && onToggleAnimations && (
              <button
                type="button"
                onClick={(e) => {
                  hapticSystem.filterDetent(e.currentTarget);
                  onToggleAnimations();
                }}
                aria-label={
                  animationsEnabled
                    ? 'Disable site animations'
                    : 'Enable site animations'
                }
                aria-pressed={animationsEnabled}
                className={`hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
                  animationsEnabled
                    ? 'border-cyan/60 bg-paper-2/90 text-cyan'
                    : 'border-accent/65 bg-paper-2/90 text-accent-bright'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              data-haptic="none"
              onClick={(e) => {
                soundSystem.playFilterTick(
                  hapticBars,
                  computePanFromElement(e.currentTarget)
                );
                cycleStrength(e.currentTarget);
              }}
              aria-label={`Haptic feedback: ${hapticLabel}. Tap to change strength.`}
              aria-pressed={hapticEnabled}
              title={hapticTitle}
              className={`inline-flex relative h-9 items-center gap-1.5 rounded-full border px-2.5 transition-colors cursor-pointer ${
                hapticEnabled
                  ? 'border-rule-strong bg-paper-2/90 text-accent'
                  : 'border-rule bg-paper-2/70 text-muted'
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="flex h-2.5 items-end gap-[2px]" aria-hidden="true">
                {[1, 2, 3].map((barIdx) => {
                  const active = hapticBars >= barIdx;
                  const heightClass =
                    barIdx === 1 ? 'h-[45%]' : barIdx === 2 ? 'h-[72%]' : 'h-full';
                  return (
                    <span
                      key={barIdx}
                      className={`w-[2px] rounded-full ${heightClass} ${
                        active
                          ? hapticStrength === 'strong'
                            ? 'bg-ember'
                            : 'bg-accent'
                          : 'bg-rule-strong'
                      }`}
                    />
                  );
                })}
              </span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                hapticSystem.filterDetent(e.currentTarget);
                toggleMute();
              }}
              aria-label={soundEnabled ? 'Mute website audio' : 'Enable website audio'}
              aria-pressed={soundEnabled}
              className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
                soundEnabled
                  ? 'border-rule-strong bg-paper-2/90 text-cyan'
                  : 'border-rule bg-paper-2/70 text-muted'
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={(e) => {
                soundSystem.playNavClick();
                hapticSystem.navTap(e.currentTarget);
                setMobileOpen((prev) => !prev);
              }}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-rule bg-paper-2/90 text-ink"
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Spring-animated mobile drawer */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              data-lenis-prevent
              className="max-h-[calc(100dvh-var(--nav-h))] overflow-y-auto overscroll-contain border-b border-rule bg-paper/96 backdrop-blur-xl px-6 pb-8 pt-4 lg:hidden"
            >
              <nav className="flex flex-col" aria-label="Mobile navigation">
                {NAV_ITEMS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={(e) => handleLink(item.id, e.currentTarget)}
                    className="flex min-h-[48px] items-center justify-between border-b border-rule text-left font-space text-sm font-medium text-ink transition-colors hover:text-cyan active:text-cyan cursor-pointer"
                  >
                    <span>{item.label}</span>
                    <svg className="m-arrow text-muted" viewBox="0 0 14 14" aria-hidden="true">
                      <line className="m-arrow__stem" x1="1" y1="7" x2="11" y2="7" />
                      <polyline className="m-arrow__head" points="7,3 11,7 7,11" />
                    </svg>
                  </button>
                ))}
              </nav>

              <div className="mt-5 flex flex-col gap-2.5">
                <NitroButton
                  variant="ghost"
                  size="md"
                  specular={false}
                  onClick={(e) => {
                    soundSystem.playNavClick();
                    hapticSystem.navTap(e.currentTarget);
                    setMobileOpen(false);
                    onOpenMyBookings();
                  }}
                  className="w-full"
                >
                  My Bookings
                </NitroButton>
                {onOpenAdmin && (
                  <button
                    type="button"
                    onClick={(e) => {
                      soundSystem.playNavClick();
                      hapticSystem.navTap(e.currentTarget);
                      setMobileOpen(false);
                      onOpenAdmin();
                    }}
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-rule bg-paper-2 px-4 font-space text-sm font-medium text-ink-2 transition-colors hover:border-rule-strong hover:text-ink cursor-pointer"
                  >
                    <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Staff Portal Sign In</span>
                  </button>
                )}
                <PWAInstallButton className="w-full" />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>
    </>
  );
};
