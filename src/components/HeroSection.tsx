import React, { useEffect, useRef, useState, useCallback } from 'react';
import { CalendarCheck, ArrowDownRight, MapPin, Clock } from 'lucide-react';
import { BusinessSettings } from '../../shared/types';
import { api } from '../services/api';
import { useRealtimeAvailability } from '../services/realtime';
import heroShowroomImg from '../assets/images/hero_nitro_showroom_1795117423782.jpg';

interface HeroSectionProps {
  onOpenBooking?: () => void;
  onExploreGames?: () => void;
  whatsappUrl?: string;
  settings?: BusinessSettings | null;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  onOpenBooking,
  onExploreGames,
  settings
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const stickyRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Video Frame Sequence state (preserved for Admin hero video uploads)
  const [frameUrls, setFrameUrls] = useState<string[]>([]);
  const imagesRef = useRef<HTMLImageElement[]>([]);
  const [firstFrameReady, setFirstFrameReady] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const loadFrameSequence = useCallback(async () => {
    try {
      const data = await api.getHeroSequence();
      if (data && Array.isArray(data.frames) && data.frames.length > 0) {
        setFrameUrls(data.frames);
      } else {
        setFrameUrls([]);
        imagesRef.current = [];
        setFirstFrameReady(false);
      }
    } catch {
      // Clean fallback to studio showroom visual
    }
  }, []);

  useEffect(() => {
    loadFrameSequence();
  }, [loadFrameSequence]);

  useRealtimeAvailability((msg) => {
    if (msg.type === 'HERO_FRAMES_UPDATED') {
      loadFrameSequence();
    }
  });

  useEffect(() => {
    if (frameUrls.length === 0) {
      imagesRef.current = [];
      setFirstFrameReady(false);
      return;
    }

    const loadedImages: HTMLImageElement[] = [];
    let initialRenderDone = false;

    frameUrls.forEach((url, index) => {
      const img = new Image();
      img.src = url;
      img.onload = () => {
        if (index === 0 && !initialRenderDone) {
          initialRenderDone = true;
          setFirstFrameReady(true);
        }
      };
      loadedImages.push(img);
    });

    imagesRef.current = loadedImages;
  }, [frameUrls]);

  const drawFrame = useCallback((frameIndex: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = imagesRef.current[frameIndex];
    if (!img || !img.complete || img.naturalWidth === 0) return;

    const cw = canvas.width;
    const ch = canvas.height;
    const hRatio = cw / img.naturalWidth;
    const vRatio = ch / img.naturalHeight;
    const ratio = Math.max(hRatio, vRatio);
    const sw = img.naturalWidth * ratio;
    const sh = img.naturalHeight * ratio;
    const sx = (cw - sw) / 2;
    const sy = (ch - sh) / 2;

    ctx.clearRect(0, 0, cw, ch);
    ctx.drawImage(img, sx, sy, sw, sh);
  }, []);

