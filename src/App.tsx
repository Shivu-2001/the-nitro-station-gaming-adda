import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  BusinessSettings,
  GameItem,
  GamingExperience,
  PricingTier,
  PublicAdsPayload,
  PublicOffer,
  SiteImage,
  SnackBeverageItem,
  User,
  Customer,
} from '../shared/types';
import { api, adminApi } from './services/api';
import { useRealtimeAvailability } from './services/realtime';
const BookSlotModal = lazy(() =>
  import('./components/BookSlotModal').then((m) => ({ default: m.BookSlotModal }))
);
const CustomerBookingsModal = lazy(() =>
  import('./components/CustomerBookingsModal').then((m) => ({ default: m.CustomerBookingsModal }))
);
const AvailableGamesPage = lazy(() =>
  import('./components/AvailableGamesPage').then((m) => ({ default: m.AvailableGamesPage }))
);
const AdminLogin = lazy(() =>
  import('./components/admin/AdminLogin').then((m) => ({ default: m.AdminLogin }))
);
const AdminDashboard = lazy(() =>
  import('./components/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
import { STORE_INFO } from './gaming/catalog';
import { useSmoothScroll } from './gaming/useSmoothScroll';
import { useWindowElasticOverscroll } from './gaming/useElasticOverscroll';
import { NitroHeader } from './gaming/NitroHeader';
import { FantasyWorldHero } from './gaming/FantasyWorldHero';
import { ExperiencesJourney } from './gaming/ExperiencesJourney';
import { GameCollectionShowcase } from './gaming/GameCollectionShowcase';
import { RealStoreShowcase } from './gaming/RealStoreShowcase';
import { ChampionTributesSection } from './gaming/ChampionTributesSection';
import { BookExperienceSection } from './gaming/BookExperienceSection';
import { LocationSection } from './gaming/LocationSection';
import { FeaturedPartnersSection } from './components/ads/FeaturedPartnersSection';
import { ConfigurableAdSlot } from './components/ads/ConfigurableAdSlot';
import { AdConsentBanner } from './components/ads/AdConsentBanner';
import type { InfoPageId } from './components/InfoPagesModal';
const InfoPagesModal = lazy(() =>
  import('./components/InfoPagesModal').then((m) => ({ default: m.InfoPagesModal }))
);
import { OfflineIndicator } from './components/OfflineIndicator';
import { openAdConsentPreferences } from './utils/adConsent';
import ClickSpark from './components/reactbits/ClickSpark';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { hapticSystem } from './utils/haptics';
import { useSuppressSound } from './utils/soundEffects';
import {
  safeLocalStorageGet,
  safeLocalStorageSet,
  safeMatchMedia,
  subscribeMediaQuery,
} from './utils/safeBrowser';

function isAdminDeepLink(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hash.startsWith('#admin/checkin');
}

function isAdminLocation(): boolean {
  return isAdminDeepLink();
}

const INFO_HASH_MAP: Record<string, InfoPageId> = {
  '#about': 'about',
  '#contact': 'contact',
  '#privacy': 'privacy',
  '#terms': 'terms',
  '#refund': 'refund',
  '#cookies': 'cookies',
  '#data-deletion': 'data-deletion',
};

function getInfoPageFromHash(): InfoPageId | null {
  if (typeof window === 'undefined') return null;
  return INFO_HASH_MAP[window.location.hash.toLowerCase()] || null;
}

function resolveExperienceIdFromCategory(
  category: 'ps5' | 'racing' | 'vr' | undefined,
  experiences: GamingExperience[]
): string | undefined {
  if (!category) return undefined;
  const fallbackMap: Record<'ps5' | 'racing' | 'vr', string> = {
    ps5: 'exp_ps5',
    racing: 'exp_racing_sim',
    vr: 'exp_vr',
  };
  const match = experiences.find(
    (exp) =>
      exp.id === fallbackMap[category] ||
      exp.slug.toLowerCase().includes(category) ||
      exp.name.toLowerCase().includes(category)
  );
  return match?.id || fallbackMap[category];
}

export default function App() {
  // Preserved backend store data
  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [experiences, setExperiences] = useState<GamingExperience[]>([]);
  const [games, setGames] = useState<GameItem[]>([]);
  const [pricingTiers, setPricingTiers] = useState<PricingTier[]>([]);
  const [snacks, setSnacks] = useState<SnackBeverageItem[]>([]);
  const [offers, setOffers] = useState<PublicOffer[]>([]);
  const [siteImages, setSiteImages] = useState<SiteImage[]>([]);
  const [publicAds, setPublicAds] = useState<PublicAdsPayload | null>(null);
  const [hasLoadedStoreData, setHasLoadedStoreData] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);
  const [dismissedClosureKey, setDismissedClosureKey] = useState<string | null>(null);

  // Preserved views & modals
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() => isAdminLocation());
  const [adminUser, setAdminUser] = useState<User | null>(null);
  const [showFirstLoginCelebration, setShowFirstLoginCelebration] = useState(false);
  const [isCheckingAdmin, setIsCheckingAdmin] = useState(false);

  const [isFullCatalogueOpen, setIsFullCatalogueOpen] = useState(false);
  const [isBookingOpen, setIsBookingOpen] = useState(false);
  const [bookingSeed, setBookingSeed] = useState<{
    key: number;
    experienceId?: string;
    gameId?: string;
    offerCode?: string;
  }>({ key: 0 });
  const [isMyBookingsOpen, setIsMyBookingsOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [loggedInCustomer, setLoggedInCustomer] = useState<Customer | null>(null);
  const [activeInfoPage, setActiveInfoPage] = useState<InfoPageId | null>(() => getInfoPageFromHash());

  const openInfoPage = useCallback((page: InfoPageId) => {
    setActiveInfoPage(page);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', `#${page}`);
    }
  }, []);

  const closeInfoPage = useCallback(() => {
    setActiveInfoPage(null);
    if (typeof window !== 'undefined' && INFO_HASH_MAP[window.location.hash.toLowerCase()]) {
      window.history.replaceState(null, '', window.location.pathname || '/');
    }
  }, []);

  const [systemReducedMotion, setSystemReducedMotion] = useState<boolean>(
    () => safeMatchMedia('(prefers-reduced-motion: reduce)')?.matches ?? false
  );
  const [motionOverride, setMotionOverride] = useState<'full' | 'reduced' | null>(() => {
    const saved = safeLocalStorageGet('nitro_motion_pref');
    return saved === 'full' || saved === 'reduced' ? saved : null;
  });

  const reducedMotion =
    motionOverride === 'full'
      ? false
      : motionOverride === 'reduced'
      ? true
      : systemReducedMotion;

  const handleToggleAnimations = useCallback(() => {
    const nextMode: 'full' | 'reduced' = reducedMotion ? 'full' : 'reduced';
    setMotionOverride(nextMode);
    safeLocalStorageSet('nitro_motion_pref', nextMode);
  }, [reducedMotion]);

  // Mount global PS5 DualSense haptic delegation & gamepad rumble listeners
  useEffect(() => {
    return hapticSystem.initGlobal();
  }, []);

  // Automatically disable background & UI sounds while Booking, My Bookings, or Admin is open
  // (Electric-wire shock hold-to-confirm sound intentionally bypasses this suppression)
  useSuppressSound('booking', isBookingOpen);
  useSuppressSound('my_bookings', isMyBookingsOpen);
  useSuppressSound('admin', isAdminRoute);

  // Respect system prefers-reduced-motion (while allowing explicit on-site override)
  useEffect(() => {
    const mq = safeMatchMedia('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const sync = () => setSystemReducedMotion(mq.matches);
    sync();
    return subscribeMediaQuery(mq, sync);
  }, []);

  // Sync CSS data-motion attribute, haptic visual physics, and ScrollTrigger layout
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.motion = reducedMotion ? 'reduced' : 'full';
    }
    hapticSystem.setReducedMotionOverride(reducedMotion);
    const rafId = window.requestAnimationFrame(() => {
      try {
        ScrollTrigger.refresh();
      } catch {
        // Ignore refresh errors
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [reducedMotion]);

  const overscrollStageRef = useRef<HTMLDivElement>(null);

  // Sync crisp 60FPS Lenis smooth scrolling on desktop & native touch tuning on mobile
  const { scrollToSection: lenisScrollTo, scrollToY } = useSmoothScroll({
    disabled: reducedMotion || isAdminRoute,
    locked: isBookingOpen || isMyBookingsOpen || isMobileMenuOpen,
  });

  // Pronounced elastic overscroll at top & bottom boundaries (desktop + mobile; transform:none at rest)
  useWindowElasticOverscroll(overscrollStageRef, {
    disabled: reducedMotion || isAdminRoute || isFullCatalogueOpen,
    locked: isBookingOpen || isMyBookingsOpen || isMobileMenuOpen,
    maxPull: 82,
  });

  const scrollToSection = useCallback(
    (sectionId: string) => {
      if (sectionId === 'top' || sectionId === 'hero') {
        lenisScrollTo('hero');
        return;
      }
      lenisScrollTo(sectionId);
    },
    [lenisScrollTo]
  );

  // Load live backend store data (synced in real time with all Admin panels including custom uploaded images)
  const loadStoreData = useCallback(async () => {
    try {
      setDataError(null);
      const [
        settingsData,
        expData,
        gamesData,
        pricingData,
        snacksData,
        offersData,
        siteImagesData,
        adsData,
      ] = await Promise.all([
        api.getSettings(),
        api.getExperiences(),
        api.getGames(),
        api.getPricing(),
        api.getSnacks(),
        api.getOffers().catch(() => []),
        api.getSiteImages().catch(() => []),
        api.getPublicAds().catch(() => null),
      ]);
      setSettings(settingsData);
      setExperiences(expData || []);
      setGames(gamesData || []);
      setPricingTiers(pricingData || []);
      setSnacks(snacksData || []);
      setOffers(offersData || []);
      setSiteImages(siteImagesData || []);
      setPublicAds(adsData);
      setHasLoadedStoreData(true);
    } catch (err: any) {
      setDataError(err?.message || 'Unable to load store details.');
    } finally {
      setIsLoadingData(false);
    }
  }, []);

  // Coalesce bursts of real-time Admin broadcasts into a single clean storefront refresh
  const realtimeRefreshTimerRef = useRef<number | null>(null);
  const scheduleStoreRefresh = useCallback(() => {
    if (realtimeRefreshTimerRef.current !== null) {
      window.clearTimeout(realtimeRefreshTimerRef.current);
    }
    realtimeRefreshTimerRef.current = window.setTimeout(() => {
      realtimeRefreshTimerRef.current = null;
      loadStoreData();
    }, 120);
  }, [loadStoreData]);

  useEffect(() => {
    return () => {
      if (realtimeRefreshTimerRef.current !== null) {
        window.clearTimeout(realtimeRefreshTimerRef.current);
      }
    };
  }, []);

  // Sync browser document title and meta description live with Admin Business Settings
  useEffect(() => {
    if (!settings || typeof document === 'undefined') return;
    const nextTitle = (settings.websiteTitle || settings.businessName || '').trim();
    if (nextTitle) {
      document.title = nextTitle;
    }
    const nextDesc = (
      settings.metaDescription ||
      settings.shortDescription ||
      settings.tagline ||
      ''
    ).trim();
    if (nextDesc) {
      const metaEl = document.querySelector<HTMLMetaElement>('meta[name="description"]');
      if (metaEl) metaEl.content = nextDesc;
    }
  }, [settings]);

  useEffect(() => {
    if (isAdminRoute) return;
    loadStoreData();
  }, [loadStoreData, isAdminRoute]);

  // Hydrate server-verified customer session from HttpOnly cookie on load
  useEffect(() => {
    if (isAdminRoute) return;
    let active = true;
    api
      .customerGetMe()
      .then((res) => {
        if (active && res.authenticated && res.customer) {
          setLoggedInCustomer(res.customer);
        }
      })
      .catch(() => {
        // Guest session
      });
    return () => {
      active = false;
    };
  }, [isAdminRoute]);

  // Preload storefront images right after initial load so media is ready before scrolling
  useEffect(() => {
    if (isAdminRoute || !hasLoadedStoreData || typeof window === 'undefined') return;
    const urls = new Set<string>();
    for (const img of siteImages) {
      if (img?.active && img?.imageUrl) urls.add(img.imageUrl);
    }
    for (const exp of experiences) {
      if (exp?.isActive && exp?.image) urls.add(exp.image);
    }
    for (const game of games) {
      if (game?.isActive && game?.image) urls.add(game.image);
    }
    const timer = window.setTimeout(() => {
      urls.forEach((src) => {
        if (!src || src.startsWith('data:')) return;
        const preloader = new window.Image();
        preloader.decoding = 'async';
        preloader.src = src;
      });
    }, 150);
    return () => window.clearTimeout(timer);
  }, [isAdminRoute, hasLoadedStoreData, siteImages, experiences, games]);

  // Complete real-time Admin -> Storefront synchronization (including custom uploaded site images)
  useRealtimeAvailability(
    (msg) => {
      if (isAdminRoute) return;
      if (
        msg.type === 'SETTINGS_UPDATED' ||
        msg.type === 'EXPERIENCES_UPDATED' ||
        msg.type === 'GAMES_UPDATED' ||
        msg.type === 'SNACKS_UPDATED' ||
        msg.type === 'PRICING_UPDATED' ||
        msg.type === 'OFFER_UPDATED' ||
        msg.type === 'SITE_IMAGE_UPDATED' ||
        msg.type === 'SITE_IMAGES_CHANGED' ||
        msg.type === 'STORE_HOURS_CHANGED' ||
        msg.type === 'STATION_STATUS_CHANGED' ||
        msg.type === 'MAINTENANCE_BLOCK' ||
        msg.type === 'ADMIN_AVAILABILITY_CHANGE' ||
        msg.type === 'AVAILABILITY_INVALIDATED' ||
        msg.type === 'MEMBERSHIP_UPDATED' ||
        msg.type === 'REFERRAL_SETTINGS_UPDATED' ||
        msg.type === 'ADS_UPDATED'
      ) {
        scheduleStoreRefresh();
      }
      if (msg.type === 'CUSTOMER_UNBLOCKED') {
        api
          .customerGetMe()
          .then((res) => {
            if (res.authenticated && res.customer) {
              setLoggedInCustomer(res.customer);
            }
          })
          .catch(() => {});
      }
    },
    () => {
      if (!isAdminRoute) {
        scheduleStoreRefresh();
      }
    }
  );

  // Always land on the main hero page by clearing stale #admin / /admin URLs (preserve #admin/checkin QR deep links)
  useEffect(() => {
    if (typeof window !== 'undefined' && !isAdminDeepLink()) {
      const hasStaleAdminHash =
        window.location.hash === '#admin' || window.location.hash.startsWith('#admin/');
      const hasStaleAdminPath =
        window.location.pathname === '/admin' || window.location.pathname.startsWith('/admin/');
      if (hasStaleAdminHash || hasStaleAdminPath) {
        window.history.replaceState(null, '', '/');
        setIsAdminRoute(false);
      }
    }
    const syncRoute = () => {
      if (isAdminDeepLink()) {
        setIsAdminRoute(true);
      }
      setActiveInfoPage(getInfoPageFromHash());
    };
    window.addEventListener('hashchange', syncRoute);
    window.addEventListener('popstate', syncRoute);
    return () => {
      window.removeEventListener('hashchange', syncRoute);
      window.removeEventListener('popstate', syncRoute);
    };
  }, []);

  // Verify existing admin session when opening Staff Portal (via HttpOnly cookie)
  useEffect(() => {
    if (!isAdminRoute) return;
    let active = true;
    setIsCheckingAdmin(true);
    adminApi
      .getMe()
      .then((res) => {
        if (active && res?.user) setAdminUser(res.user);
      })
      .catch(() => {
        if (active) setAdminUser(null);
      })
      .finally(() => {
        if (active) setIsCheckingAdmin(false);
      });
    return () => {
      active = false;
    };
  }, [isAdminRoute]);

  // Immediately clear admin UI state if session expires or is revoked server-side
  useEffect(() => {
    const handleUnauthorized = () => {
      setAdminUser(null);
    };
    window.addEventListener('tns:admin:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('tns:admin:unauthorized', handleUnauthorized);
  }, []);

  const handleOpenAdmin = useCallback(() => {
    setIsAdminRoute(true);
  }, []);

  const handleBackToWebsite = useCallback(() => {
    if (window.location.pathname.startsWith('/admin')) {
      window.history.replaceState(null, '', '/');
    }
    if (window.location.hash.startsWith('#admin')) {
      window.history.replaceState(null, '', window.location.pathname || '/');
    }
    setIsAdminRoute(false);
    // Instantly sync all Admin edits onto the public website
    loadStoreData();
  }, [loadStoreData]);

  const handleAdminLogout = useCallback(async () => {
    try {
      await adminApi.logout();
    } catch {
      // Clear local admin session state
    }
    setShowFirstLoginCelebration(false);
    setAdminUser(null);
    handleBackToWebsite();
  }, [handleBackToWebsite]);

  const handleOpenBooking = useCallback(
    (experienceId?: string, gameId?: string, offerCode?: string) => {
      const validGameId =
        gameId && games.some((g) => g.id === gameId) ? gameId : undefined;
      setBookingSeed((prev) => ({
        key: prev.key + 1,
        experienceId,
        gameId: validGameId,
        offerCode,
      }));
      setIsBookingOpen(true);
    },
    [games]
  );

  const handleBookGameFromShowcase = useCallback(
    (game: GameItem) => {
      const matchedExpId =
        game.experienceId ||
        resolveExperienceIdFromCategory(game.experience, experiences);
      handleOpenBooking(matchedExpId, game.id);
    },
    [experiences, handleOpenBooking]
  );

  const phoneNumber = useMemo(
    () => settings?.phone || STORE_INFO.defaultPhone,
    [settings?.phone]
  );

  // Preserved Staff / Admin Portal (#admin or /admin)
  if (isAdminRoute) {
    if (isCheckingAdmin) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F8F9FB] text-[#0F172A]">
          <div className="text-center">
            <p className="font-display text-lg font-bold tracking-tight text-[#0F172A]">
              {settings?.businessName || STORE_INFO.brandName}
            </p>
            <p className="mt-1.5 font-sans text-xs text-slate-500">Loading staff portal…</p>
          </div>
        </div>
      );
    }

    if (!adminUser) {
      return (
        <Suspense
          fallback={
            <div className="flex min-h-screen items-center justify-center bg-[#F8F9FB] text-[#0F172A]">
              <p className="font-sans text-xs text-slate-500">Loading staff sign-in…</p>
            </div>
          }
        >
          <AdminLogin
            onLoginSuccess={(user, isFirstLogin) => {
              setShowFirstLoginCelebration(Boolean(isFirstLogin));
              setAdminUser(user);
            }}
            onBackToWebsite={handleBackToWebsite}
          />
        </Suspense>
      );
    }

    return (
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-[#F8F9FB] text-[#0F172A]">
            <p className="font-sans text-xs text-slate-500">Loading dashboard…</p>
          </div>
        }
      >
        <AdminDashboard
          currentUser={adminUser}
          showFirstLoginCelebration={showFirstLoginCelebration}
          onFirstLoginCelebrationDone={() => setShowFirstLoginCelebration(false)}
          onLogout={handleAdminLogout}
          onBackToWebsite={handleBackToWebsite}
        />
      </Suspense>
    );
  }

  // Preserved Full Searchable Games Catalogue View
  if (isFullCatalogueOpen) {
    return (
      <>
        <Suspense
          fallback={
            <div className="flex min-h-screen items-center justify-center bg-paper text-ink-2">
              <p className="font-space text-xs">Loading game catalogue…</p>
            </div>
          }
        >
          <AvailableGamesPage
            games={games}
            experiences={experiences}
            isLoading={isLoadingData}
            error={dataError}
            initialCategory="ps5"
            publicAds={publicAds}
            onOpenBooking={(experienceId, gameId) => {
              handleOpenBooking(experienceId, gameId);
            }}
            onBackToHome={() => {
              setIsFullCatalogueOpen(false);
              window.requestAnimationFrame(() => {
                document.getElementById('games')?.scrollIntoView({ behavior: 'auto' });
              });
            }}
          />
        </Suspense>

        <AdConsentBanner
          adsenseReady={Boolean(publicAds?.adsenseReady)}
          requireConsent={publicAds?.requireConsent ?? true}
          onOpenCookiePolicy={() => openInfoPage('cookies')}
        />

        {isBookingOpen && (
          <Suspense fallback={null}>
            <BookSlotModal
              key={bookingSeed.key}
              isOpen={isBookingOpen}
              onClose={() => setIsBookingOpen(false)}
              phone={phoneNumber}
              settings={settings}
              experiences={experiences}
              games={games}
              pricingTiers={pricingTiers}
              snacks={snacks}
              offers={offers}
              initialExperienceId={bookingSeed.experienceId}
              initialGameId={bookingSeed.gameId}
              initialOfferCode={bookingSeed.offerCode}
              loggedInCustomer={loggedInCustomer}
              onCustomerAuthChange={setLoggedInCustomer}
              onOpenMyBookings={() => {
                setIsBookingOpen(false);
                setIsFullCatalogueOpen(false);
                setIsMyBookingsOpen(true);
              }}
            />
          </Suspense>
        )}
      </>
    );
  }

    return (
      <div className="min-h-screen bg-paper text-ink">
        <ClickSpark
          sparkColor={['#F59E0B', '#38BDF8', '#F97316']}
          sparkSize={9}
          sparkRadius={22}
          sparkCount={7}
          sparkWidth={1.8}
          duration={380}
          easing="ease-out"
          shape="streak"
          glow={0.55}
          ring={false}
          disabled={reducedMotion}
        >
          {/* Fixed 3-zone header */}
          <NitroHeader
            settings={settings}
            onNavigateTo={scrollToSection}
            onBookSession={(expId) => handleOpenBooking(expId)}
            onOpenMyBookings={() => setIsMyBookingsOpen(true)}
            onOpenAdmin={handleOpenAdmin}
            onMobileMenuChange={setIsMobileMenuOpen}
            showMotionToggle={systemReducedMotion}
            animationsEnabled={!reducedMotion}
            onToggleAnimations={handleToggleAnimations}
            reducedMotion={reducedMotion}
          />

          {(() => {
            const closureStatus = settings?.storeClosureStatus;
            const todayClosure = closureStatus?.todayClosure;
            const isClosedToday = Boolean(closureStatus?.isClosedToday);
            const isPartialClosure = Boolean(todayClosure?.startTime && todayClosure?.endTime);
            const isFullDayClosure = isClosedToday && !isPartialClosure;
            const closureKey = isFullDayClosure
              ? `${todayClosure?.date || ''}-full-${todayClosure?.reason || ''}`
              : null;
            const showClosureBanner = Boolean(isFullDayClosure && closureKey && dismissedClosureKey !== closureKey);

            return (
              <div ref={overscrollStageRef}>
                {showClosureBanner && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="relative z-30 border-b border-amber-400/25 bg-paper-2 pt-[var(--nav-h)]"
                  >
                    <div className="nitro-wrap flex items-center justify-between gap-2.5 py-2">
                      <p className="min-w-0 font-space text-xs leading-snug text-ink-2 sm:text-[13px]">
                        <span className="font-semibold text-amber-300">Closed today</span>
                        {' — pick another date.'}
                        {todayClosure?.reason ? ` (${todayClosure.reason})` : ''}
                      </p>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenBooking()}
                          className="rounded-md border border-amber-400/35 bg-paper px-2.5 py-1 font-space text-xs font-semibold text-amber-200 transition-colors hover:border-amber-300 hover:text-ink cursor-pointer whitespace-nowrap"
                        >
                          Dates
                        </button>
                        <button
                          type="button"
                          onClick={() => setDismissedClosureKey(closureKey)}
                          aria-label="Dismiss notice"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-white/5 hover:text-ink cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <main id="main-content">
                  {/* 01. HERO — Spectacular Illustrated Fantasy Gaming World */}
                  <FantasyWorldHero
                    settings={settings}
                    experiences={experiences}
                    pricingTiers={pricingTiers}
                    siteImages={siteImages}
                    hasLoaded={hasLoadedStoreData}
                    hasTopBanner={showClosureBanner}
                    reducedMotion={reducedMotion}
                    onExploreExperiences={() => scrollToSection('experiences')}
                    onBookSession={() => handleOpenBooking()}
                  />

              {/* 02. EXPERIENCES — Pinned Desktop Cinema Stage & Mobile Architectural Chapters */}
              <ExperiencesJourney
                experiences={experiences}
                pricingTiers={pricingTiers}
                siteImages={siteImages}
                hasLoaded={hasLoadedStoreData}
                reducedMotion={reducedMotion}
                onScrollToY={scrollToY}
                onBookExperience={(expId) => handleOpenBooking(expId)}
              />

              {/* 03. GAME COLLECTION — Interactive 3D Case Gallery */}
              <GameCollectionShowcase
                dbGames={games}
                experiences={experiences}
                hasLoaded={hasLoadedStoreData}
                reducedMotion={reducedMotion}
                onBookGame={handleBookGameFromShowcase}
                onOpenFullCatalogue={() => {
                  window.scrollTo(0, 0);
                  setIsFullCatalogueOpen(true);
                }}
              />

              {/* Safe Configurable Ad Placement: Below Games Collection (Never in Hero or Booking) */}
              <ConfigurableAdSlot placement="below_games_banner" publicAds={publicAds} />

              {/* 04. THE REAL STORE — Authentic Hubballi Store Photography & Standings */}
              <RealStoreShowcase siteImages={siteImages} reducedMotion={reducedMotion} />

              {/* 04B. FEATURED PARTNERS — Premium Direct Brand Sponsorship Showcase */}
              <FeaturedPartnersSection publicAds={publicAds} whatsappPhone={phoneNumber} />

              {/* 04C. HALL OF LEGENDS — Monthly & All-Time Champion Tributes */}
              <ChampionTributesSection reducedMotion={reducedMotion} />

              {/* Safe Configurable Ad Placement: Between Arena Tour & Pricing */}
              <ConfigurableAdSlot placement="between_store_and_pricing" publicAds={publicAds} />

              {/* 05. BOOK YOUR EXPERIENCE — Architectural Pricing, Live Offers & Booking CTA */}
              <BookExperienceSection
                experiences={experiences}
                pricingTiers={pricingTiers}
                offers={offers}
                hasLoaded={hasLoadedStoreData}
                reducedMotion={reducedMotion}
                onBookExperience={(expId, offerCode) => handleOpenBooking(expId, undefined, offerCode)}
                onOpenMyBookings={() => setIsMyBookingsOpen(true)}
              />

              {/* Safe Configurable Ad Placement: Above Location & Map */}
              <ConfigurableAdSlot placement="above_location_banner" publicAds={publicAds} />
            </main>

            {/* 06. LOCATION — Channamma Arcade Address, Map Embed, GET DIRECTIONS & Quiet Footer */}
            <LocationSection
              settings={settings}
              reducedMotion={reducedMotion}
              onNavigateTo={scrollToSection}
              onOpenMyBookings={() => setIsMyBookingsOpen(true)}
              onOpenAdmin={handleOpenAdmin}
              onOpenAdPreferences={openAdConsentPreferences}
              onOpenInfoPage={openInfoPage}
            />
              </div>
            );
          })()}
        </ClickSpark>

      {/* Offline connectivity indicator for PWA booking pass access */}
      <OfflineIndicator />

      {/* Cookie & Privacy Consent Banner (balanced non-dark-pattern choices) */}
      <AdConsentBanner
        adsenseReady={Boolean(publicAds?.adsenseReady)}
        requireConsent={publicAds?.requireConsent ?? true}
        onOpenCookiePolicy={() => openInfoPage('cookies')}
      />

      {/* About, Contact, Legal Policies & Data Deletion Dialog (lazy loaded on open) */}
      {activeInfoPage && (
        <Suspense fallback={null}>
          <InfoPagesModal
            activePage={activeInfoPage}
            settings={settings}
            onSelectPage={openInfoPage}
            onClose={closeInfoPage}
            onOpenCookiePreferences={() => {
              closeInfoPage();
              openAdConsentPreferences();
            }}
          />
        </Suspense>
      )}

      {/* Preserved Booking Engine Modal — 100% Ad-Free (lazy loaded on open) */}
      {isBookingOpen && (
        <Suspense fallback={null}>
          <BookSlotModal
            key={bookingSeed.key}
            isOpen={isBookingOpen}
            onClose={() => setIsBookingOpen(false)}
            phone={phoneNumber}
            settings={settings}
            experiences={experiences}
            games={games}
            pricingTiers={pricingTiers}
            snacks={snacks}
            offers={offers}
            initialExperienceId={bookingSeed.experienceId}
            initialGameId={bookingSeed.gameId}
            initialOfferCode={bookingSeed.offerCode}
            loggedInCustomer={loggedInCustomer}
            onCustomerAuthChange={setLoggedInCustomer}
            onOpenMyBookings={() => {
              setIsBookingOpen(false);
              setIsMyBookingsOpen(true);
            }}
          />
        </Suspense>
      )}

      {/* Preserved Customer Bookings / Rewards / Loyalty Modal (lazy loaded on open) */}
      {isMyBookingsOpen && (
        <Suspense fallback={null}>
          <CustomerBookingsModal
            isOpen={isMyBookingsOpen}
            onClose={() => setIsMyBookingsOpen(false)}
            settings={settings}
            authenticatedCustomer={loggedInCustomer}
            onCustomerAuthChange={setLoggedInCustomer}
            onBookSession={() => {
              setIsMyBookingsOpen(false);
              handleOpenBooking();
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
