import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Gamepad2, Menu, X, CalendarCheck, MessageCircle, ChevronRight, Search, ArrowUpRight } from 'lucide-react';
import { BusinessSettings } from '../../shared/types';
import { useModalScrollLock } from '../utils/modalScrollLock';

interface NavbarProps {
  settings: BusinessSettings | null;
  activeView: string;
  onNavigate: (view: 'home' | 'experiences' | 'games' | 'snacks' | 'location') => void;
  onOpenBooking: () => void;
  onOpenAdmin?: () => void;
  onOpenTracker?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  settings,
  activeView,
  onNavigate,
  onOpenBooking,
  onOpenAdmin,
  onOpenTracker
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useModalScrollLock(mobileMenuOpen);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileMenuOpen]);

  const phone = settings?.phone || '8088147099';
  const whatsappUrl = `https://wa.me/91${phone}?text=${encodeURIComponent('Hello The Nitro Station, I would like to book a gaming slot.')}`;

  const navLinks: { name: string; view: 'home' | 'experiences' | 'games' | 'snacks' | 'location' }[] = [
    { name: 'Home', view: 'home' },
    { name: 'Experiences', view: 'experiences' },
    { name: 'Games', view: 'games' },
    { name: 'Snacks', view: 'snacks' },
    { name: 'Contact', view: 'location' }
  ];

  return (
    <header className="sticky top-0 z-50 bg-[#0C0C0A]/92 backdrop-blur-xl border-b border-white/[0.08] transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-4 lg:gap-8 h-16 lg:h-[74px]">

          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#77E7FE] rounded-lg group cursor-pointer whitespace-nowrap shrink-0"
          >
            <span className="w-9 h-9 rounded-lg bg-[#202020] border border-white/[0.12] group-hover:border-[#F15419]/70 flex items-center justify-center transition-colors duration-200 shrink-0">
              <Gamepad2 className="w-4.5 h-4.5 text-[#F15419]" />
            </span>
            <span className="font-display font-bold text-[15px] sm:text-base tracking-tight text-[#FFFFFF] whitespace-nowrap">
              THE <span className="text-[#F15419]">NITRO</span> STATION
            </span>
          </button>

          {/* Zone 2: Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-8" aria-label="Primary Navigation">
            {navLinks.map((link) => {
              const isActive = activeView === link.view;

              return (
                <button
                  key={link.name}
                  type="button"
                  onClick={() => onNavigate(link.view)}
                  className={`relative py-2 text-sm tracking-tight transition-colors duration-200 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#77E7FE] rounded ${
                    isActive
                      ? 'text-[#FFFFFF] font-semibold'
                      : 'text-[#C2C4C8] font-medium hover:text-[#77E7FE]'
                  }`}
                >
                  {link.name}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 right-0 -bottom-0.5 h-[2px] rounded-full bg-[#77E7FE]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Right Actions & Mobile Trigger */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {onOpenTracker && (
              <button
                type="button"
                onClick={onOpenTracker}
                className="hidden md:inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg text-xs font-semibold text-[#C2C4C8] hover:text-[#FFFFFF] bg-[#202020] hover:bg-[#282826] border border-white/[0.09] hover:border-[#77E7FE]/45 transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0"
                title="My Bookings & Reservations"
              >
                <Search className="w-3.5 h-3.5 text-[#77E7FE] shrink-0" />
                <span>My Bookings</span>
              </button>
            )}

            {/* Primary Blaze Orange CTA */}
            <button
              type="button"
              onClick={onOpenBooking}
              className="inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 min-h-[42px] rounded-lg text-xs sm:text-[13px] font-semibold text-[#FFFFFF] bg-[#F15419] hover:bg-[#D8450E] shadow-[0_10px_24px_-8px_rgba(241,84,25,0.55)] transition-all duration-200 cursor-pointer active:scale-[0.98] whitespace-nowrap shrink-0 touch-manipulation"
            >
              <CalendarCheck className="w-4 h-4 text-[#FFFFFF] shrink-0" />
              <span className="hidden sm:inline">Book A Slot</span>
              <span className="sm:hidden">Book</span>
            </button>

            {/* Mobile Slide-Over Drawer Toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[#FFFFFF] bg-[#202020] hover:bg-[#282826] border border-white/[0.10] hover:border-[#77E7FE]/45 focus-visible:outline-2 focus-visible:outline-[#77E7FE] cursor-pointer transition-colors touch-manipulation"
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================
          OBSIDIAN SLIDE-OVER MOBILE & TABLET DRAWER
          ======================================================== */}
      {mobileMenuOpen && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Navigation Menu"
          className="fixed inset-0 z-[999] flex justify-end bg-[#000000]/80 backdrop-blur-sm select-none overscroll-none lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="animate-drawer-in relative w-[86vw] max-w-[340px] h-[100dvh] bg-[#141412] text-[#FFFFFF] border-l border-white/[0.10] shadow-[-20px_0_60px_rgba(0,0,0,0.8)] flex flex-col overflow-hidden antialiased select-auto pointer-events-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between bg-[#0C0C0A] shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-[#202020] border border-white/[0.12] flex items-center justify-center shrink-0">
                  <Gamepad2 className="w-4.5 h-4.5 text-[#F15419]" />
                </div>
                <div className="min-w-0">
                  <span className="font-display font-bold text-sm tracking-tight text-[#FFFFFF] block truncate">
                    THE <span className="text-[#F15419]">NITRO</span> STATION
                  </span>
                  <span className="text-xs font-medium text-[#84878D] block">
                    Vidyanagar · Hubli
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[#C2C4C8] hover:text-[#FFFFFF] bg-[#202020] hover:bg-[#282826] border border-white/[0.08] transition-colors cursor-pointer touch-manipulation"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Navigation Rows */}
            <nav className="p-4 overflow-y-auto overscroll-contain flex-1 space-y-1.5" aria-label="Mobile Navigation">
              {navLinks.map((link) => {
                const isActive = activeView === link.view;
                return (
                  <button
                    key={link.name}
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onNavigate(link.view);
                    }}
                    className={`w-full min-h-[50px] px-4 rounded-xl text-[15px] transition-all duration-200 flex items-center justify-between cursor-pointer touch-manipulation ${
                      isActive
                        ? 'bg-[#202020] text-[#FFFFFF] font-semibold border border-[#77E7FE]/65'
                        : 'text-[#C2C4C8] font-medium hover:text-[#FFFFFF] hover:bg-[#202020]/70 border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <span>{link.name}</span>
                    </span>
                    <ChevronRight className={`w-4 h-4 ${isActive ? 'text-[#77E7FE]' : 'text-[#84878D]'}`} />
                  </button>
                );
              })}

              {onOpenTracker && (
                <div className="pt-3 mt-3 border-t border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenTracker();
                    }}
                    className="w-full min-h-[50px] px-4 rounded-xl text-sm font-semibold text-[#FFFFFF] bg-[#202020] hover:bg-[#282826] border border-white/[0.08] hover:border-[#77E7FE]/45 flex items-center justify-between transition-colors cursor-pointer touch-manipulation"
                  >
                    <span className="flex items-center gap-2.5">
                      <Search className="w-4 h-4 text-[#77E7FE]" />
                      <span>My Bookings &amp; Rewards</span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-[#84878D]" />
                  </button>
                </div>
              )}
            </nav>

            {/* Drawer Pinned Footer Actions */}
            <div className="p-4 border-t border-white/[0.08] bg-[#0C0C0A] space-y-2.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenBooking();
                }}
                className="w-full min-h-[50px] rounded-xl text-sm font-semibold text-[#FFFFFF] bg-[#F15419] hover:bg-[#D8450E] shadow-[0_10px_24px_-8px_rgba(241,84,25,0.55)] flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.98] touch-manipulation"
              >
                <CalendarCheck className="w-4 h-4 text-[#FFFFFF]" />
                <span>Book A Gaming Slot</span>
              </button>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full min-h-[48px] rounded-xl text-sm font-semibold text-[#FFFFFF] bg-[#202020] hover:bg-[#282826] border border-white/[0.10] hover:border-[#77E7FE]/40 flex items-center justify-center gap-2 transition-colors touch-manipulation"
              >
                <MessageCircle className="w-4 h-4 text-[#77E7FE]" />
                <span>WhatsApp · {phone}</span>
                <ArrowUpRight className="w-4 h-4 text-[#84878D]" />
              </a>

              {onOpenAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAdmin();
                  }}
                  className="w-full py-2 text-center text-xs font-medium text-[#84878D] hover:text-[#FFFFFF] cursor-pointer transition-colors"
                >
                  Staff &amp; Administrator Portal
                </button>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </header>
  );
};