  useEffect(() => {
    if (frameUrls.length === 0) return;

    const handleResize = () => {
      const canvas = canvasRef.current;
      const sticky = stickyRef.current;
      if (!canvas || !sticky) return;

      const rect = sticky.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;

      if (imagesRef.current.length > 0) {
        drawFrame(0);
      }
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [drawFrame, firstFrameReady, frameUrls.length]);

  useEffect(() => {
    if (firstFrameReady) {
      drawFrame(0);
    }
  }, [firstFrameReady, drawFrame]);

  useEffect(() => {
    if (typeof window === 'undefined' || frameUrls.length === 0) return;

    let animationFrameId: number;
    let targetProgress = 0;
    let currentProgress = 0;
    let currentScrubFrame = 0;

    const render = () => {
      const container = containerRef.current;
      if (container) {
        const rect = container.getBoundingClientRect();
        const totalDistance = container.offsetHeight - window.innerHeight;
        if (totalDistance > 0) {
          const raw = -rect.top / totalDistance;
          targetProgress = Math.min(1, Math.max(0, raw));
        } else {
          targetProgress = 0;
        }
      }

      currentProgress += (targetProgress - currentProgress) * 0.28;
      const totalFrames = imagesRef.current.length;

      if (totalFrames > 1 && canvasRef.current) {
        const videoFraction = Math.min(1, Math.max(0, currentProgress / 0.82));
        const targetFrame = videoFraction * (totalFrames - 1);

        currentScrubFrame += (targetFrame - currentScrubFrame) * 0.45;
        if (Math.abs(targetFrame - currentScrubFrame) < 0.25) {
          currentScrubFrame = targetFrame;
        }

        const frameIndex = Math.min(totalFrames - 1, Math.max(0, Math.round(currentScrubFrame)));
        drawFrame(frameIndex);
      }

      animationFrameId = requestAnimationFrame(render);
    };

    animationFrameId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animationFrameId);
  }, [drawFrame, frameUrls.length]);

  const hasActiveVideoFrames = frameUrls.length > 0;
  const openingTime = settings?.openingTime || '11:00 AM';

  const handleExploreClick = () => {
    if (onExploreGames) {
      onExploreGames();
      return;
    }
    const target = document.getElementById('available-games');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <section
      ref={containerRef}
      className={`relative w-full bg-transparent text-[#FFFFFF] ${
        hasActiveVideoFrames ? 'min-h-[380vh] sm:min-h-[460vh]' : ''
      }`}
      style={{ overflow: hasActiveVideoFrames ? 'visible' : 'hidden' }}
    >
      <div
        ref={stickyRef}
        className={`${
          hasActiveVideoFrames
            ? 'sticky top-0 h-[calc(100svh-64px)] lg:h-[calc(100svh-74px)]'
            : 'relative min-h-[580px] sm:min-h-[650px] lg:min-h-[720px] max-h-[860px]'
        } w-full flex flex-col justify-between overflow-hidden bg-transparent`}
      >
        {/* Cinematic Lounge Backdrop */}
        {hasActiveVideoFrames ? (
          <canvas
            ref={canvasRef}
            className="absolute inset-0 w-full h-full object-cover pointer-events-none z-0 transition-opacity duration-700"
            style={{ opacity: firstFrameReady ? 0.65 : 0 }}
          />
        ) : !heroImgFailed ? (
          <img
            src={heroShowroomImg}
            alt="The Nitro Station Luxury Gaming Lounge featuring PS5 bays and GT Racing Simulators"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center scale-[1.01] opacity-30 mix-blend-lighten select-none pointer-events-none z-0"
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 z-0"
            style={{
              background:
                'radial-gradient(ellipse 65% 60% at 76% 24%, rgba(119,231,254,0.10) 0%, rgba(241,84,25,0.10) 42%, transparent 80%)'
            }}
          />
        )}

        {/* Cinematic Obsidian Scrim + Dual-Tone Blaze Orange & Glacier Blue Rim Lighting */}
        <div
          aria-hidden="true"
          className="absolute inset-0 z-10 pointer-events-none"
          style={{
            background:
              'linear-gradient(102deg, rgba(12,12,10,0.68) 0%, rgba(12,12,10,0.42) 48%, rgba(12,12,10,0.12) 100%)'
          }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 z-10 pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse 46% 52% at 14% 28%, rgba(241,84,25,0.12) 0%, transparent 70%), radial-gradient(ellipse 52% 48% at 86% 68%, rgba(119,231,254,0.10) 0%, transparent 70%)'
          }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-56 z-10 pointer-events-none bg-gradient-to-t from-[#0C0C0A]/60 via-[#0C0C0A]/25 to-transparent"
        />

        {/* Main Hero Typography & Action Stage */}
        <div className="relative z-20 flex-1 flex items-center">
          <div className="w-full max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 py-14 sm:py-20 lg:py-24">
            <div className="max-w-3xl text-left space-y-6 sm:space-y-7">

              {/* Location & Opening Hours Editorial Line */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm font-medium tracking-wide text-[#C2C4C8]">
                <span className="inline-flex items-center gap-1.5 text-[#FFFFFF] font-semibold">
                  <MapPin className="w-4 h-4 text-[#F15419] shrink-0" />
                  <span>Vidyanagar, Hubli</span>
                </span>
                <span aria-hidden="true" className="text-[#84878D]">·</span>
                <span className="inline-flex items-center gap-1.5 text-[#C2C4C8]">
                  <Clock className="w-4 h-4 text-[#77E7FE] shrink-0" />
                  <span>Open Daily {openingTime} – 11:00 PM</span>
                </span>
              </div>

              {/* Bold Pure White & Blaze Orange Display Headline */}
              <h1
                className="font-display font-bold text-[#FFFFFF] tracking-tight leading-[1.02]"
                style={{
                  fontSize: 'clamp(2.65rem, 6.2vw, 4.95rem)',
                  textWrap: 'balance'
                }}
              >
                Enter The <span className="text-[#F15419]">Nitro</span> Station.
              </h1>

              {/* Confident Lounge Subheadline */}
              <p className="text-base sm:text-xl text-[#C2C4C8] leading-relaxed max-w-2xl font-normal">
                Hubli&apos;s flagship gaming showroom engineered for{' '}
                <span className="text-[#FFFFFF] font-medium">4K 120Hz PlayStation 5</span> booths,
                direct-drive <span className="text-[#FFFFFF] font-medium">GT racing cockpits</span>, and{' '}
                <span className="text-[#77E7FE] font-medium">360° OLED VR arenas</span>.
              </p>

              {/* Focused Blaze Orange Primary & Dark Charcoal + Glacier Blue Secondary CTAs */}
              <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 sm:gap-4">
                <button
                  type="button"
                  onClick={() => onOpenBooking?.()}
                  className="inline-flex items-center justify-center gap-2.5 px-8 py-4 min-h-[54px] rounded-xl text-sm sm:text-base font-semibold text-[#FFFFFF] bg-[#F15419] hover:bg-[#D8450E] shadow-[0_14px_34px_-10px_rgba(241,84,25,0.58)] transition-all duration-200 cursor-pointer active:scale-[0.98] whitespace-nowrap touch-manipulation"
                >
                  <CalendarCheck className="w-5 h-5 text-[#FFFFFF] shrink-0" />
                  <span>Book A Slot Now</span>
                </button>

                <button
                  type="button"
                  onClick={handleExploreClick}
                  className="group inline-flex items-center justify-center gap-2 px-7 py-4 min-h-[54px] rounded-xl text-sm sm:text-base font-semibold text-[#FFFFFF] bg-[#202020]/85 hover:bg-[#282826] border border-[#77E7FE]/35 hover:border-[#77E7FE]/70 backdrop-blur-md transition-all duration-200 cursor-pointer active:scale-[0.98] whitespace-nowrap touch-manipulation"
                >
                  <span>Explore 3D Games</span>
                  <ArrowDownRight className="w-5 h-5 text-[#77E7FE] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:translate-y-0.5 shrink-0" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Obsidian Rate Strip */}
        <div className="relative z-20 border-t border-white/[0.08] bg-[#0C0C0A]/92 backdrop-blur-md">
          <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 py-4 sm:py-5">
            <div className="grid grid-cols-3 gap-4 sm:gap-8 divide-x divide-white/[0.08] text-left">
              <div className="pr-2 sm:pr-4">
                <p className="text-xs sm:text-sm font-medium text-[#C2C4C8] truncate">PS5 4K Lounge</p>
                <p className="text-lg sm:text-2xl font-bold text-[#F15419] font-mono tabular-nums mt-0.5">
                  ₹100<span className="text-xs sm:text-sm font-sans font-medium text-[#77E7FE]/85">/hr</span>
                </p>
              </div>

              <div className="pl-4 sm:pl-6 pr-2 sm:pr-4">
                <p className="text-xs sm:text-sm font-medium text-[#C2C4C8] truncate">GT Racing Sim</p>
                <p className="text-lg sm:text-2xl font-bold text-[#F15419] font-mono tabular-nums mt-0.5">
                  ₹120<span className="text-xs sm:text-sm font-sans font-medium text-[#77E7FE]/85">/hr</span>
                </p>
              </div>

              <div className="pl-4 sm:pl-6">
                <p className="text-xs sm:text-sm font-medium text-[#C2C4C8] truncate">OLED VR Arena</p>
                <p className="text-lg sm:text-2xl font-bold text-[#F15419] font-mono tabular-nums mt-0.5">
                  ₹120<span className="text-xs sm:text-sm font-sans font-medium text-[#77E7FE]/85">/30m</span>
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
