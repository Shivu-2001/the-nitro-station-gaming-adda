import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowRight,
  MapPin,
  Phone,
  Instagram,
  Navigation,
  Gauge,
  Glasses,
  Zap,
  Tv,
  Gamepad2,
  Cpu,
  Layers,
  Activity,
  Volume2,
  Crosshair,
  MessageCircle
} from 'lucide-react';
import { BusinessSettings, GameItem, SiteImage } from '../../shared/types';
import { api } from '../services/api';
import { useRealtimeAvailability } from '../services/realtime';
import { FadeInSection } from './FadeInSection';
import { MainLeaderboardSection } from './MainLeaderboardSection';
import { HeroSection } from './HeroSection';
import { StoreDetailsSection } from './StoreDetailsSection';
import { CollectorGameShelf3D, type ShelfFilter } from './ui/CollectorGameShelf3D';

import ps5ShowroomImg from '../assets/images/exp_ps5_showroom_1795117427188.jpg';
import racingShowroomImg from '../assets/images/exp_racing_showroom_1795117426581.jpg';
import vrShowroomImg from '../assets/images/exp_vr_showroom_1795117472793.jpg';

interface HomePageProps {
  settings: BusinessSettings | null;
  games: GameItem[];
  onNavigate: (view: 'home' | 'experiences' | 'games' | 'snacks' | 'location') => void;
  onOpenBooking: (experienceId?: string, gameId?: string) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  settings,
  games,
  onNavigate,
  onOpenBooking
}) => {
  const [shelfFilter, setShelfFilter] = useState<ShelfFilter>('all');
  const phone = settings?.phone || '8088147099';
  const instagram = settings?.instagram || '@the_nitro_station';
  const instagramUrl = settings?.instagramUrl || 'https://instagram.com/the_nitro_station';
  const address =
    settings?.address?.fullFormatted ||
    'Shop No. 6, Channamma Arcade, Prashant Layout, Vidyanagar, Hubli – 580031, Karnataka, India';

  const googleMapsUrl = 'https://maps.app.goo.gl/oNoAPxpcmVDkoER57';
  const whatsappUrl = `https://wa.me/91${phone}?text=${encodeURIComponent(
    'Hello The Nitro Station, I would like to book a gaming slot.'
  )}`;

  // Fetch dynamic experience images from Admin Image Management
  const [expImages, setExpImages] = useState<Record<string, string>>({});

  const fetchExpImages = React.useCallback(async () => {
    try {
      const images: SiteImage[] = await api.getSiteImages();
      if (Array.isArray(images)) {
        const imgMap: Record<string, string> = {};
        images.forEach((img) => {
          if (img.imageUrl && !img.imageUrl.includes('unsplash.com')) {
            if (img.id) imgMap[img.id] = img.imageUrl;
            if (img.itemId) imgMap[img.itemId] = img.imageUrl;
          }
        });
        setExpImages(imgMap);
      }
    } catch {
      // Fallback silently to studio showroom assets
    }
  }, []);

  useEffect(() => {
    fetchExpImages();
  }, [fetchExpImages]);

  useRealtimeAvailability((msg: any) => {
    if (
      msg.type === 'SITE_IMAGE_UPDATED' ||
      msg.type === 'SITE_IMAGES_CHANGED' ||
      msg.type === 'GAMES_UPDATED'
    ) {
      fetchExpImages();
    }
  });

  const ps5Img = expImages['exp_ps5'] || expImages['img_exp_ps5'] || expImages['ps5'] || ps5ShowroomImg;
  const racingSimImg =
    expImages['exp_racing_sim'] ||
    expImages['exp_racing'] ||
    expImages['img_exp_racing'] ||
    expImages['racing'] ||
    racingShowroomImg;
  const vrImg = expImages['exp_vr'] || expImages['img_exp_vr'] || expImages['vr'] || vrShowroomImg;

  const activeGames = useMemo(
    () => games.filter((g) => g.isActive !== false),
    [games]
  );

  const shelfGames = useMemo<GameItem[]>(() => {
    const filtered =
      shelfFilter === 'all'
        ? activeGames
        : activeGames.filter((g) => g.experience === shelfFilter);
    return filtered.slice(0, 10);
  }, [activeGames, shelfFilter]);

  return (
    <div className="relative z-10 bg-transparent text-[#FFFFFF] min-h-screen antialiased">

      {/* ========================================================
          1. CINEMATIC OBSIDIAN HERO
          ======================================================== */}
      <HeroSection
        onOpenBooking={() => onOpenBooking()}
        whatsappUrl={whatsappUrl}
        settings={settings}
      />

      {/* ========================================================
          2. BOOKING & PRICING (DARK SHOWROOM PANELS)
          ======================================================== */}
      <StoreDetailsSection
        onOpenBooking={(expId) => onOpenBooking(expId)}
        whatsappUrl={whatsappUrl}
        settings={settings}
      />

      {/* ========================================================
          3. OBSIDIAN GAMING SCOREBOARD
          ======================================================== */}
      <FadeInSection>
        <MainLeaderboardSection />
      </FadeInSection>

      {/* ========================================================
          4. GAMING EXPERIENCES — CINEMATIC ORANGE & GLACIER LIGHTING
          Band A (#131311): PS5 Gaming
          Band B (#0C0C0A): Racing Simulator
          Band C (#131311): VR Gaming
          ======================================================== */}

      {/* BAND A: PS5 GAMING */}
      <section className="relative w-full bg-[#131311]/45 text-[#FFFFFF] py-16 sm:py-22 lg:py-24 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 40% 50% at 15% 45%, rgba(241,84,25,0.07) 0%, transparent 70%), radial-gradient(ellipse 42% 52% at 85% 60%, rgba(119,231,254,0.06) 0%, transparent 70%)'
          }}
        />
        <div className="relative z-10 max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 space-y-10 sm:space-y-12">
          <FadeInSection>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/[0.08] text-left">
              <div className="space-y-2.5">
                <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#F15419] block">
                  Flagship Gaming Experiences
                </span>
                <h2 className="font-display text-3xl sm:text-5xl font-bold text-[#FFFFFF] tracking-tight leading-[1.06]">
                  Built For Pure Immersion
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('experiences')}
                className="self-start sm:self-auto min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-[#FFFFFF] bg-[#202020] hover:bg-[#282826] border border-white/[0.10] hover:border-[#77E7FE]/50 transition-colors cursor-pointer whitespace-nowrap touch-manipulation"
              >
                <span>Compare All Setups</span>
                <ArrowRight className="w-4 h-4 text-[#77E7FE]" />
              </button>
            </div>
          </FadeInSection>

          <FadeInSection>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
              {/* Large Cinematic PS5 Photography with Dual Orange/Blue Edge Lighting */}
              <div className="lg:col-span-7">
                <div className="group relative aspect-[16/10] w-full rounded-2xl overflow-hidden bg-[#0C0C0A] border border-white/[0.10] hover:border-[#77E7FE]/40 transition-colors shadow-[0_26px_64px_-20px_rgba(0,0,0,0.85)]">
                  <img
                    src={ps5Img}
                    alt="PS5 4K HDR Gaming Lounge at The Nitro Station"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (img.src !== ps5ShowroomImg) img.src = ps5ShowroomImg;
                    }}
                    className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                  {/* Subtle Orange & Glacier Blue Cinematic Rim Wash */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'linear-gradient(135deg, rgba(241,84,25,0.16) 0%, transparent 42%, rgba(119,231,254,0.14) 100%)'
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0C0C0A]/88 via-[#0C0C0A]/15 to-transparent pointer-events-none" />
                  <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-[#0C0C0A]/88 text-[#FFFFFF] border border-[#77E7FE]/35 text-xs font-semibold backdrop-blur-md">
                      <Gamepad2 className="w-4 h-4 text-[#77E7FE]" />
                      <span>4 Stations Open</span>
                    </span>
                    <span className="px-3.5 py-1.5 rounded-lg bg-[#0C0C0A]/92 text-[#F15419] border border-[#F15419]/40 text-sm sm:text-base font-bold font-mono tabular-nums backdrop-blur-md">
                      ₹100/hr
                    </span>
                  </div>
                </div>
              </div>

              {/* Editorial Typography & Specs */}
              <div className="lg:col-span-5 space-y-6 text-left">
                <div className="space-y-3">
                  <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[#77E7FE]">
                    01 · PlayStation 5 Lounge
                  </p>
                  <h3 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-[#FFFFFF] tracking-tight leading-[1.05]">
                    PS5 Gaming
                  </h3>
                  <p className="text-base text-[#C2C4C8] leading-relaxed">
                    Play competitive multiplayer and blockbuster story titles on native 4K HDR 120Hz OLED displays with DualSense wireless haptic controllers.
                  </p>
                </div>

                <div className="space-y-3 pt-4 border-t border-white/[0.08] text-sm sm:text-base font-medium text-[#FFFFFF]/90">
                  <div className="flex items-center gap-3">
                    <Tv className="w-4.5 h-4.5 text-[#F15419] shrink-0" />
                    <span>4K HDR 120Hz OLED Displays</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Gamepad2 className="w-4.5 h-4.5 text-[#77E7FE] shrink-0" />
                    <span>DualSense Adaptive Triggers &amp; Haptics</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Zap className="w-4.5 h-4.5 text-[#77E7FE] shrink-0" />
                    <span>Ultra-Fast SSD · Up to 4 Local Players</span>
                  </div>
                </div>

                <div className="pt-2 flex flex-col sm:flex-row gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenBooking('exp_ps5')}
                    className="flex-1 min-h-[50px] px-6 py-3.5 rounded-xl font-semibold text-sm text-[#FFFFFF] bg-[#F15419] hover:bg-[#D8450E] shadow-[0_12px_28px_-10px_rgba(241,84,25,0.55)] transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] touch-manipulation"
                  >
                    <span>Book PS5 Slot</span>
                    <ArrowRight className="w-4 h-4 text-[#FFFFFF]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('games')}
                    className="min-h-[50px] px-6 py-3.5 rounded-xl font-semibold text-sm text-[#FFFFFF] bg-[#202020] hover:bg-[#282826] border border-white/[0.10] hover:border-[#77E7FE]/50 transition-colors cursor-pointer touch-manipulation"
                  >
                    PS5 Games
                  </button>
                </div>
              </div>
            </div>
          </FadeInSection>
        </div>
      </section>

      {/* BAND B: RACING SIMULATOR */}
      <section className="relative w-full bg-[#0C0C0A]/30 text-[#FFFFFF] py-16 sm:py-22 lg:py-24 border-y border-white/[0.07] overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 42% 52% at 84% 44%, rgba(241,84,25,0.08) 0%, transparent 70%), radial-gradient(ellipse 40% 50% at 16% 62%, rgba(119,231,254,0.06) 0%, transparent 70%)'
          }}
        />
        <div className="relative z-10 max-w-7xl mx-auto px-5 sm:px-6 lg:px-8">
          <FadeInSection>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
              {/* Large Immersive Racing Sim Photography */}
              <div className="lg:col-span-7 lg:order-2">
                <div className="group relative aspect-[16/10] w-full rounded-2xl overflow-hidden bg-[#141412] border border-white/[0.10] hover:border-[#F15419]/45 transition-colors shadow-[0_26px_64px_-20px_rgba(0,0,0,0.88)]">
                  <img
                    src={racingSimImg}
                    alt="Direct-Drive GT Racing Simulator Cockpit"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (img.src !== racingShowroomImg) img.src = racingShowroomImg;
                    }}
                    className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                  {/* Subtle Glacier Blue & Blaze Orange Cinematic Lighting */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'linear-gradient(225deg, rgba(241,84,25,0.17) 0%, transparent 45%, rgba(119,231,254,0.14) 100%)'
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0C0C0A]/88 via-[#0C0C0A]/15 to-transparent pointer-events-none" />
                  <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-[#0C0C0A]/88 text-[#FFFFFF] border border-[#77E7FE]/35 text-xs font-semibold backdrop-blur-md">
                      <Gauge className="w-4 h-4 text-[#77E7FE]" />
                      <span>Pro Direct-Drive Rig</span>
                    </span>
                    <span className="px-3.5 py-1.5 rounded-lg bg-[#0C0C0A]/92 text-[#F15419] border border-[#F15419]/40 text-sm sm:text-base font-bold font-mono tabular-nums backdrop-blur-md">
                      ₹120/hr
                    </span>
                  </div>
                </div>
              </div>

              {/* Editorial Typography & Specs */}
              <div className="lg:col-span-5 lg:order-1 space-y-6 text-left">
                <div className="space-y-3">
                  <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[#77E7FE]">
                    02 · Motorsport Cockpit
                  </p>
                  <h3 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-[#FFFFFF] tracking-tight leading-[1.05]">
                    Racing Simulator
                  </h3>
                  <p className="text-base text-[#C2C4C8] leading-relaxed">
                    Strap into an authentic GT bucket-seat cockpit engineered with direct-drive force feedback steering and hydraulic load-cell braking.
                  </p>
                </div>

                <div className="space-y-3 pt-4 border-t border-white/[0.08] text-sm sm:text-base font-medium text-[#FFFFFF]/90">
                  <div className="flex items-center gap-3">
                    <Cpu className="w-4.5 h-4.5 text-[#F15419] shrink-0" />
                    <span>Direct-Drive Motor Torque Feedback</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Activity className="w-4.5 h-4.5 text-[#77E7FE] shrink-0" />
                    <span>Load-Cell Hydraulic Pedal Set</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Layers className="w-4.5 h-4.5 text-[#77E7FE] shrink-0" />
                    <span>Curved Ultrawide Display &amp; GT Bucket Seat</span>
                  </div>
                </div>

                <div className="pt-2 flex flex-col sm:flex-row gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenBooking('exp_racing_sim')}
                    className="flex-1 min-h-[50px] px-6 py-3.5 rounded-xl font-semibold text-sm text-[#FFFFFF] bg-[#F15419] hover:bg-[#D8450E] shadow-[0_12px_28px_-10px_rgba(241,84,25,0.55)] transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] touch-manipulation"
                  >
                    <span>Book Sim Rig Slot</span>
                    <ArrowRight className="w-4 h-4 text-[#FFFFFF]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('games')}
                    className="min-h-[50px] px-6 py-3.5 rounded-xl font-semibold text-sm text-[#FFFFFF] bg-[#202020] hover:bg-[#282826] border border-white/[0.10] hover:border-[#77E7FE]/50 transition-colors cursor-pointer touch-manipulation"
                  >
                    Racing Titles
                  </button>
                </div>
              </div>
            </div>
          </FadeInSection>
        </div>
      </section>

      {/* BAND C: VR GAMING */}
      <section className="relative w-full bg-[#131311]/45 text-[#FFFFFF] py-16 sm:py-22 lg:py-24 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 42% 52% at 18% 55%, rgba(119,231,254,0.08) 0%, transparent 70%), radial-gradient(ellipse 40% 50% at 84% 38%, rgba(241,84,25,0.07) 0%, transparent 70%)'
          }}
        />
        <div className="relative z-10 max-w-7xl mx-auto px-5 sm:px-6 lg:px-8">
          <FadeInSection>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
              {/* Large Immersive VR Photography */}
              <div className="lg:col-span-7">
                <div className="group relative aspect-[16/10] w-full rounded-2xl overflow-hidden bg-[#0C0C0A] border border-white/[0.10] hover:border-[#77E7FE]/45 transition-colors shadow-[0_26px_64px_-20px_rgba(0,0,0,0.85)]">
                  <img
                    src={vrImg}
                    alt="360 Degree VR Immersion Arena"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (img.src !== vrShowroomImg) img.src = vrShowroomImg;
                    }}
                    className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                  {/* Subtle Glacier Blue & Blaze Orange Cinematic Lighting */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'linear-gradient(135deg, rgba(119,231,254,0.16) 0%, transparent 45%, rgba(241,84,25,0.16) 100%)'
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0C0C0A]/88 via-[#0C0C0A]/15 to-transparent pointer-events-none" />
                  <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-[#0C0C0A]/88 text-[#FFFFFF] border border-[#77E7FE]/35 text-xs font-semibold backdrop-blur-md">
                      <Glasses className="w-4 h-4 text-[#77E7FE]" />
                      <span>6 Stations Open</span>
                    </span>
                    <span className="px-3.5 py-1.5 rounded-lg bg-[#0C0C0A]/92 text-[#F15419] border border-[#F15419]/40 text-sm sm:text-base font-bold font-mono tabular-nums backdrop-blur-md">
                      ₹120/30m
                    </span>
                  </div>
                </div>
              </div>

              {/* Editorial Typography & Specs */}
              <div className="lg:col-span-5 space-y-6 text-left">
                <div className="space-y-3">
                  <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[#77E7FE]">
                    03 · Room-Scale VR Arena
                  </p>
                  <h3 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-[#FFFFFF] tracking-tight leading-[1.05]">
                    VR Gaming
                  </h3>
                  <p className="text-base text-[#C2C4C8] leading-relaxed">
                    Step into 360° total reality immersion with crisp high-density OLED optics, 3D spatial audio, and dual 6DOF precision motion controllers.
                  </p>
                </div>

                <div className="space-y-3 pt-4 border-t border-white/[0.08] text-sm sm:text-base font-medium text-[#FFFFFF]/90">
                  <div className="flex items-center gap-3">
                    <Glasses className="w-4.5 h-4.5 text-[#F15419] shrink-0" />
                    <span>High-Density OLED Visual Clarity</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Volume2 className="w-4.5 h-4.5 text-[#77E7FE] shrink-0" />
                    <span>3D Spatial Directional Audio</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Crosshair className="w-4.5 h-4.5 text-[#77E7FE] shrink-0" />
                    <span>6DOF Dual Precision Motion Controllers</span>
                  </div>
                </div>

                <div className="pt-2 flex flex-col sm:flex-row gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenBooking('exp_vr')}
                    className="flex-1 min-h-[50px] px-6 py-3.5 rounded-xl font-semibold text-sm text-[#FFFFFF] bg-[#F15419] hover:bg-[#D8450E] shadow-[0_12px_28px_-10px_rgba(241,84,25,0.55)] transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] touch-manipulation"
                  >
                    <span>Book VR Slot</span>
                    <ArrowRight className="w-4 h-4 text-[#FFFFFF]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('games')}
                    className="min-h-[50px] px-6 py-3.5 rounded-xl font-semibold text-sm text-[#FFFFFF] bg-[#202020] hover:bg-[#282826] border border-white/[0.10] hover:border-[#77E7FE]/50 transition-colors cursor-pointer touch-manipulation"
                  >
                    VR Titles
                  </button>
                </div>
              </div>
            </div>
          </FadeInSection>
        </div>
      </section>

      {/* ========================================================
          5. AVAILABLE GAMES — OBSIDIAN 3D PS5 BLU-RAY SHOWROOM SHELF
          ======================================================== */}
      <section
        id="available-games"
        className="relative w-full bg-[#0C0C0A]/30 text-[#FFFFFF] py-14 sm:py-20 border-y border-white/[0.07] scroll-mt-20"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <FadeInSection>
            <CollectorGameShelf3D
              games={shelfGames}
              activeFilter={shelfFilter}
              onFilterChange={setShelfFilter}
              onBookGame={(game) =>
                onOpenBooking(game.experienceId || game.experience, game.id)
              }
              onViewAllGames={() => onNavigate('games')}
            />

            <div className="mt-8 sm:mt-10 flex justify-center">
              <button
                type="button"
                onClick={() => onNavigate('games')}
                className="group min-h-[48px] inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-xl text-sm sm:text-base font-semibold text-[#FFFFFF] bg-[#F15419] hover:bg-[#D8450E] shadow-[0_12px_28px_-8px_rgba(241,84,25,0.58)] transition-all duration-150 active:scale-[0.98] whitespace-nowrap cursor-pointer touch-manipulation focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#77E7FE]"
              >
                <span className="tabular-nums">
                  View All {activeGames.length > 0 ? `${activeGames.length} ` : ''}Games
                </span>
                <ArrowRight className="w-4 h-4 text-[#FFFFFF] transition-transform duration-150 group-hover:translate-x-0.5" />
              </button>
            </div>
          </FadeInSection>
        </div>
      </section>

      {/* ========================================================
          6. VISIT THE NITRO STATION (DARK CHARCOAL CLOSING BAND)
          ======================================================== */}
      <section className="relative w-full bg-[#131311]/45 text-[#FFFFFF] py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8">
          <FadeInSection>
            <div className="space-y-8 text-left">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-7 border-b border-white/[0.08]">
                <div className="space-y-2.5">
                  <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#F15419] block">
                    Store Location &amp; Contact
                  </span>
                  <h3 className="font-display text-3xl sm:text-5xl font-bold text-[#FFFFFF] tracking-tight">
                    Visit The Nitro Station
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href={googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold text-[#FFFFFF] bg-[#F15419] hover:bg-[#D8450E] shadow-[0_10px_24px_-8px_rgba(241,84,25,0.55)] transition-all active:scale-[0.98] touch-manipulation"
                  >
                    <Navigation className="w-4 h-4 text-[#FFFFFF]" />
                    <span>Get Directions</span>
                  </a>

                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold text-[#FFFFFF] bg-[#202020] hover:bg-[#282826] border border-white/[0.10] hover:border-[#77E7FE]/50 transition-all active:scale-[0.98] touch-manipulation"
                  >
                    <MessageCircle className="w-4 h-4 text-[#77E7FE]" />
                    <span>WhatsApp</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => onNavigate('location')}
                    className="min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm text-[#FFFFFF] bg-[#202020] hover:bg-[#282826] border border-white/[0.10] hover:border-[#77E7FE]/50 transition-colors cursor-pointer active:scale-[0.98] touch-manipulation"
                  >
                    <span>Map &amp; Details</span>
                    <ArrowRight className="w-4 h-4 text-[#77E7FE]" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm sm:text-base text-[#C2C4C8]">
                <div className="flex items-start gap-3">
                  <MapPin className="w-5 h-5 text-[#F15419] shrink-0 mt-0.5" />
                  <span className="leading-relaxed font-normal">{address}</span>
                </div>

                <div className="flex items-center gap-3">
                  <Phone className="w-5 h-5 text-[#77E7FE] shrink-0" />
                  <a
                    href={`tel:${phone}`}
                    className="font-semibold text-[#FFFFFF] hover:text-[#F15419] font-mono tabular-nums transition-colors"
                  >
                    +91 {phone}
                  </a>
                </div>

                <div className="flex items-center gap-3">
                  <Instagram className="w-5 h-5 text-[#77E7FE] shrink-0" />
                  <a
                    href={instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-[#FFFFFF] hover:text-[#F15419] transition-colors"
                  >
                    {instagram}
                  </a>
                </div>
              </div>
            </div>
          </FadeInSection>
        </div>
      </section>

    </div>
  );
};
