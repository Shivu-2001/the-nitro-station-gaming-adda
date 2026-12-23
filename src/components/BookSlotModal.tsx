import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  CalendarCheck,
  Phone,
  ArrowRight,
  ArrowLeft,
  Clock,
  Users,
  Gamepad2,
  Check,
  AlertCircle,
  Plus,
  Minus,
  Navigation,
  ExternalLink,
  WifiOff,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  RefreshCw,
  ShoppingBag,
  Download,
  Share2,
  Image as ImageIcon,
  MapPin,
  Calendar,
  FileText,
  Info,
  Coffee,
  CalendarPlus,
  Tag,
  Star,
  ChevronDown,
  Lock,
  XCircle
} from 'lucide-react';
import {
  BusinessSettings,
  GamingExperience,
  GameItem,
  PricingTier,
  PublicOffer,
  SnackBeverageItem,
  AvailableTimeSlot,
  TemporaryHold,
  Booking,
  Customer,
  StoreClosureEntry,
  StoreClosureStatusPayload
} from '../../shared/types';
import { api } from '../services/api';
import {
  ANY_GAME_SENTINEL,
  ANY_GAME_OPTION_LABEL,
  ANY_GAME_SHORT_LABEL,
  ANY_GAME_FLEX_NOTE,
  isAnyGameSelection,
  normalizeGameIdForPayload,
  getDisplayGameTitle
} from '../../shared/gameChoice';
import { formatDateIN, getTodayIST } from '../utils/financeExport';
import { useSmoothContainer } from '../gaming/useSmoothScroll';
import { useElementElasticOverscroll } from '../gaming/useElasticOverscroll';
import { useRealtimeAvailability } from '../services/realtime';
import { useModalScrollLock } from '../utils/modalScrollLock';
import { soundSystem } from '../utils/soundEffects';
import { hapticSystem } from '../utils/haptics';
import { TimeSlotsSkeleton } from './ui/skeleton';
import {
  downloadBookingPdf,
  downloadBookingImage,
  downloadBookingIcs,
  shareBooking,
  copyBookingToClipboard,
  getBookingShareText
} from '../utils/bookingExport';
import { CustomerAuthPanel, ForcePasswordChangeCard } from './CustomerAuthPanel';
import { BookingQrBadge } from './BookingQrBadge';
import { HoldToConfirmButton } from './ui/hold-to-confirm-button';
import { ConfirmationCelebration, CelebrationEvent } from './ui/ConfirmationCelebration';
import ps5ShowroomImg from '../assets/images/exp_ps5_showroom_1795117427188.jpg';
import racingShowroomImg from '../assets/images/exp_racing_showroom_1795117426581.jpg';
import vrShowroomImg from '../assets/images/exp_vr_showroom_1795117472793.jpg';

interface BookSlotModalProps {
  isOpen: boolean;
  onClose: () => void;
  phone: string;
  settings?: BusinessSettings | null;
  experiences: GamingExperience[];
  games: GameItem[];
  pricingTiers: PricingTier[];
  snacks: SnackBeverageItem[];
  offers?: PublicOffer[];
  initialExperienceId?: string;
  initialGameId?: string;
  initialOfferCode?: string;
  loggedInCustomer?: Customer | null;
  onCustomerAuthChange?: (customer: Customer | null) => void;
  onOpenMyBookings?: () => void;
}

const MINI_CONFETTI_SHARDS = [
  { tx: -76, ty: -42, rot: -180, delay: 0, w: 6, h: 9, bg: '#FACC15' },
  { tx: -54, ty: -58, rot: 140, delay: 20, w: 5, h: 5, bg: '#34D399' },
  { tx: -28, ty: -64, rot: -120, delay: 10, w: 7, h: 4, bg: '#38BDF8' },
  { tx: 0, ty: -70, rot: 195, delay: 25, w: 6, h: 8, bg: '#FACC15' },
  { tx: 28, ty: -62, rot: -165, delay: 15, w: 6, h: 5, bg: '#34D399' },
  { tx: 56, ty: -54, rot: 210, delay: 30, w: 7, h: 4, bg: '#F97316' },
  { tx: 78, ty: -38, rot: -195, delay: 10, w: 5, h: 9, bg: '#38BDF8' },
  { tx: -84, ty: -8, rot: 165, delay: 35, w: 6, h: 4, bg: '#F97316' },
  { tx: 86, ty: -10, rot: -155, delay: 35, w: 6, h: 4, bg: '#FACC15' },
  { tx: -42, ty: -26, rot: 220, delay: 40, w: 5, h: 5, bg: '#FDE047' },
  { tx: 42, ty: -28, rot: -210, delay: 40, w: 5, h: 5, bg: '#34D399' },
  { tx: -14, ty: -38, rot: 135, delay: 50, w: 5, h: 7, bg: '#FDE047' },
  { tx: 16, ty: -40, rot: -145, delay: 45, w: 5, h: 7, bg: '#38BDF8' },
  { tx: 0, ty: -32, rot: 180, delay: 30, w: 6, h: 6, bg: '#34D399' }
];

export const BookSlotModal: React.FC<BookSlotModalProps> = ({
  isOpen,
  onClose,
  phone: _phone,
  settings,
  experiences,
  games,
  pricingTiers,
  snacks,
  offers: initialOffersProp,
  initialExperienceId,
  initialGameId,
  initialOfferCode,
  loggedInCustomer,
  onCustomerAuthChange,
  onOpenMyBookings: _onOpenMyBookings
}) => {
  // Booking Step: 1 through 8 (wizard) + 9 (confirmed voucher)
  const [step, setStep] = useState<number>(() => {
    if (initialExperienceId) {
      return initialGameId ? 3 : 2;
    }
    return 1;
  });

  // Lock body scroll and prevent background interactions when modal is open
  useModalScrollLock(isOpen);

  // Smooth isolated 60FPS wheel scrolling + pronounced elastic overscroll inside the modal body
  const modalBodyRef = useRef<HTMLDivElement>(null);
  const modalElasticRef = useRef<HTMLDivElement>(null);
  useSmoothContainer(modalBodyRef, isOpen);
  useElementElasticOverscroll(modalBodyRef, modalElasticRef, {
    axis: 'y',
    disabled: !isOpen,
    maxPull: 46,
  });

  // Reset modal scroll cleanly when advancing between booking steps
  useEffect(() => {
    if (modalBodyRef.current) {
      modalBodyRef.current.scrollTop = 0;
    }
  }, [step]);

  // Selections
  const [selectedExperienceId, setSelectedExperienceId] = useState<string>(() => initialExperienceId || '');
  const [selectedGameId, setSelectedGameId] = useState<string>(() => initialGameId || ANY_GAME_SENTINEL);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedDurationMinutes, setSelectedDurationMinutes] = useState<number>(60);
  const [selectedPlayersCount, setSelectedPlayersCount] = useState<number>(1);
  const [selectedSlot, setSelectedSlot] = useState<AvailableTimeSlot | null>(null);
  const [snackQuantities, setSnackQuantities] = useState<{ [id: string]: number }>({});

  // Customer Details (auto-filled immediately once customer is signed in)
  const [customerName, setCustomerName] = useState<string>(() => loggedInCustomer?.name || '');
  const [customerPhone, setCustomerPhone] = useState<string>(() =>
    loggedInCustomer?.phone ? loggedInCustomer.phone.replace(/\D/g, '').slice(-10) : ''
  );
  const [customerEmail, setCustomerEmail] = useState<string>(() => loggedInCustomer?.email || '');
  const [customerNotes, setCustomerNotes] = useState<string>('');
  const [ageConsentConfirmed, setAgeConsentConfirmed] = useState<boolean>(false);

  const isAuthReady = Boolean(loggedInCustomer && !loggedInCustomer.mustChangePassword);
  const isBookingBlocked = Boolean(loggedInCustomer?.bookingBlocked);

  useEffect(() => {
    if (!loggedInCustomer) return;
    setCustomerName(loggedInCustomer.name || '');
    setCustomerPhone(loggedInCustomer.phone ? loggedInCustomer.phone.replace(/\D/g, '').slice(-10) : '');
    setCustomerEmail(loggedInCustomer.email || '');
  }, [loggedInCustomer]);

  // Hold & Booking (timer only starts once authenticated and past game selection / hold created)
  const [activeHold, setActiveHold] = useState<TemporaryHold | null>(null);
  const [isTimerActive, setIsTimerActive] = useState<boolean>(false);
  const [bookingExpiryTime, setBookingExpiryTime] = useState<number>(() => Date.now() + 300 * 1000);
  const [remainingHoldSeconds, setRemainingHoldSeconds] = useState<number>(300);
  const [holdExpired, setHoldExpired] = useState<boolean>(false);
  const [completedBooking, setCompletedBooking] = useState<Booking | null>(null);
  const [celebration, setCelebration] = useState<CelebrationEvent | null>(null);
  const triggerCelebration = useCallback((kind: 'booking' | 'signin', title: string, subtitle?: string) => {
    soundSystem.playConfirmationCelebration(kind);
    setCelebration({ id: Date.now() + Math.floor(Math.random() * 1000), title, subtitle });
  }, []);
  const clearCelebration = useCallback(() => setCelebration(null), []);

  // Starts 5-minute countdown for booking
  const startBookingTimer = useCallback(() => {
    const freshExpiry = Date.now() + 300 * 1000;
    setBookingExpiryTime(freshExpiry);
    setRemainingHoldSeconds(300);
    setHoldExpired(false);
    setIsTimerActive(true);
  }, []);

  // UI state
  const [isLoadingSlots, setIsLoadingSlots] = useState<boolean>(false);
  const [availableSlots, setAvailableSlots] = useState<AvailableTimeSlot[]>([]);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [isHoldingSlot, setIsHoldingSlot] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [liveStoreClosure, setLiveStoreClosure] = useState<StoreClosureStatusPayload | null>(
    () => settings?.storeClosureStatus || null
  );

  const refreshStoreClosure = useCallback(async () => {
    try {
      const status = await api.getStoreStatus();
      setLiveStoreClosure(status);
    } catch {
      // Keep prior closure status if offline
    }
  }, []);

  useEffect(() => {
    if (settings?.storeClosureStatus) {
      setLiveStoreClosure(settings.storeClosureStatus);
    }
  }, [settings?.storeClosureStatus]);

  useEffect(() => {
    if (isOpen) {
      refreshStoreClosure();
    }
  }, [isOpen, refreshStoreClosure]);

  const effectiveStoreClosure = liveStoreClosure || settings?.storeClosureStatus || null;

  const closedDatesMap = useMemo(() => {
    const map = new Map<string, StoreClosureEntry>();
    const closures = effectiveStoreClosure?.activeClosures || [];
    for (const entry of closures) {
      map.set(entry.date, entry);
    }
    return map;
  }, [effectiveStoreClosure?.activeClosures]);

  const formatClosureHm = (hm: string) => {
    const [hh, mm] = hm.split(':').map(Number);
    if (Number.isNaN(hh) || Number.isNaN(mm)) return hm;
    const period = hh >= 12 ? 'PM' : 'AM';
    const h12 = hh % 12 === 0 ? 12 : hh % 12;
    return mm === 0 ? `${h12} ${period}` : `${h12}:${String(mm).padStart(2, '0')} ${period}`;
  };

  const todayIST = effectiveStoreClosure?.todayDate || getTodayIST();
  const todayClosureEntry = closedDatesMap.get(todayIST) || effectiveStoreClosure?.todayClosure || null;
  const isTodayPartialClosure = Boolean(todayClosureEntry?.startTime && todayClosureEntry?.endTime);
  const todayClosureRangeLabel = isTodayPartialClosure
    ? `${formatClosureHm(todayClosureEntry!.startTime!)} – ${formatClosureHm(todayClosureEntry!.endTime!)}`
    : '';
  const isStoreClosedToday = Boolean(effectiveStoreClosure?.isClosedToday || closedDatesMap.has(todayIST));
  const selectedDateClosure = selectedDate ? closedDatesMap.get(selectedDate) || null : null;
  const isSelectedDatePartialClosure = Boolean(
    selectedDateClosure?.startTime && selectedDateClosure?.endTime
  );
  const isSelectedDateFullClosure = Boolean(selectedDateClosure && !isSelectedDatePartialClosure);
  const selectedDateClosureRangeLabel = isSelectedDatePartialClosure
    ? `${formatClosureHm(selectedDateClosure!.startTime!)} – ${formatClosureHm(selectedDateClosure!.endTime!)}`
    : '';

  // Fast client availability cache + AbortController for instant Step 6 loading
  const slotCacheRef = useRef<Map<string, { slots: AvailableTimeSlot[]; ts: number }>>(new Map());
  const slotAbortRef = useRef<AbortController | null>(null);

  // Exports & shares
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);
  const [isExportingImage, setIsExportingImage] = useState<boolean>(false);
  const [isSharing, setIsSharing] = useState<boolean>(false);
  const [savedImageModalUrl, setSavedImageModalUrl] = useState<string | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [showShareModal, setShowShareModal] = useState<boolean>(false);
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [previewGameModal, setPreviewGameModal] = useState<GameItem | null>(null);
  const [previewSnackModal, setPreviewSnackModal] = useState<SnackBeverageItem | null>(null);
  const [showExitConfirm, setShowExitConfirm] = useState<boolean>(false);

  // Promo / Offer code state
  const [promoCodeInput, setPromoCodeInput] = useState<string>(() => (initialOfferCode || '').trim().toUpperCase());
  const [appliedOffer, setAppliedOffer] = useState<{ code: string; title: string; discountAmount: number } | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [isValidatingPromo, setIsValidatingPromo] = useState<boolean>(false);
  const [availableOffers, setAvailableOffers] = useState<PublicOffer[]>(() => initialOffersProp || []);
  const [isOffersPickerOpen, setIsOffersPickerOpen] = useState<boolean>(false);
  const [promoCelebrateKey, setPromoCelebrateKey] = useState<number>(0);
  const [promoInputShakeKey, setPromoInputShakeKey] = useState<number>(0);
  const [rejectedOfferFeedback, setRejectedOfferFeedback] = useState<{ code: string; key: number; message: string } | null>(null);
  const autoAppliedOfferRef = useRef<string>('');
  const celebrateTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (Array.isArray(initialOffersProp) && initialOffersProp.length > 0) {
      setAvailableOffers(initialOffersProp);
    }
  }, [initialOffersProp]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    api
      .getOffers()
      .then((list) => {
        if (active && Array.isArray(list)) {
          setAvailableOffers(list);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (celebrateTimerRef.current) {
        window.clearTimeout(celebrateTimerRef.current);
      }
    };
  }, []);

  const confirmationVoucherRef = useRef<HTMLDivElement>(null);
  const clientRequestIdRef = useRef<string>(`req_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`);
  const hasInitializedOpenRef = useRef<boolean>(false);

  // Synchronize modal selections once per modal open so data refreshes or auth updates never reset progress mid-booking
  useEffect(() => {
    if (!isOpen) {
      hasInitializedOpenRef.current = false;
      return;
    }

    if (hasInitializedOpenRef.current) return;

    const needsGameLookup = !isAnyGameSelection(initialGameId || ANY_GAME_SENTINEL) && games.length === 0;
    const needsExpLookup = Boolean(initialExperienceId) && experiences.length === 0;
    if (needsGameLookup || needsExpLookup) return;

    hasInitializedOpenRef.current = true;

    let expId = initialExperienceId || '';
    let gameId = initialGameId || ANY_GAME_SENTINEL;

    if (!isAnyGameSelection(gameId) && games.length > 0) {
      const foundGame = games.find((g) => g.id === gameId);
      if (foundGame) {
        const matchingExp = experiences.find(
          (e) =>
            e.id === foundGame.experienceId ||
            e.slug.includes(foundGame.experience) ||
            (foundGame.experience === 'ps5' && e.slug.includes('ps5')) ||
            (foundGame.experience === 'racing' && e.slug.includes('racing')) ||
            (foundGame.experience === 'vr' && e.slug.includes('vr'))
        );
        if (matchingExp) {
          expId = matchingExp.id;
        }
      }
    } else if (expId && experiences.length > 0) {
      const matchingExp = experiences.find(
        (e) =>
          e.id === expId ||
          e.slug.includes(expId) ||
          (expId === 'ps5' && e.slug.includes('ps5')) ||
          (expId === 'racing' && e.slug.includes('racing')) ||
          (expId === 'vr' && e.slug.includes('vr'))
      );
      if (matchingExp) {
        expId = matchingExp.id;
      }
    }

    setSelectedExperienceId(expId);
    setSelectedGameId(gameId);

    if (initialOfferCode) {
      const cleanCode = initialOfferCode.trim().toUpperCase();
      setPromoCodeInput(cleanCode);
      setPromoError(null);
      autoAppliedOfferRef.current = '';
    }

    if (!isAnyGameSelection(gameId)) {
      // Specific game is already selected: skip Step 1 and Step 2 completely!
      setStep(3);
      if (isAuthReady && !isBookingBlocked) {
        startBookingTimer();
      }
    } else if (expId) {
      setStep(2);
    } else {
      setStep(1);
    }
  }, [isOpen, initialExperienceId, initialGameId, initialOfferCode, experiences, games, startBookingTimer, isAuthReady, isBookingBlocked]);

  // Real-time synchronization + instant slot cache invalidation on live events
  const { isConnected, isReconnecting, isOffline } = useRealtimeAvailability((msg) => {
    if (
      msg.type === 'BOOKING_CREATED' ||
      msg.type === 'BOOKING_STATUS_CHANGED' ||
      msg.type === 'HOLD_CREATED' ||
      msg.type === 'HOLD_EXPIRED' ||
      msg.type === 'SLOT_AVAILABLE' ||
      msg.type === 'MAINTENANCE_BLOCK' ||
      msg.type === 'STATION_STATUS_CHANGED' ||
      msg.type === 'STORE_HOURS_CHANGED' ||
      msg.type === 'SETTINGS_UPDATED' ||
      msg.type === 'EXPERIENCES_UPDATED' ||
      msg.type === 'PRICING_UPDATED' ||
      msg.type === 'ADMIN_AVAILABILITY_CHANGE' ||
      msg.type === 'AVAILABILITY_INVALIDATED'
    ) {
      slotCacheRef.current.clear();
      if (
        msg.type === 'STORE_HOURS_CHANGED' ||
        msg.type === 'SETTINGS_UPDATED' ||
        msg.type === 'AVAILABILITY_INVALIDATED'
      ) {
        refreshStoreClosure();
      }
      if (isOpen && isAuthReady && step === 6 && selectedExperienceId && selectedDate) {
        api
          .getAvailability(selectedExperienceId, selectedDate, selectedDurationMinutes, selectedPlayersCount)
          .then((fresh) => {
            const cacheKey = `${selectedExperienceId}|${selectedDate}|${selectedDurationMinutes}|${selectedPlayersCount}`;
            slotCacheRef.current.set(cacheKey, { slots: fresh, ts: Date.now() });
            setAvailableSlots(fresh);
          })
          .catch(() => {});
      }
    }
    if (msg.type === 'OFFER_UPDATED' && appliedOffer) {
      autoAppliedOfferRef.current = '';
    }
  });

  const stepTitles = [
    'Choose Experience',
    'Choose Game Title',
    'Select Date',
    'Session Duration',
    'Number of Players',
    'Available Time',
    'Snacks & Drinks',
    'Review & Confirm',
    'Booking Confirmed'
  ];

  const selectedSnacksCount = useMemo(
    () => Object.values(snackQuantities).reduce((sum, q) => sum + (q > 0 ? q : 0), 0),
    [snackQuantities]
  );

  // Currently selected objects
  const currentExperience = useMemo(
    () => experiences.find((e) => e.id === selectedExperienceId) || null,
    [experiences, selectedExperienceId]
  );

  // Studio Audio Lifecycle for Booking Modal (open, step progression, zone pick, slot lock)
  const prevOpenRef = useRef(isOpen);
  const prevStepRef = useRef(step);
  const prevExpRef = useRef(selectedExperienceId);
  const prevSlotKeyRef = useRef<string>('');

  useEffect(() => {
    if (isOpen && !prevOpenRef.current) {
      soundSystem.playModalOpen();
      hapticSystem.navTap();
    }
    prevOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && step !== prevStepRef.current && step < 9) {
      soundSystem.playStepTick(step > prevStepRef.current ? 'next' : 'back');
      hapticSystem.stepTick();
    }
    prevStepRef.current = step;
  }, [isOpen, step]);

  useEffect(() => {
    if (isOpen && selectedExperienceId && selectedExperienceId !== prevExpRef.current) {
      const exp = experiences.find((e) => e.id === selectedExperienceId);
      const token = (exp?.slug || exp?.name || selectedExperienceId).toLowerCase();
      soundSystem.playZoneInteract(exp?.slug || exp?.name || selectedExperienceId);
      const zone: 'ps5' | 'racing' | 'vr' = token.includes('racing')
        ? 'racing'
        : token.includes('vr')
          ? 'vr'
          : 'ps5';
      if (zone !== 'racing') {
        hapticSystem.zonePulse(zone);
      }
    }
    prevExpRef.current = selectedExperienceId;
  }, [isOpen, selectedExperienceId, experiences]);

  useEffect(() => {
    const slotKey = selectedSlot ? `${selectedSlot.stationId}-${selectedSlot.startTime}` : '';
    if (isOpen && slotKey && slotKey !== prevSlotKeyRef.current) {
      soundSystem.playGameCardClick();
      hapticSystem.cardSelect();
    }
    prevSlotKeyRef.current = slotKey;
  }, [isOpen, selectedSlot]);

  // DualSense error rejection buzz on booking errors or expired slot holds
  useEffect(() => {
    if (!isOpen) return;
    if (actionError || slotsError || holdExpired) {
      hapticSystem.errorBuzz();
    }
  }, [isOpen, actionError, slotsError, holdExpired]);

  const experienceGames = useMemo(() => {
    if (!currentExperience) return [];
    const expSlug = currentExperience.slug.includes('racing')
      ? 'racing'
      : currentExperience.slug.includes('vr')
      ? 'vr'
      : 'ps5';
    return games.filter((g) => g.experience === expSlug && g.isActive);
  }, [games, currentExperience]);

  const currentGame = useMemo(
    () => (isAnyGameSelection(selectedGameId) ? null : games.find((g) => g.id === selectedGameId) || null),
    [games, selectedGameId]
  );

  // Duration options based on selected experience
  const durationOptions = useMemo(() => {
    if (!currentExperience) return [{ minutes: 60, label: '1 Hour', desc: 'Standard Session' }];
    if (currentExperience.slug.includes('vr')) {
      return [
        { minutes: 30, label: '30 Minutes', desc: 'Quick VR Blast' },
        { minutes: 60, label: '1 Hour', desc: 'Full VR Immersion' },
        { minutes: 120, label: '2 Hours', desc: 'Extended VR Adventure' }
      ];
    }
    return [
      { minutes: 60, label: '1 Hour', desc: 'Standard Session' },
      { minutes: 120, label: '2 Hours', desc: 'Pro Gaming Stretch' },
      { minutes: 180, label: '3 Hours', desc: 'Marathon Session' }
    ];
  }, [currentExperience]);

  // Player count options
  const playerOptions = useMemo(() => {
    if (!currentExperience) return [1, 2];
    if (currentExperience.slug.includes('racing')) return [1, 2];
    if (currentExperience.slug.includes('vr')) return [1, 2, 3, 4];
    return [1, 2, 3, 4];
  }, [currentExperience]);

  // Advance booking window controlled live from Admin Settings (clamped 1–30 days, IST)
  const maxAdvanceDays = useMemo(() => {
    const raw = Number(settings?.bookingRules?.maxAdvanceDays);
    if (!Number.isFinite(raw)) return 7;
    return Math.min(30, Math.max(1, Math.round(raw)));
  }, [settings?.bookingRules?.maxAdvanceDays]);

  const availableDates = useMemo(() => {
    const dates = [];
    const [y, m, day] = todayIST.split('-').map(Number);
    for (let i = 0; i < maxAdvanceDays; i++) {
      const d = new Date(Date.UTC(y, m - 1, day + i));
      const yy = d.getUTCFullYear();
      const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(d.getUTCDate()).padStart(2, '0');
      const dateStr = `${yy}-${mm}-${dd}`;
      const dayLabel =
        i === 0
          ? 'Today'
          : i === 1
          ? 'Tomorrow'
          : d.toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' });
      const dateLabel = formatDateIN(dateStr);
      dates.push({ dateStr, dayLabel, dateLabel, isToday: i === 0 });
    }
    return dates;
  }, [maxAdvanceDays, todayIST]);

  useEffect(() => {
    if (!selectedDate) return;
    if (!availableDates.some((d) => d.dateStr === selectedDate)) {
      setSelectedDate('');
      setSelectedSlot(null);
    }
  }, [availableDates, selectedDate]);

  // Price calculations (itemized Base + Additional Players + Snacks - Promo Discount)
  const priceCalculation = useMemo(() => {
    let ratePerUnit = currentExperience?.pricingReference.amount || 100;
    let unitLabel = currentExperience?.pricingReference.unit || 'player / hr';

    const matchingTier = pricingTiers.find((p) => p.experienceId === selectedExperienceId);
    if (matchingTier) {
      ratePerUnit = matchingTier.ratePerUnit;
      unitLabel = matchingTier.unitLabel;
    }

    let multiplier = selectedDurationMinutes / 60;
    if (currentExperience?.slug.includes('vr') && selectedDurationMinutes === 30) {
      multiplier = 1;
    }

    const baseGamingSubtotal = Math.round(ratePerUnit * multiplier * selectedPlayersCount);
    const selectedGameRecord = !isAnyGameSelection(selectedGameId)
      ? games.find((g) => g.id === selectedGameId)
      : undefined;
    const rawGameHourlyAdj = Number(selectedGameRecord?.hourlyPriceAdjustment);
    const gameHourlyAdjustment = Number.isFinite(rawGameHourlyAdj)
      ? Math.max(-5000, Math.min(5000, Math.round(rawGameHourlyAdj)))
      : 0;
    const rawGameAdjTotal = Math.round(gameHourlyAdjustment * (selectedDurationMinutes / 60) * selectedPlayersCount);

    const basePrice = Math.round(ratePerUnit * multiplier);
    const additionalPlayerCharges = Math.max(0, baseGamingSubtotal - basePrice);
    const gamingTotal = Math.max(0, baseGamingSubtotal + rawGameAdjTotal);
    const gamePriceAdjustmentTotal = gamingTotal - baseGamingSubtotal;

    let snacksTotal = 0;
    Object.entries(snackQuantities).forEach(([snackId, qty]) => {
      if (qty > 0) {
        const item = snacks.find((s) => s.id === snackId);
        if (item) {
          snacksTotal += item.price * qty;
        }
      }
    });

    const preDiscountTotal = gamingTotal + snacksTotal;
    const discountAmount = appliedOffer ? Math.min(preDiscountTotal, Math.max(0, appliedOffer.discountAmount)) : 0;

    return {
      ratePerUnit,
      unitLabel,
      basePrice,
      additionalPlayerCharges,
      gameHourlyAdjustment,
      gamePriceAdjustmentTotal,
      gamingTotal,
      snacksTotal,
      discountAmount,
      grandTotal: Math.max(0, preDiscountTotal - discountAmount)
    };
  }, [currentExperience, selectedExperienceId, pricingTiers, selectedDurationMinutes, selectedPlayersCount, selectedGameId, games, snackQuantities, snacks, appliedOffer]);

  const experienceNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const exp of experiences) {
      map.set(exp.id, exp.name);
    }
    return map;
  }, [experiences]);

  const evaluatedOffers = useMemo(() => {
    const subtotal = priceCalculation.gamingTotal + priceCalculation.snacksTotal;
    const todayIST = getTodayIST();
    return availableOffers
      .map((offer) => {
        const restrictedIds = Array.isArray(offer.applicableExperienceIds)
          ? offer.applicableExperienceIds.filter(Boolean)
          : [];
        const zoneNames = restrictedIds
          .map((id) => experienceNameMap.get(id))
          .filter((name): name is string => Boolean(name));
        const scopeLabel =
          restrictedIds.length === 0
            ? 'All gaming zones'
            : zoneNames.length > 0
            ? zoneNames.join(', ')
            : 'Selected gaming zones';

        const notStarted = Boolean(offer.validFrom && todayIST < offer.validFrom);
        const expired = Boolean(offer.validUntil && todayIST > offer.validUntil);
        const zoneMatches =
          restrictedIds.length === 0 ||
          (Boolean(selectedExperienceId) && restrictedIds.includes(selectedExperienceId));
        const minRequired = Number(offer.minBookingAmount || 0);
        const shortfall = Math.max(0, minRequired - subtotal);
        const meetsMin = subtotal >= minRequired;

        let estimatedSavings = 0;
        if (offer.discountType === 'percentage') {
          estimatedSavings = Math.round((subtotal * offer.discountValue) / 100);
          if (offer.maxDiscountAmount && estimatedSavings > offer.maxDiscountAmount) {
            estimatedSavings = offer.maxDiscountAmount;
          }
        } else {
          estimatedSavings = Math.min(subtotal, Math.round(offer.discountValue));
        }

        let ineligibleReason: string | null = null;
        if (notStarted) {
          ineligibleReason = `Starts on ${formatDateIN(offer.validFrom)}`;
        } else if (expired) {
          ineligibleReason = 'This offer has expired';
        } else if (!zoneMatches) {
          ineligibleReason = `Valid on ${scopeLabel} only`;
        } else if (!meetsMin) {
          ineligibleReason = `Add ₹${shortfall.toLocaleString('en-IN')} more to reach ₹${minRequired.toLocaleString('en-IN')} minimum`;
        }

        const isEligible = ineligibleReason === null && subtotal > 0;
        const discountLabel =
          offer.discountType === 'percentage'
            ? `${Math.round(offer.discountValue * 100) / 100}% off`
            : `₹${offer.discountValue} off`;

        return {
          offer,
          scopeLabel,
          discountLabel,
          estimatedSavings,
          isEligible,
          ineligibleReason
        };
      })
      .sort((a, b) => {
        if (a.isEligible !== b.isEligible) return a.isEligible ? -1 : 1;
        return b.estimatedSavings - a.estimatedSavings;
      });
  }, [availableOffers, experienceNameMap, selectedExperienceId, priceCalculation.gamingTotal, priceCalculation.snacksTotal]);

  const eligibleOffersCount = useMemo(
    () => evaluatedOffers.filter((entry) => entry.isEligible).length,
    [evaluatedOffers]
  );

  const triggerPromoCelebrate = useCallback(() => {
    const nextKey = Date.now();
    setPromoCelebrateKey(nextKey);
    try {
      hapticSystem.trigger('cardSelect', { skipVisual: true });
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([14, 28, 18]);
      }
    } catch {
      // Ignore haptic unavailability
    }
    if (celebrateTimerRef.current) window.clearTimeout(celebrateTimerRef.current);
    celebrateTimerRef.current = window.setTimeout(() => {
      setPromoCelebrateKey((prev) => (prev === nextKey ? 0 : prev));
    }, 1150);
  }, []);

  const triggerPromoReject = useCallback((message: string, targetCode?: string) => {
    const nextKey = Date.now();
    setPromoError(message);
    setPromoInputShakeKey(nextKey);
    if (targetCode) {
      setRejectedOfferFeedback({ code: targetCode.toUpperCase(), key: nextKey, message });
    }
    try {
      hapticSystem.trigger('errorBuzz', { skipVisual: true });
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([26, 24, 26]);
      }
    } catch {
      // Ignore haptic unavailability
    }
  }, []);

  const handleApplyPromoCode = useCallback(async (overrideCode?: string, fromPicker?: boolean) => {
    const clean = (overrideCode ?? promoCodeInput).trim().toUpperCase();
    if (!clean) {
      triggerPromoReject('Enter a promo code to apply.');
      return;
    }

    // If picked directly from the available offers list and known ineligible, refuse immediately with shake animation
    if (fromPicker) {
      const pickedEntry = evaluatedOffers.find((e) => e.offer.code.toUpperCase() === clean);
      if (pickedEntry && !pickedEntry.isEligible) {
        triggerPromoReject(
          pickedEntry.ineligibleReason || `${clean} is not applicable to this booking.`,
          clean
        );
        return;
      }
    }

    try {
      setIsValidatingPromo(true);
      setPromoError(null);
      setRejectedOfferFeedback(null);
      const subtotal = priceCalculation.gamingTotal + priceCalculation.snacksTotal;
      const result = await api.validateOfferCode({
        code: clean,
        bookingAmount: subtotal,
        experienceId: selectedExperienceId || undefined
      });
      setPromoCodeInput(result.code);
      setAppliedOffer({
        code: result.code,
        title: result.title,
        discountAmount: result.discountAmount
      });
      setIsOffersPickerOpen(false);
      triggerPromoCelebrate();
    } catch (err: any) {
      if (!fromPicker) {
        setAppliedOffer(null);
      }
      triggerPromoReject(
        err.message || 'Promo code is invalid or not applicable for this booking.',
        fromPicker ? clean : undefined
      );
    } finally {
      setIsValidatingPromo(false);
    }
  }, [promoCodeInput, evaluatedOffers, priceCalculation.gamingTotal, priceCalculation.snacksTotal, selectedExperienceId, triggerPromoCelebrate, triggerPromoReject]);

  // Automatically validate prefilled storefront offer code once checkout subtotal is reached
  useEffect(() => {
    if (!isOpen || step !== 8 || !initialOfferCode) return;
    const clean = initialOfferCode.trim().toUpperCase();
    const subtotal = priceCalculation.gamingTotal + priceCalculation.snacksTotal;
    const sig = `${clean}|${selectedExperienceId}|${subtotal}`;
    if (!clean || subtotal <= 0 || autoAppliedOfferRef.current === sig) return;
    autoAppliedOfferRef.current = sig;
    handleApplyPromoCode(clean);
  }, [isOpen, step, initialOfferCode, selectedExperienceId, priceCalculation.gamingTotal, priceCalculation.snacksTotal, handleApplyPromoCode]);

  // Background prefetch helper so Step 6 opens instantaneously
  const prefetchAvailability = useCallback(
    (expId: string, date: string, duration: number, players: number) => {
      if (!expId || !date) return;
      const cacheKey = `${expId}|${date}|${duration}|${players}`;
      const existing = slotCacheRef.current.get(cacheKey);
      if (existing && Date.now() - existing.ts < 20000) return;

      api
        .getAvailability(expId, date, duration, players)
        .then((slots) => {
          slotCacheRef.current.set(cacheKey, { slots, ts: Date.now() });
        })
        .catch(() => {});
    },
    []
  );

  // Prefetch slots in the background during Steps 3, 4, and 5
  useEffect(() => {
    if (!isOpen || !isAuthReady || !selectedExperienceId || !selectedDate) return;
    if (step >= 3 && step <= 5) {
      prefetchAvailability(selectedExperienceId, selectedDate, selectedDurationMinutes, selectedPlayersCount);
      if (step === 5) {
        // Warm common player counts too for 0ms click-to-slots
        for (const p of playerOptions) {
          if (p !== selectedPlayersCount) {
            prefetchAvailability(selectedExperienceId, selectedDate, selectedDurationMinutes, p);
          }
        }
      }
    }
  }, [
    isOpen,
    isAuthReady,
    step,
    selectedExperienceId,
    selectedDate,
    selectedDurationMinutes,
    selectedPlayersCount,
    playerOptions,
    prefetchAvailability
  ]);

  // Fetch available slots from backend with instant cache display + AbortController
  const fetchAvailableSlots = useCallback(
    async (forceRefresh = false) => {
      if (!selectedExperienceId || !selectedDate) return;
      const cacheKey = `${selectedExperienceId}|${selectedDate}|${selectedDurationMinutes}|${selectedPlayersCount}`;
      const cached = slotCacheRef.current.get(cacheKey);
      const isFreshCache = cached && Date.now() - cached.ts < 20000;

      if (cached && !forceRefresh) {
        setAvailableSlots(cached.slots);
        setSlotsError(null);
        if (isFreshCache) {
          setIsLoadingSlots(false);
          // Silently revalidate in background without spinner flash
          api
            .getAvailability(selectedExperienceId, selectedDate, selectedDurationMinutes, selectedPlayersCount)
            .then((fresh) => {
              slotCacheRef.current.set(cacheKey, { slots: fresh, ts: Date.now() });
              setAvailableSlots(fresh);
            })
            .catch(() => {});
          return;
        }
      }

      if (slotAbortRef.current) {
        slotAbortRef.current.abort();
      }
      const controller = new AbortController();
      slotAbortRef.current = controller;

      try {
        if (!cached || forceRefresh) {
          setIsLoadingSlots(true);
        }
        setSlotsError(null);
        const slots = await api.getAvailability(
          selectedExperienceId,
          selectedDate,
          selectedDurationMinutes,
          selectedPlayersCount,
          controller.signal
        );
        slotCacheRef.current.set(cacheKey, { slots, ts: Date.now() });
        setAvailableSlots(slots);
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        setSlotsError(err.message || 'Failed to fetch live slot availability.');
      } finally {
        if (slotAbortRef.current === controller) {
          setIsLoadingSlots(false);
        }
      }
    },
    [selectedExperienceId, selectedDate, selectedDurationMinutes, selectedPlayersCount]
  );

  // Fetch slots whenever step 6 is entered
  useEffect(() => {
    if (isOpen && isAuthReady && step === 6) {
      fetchAvailableSlots(false);
    }
    return () => {
      if (step !== 6 && slotAbortRef.current) {
        slotAbortRef.current.abort();
      }
    };
  }, [isOpen, isAuthReady, step, fetchAvailableSlots]);

  // Countdown timer effect (runs only once logged in and timer is active)
  useEffect(() => {
    if (!isOpen || !isAuthReady || !isTimerActive || step >= 9 || holdExpired) return;

    const interval = setInterval(() => {
      const now = Date.now();
      const diff = Math.max(0, Math.floor((bookingExpiryTime - now) / 1000));
      setRemainingHoldSeconds(diff);

      if (diff <= 0) {
        setHoldExpired(true);
        setIsTimerActive(false);
        if (activeHold) {
          api.releaseHold(activeHold.holdToken).catch(() => {});
        }
        clearInterval(interval);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [isOpen, isAuthReady, isTimerActive, step, holdExpired, bookingExpiryTime, activeHold]);

  // Reset to new booking if hold expired
  const handleResetToNewBooking = () => {
    if (activeHold) {
      api.releaseHold(activeHold.holdToken).catch(() => {});
    }
    setActiveHold(null);
    setHoldExpired(false);
    setIsTimerActive(false);
    setRemainingHoldSeconds(300);
    setSelectedSlot(null);
    setCompletedBooking(null);
    setActionError(null);
    setSavedImageModalUrl(null);
    setShowShareModal(false);
    setIsCopied(false);
    clientRequestIdRef.current = `req_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

    if (initialExperienceId) {
      setSelectedExperienceId(initialExperienceId);
      if (initialGameId) {
        setSelectedGameId(initialGameId);
        startBookingTimer();
        setStep(3);
      } else {
        setSelectedGameId(ANY_GAME_SENTINEL);
        setStep(2);
      }
    } else {
      setSelectedExperienceId('');
      setSelectedGameId(ANY_GAME_SENTINEL);
      setStep(1);
    }
  };

  // Release any existing hold when the user edits experience, date, duration, or player count
  const clearStaleHold = () => {
    if (activeHold) {
      api.releaseHold(activeHold.holdToken).catch(() => {});
    }
    setActiveHold(null);
    setSelectedSlot(null);
    setIsTimerActive(false);
    setHoldExpired(false);
    setActionError(null);
  };

  // Step 6: Select slot & hold
  const handleSelectSlot = async (slot: AvailableTimeSlot) => {
    if (isHoldingSlot) return;

    if (!slot.isAvailable) {
      setActionError(slot.reason || 'Sorry, this time is no longer available. Please select another time.');
      fetchAvailableSlots();
      return;
    }

    try {
      setIsHoldingSlot(true);
      setActionError(null);

      if (
        activeHold &&
        (activeHold.startTime !== slot.startTime ||
          activeHold.date !== selectedDate ||
          activeHold.experienceId !== selectedExperienceId ||
          activeHold.durationMinutes !== selectedDurationMinutes ||
          activeHold.playersCount !== selectedPlayersCount)
      ) {
        api.releaseHold(activeHold.holdToken).catch(() => {});
      }

      const hold = await api.createHold({
        experienceId: selectedExperienceId,
        date: selectedDate,
        startTime: slot.startTime,
        durationMinutes: selectedDurationMinutes,
        playersCount: selectedPlayersCount,
        customerPhone: (customerPhone || loggedInCustomer?.phone || '').replace(/\D/g, '').slice(-10) || undefined
      });

      setActiveHold(hold);
      setSelectedSlot(slot);

      const expTime = new Date(hold.expiresAt).getTime();
      setBookingExpiryTime(expTime);
      const remainingSec = Math.max(0, Math.floor((expTime - Date.now()) / 1000));
      setRemainingHoldSeconds(remainingSec || 300);
      setIsTimerActive(true);
      setHoldExpired(false);

      setStep(7);
    } catch (err: any) {
      setActionError(err.message || 'Sorry, this time is no longer available. Please select another time.');
      refreshStoreClosure();
      fetchAvailableSlots(true);
    } finally {
      setIsHoldingSlot(false);
    }
  };

  // Final booking submission (direct Website Booking from unified Step 8)
  const handleConfirmBooking = async () => {
    if (!selectedExperienceId || !selectedDate || !selectedSlot) {
      setActionError('Missing slot information. Please select an available time slot.');
      setStep(6);
      fetchAvailableSlots(true);
      modalBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (!activeHold?.holdToken) {
      setActionError('Your slot hold is missing or expired. Please pick an available time slot.');
      setStep(6);
      fetchAvailableSlots(true);
      modalBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (
      holdExpired ||
      (activeHold.experienceId && activeHold.experienceId !== selectedExperienceId) ||
      (activeHold.date && activeHold.date !== selectedDate) ||
      (activeHold.startTime && activeHold.startTime !== selectedSlot.startTime) ||
      (typeof activeHold.durationMinutes === 'number' && activeHold.durationMinutes !== selectedDurationMinutes) ||
      (typeof activeHold.playersCount === 'number' && activeHold.playersCount !== selectedPlayersCount)
    ) {
      clearStaleHold();
      setActionError('Your booking hold changed or expired. Please select another available time.');
      setStep(6);
      fetchAvailableSlots(true);
      modalBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (!customerName.trim() || customerPhone.replace(/\D/g, '').length !== 10) {
      setActionError('Please ensure your account has a valid name and 10-digit mobile number.');
      modalBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (!ageConsentConfirmed) {
      setActionError('Please confirm you are 18 years or older, or have parent/guardian consent to confirm this booking.');
      modalBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    try {
      setIsSubmitting(true);
      setActionError(null);

      const selectedSnackList = Object.entries(snackQuantities)
        .filter(([_, qty]) => qty > 0)
        .map(([snackId, qty]) => {
          const item = snacks.find((s) => s.id === snackId);
          return {
            id: snackId,
            name: item?.name || 'Snack Item',
            price: item?.price || 0,
            quantity: qty
          };
        });

      const bookingPayload = {
        clientRequestId: clientRequestIdRef.current,
        holdToken: activeHold?.holdToken || '',
        experienceId: selectedExperienceId,
        experienceName: currentExperience?.name || 'Gaming Experience',
        gameId: normalizeGameIdForPayload(selectedGameId),
        gameName: currentGame?.name || undefined,
        stationId: selectedSlot.stationId,
        stationName: selectedSlot.stationName,
        date: selectedDate,
        startTime: selectedSlot.startTime,
        endTime: selectedSlot.endTime,
        displayTimeRange: selectedSlot.displayLabel,
        durationMinutes: selectedDurationMinutes,
        durationLabel: selectedDurationMinutes >= 60 ? `${selectedDurationMinutes / 60} Hour(s)` : `${selectedDurationMinutes} Mins`,
        playersCount: selectedPlayersCount,
        customerName: customerName.trim(),
        customerPhone: customerPhone.replace(/\D/g, ''),
        customerEmail: customerEmail.trim() || undefined,
        customerNotes: customerNotes.trim() || undefined,
        bookingMethod: 'website' as const,
        offerCode: appliedOffer?.code || undefined,
        pricing: {
          ratePerUnit: priceCalculation.ratePerUnit,
          unitLabel: priceCalculation.unitLabel,
          gamingTotal: priceCalculation.gamingTotal,
          snacksTotal: priceCalculation.snacksTotal,
          grandTotal: priceCalculation.grandTotal
        },
        snacks: selectedSnackList
      };

      const booking = await api.createBooking(bookingPayload);
      slotCacheRef.current.clear();
      setCompletedBooking(booking);
      setIsTimerActive(false);
      triggerCelebration('booking', 'Booking confirmed', booking.bookingCode);
      hapticSystem.bookingSymphony(confirmationVoucherRef.current);

      setStep(9);
    } catch (err: any) {
      setActionError(err.message || 'Failed to complete booking. Please try again.');
      refreshStoreClosure();
      modalBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Downloads
  const handleDownloadPdf = async () => {
    if (!completedBooking) return;
    try {
      setIsExportingPdf(true);
      setActionError(null);
      await downloadBookingPdf(completedBooking, null);
      setShareFeedback('Booking PDF voucher downloaded!');
    } catch (err) {
      setActionError('Failed to generate PDF voucher. Please try again.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleDownloadImage = async () => {
    if (!completedBooking) return;
    try {
      setIsExportingImage(true);
      setActionError(null);
      const url = await downloadBookingImage(completedBooking);
      setSavedImageModalUrl(url);
      setShareFeedback('Booking image voucher generated!');
    } catch (err) {
      setActionError('Failed to generate booking image voucher. Please try sharing or PDF.');
    } finally {
      setIsExportingImage(false);
    }
  };

  const handleShareBooking = async () => {
    if (!completedBooking) return;
    try {
      setIsSharing(true);
      setActionError(null);
      setShareFeedback(null);

      const result = await shareBooking(completedBooking);
      if (result.method === 'native' && result.success) {
        setShareFeedback('Share dialog opened successfully!');
      } else {
        setShowShareModal(true);
        if (result.method === 'clipboard' && result.success) {
          setIsCopied(true);
          setShareFeedback('Booking details copied to clipboard!');
        }
      }
    } catch (err) {
      setShowShareModal(true);
    } finally {
      setIsSharing(false);
    }
  };

  // Reset modal state on close
  const handleClose = () => {
    if (activeHold && step < 9) {
      api.releaseHold(activeHold.holdToken).catch(() => {});
    }
    setStep(1);
    setSelectedSlot(null);
    setActiveHold(null);
    setIsTimerActive(false);
    setHoldExpired(false);
    setCompletedBooking(null);
    setActionError(null);
    setSavedImageModalUrl(null);
    setShowShareModal(false);
    setPreviewGameModal(null);
    setPreviewSnackModal(null);
    setShowExitConfirm(false);
    setIsCopied(false);
    soundSystem.playModalClose();
    hapticSystem.navTap();
    onClose();
  };

  const hasBookingProgress = isAuthReady && !isBookingBlocked && (step > 1 || Boolean(selectedExperienceId) || !isAnyGameSelection(selectedGameId) || Boolean(activeHold));

  const handleRequestClose = () => {
    if (isAuthReady && step < 9 && hasBookingProgress && !holdExpired) {
      setShowExitConfirm(true);
    } else {
      handleClose();
    }
  };

  // Escape key handler
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (savedImageModalUrl) {
          setSavedImageModalUrl(null);
        } else if (showShareModal) {
          setShowShareModal(false);
        } else if (previewGameModal) {
          setPreviewGameModal(null);
        } else if (previewSnackModal) {
          setPreviewSnackModal(null);
        } else if (showExitConfirm) {
          setShowExitConfirm(false);
        } else {
          handleRequestClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, savedImageModalUrl, showShareModal, previewGameModal, previewSnackModal, showExitConfirm, hasBookingProgress, isAuthReady]);

  if (!isOpen || typeof document === 'undefined') return null;

  const formatCountdown = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Book a Gaming Slot"
      className="fixed inset-0 z-[99999] flex items-center justify-center p-2.5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4 md:p-6 bg-[#07090F]/95 select-none overscroll-none"
    >
      <div
        className="relative w-full max-w-[98%] sm:max-w-[92%] md:max-w-3xl lg:max-w-4xl xl:max-w-5xl h-full max-h-full sm:h-[88dvh] sm:max-h-[90dvh] flex flex-col rounded-2xl sm:rounded-3xl bg-[#0C0C0A] text-[#FFFFFF] border border-white/[0.10] shadow-[0_28px_70px_-15px_rgba(0,0,0,0.9)] overflow-hidden antialiased select-auto pointer-events-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <ConfirmationCelebration event={celebration} onDone={clearCelebration} />
        {/* Offline Warning Banner */}
        {isOffline && (
          <div className="bg-[#17171A] border-b border-white/[0.10] text-[#FFFFFF] text-sm px-4 py-2 flex items-center justify-center gap-2 font-semibold shrink-0">
            <WifiOff className="w-4 h-4 text-[#FACC15]" />
            <span>Live availability is temporarily unavailable. Please refresh and try again.</span>
          </div>
        )}

        {/* Modal Header */}
        <div className="p-3 sm:p-4 md:px-6 border-b border-white/[0.08] flex items-center justify-between bg-[#0C0C0A] shrink-0 gap-2 sm:gap-3 text-left">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#FACC15] flex items-center justify-center text-[#0F172A] shadow-md shrink-0">
              <CalendarCheck className="w-4 h-4 text-[#0F172A]" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-bold text-[#FFFFFF] leading-tight">
                  {!isAuthReady
                    ? 'Sign In to Book a Slot'
                    : isBookingBlocked
                    ? 'Bookings paused'
                    : step === 9
                    ? 'Booking Confirmed'
                    : 'Book a Gaming Slot'}
                </h3>
                {isAuthReady && !isBookingBlocked && step <= 8 && !holdExpired && (
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#17171A] text-[#FACC15] border border-[#FACC15]/35 shrink-0 font-mono tabular-nums">
                    Step {step} of 8
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--color-muted)] leading-snug mt-0.5">
                {!isAuthReady
                  ? 'Sign in to reserve your slot'
                  : isBookingBlocked
                  ? 'Contact the counter desk to unblock'
                  : step === 9
                  ? 'Show your QR pass at the desk'
                  : stepTitles[step - 1] || 'Reservation'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Real-time Connection Status Indicator */}
            {isAuthReady && isConnected && (
              <div
                className={`items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-950/80 text-emerald-300 border border-emerald-500/40 shrink-0 ${
                  isTimerActive ? 'hidden sm:flex' : 'flex'
                }`}
                title="Connected to central database • Live availability active"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                <span className="hidden sm:inline">Live Availability</span>
                <span className="sm:hidden">Live</span>
              </div>
            )}
            {isAuthReady && isReconnecting && (
              <div
                className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-full text-xs font-semibold bg-[#17171A] text-[#FACC15] border border-[#FACC15]/40 shrink-0"
                title="Reconnecting to central database"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#FACC15] shrink-0" />
                <span>Reconnecting...</span>
              </div>
            )}
            {isAuthReady && isOffline && (
              <div
                className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-full text-xs font-semibold bg-[#17171A] text-[#C2C4C8] border border-white/[0.10] shrink-0"
                title="Offline - Reconnecting when internet is restored"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#B4B9C4] shrink-0" />
                <span>Offline</span>
              </div>
            )}

            {/* Single 5-Minute Booking Window Countdown (Header Only) */}
            {isAuthReady && !isBookingBlocked && isTimerActive && step <= 8 && !holdExpired && (
              <div
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-sm font-bold border transition-colors shrink-0 ${
                  remainingHoldSeconds <= 60
                    ? 'bg-red-950/80 text-red-300 border-red-500/60'
                    : 'bg-[#17171A] text-[#FACC15] border-[#FACC15]/40'
                }`}
                title="5-minute booking window"
              >
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span className="font-mono tabular-nums">{formatCountdown(remainingHoldSeconds)}</span>
                <span className="text-xs font-normal text-[#C2C4C8] hidden md:inline">left</span>
              </div>
            )}

            <button
              onClick={handleRequestClose}
              className="p-1.5 sm:p-2 rounded-xl text-[#C2C4C8] hover:text-[#FFFFFF] hover:bg-[#17171A] transition-colors cursor-pointer shrink-0"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        {isAuthReady && !isBookingBlocked && step <= 8 && !holdExpired && (
          <div className="w-full bg-[#17171A] h-1.5 shrink-0">
            <div
              className="bg-[#FACC15] h-1.5 transition-all duration-300"
              style={{ width: `${(step / 8) * 100}%` }}
            />
          </div>
        )}

        {/* Action Error Banner */}
        {actionError && (
          <div className="m-3 sm:m-4 mb-0 p-3 rounded-xl bg-red-950/70 border border-red-500/45 text-red-200 text-sm flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
              <span>{actionError}</span>
            </div>
            <button onClick={() => setActionError(null)} className="text-red-300 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Share Feedback Toast */}
        {shareFeedback && (
          <div className="m-3 sm:m-4 mb-0 p-2.5 rounded-xl bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-sm flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1.5">
              <Check className="w-4 h-4 text-emerald-400" />
              <span>{shareFeedback}</span>
            </div>
            <button onClick={() => setShareFeedback(null)} className="text-emerald-400 hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Modal Scrollable Body */}
        <div
          ref={modalBodyRef}
          data-lenis-prevent
          className="flex-1 overflow-y-auto overscroll-contain min-h-0 p-3.5 sm:p-6 pb-6 bg-[#0C0C0A] text-left"
        >
          <div ref={modalElasticRef} className="space-y-4 sm:space-y-5">
          {!loggedInCustomer ? (
            <div className="py-2 sm:py-4">
              <CustomerAuthPanel
                onAuthSuccess={(result) => {
                  onCustomerAuthChange?.(result.customer);
                  setCustomerName(result.customer.name || '');
                  setCustomerPhone(result.customer.phone.replace(/\D/g, '').slice(-10));
                  setCustomerEmail(result.customer.email || '');
                  triggerCelebration(
                    'signin',
                    result.claimedExisting
                      ? 'Account claimed'
                      : result.isNew
                      ? 'Account created'
                      : 'Signed in',
                    result.customer.name || undefined
                  );
                  if (!isAnyGameSelection(selectedGameId)) {
                    setStep(3);
                    if (!result.customer.bookingBlocked) {
                      startBookingTimer();
                    }
                  } else if (selectedExperienceId) {
                    setStep(2);
                  } else {
                    setStep(1);
                  }
                }}
                onLookupBookingCode={async () => {
                  _onOpenMyBookings?.();
                }}
              />
            </div>
          ) : loggedInCustomer.mustChangePassword ? (
            <div className="py-4 sm:py-6 max-w-md mx-auto">
              <ForcePasswordChangeCard
                customer={loggedInCustomer}
                onUpdated={(result) => {
                  onCustomerAuthChange?.(result.customer);
                }}
                onSignOut={async () => {
                  await api.customerLogout().catch(() => {});
                  onCustomerAuthChange?.(null);
                }}
              />
            </div>
          ) : isBookingBlocked ? (
            <div className="py-10 px-4 text-center space-y-4 max-w-md mx-auto my-auto">
              <div className="w-14 h-14 rounded-2xl bg-red-950/50 border border-red-500/35 text-red-300 flex items-center justify-center mx-auto">
                <AlertCircle className="w-7 h-7" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h4 className="text-base font-semibold text-[var(--color-ink)]">
                  New bookings are paused
                </h4>
                <p className="text-sm text-[var(--color-ink-2)] leading-relaxed">
                  Your mobile number was paused after 3 consecutive missed bookings without desk check-in. You remain signed in and can still check past bookings and rewards.
                </p>
                <p className="text-xs text-[var(--color-muted)] leading-relaxed pt-1">
                  Please speak with the counter desk to unblock your number for new reservations.
                </p>
              </div>
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
                {_onOpenMyBookings && (
                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      _onOpenMyBookings();
                    }}
                    className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-[var(--color-accent-ink)] text-sm font-semibold cursor-pointer transition-colors"
                  >
                    View My Bookings
                  </button>
                )}
                <a
                  href="tel:+918088147099"
                  className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--color-paper-2)] hover:bg-[var(--color-paper-3)] border border-white/[0.08] text-[var(--color-ink)] text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Phone className="w-4 h-4 text-[var(--color-accent)]" aria-hidden="true" />
                  <span>Call store</span>
                </a>
                <button
                  type="button"
                  onClick={handleClose}
                  className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-medium text-[var(--color-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-paper-2)] cursor-pointer transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
          ) : holdExpired ? (
            <div className="py-12 px-4 text-center space-y-4 max-w-md mx-auto my-auto">
              <div className="w-16 h-16 rounded-full bg-red-950/60 border border-red-500/45 text-red-400 flex items-center justify-center mx-auto shadow-sm">
                <Clock className="w-8 h-8" />
              </div>
              <h4 className="text-sm sm:text-base font-bold text-[#FFFFFF]">
                Your booking hold has expired. Please select another available time.
              </h4>
              <p className="text-sm text-[#C2C4C8] leading-relaxed max-w-sm mx-auto">
                Temporary holds last 5 minutes to keep availability fair across all connected customers. Your previous slot has been released back to live availability.
              </p>
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleResetToNewBooking}
                  className="w-full sm:w-auto px-4 py-2.5 bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] rounded-xl text-sm font-bold shadow-md cursor-pointer transition-all flex items-center justify-center gap-2 active:translate-y-0.5"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Select Another Available Time</span>
                </button>
              </div>
            </div>
          ) : (
            <>
          
          {/* STEP 1: CHOOSE EXPERIENCE */}
          {step === 1 && (
            <div className="space-y-4">
              <p className="text-sm text-[#C2C4C8]">
                Select a format to continue.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-3.5">
                {experiences.map((exp) => {
                  const isSelected = selectedExperienceId === exp.id;
                  const matchingTiers = pricingTiers.filter((p) => p.isActive !== false && p.experienceId === exp.id);
                  const primaryTier = matchingTiers.find((p) => p.isPopular) || matchingTiers[0];
                  const isPopular = Boolean(primaryTier?.isPopular);
                  const price = primaryTier?.ratePerUnit || exp.pricingReference.amount;
                  const unit = primaryTier?.unitLabel || exp.pricingReference.unit;

                  return (
                    <div
                      key={exp.id}
                      onClick={() => {
                        if (selectedExperienceId !== exp.id) {
                          clearStaleHold();
                        }
                        setSelectedExperienceId(exp.id);
                        setStep(2);
                      }}
                      data-selected={isSelected ? 'true' : undefined}
                      data-selectable="true"
                      className={`relative overflow-hidden cursor-pointer rounded-2xl p-4 transition-transform duration-200 touch-manipulation border flex flex-col justify-between group ${
                        isSelected
                          ? 'border-[#FACC15] bg-[#1C1B18] ring-1 ring-[#FACC15]/50'
                          : isPopular
                          ? 'border-[#FACC15]/70 bg-[#1B1A16] shadow-[0_14px_34px_-16px_rgba(250,204,21,0.4)] hover:-translate-y-1'
                          : 'border-white/[0.10] bg-[#17171A] hover:border-[#FACC15]/55 hover:-translate-y-0.5'
                      }`}
                    >
                      {isPopular && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#F59E0B] via-[#FACC15] to-[#F97316]"
                        />
                      )}

                      <div>
                        <div className="relative aspect-[16/10] overflow-hidden mb-3 rounded-xl border-0 bg-transparent flex items-center justify-center">
                          {isPopular && (
                            <span className="absolute top-2 right-2 z-10 inline-flex items-center gap-1 rounded-md bg-[#FACC15] px-2 py-1 text-[11px] font-bold leading-none text-[#0F172A] shadow-md">
                              <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                              Popular choice
                            </span>
                          )}
                          <img
                            src={
                              exp.image && !exp.image.includes('unsplash.com')
                                ? exp.image
                                : exp.slug.includes('racing')
                                ? racingShowroomImg
                                : exp.slug.includes('vr')
                                ? vrShowroomImg
                                : ps5ShowroomImg
                            }
                            alt={exp.name}
                            referrerPolicy="no-referrer"
                            className={`w-full h-full border-0 bg-transparent transition-transform duration-300 group-hover:scale-105 ${
                              exp.image && exp.image.startsWith('/site-images/')
                                ? 'object-contain'
                                : 'object-cover'
                            }`}
                          />
                        </div>
                        <h5 className={`font-bold text-[#FFFFFF] ${isPopular ? 'text-[15px]' : 'text-sm'}`}>
                          {exp.name}
                        </h5>
                        <p className={`font-extrabold text-[#FACC15] font-mono tabular-nums mt-0.5 ${isPopular ? 'text-lg' : 'text-base'}`}>
                          ₹{price}<span className="text-sm font-medium text-[#C2C4C8]">/{unit}</span>
                        </p>
                        <p className="text-xs text-[#C2C4C8] mt-1 leading-relaxed line-clamp-2">
                          {exp.tagline}
                        </p>
                      </div>

                      {isPopular ? (
                        <div className="mt-4 rounded-xl bg-[#FACC15] px-3.5 py-2.5 flex items-center justify-between text-xs font-bold text-[#0F172A] group-hover:bg-[#FDE047] transition-colors">
                          <span>Select Popular</span>
                          <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 text-[#0F172A]" />
                        </div>
                      ) : (
                        <div className="mt-4 pt-3 border-t border-white/[0.08] flex items-center justify-between text-sm font-bold text-[#FACC15] group-hover:text-[#FDE047]">
                          <span>Select Experience</span>
                          <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1 text-[#FACC15]" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 2: CHOOSE GAME */}
          {step === 2 && currentExperience && (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs sm:text-sm text-[#C2C4C8]">
                  Pick a title or skip to decide at the desk.
                </p>
                <span className="text-xs font-semibold text-[#FACC15] bg-[#17171A] px-2.5 py-1 rounded-lg border border-[#FACC15]/30 shrink-0">
                  {currentExperience.name}
                </span>
              </div>

              {/* Single Compact Default Option: Any Game */}
              {(() => {
                const isAnySelected = isAnyGameSelection(selectedGameId);
                return (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedGameId(ANY_GAME_SENTINEL);
                      startBookingTimer();
                      setStep(3);
                    }}
                    aria-pressed={isAnySelected}
                    data-selected={isAnySelected ? 'true' : undefined}
                    data-selectable="true"
                    className={`w-full text-left cursor-pointer rounded-xl border px-3.5 py-3 sm:px-4 sm:py-3.5 transition-colors touch-manipulation flex items-center justify-between gap-3 group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FACC15] ${
                      isAnySelected
                        ? 'border-[#FACC15] bg-[#1D1C14]'
                        : 'border-white/[0.12] bg-[#17171A] hover:border-[#FACC15]/50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl shrink-0 flex items-center justify-center border ${
                        isAnySelected
                          ? 'bg-[#FACC15]/15 border-[#FACC15]/50 text-[#FACC15]'
                          : 'bg-[#0C0C0A] border-white/[0.08] text-[#C2C4C8]'
                      }`}>
                        <Gamepad2 className="w-4 h-4 sm:w-5 sm:h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-[#FFFFFF] truncate">
                            Any Game
                          </span>
                          {isAnySelected && (
                            <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-[#FACC15]/15 text-[#FACC15] border border-[#FACC15]/35 shrink-0">
                              Selected
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#C2C4C8] truncate">
                          Decide at desk on arrival
                        </p>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#FACC15] px-3 py-1.5 text-xs font-bold text-[#0F172A] shrink-0 transition-colors group-hover:bg-[#EAB308]">
                      <span>Continue</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                );
              })()}

              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5 pb-2">
                {experienceGames.map((game) => {
                  const isSelected = selectedGameId === game.id;

                  return (
                    <div
                      key={game.id}
                      onClick={() => {
                        setSelectedGameId(game.id);
                        startBookingTimer();
                        setStep(3);
                      }}
                      data-selected={isSelected ? 'true' : undefined}
                      data-selectable="true"
                      className={`cursor-pointer rounded-xl overflow-hidden border transition-all touch-manipulation flex flex-col justify-between group ${
                        isSelected
                          ? 'border-[#FACC15] bg-[#17171A] ring-1 ring-[#FACC15]/40'
                          : 'border-white/[0.08] bg-[#17171A] hover:border-[#FACC15]/50 shadow-md'
                      }`}
                    >
                      <div className="relative aspect-video border-0 bg-transparent overflow-hidden flex items-center justify-center">
                        <img
                          src={game.image}
                          alt={game.name}
                          className="relative z-10 w-full h-full border-0 bg-transparent object-contain transition-transform duration-300 group-hover:scale-105 select-none"
                          onError={(e) => {
                            const target = e.target as HTMLImageElement;
                            target.onerror = null;
                            target.src = 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=600&q=80';
                          }}
                        />
                        <span className="absolute top-1.5 left-1.5 z-20 text-xs font-bold px-2 py-0.5 rounded bg-[#0C0C0A]/95 text-[#FFFFFF] border border-white/[0.08]">
                          {game.platform}
                        </span>
                        <span className="absolute top-1.5 right-1.5 z-20 text-xs font-semibold px-2 py-0.5 rounded bg-emerald-950/90 text-emerald-300 border border-emerald-500/40">
                          Available
                        </span>
                      </div>

                      <div className="p-3 sm:p-3.5">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-bold text-[#FACC15] truncate">
                            {game.genre}
                          </span>
                          {Boolean(game.hourlyPriceAdjustment) && (
                            <span
                              className={`text-[11px] font-mono font-bold tabular-nums shrink-0 ${
                                (game.hourlyPriceAdjustment || 0) > 0 ? 'text-[#FACC15]' : 'text-emerald-400'
                              }`}
                            >
                              {(game.hourlyPriceAdjustment || 0) > 0
                                ? `+₹${game.hourlyPriceAdjustment}/hr`
                                : `−₹${Math.abs(game.hourlyPriceAdjustment || 0)}/hr`}
                            </span>
                          )}
                        </div>
                        <h5 className="text-sm font-bold text-[#FFFFFF] line-clamp-2 leading-snug mt-0.5">
                          {game.name}
                        </h5>

                        <div className="mt-2.5 pt-2 border-t border-white/[0.08] flex items-center justify-between text-xs font-bold text-[#C2C4C8] group-hover:text-[#FACC15]">
                          <span className="flex items-center gap-1">
                            <span>Select Title</span>
                            <ArrowRight className="w-3.5 h-3.5 text-[#FACC15] transition-transform group-hover:translate-x-0.5" />
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPreviewGameModal(game);
                            }}
                            className="p-1 rounded text-[#C2C4C8] hover:text-[#FACC15] hover:bg-[#0C0C0A] transition-colors"
                            title="Preview game details"
                          >
                            <Info className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 3: CHOOSE DATE */}
          {step === 3 && (
            <div className="space-y-4">
              {(currentExperience || currentGame) && (
                <div className="flex items-center justify-end gap-2.5 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap text-sm">
                    {currentExperience && (
                      <span className="font-extrabold text-[#FFFFFF] bg-[#17171A] px-2.5 py-1 rounded-lg border border-white/[0.10] flex items-center gap-1.5 shadow-xs">
                        <span className="w-2 h-2 rounded-full bg-[#FACC15]"></span>
                        {currentExperience.name}
                      </span>
                    )}
                    <span className="font-extrabold text-[#FACC15] bg-[#17171A] px-2.5 py-1 rounded-lg border border-[#FACC15]/30 flex items-center gap-1.5 shadow-xs">
                      <Gamepad2 className="w-3.5 h-3.5 text-[#FACC15]" />
                      Game: {currentGame ? currentGame.name : ANY_GAME_SHORT_LABEL}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-xs sm:text-sm text-[#C2C4C8]">
                  Hours: {settings?.openingTime || '11:00 AM'} – {settings?.closingTime || '11:00 PM'}
                  {maxAdvanceDays < 30 ? ` (next ${maxAdvanceDays} day${maxAdvanceDays === 1 ? '' : 's'})` : ''}
                </p>
              </div>

              {isStoreClosedToday && (
                <div
                  role="status"
                  className="rounded-xl border border-amber-400/40 bg-amber-950/35 p-3.5 sm:p-4 text-left"
                >
                  <p className="text-sm font-bold text-amber-200">
                    {isTodayPartialClosure
                      ? `Closed Today: ${todayClosureRangeLabel}`
                      : "We're Closed Today!"}
                  </p>
                  <p className="mt-1 text-xs sm:text-sm text-amber-100/90 leading-relaxed">
                    {isTodayPartialClosure
                      ? `Online bookings are paused from ${todayClosureRangeLabel}. Other hours today remain open.`
                      : 'Our store is currently closed. Online bookings are temporarily unavailable for this date. Please check another available date.'}
                  </p>
                  {todayClosureEntry?.reason && (
                    <p className="mt-1 text-xs text-amber-200/80">
                      Note: {todayClosureEntry.reason}
                    </p>
                  )}
                </div>
              )}

              {!isStoreClosedToday && (effectiveStoreClosure?.upcomingClosures?.length || 0) > 0 && (
                <div className="rounded-xl border border-white/[0.12] bg-[#17171A] px-3.5 py-2.5 text-left">
                  <p className="text-xs sm:text-sm text-[#E5E7EB]">
                    <span className="font-bold text-amber-200">Scheduled closure:</span>{' '}
                    Our store will be closed on{' '}
                    {(effectiveStoreClosure?.upcomingClosures || [])
                      .slice(0, 3)
                      .map((c) => formatDateIN(c.date))
                      .join(', ')}
                    {(effectiveStoreClosure?.upcomingClosures?.length || 0) > 3
                      ? ` and ${(effectiveStoreClosure?.upcomingClosures?.length || 0) - 3} more date(s)`
                      : ''}
                    . Please pick any open date below.
                  </p>
                </div>
              )}

              <div
                className={`grid gap-2.5 pb-2 ${
                  availableDates.length === 1
                    ? 'grid-cols-1 sm:max-w-[220px]'
                    : availableDates.length === 2
                    ? 'grid-cols-2 sm:max-w-[440px]'
                    : availableDates.length <= 3
                    ? 'grid-cols-3'
                    : availableDates.length <= 5
                    ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-5'
                    : 'grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7'
                }`}
              >
                {availableDates.map((item) => {
                  const closureForDate = closedDatesMap.get(item.dateStr);
                  const isPartialClosed = Boolean(
                    closureForDate?.startTime && closureForDate?.endTime
                  );
                  const partialLabel = isPartialClosed
                    ? `${formatClosureHm(closureForDate!.startTime!)}–${formatClosureHm(closureForDate!.endTime!)}`
                    : '';
                  const isClosed = Boolean(closureForDate) && !isPartialClosed;
                  const isSelected = selectedDate === item.dateStr && !isClosed;

                  return (
                    <button
                      type="button"
                      key={item.dateStr}
                      disabled={isClosed}
                      aria-disabled={isClosed}
                      title={
                        isClosed
                          ? closureForDate?.reason
                            ? `Store closed: ${closureForDate.reason}`
                            : 'Store closed on this date'
                          : isPartialClosed
                          ? `Closed ${partialLabel}${closureForDate?.reason ? ` (${closureForDate.reason})` : ''}`
                          : undefined
                      }
                      onClick={() => {
                        if (isClosed) return;
                        if (selectedDate !== item.dateStr) {
                          clearStaleHold();
                        }
                        setSelectedDate(item.dateStr);
                        prefetchAvailability(selectedExperienceId, item.dateStr, selectedDurationMinutes, selectedPlayersCount);
                        setStep(4);
                      }}
                      data-selected={isSelected ? 'true' : undefined}
                      data-selectable={!isClosed ? 'true' : undefined}
                      className={`p-3 sm:p-3.5 rounded-xl border text-center transition-colors touch-manipulation group ${
                        isClosed
                          ? 'cursor-not-allowed border-amber-500/30 bg-[#141210] text-[#9CA3AF] opacity-75'
                          : isSelected
                          ? 'cursor-pointer border-[#FACC15] bg-[#17171A] text-[#FFFFFF] ring-1 ring-[#FACC15]/40'
                          : isPartialClosed
                          ? 'cursor-pointer border-amber-400/40 bg-[#17171A] hover:border-[#FACC15]/60 text-[#E5E7EB]'
                          : 'cursor-pointer border-white/[0.10] bg-[#17171A] hover:border-[#FACC15]/55 text-[#C2C4C8]'
                      }`}
                    >
                      <span
                        className={`text-xs uppercase font-extrabold block ${
                          isClosed
                            ? 'text-amber-300/80'
                            : item.isToday
                            ? 'text-[#FACC15]'
                            : 'text-slate-300'
                        }`}
                      >
                        {item.dayLabel}
                      </span>
                      <span className="text-sm sm:text-base font-extrabold text-[#FFFFFF] mt-0.5 block">
                        {item.dateLabel}
                      </span>
                      <span
                        className={`text-[11px] sm:text-xs font-semibold mt-1 block ${
                          isClosed || isPartialClosed
                            ? 'text-amber-300'
                            : 'text-[#C2C4C8] group-hover:text-[#FACC15]'
                        }`}
                      >
                        {isClosed ? 'Closed' : isPartialClosed ? `Closed ${partialLabel}` : 'Select →'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 4: CHOOSE DURATION */}
          {step === 4 && (
            <div className="space-y-4">
              {selectedDate && (
                <div className="flex items-center justify-end gap-2.5">
                  <span className="text-sm font-bold text-[#FACC15] bg-[#17171A] px-2.5 py-1 rounded-lg border border-[#FACC15]/30 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#FACC15]" />
                    <span>Selected Date: {formatDateIN(selectedDate)}</span>
                  </span>
                </div>
              )}
              <p className="text-sm text-[#C2C4C8]">
                Pick your session length.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {durationOptions.map((opt) => {
                  const isSelected = selectedDurationMinutes === opt.minutes;

                  return (
                    <div
                      key={opt.minutes}
                      onClick={() => {
                        if (selectedDurationMinutes !== opt.minutes) {
                          clearStaleHold();
                        }
                        setSelectedDurationMinutes(opt.minutes);
                        setStep(5);
                      }}
                      data-selected={isSelected ? 'true' : undefined}
                      data-selectable="true"
                      className={`cursor-pointer p-4 rounded-xl border transition-all touch-manipulation flex flex-col justify-between group ${
                        isSelected
                          ? 'border-[#FACC15] bg-[#17171A] text-[#FFFFFF] ring-1 ring-[#FACC15]/40'
                          : 'border-white/[0.08] bg-[#17171A] hover:border-[#FACC15]/50 text-[#C2C4C8]'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <Clock className="w-5 h-5 text-[#FACC15]" />
                        <span className="text-sm font-bold text-[#FACC15] group-hover:translate-x-0.5 transition-transform">
                          Select →
                        </span>
                      </div>
                      <h5 className="text-base font-extrabold text-[#FFFFFF]">{opt.label}</h5>
                      <p className="text-sm text-[#C2C4C8] mt-1">{opt.desc}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 5: CHOOSE PLAYERS */}
          {step === 5 && (
            <div className="space-y-4">
              <div className="flex items-center justify-end gap-2.5">
                <span className="text-sm font-bold text-[#FACC15] bg-[#17171A] px-2.5 py-1 rounded-lg border border-[#FACC15]/30 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#FACC15]" />
                  <span>Duration: {selectedDurationMinutes >= 60 ? `${selectedDurationMinutes / 60} hr` : `${selectedDurationMinutes} mins`}</span>
                </span>
              </div>
              <p className="text-sm text-[#C2C4C8]">
                Players sharing this station.
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                {playerOptions.map((num) => {
                  const isSelected = selectedPlayersCount === num;

                  return (
                    <div
                      key={num}
                      onClick={() => {
                        if (selectedPlayersCount !== num) {
                          clearStaleHold();
                        }
                        setSelectedPlayersCount(num);
                        setStep(6);
                      }}
                      data-selected={isSelected ? 'true' : undefined}
                      data-selectable="true"
                      className={`cursor-pointer p-4 rounded-xl border text-center transition-all touch-manipulation group ${
                        isSelected
                          ? 'border-[#FACC15] bg-[#17171A] text-[#FFFFFF] ring-1 ring-[#FACC15]/40'
                          : 'border-white/[0.08] bg-[#17171A] hover:border-[#FACC15]/50 text-[#C2C4C8]'
                      }`}
                    >
                      <Users className="w-5 h-5 mx-auto mb-1.5 text-[#FACC15]" />
                      <span className="text-sm font-bold text-[#FFFFFF] block">
                        {num} {num === 1 ? 'Player' : 'Players'}
                      </span>
                      <span className="text-xs text-[#FACC15] font-semibold mt-1 block">
                        Select →
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Price Calculation Preview */}
              <div className="p-3.5 sm:p-4 rounded-xl bg-[#17171A] border border-white/[0.08] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-sm font-bold text-[#FFFFFF] block">Estimated Gaming Fee</span>
                  <span className="text-xs sm:text-sm text-[#C2C4C8]">
                    ₹{priceCalculation.ratePerUnit}/{priceCalculation.unitLabel} × {selectedPlayersCount} player(s) ×{' '}
                    {selectedDurationMinutes >= 60 ? `${selectedDurationMinutes / 60} hr(s)` : `${selectedDurationMinutes} mins`}
                    {priceCalculation.gamePriceAdjustmentTotal !== 0 && (
                      <span className={priceCalculation.gamePriceAdjustmentTotal > 0 ? ' text-[#FACC15]' : ' text-emerald-400'}>
                        {' '}({priceCalculation.gamePriceAdjustmentTotal > 0 ? `+₹${priceCalculation.gamePriceAdjustmentTotal}` : `−₹${Math.abs(priceCalculation.gamePriceAdjustmentTotal)}`} game rate)
                      </span>
                    )}
                  </span>
                </div>
                <span className="text-sm sm:text-base font-extrabold text-[#FACC15] font-mono tabular-nums shrink-0">
                  ₹{priceCalculation.gamingTotal}
                </span>
              </div>
            </div>
          )}

          {/* STEP 6: AVAILABLE TIME */}
          {step === 6 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.08]">
                <p className="text-xs sm:text-sm font-medium text-[#C2C4C8] tabular-nums truncate">
                  {formatDateIN(selectedDate)} · {selectedDurationMinutes >= 60 ? `${selectedDurationMinutes / 60}h` : `${selectedDurationMinutes}m`} · {selectedPlayersCount}P
                </p>
                <button
                  type="button"
                  onClick={() => fetchAvailableSlots(true)}
                  className="p-1.5 rounded-lg text-[#C2C4C8] hover:text-[#FACC15] hover:bg-[#17171A] transition-colors cursor-pointer shrink-0"
                  title="Refresh slots"
                  aria-label="Refresh available time slots"
                >
                  <RefreshCw className={`w-4 h-4 ${isLoadingSlots ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {isSelectedDatePartialClosure && (
                <div
                  role="status"
                  className="rounded-xl border border-amber-400/35 bg-amber-950/30 px-3.5 py-2.5 text-left text-xs text-amber-100"
                >
                  <span className="font-bold text-amber-200">
                    Closed {selectedDateClosureRangeLabel}.
                  </span>{' '}
                  Showing open slots only.
                  {selectedDateClosure?.reason ? ` (${selectedDateClosure.reason})` : ''}
                </div>
              )}

              {!isSelectedDateFullClosure && isLoadingSlots && availableSlots.length === 0 && <TimeSlotsSkeleton variant="booking" />}

              {!isSelectedDateFullClosure && slotsError && !isLoadingSlots && (
                <div className="p-4 rounded-xl bg-red-950/60 border border-red-500/45 text-center space-y-2">
                  <p className="text-sm text-red-200 font-medium">{slotsError}</p>
                  <button
                    onClick={() => fetchAvailableSlots(true)}
                    className="px-3.5 py-1.5 bg-[#FACC15] hover:bg-[#EAB308] rounded-lg text-sm font-bold text-[#0F172A] cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              )}

              {isSelectedDateFullClosure && selectedDateClosure && (
                <div className="p-6 text-center rounded-2xl bg-amber-950/35 border border-amber-400/40 space-y-3">
                  <AlertCircle className="w-8 h-8 text-amber-300 mx-auto" />
                  <h5 className="text-sm sm:text-base font-bold text-amber-100">
                    {selectedDate === todayIST
                      ? "We're Closed Today!"
                      : `Store Closed on ${formatDateIN(selectedDate)}`}
                  </h5>
                  <p className="text-sm text-amber-100/90 max-w-md mx-auto">
                    {selectedDate === todayIST
                      ? 'Our store is currently closed. Online bookings are temporarily unavailable for this date. Please check another available date.'
                      : `Our store will be closed on ${formatDateIN(selectedDate)}. Online bookings are unavailable for this date. Please select another available date.`}
                  </p>
                  {selectedDateClosure.reason && (
                    <p className="text-xs text-amber-200/80">
                      Note: {selectedDateClosure.reason}
                    </p>
                  )}
                  <div className="flex items-center justify-center gap-3 pt-2">
                    <button
                      onClick={() => setStep(3)}
                      className="px-4 py-2 rounded-xl text-sm font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] cursor-pointer"
                    >
                      Change Date
                    </button>
                  </div>
                </div>
              )}

              {!isSelectedDateFullClosure && !isLoadingSlots && !slotsError && availableSlots.length === 0 && (
                <div className="p-6 text-center rounded-2xl bg-[#17171A] border border-white/[0.08] space-y-3">
                  <Clock className="w-8 h-8 text-[#FACC15] mx-auto" />
                  <h5 className="text-sm font-bold text-[#FFFFFF]">
                    No available slots for this date and duration.
                  </h5>
                  <p className="text-sm text-[#C2C4C8] max-w-sm mx-auto">
                    All stations are booked or the duration exceeds store closing hours ({settings?.closingTime || '11:00 PM'}).
                  </p>
                  <div className="flex items-center justify-center gap-3 pt-2">
                    <button
                      onClick={() => setStep(3)}
                      className="px-4 py-2 rounded-xl text-sm font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] cursor-pointer"
                    >
                      Change Date
                    </button>
                    <button
                      onClick={() => setStep(4)}
                      className="px-4 py-2 rounded-xl text-sm font-bold text-[#FFFFFF] bg-[#0C0C0A] border border-white/[0.12] hover:border-[#FACC15]/55 cursor-pointer"
                    >
                      Change Duration
                    </button>
                  </div>
                </div>
              )}

              {!isSelectedDateFullClosure && !isLoadingSlots && !slotsError && availableSlots.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-2.5 pb-2">
                  {availableSlots.map((slot) => {
                    const isSelected = selectedSlot?.startTime === slot.startTime;
                    const isOwnHold = Boolean(activeHold && activeHold.startTime === slot.startTime && !holdExpired);
                    const isSelectable = slot.isAvailable || isOwnHold;

                    let statusNote = '';
                    let statusClass = 'text-[#94A3B8]';

                    if (isHoldingSlot && isSelected) {
                      statusNote = 'Holding...';
                      statusClass = 'text-[#FACC15]';
                    } else if (isOwnHold) {
                      statusNote = 'Selected';
                      statusClass = 'text-[#FACC15]';
                    } else if (isSelectable && slot.availableStationsCount === 1) {
                      statusNote = '1 left';
                      statusClass = 'text-amber-300';
                    } else if (isSelectable && slot.availableStationsCount > 1) {
                      statusNote = `${slot.availableStationsCount} left`;
                      statusClass = 'text-emerald-300/85';
                    } else if (slot.slotStatus === 'HELD') {
                      statusNote = 'Held';
                      statusClass = 'text-orange-300/90';
                    } else if (slot.slotStatus === 'MAINTENANCE') {
                      statusNote = 'Maintenance';
                      statusClass = 'text-[#94A3B8]';
                    } else if (slot.slotStatus === 'FULLY_BOOKED') {
                      statusNote = 'Full';
                      statusClass = 'text-[#94A3B8]';
                    } else if (!slot.isAvailable) {
                      statusNote = 'Unavailable';
                      statusClass = 'text-[#94A3B8]';
                    }

                    return (
                      <button
                        type="button"
                        key={slot.startTime}
                        onClick={() => {
                          if (isSelectable) {
                            handleSelectSlot(slot);
                          } else {
                            setActionError(slot.reason || 'Sorry, this time is no longer available. Please select another time.');
                            fetchAvailableSlots();
                          }
                        }}
                        data-selected={isSelected || isOwnHold ? 'true' : undefined}
                        data-selectable={isSelectable ? 'true' : undefined}
                        className={`min-h-[54px] px-2 sm:px-3 py-2.5 rounded-xl border text-center transition-colors touch-manipulation flex flex-col items-center justify-center gap-1 ${
                          !isSelectable
                            ? 'opacity-55 bg-[#121215] border-white/[0.06] cursor-not-allowed text-[#94A3B8]'
                            : isSelected || isOwnHold
                            ? 'border-[#FACC15] bg-[#1C1A12] cursor-pointer text-[#FFFFFF] ring-1 ring-[#FACC15]/40'
                            : 'border-white/[0.10] bg-[#17171A] hover:border-[#FACC15]/60 hover:bg-[#1E1E22] cursor-pointer text-[#FFFFFF]'
                        }`}
                      >
                        <span className={`text-[11px] sm:text-[13px] font-semibold font-mono tabular-nums tracking-tight leading-tight whitespace-nowrap ${!isSelectable ? 'text-[#94A3B8]' : 'text-[#FFFFFF]'}`}>
                          {slot.displayLabel}
                        </span>
                        {statusNote && (
                          <span className={`inline-flex items-center gap-1 text-[11px] font-medium leading-none ${statusClass}`}>
                            {isOwnHold && !(isHoldingSlot && isSelected) && (
                              <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
                            )}
                            <span>{statusNote}</span>
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* STEP 7: SNACKS & BEVERAGES */}
          {step === 7 && (
            <div className="space-y-4">
              {selectedSlot && (
                <div className="flex items-center justify-end gap-2.5">
                  <span className="text-sm font-bold text-[#FACC15] bg-[#17171A] px-2.5 py-1 rounded-lg border border-[#FACC15]/30 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#FACC15]" />
                    <span>Slot: {selectedSlot.displayLabel}</span>
                  </span>
                </div>
              )}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                <p className="text-xs sm:text-sm text-[#C2C4C8]">
                  Optional snacks for your session.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3 pb-2">
                {snacks.map((item) => {
                  const qty = snackQuantities[item.id] || 0;

                  return (
                    <div
                      key={item.id}
                      data-selected={qty > 0 ? 'true' : undefined}
                      data-selectable="true"
                      className={`p-2.5 sm:p-3 rounded-xl border flex items-center justify-between gap-3 ${
                        qty > 0 ? 'border-[#FACC15] bg-[#17171A] ring-1 ring-[#FACC15]/30' : 'border-white/[0.08] bg-[#17171A]'
                      }`}
                    >
                      <div
                        className="flex items-center gap-2.5 sm:gap-3 min-w-0 cursor-pointer group/snack"
                        onClick={() => setPreviewSnackModal(item)}
                        title="Click to view details"
                      >
                        <div className="w-11 h-11 sm:w-12 sm:h-12 overflow-hidden shrink-0 border-0 bg-transparent flex items-center justify-center">
                          <img src={item.image} alt={item.name} className="w-full h-full border-0 bg-transparent object-contain group-hover/snack:scale-105 transition-transform" />
                        </div>
                        <div className="min-w-0">
                          <h5 className="text-sm font-bold text-[#FFFFFF] truncate group-hover/snack:text-[#FACC15] transition-colors">{item.name}</h5>
                          <span className="text-sm font-extrabold text-[#FACC15] font-mono tabular-nums block">
                            ₹{item.price}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {qty > 0 ? (
                          <div className="flex items-center gap-1 bg-[#0C0C0A] border border-[#FACC15]/40 rounded-lg p-0.5 shadow-sm">
                            <button
                              type="button"
                              onClick={() =>
                                setSnackQuantities((prev) => ({
                                  ...prev,
                                  [item.id]: Math.max(0, qty - 1)
                                }))
                              }
                              className="w-7 h-7 flex items-center justify-center text-[#C2C4C8] hover:text-[#FFFFFF] hover:bg-[#17171A] rounded cursor-pointer touch-manipulation"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-5 text-center text-sm font-bold text-[#FACC15]">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setSnackQuantities((prev) => ({
                                  ...prev,
                                  [item.id]: qty + 1
                                }))
                              }
                              className="w-7 h-7 flex items-center justify-center text-[#C2C4C8] hover:text-[#FFFFFF] hover:bg-[#17171A] rounded cursor-pointer touch-manipulation"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setSnackQuantities((prev) => ({
                                ...prev,
                                [item.id]: 1
                              }))
                            }
                            className="px-3 py-1.5 rounded-lg text-sm font-bold text-[#FACC15] bg-[#0C0C0A] border border-[#FACC15]/40 hover:bg-[#FACC15] hover:text-[#0F172A] cursor-pointer touch-manipulation transition-colors"
                          >
                            Add
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-center justify-end gap-2.5">
                {selectedSnacksCount === 0 ? (
                  <button
                    type="button"
                    onClick={() => setStep(8)}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl text-[13px] font-semibold text-[#C2C4C8] hover:text-[#FFFFFF] bg-[#17171A] hover:bg-[#242428] border border-white/[0.10] cursor-pointer flex items-center justify-center gap-2 transition-colors"
                  >
                    <span>Continue without Snacks</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setStep(8)}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl font-bold text-sm text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] shadow-md flex items-center justify-center gap-2 cursor-pointer active:translate-y-0.5 transition-colors"
                  >
                    <span>
                      {`Add ${selectedSnacksCount} Snack${selectedSnacksCount > 1 ? 's' : ''} & Review`}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* STEP 8: UNIFIED REVIEW & CONFIRM (Customer Details Auto-Filled from Account) */}
          {step === 8 && (
            <div className="space-y-4">
              <p className="text-xs sm:text-sm text-[#C2C4C8]">
                Check details below to confirm and get your QR pass.
              </p>

              {/* Signed-In Guest Strip (Auto-Filled — No Redundant Form) */}
              <div className="rounded-xl bg-[#17171A] border border-white/[0.08] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#FACC15]/15 border border-[#FACC15]/35 flex items-center justify-center text-[#FACC15] shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#FFFFFF] truncate">
                      {customerName || loggedInCustomer?.name || 'Guest'}
                    </p>
                    <p className="text-xs text-[#C2C4C8] font-mono tabular-nums">
                      +91 {customerPhone}
                      {customerEmail ? ` · ${customerEmail}` : ''}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#FACC15] font-mono tabular-nums">
                  {loggedInCustomer?.nitroCredits ?? 0} Nitro Credits
                </span>
              </div>

              {/* Unified Summary + Pricing Card */}
              <div className="rounded-2xl bg-[#17171A] border border-white/[0.08] p-4 sm:p-5 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 text-sm">
                  <div>
                    <span className="text-[#B4B9C4] block text-xs">Experience</span>
                    <span className="font-bold text-[#FFFFFF]">{currentExperience?.name}</span>
                  </div>
                  <div>
                    <span className="text-[#B4B9C4] block text-xs">Game</span>
                    <span className="font-bold text-[#FFFFFF] block">{currentGame?.name || ANY_GAME_SHORT_LABEL}</span>
                    {!currentGame && (
                      <span className="text-[11px] text-[#B4B9C4] block leading-tight mt-0.5">{ANY_GAME_FLEX_NOTE}</span>
                    )}
                  </div>
                  <div>
                    <span className="text-[#B4B9C4] block text-xs">Date</span>
                    <span className="font-bold text-[#FFFFFF] font-mono tabular-nums">{formatDateIN(selectedDate)}</span>
                  </div>
                  <div>
                    <span className="text-[#B4B9C4] block text-xs">Time Slot</span>
                    <span className="font-bold text-[#FACC15] font-mono tabular-nums">{selectedSlot?.displayLabel}</span>
                  </div>
                  <div>
                    <span className="text-[#B4B9C4] block text-xs">Duration</span>
                    <span className="font-bold text-[#FFFFFF]">
                      {selectedDurationMinutes >= 60 ? `${selectedDurationMinutes / 60} Hour${selectedDurationMinutes > 60 ? 's' : ''}` : `${selectedDurationMinutes} Mins`}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#B4B9C4] block text-xs">Players</span>
                    <span className="font-bold text-[#FFFFFF]">{selectedPlayersCount} {selectedPlayersCount === 1 ? 'Player' : 'Players'}</span>
                  </div>
                  <div>
                    <span className="text-[#B4B9C4] block text-xs">Station</span>
                    <span className="font-bold text-[#FFFFFF]">{selectedSlot?.stationName}</span>
                  </div>
                  <div>
                    <span className="text-[#B4B9C4] block text-xs">Payment</span>
                    <span className="font-semibold text-[#C2C4C8]">Pay at Counter</span>
                  </div>
                </div>

                {/* Snacks breakdown */}
                {Object.values(snackQuantities).some((q) => q > 0) && (
                  <div className="pt-3 border-t border-white/[0.08] space-y-1.5 text-sm">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#B4B9C4] block">
                      Snacks &amp; Beverages
                    </span>
                    {snacks
                      .filter((s) => (snackQuantities[s.id] || 0) > 0)
                      .map((s) => (
                        <div key={s.id} className="flex justify-between text-[#C2C4C8]">
                          <span>
                            {snackQuantities[s.id]} × {s.name}
                          </span>
                          <span className="font-mono tabular-nums text-[#FFFFFF]">₹{s.price * snackQuantities[s.id]}</span>
                        </div>
                      ))}
                  </div>
                )}

                {/* Promo / Offer Code */}
                <div className="relative pt-3 border-t border-white/[0.08] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="block text-xs font-semibold text-[#B4B9C4]">
                      Promo / Offer Code (Optional)
                    </label>
                    {evaluatedOffers.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsOffersPickerOpen((prev) => !prev);
                          setRejectedOfferFeedback(null);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#FACC15]/35 bg-[#FACC15]/10 px-2.5 py-1 text-[11px] font-semibold text-[#FACC15] hover:bg-[#FACC15]/20 transition-colors cursor-pointer"
                      >
                        <Tag className="w-3 h-3" aria-hidden="true" />
                        <span>
                          Choose available offers ({eligibleOffersCount}/{evaluatedOffers.length})
                        </span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform duration-200 ${
                            isOffersPickerOpen ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                    )}
                  </div>

                  <div
                    key={promoInputShakeKey || 'promo-input-row'}
                    className={`flex w-full min-w-0 items-center gap-2 ${
                      promoInputShakeKey > 0 && promoError && !rejectedOfferFeedback ? 'nitro-offer-shake' : ''
                    }`}
                  >
                    <input
                      type="text"
                      value={promoCodeInput}
                      onChange={(e) => {
                        setPromoCodeInput(e.target.value.toUpperCase());
                        setPromoError(null);
                        setRejectedOfferFeedback(null);
                      }}
                      placeholder="Enter promo code"
                      className={`min-w-0 flex-1 bg-[#0C0C0A] border rounded-xl px-3 py-2 text-xs font-mono uppercase text-[#FFFFFF] placeholder-[#94A3B8] focus:outline-none transition-colors ${
                        promoError && !rejectedOfferFeedback
                          ? 'border-rose-500/80 focus:border-rose-400'
                          : 'border-white/[0.10] focus:border-[#FACC15]'
                      }`}
                    />
                    {appliedOffer ? (
                      <button
                        type="button"
                        onClick={() => {
                          setAppliedOffer(null);
                          setPromoCodeInput('');
                          setPromoError(null);
                          setPromoCelebrateKey(0);
                        }}
                        className="shrink-0 whitespace-nowrap px-3 sm:px-3.5 py-2 rounded-xl text-xs font-semibold bg-rose-950/60 text-rose-300 border border-rose-500/30 hover:bg-rose-950 cursor-pointer"
                      >
                        Remove
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isValidatingPromo || !promoCodeInput.trim()}
                        onClick={() => handleApplyPromoCode()}
                        className="shrink-0 whitespace-nowrap px-3 sm:px-4 py-2 rounded-xl text-xs font-bold bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] disabled:opacity-50 cursor-pointer"
                      >
                        {isValidatingPromo ? 'Checking...' : 'Apply'}
                      </button>
                    )}
                  </div>

                  {/* Applied offer celebration banner + mini confetti burst */}
                  {appliedOffer && (
                    <div className="relative">
                      {promoCelebrateKey > 0 && (
                        <div
                          key={promoCelebrateKey}
                          aria-hidden="true"
                          className="pointer-events-none absolute left-1/2 top-1/2 z-20 h-0 w-0"
                        >
                          {MINI_CONFETTI_SHARDS.map((piece, idx) => (
                            <span
                              key={idx}
                              className="nitro-mini-confetti absolute rounded-[2px]"
                              style={
                                {
                                  width: `${piece.w}px`,
                                  height: `${piece.h}px`,
                                  marginLeft: `${-piece.w / 2}px`,
                                  marginTop: `${-piece.h / 2}px`,
                                  backgroundColor: piece.bg,
                                  animationDelay: `${piece.delay}ms`,
                                  '--tx': `${piece.tx}px`,
                                  '--ty': `${piece.ty}px`,
                                  '--rot': `${piece.rot}deg`
                                } as React.CSSProperties
                              }
                            />
                          ))}
                        </div>
                      )}
                      <div
                        key={`applied-${appliedOffer.code}-${promoCelebrateKey}`}
                        className={`flex items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/45 px-3 py-2 text-xs text-emerald-300 ${
                          promoCelebrateKey > 0 ? 'nitro-offer-success-pop' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" aria-hidden="true" />
                          <span className="truncate font-semibold">
                            Applied {appliedOffer.code} ({appliedOffer.title})
                          </span>
                        </div>
                        <span className="shrink-0 font-mono tabular-nums font-bold text-emerald-200">
                          Saved ₹{priceCalculation.discountAmount.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Inline rejection notice */}
                  {promoError && (
                    <div
                      key={`err-${promoInputShakeKey}`}
                      className="nitro-offer-shake flex items-start gap-2 rounded-xl border border-rose-500/45 bg-rose-950/45 px-3 py-2 text-xs text-rose-300"
                    >
                      <XCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" aria-hidden="true" />
                      <span>{promoError}</span>
                    </div>
                  )}

                  {/* Expandable Available Offers Picker */}
                  {isOffersPickerOpen && evaluatedOffers.length > 0 && (
                    <div className="nitro-offer-drawer-in rounded-xl border border-white/[0.12] bg-[#101116] p-2.5 space-y-2">
                      <div className="flex items-center justify-between px-1 pb-1 border-b border-white/[0.08]">
                        <span className="text-[11px] font-semibold text-[#E2E8F0]">
                          All active offers for {currentExperience?.name || 'your booking'}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-[#94A3B8]">
                          {eligibleOffersCount} ready
                        </span>
                      </div>

                      <div className="space-y-2 max-h-64 overflow-y-auto overscroll-contain pr-0.5">
                        {evaluatedOffers.map(({ offer, scopeLabel, discountLabel, estimatedSavings, isEligible, ineligibleReason }) => {
                          const isCurrentApplied = appliedOffer?.code === offer.code;
                          const isThisRejected = rejectedOfferFeedback?.code === offer.code.toUpperCase();

                          return (
                            <div
                              key={`${offer.id}-${isThisRejected ? rejectedOfferFeedback?.key : 'ok'}`}
                              className={`rounded-xl border p-3 transition-colors ${
                                isCurrentApplied
                                  ? 'border-emerald-500/50 bg-emerald-950/30'
                                  : isThisRejected
                                  ? 'nitro-offer-shake border-rose-500/70 bg-rose-950/35'
                                  : isEligible
                                  ? 'border-[#FACC15]/30 bg-[#17181E] hover:border-[#FACC15]/60'
                                  : 'border-white/[0.08] bg-[#131419] opacity-90'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2.5">
                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-mono text-xs font-bold tracking-wide text-[#FACC15] bg-[#0B0C10] border border-[#FACC15]/25 px-2 py-0.5 rounded-md">
                                      {offer.code}
                                    </span>
                                    <span className="font-mono tabular-nums text-xs font-bold text-emerald-400">
                                      {discountLabel}
                                    </span>
                                  </div>
                                  <p className="text-xs font-semibold text-[#FFFFFF] leading-snug">
                                    {offer.title}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#94A3B8]">
                                    <span className="text-sky-300 font-medium">For {scopeLabel}</span>
                                    {offer.minBookingAmount > 0 && (
                                      <span className="font-mono tabular-nums">Min ₹{offer.minBookingAmount}</span>
                                    )}
                                    {offer.maxDiscountAmount && offer.discountType === 'percentage' ? (
                                      <span className="font-mono tabular-nums">Max ₹{offer.maxDiscountAmount}</span>
                                    ) : null}
                                  </div>
                                  {isEligible ? (
                                    <p className="text-[11px] font-medium text-emerald-400">
                                      Ready to apply (save ₹{estimatedSavings.toLocaleString('en-IN')})
                                    </p>
                                  ) : (
                                    <p className="flex items-center gap-1 text-[11px] font-medium text-rose-300">
                                      <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                                      <span>{ineligibleReason}</span>
                                    </p>
                                  )}
                                </div>

                                <div className="shrink-0">
                                  {isCurrentApplied ? (
                                    <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 px-2.5 py-1.5 text-[11px] font-bold text-emerald-300">
                                      <Check className="w-3 h-3" aria-hidden="true" />
                                      Applied
                                    </span>
                                  ) : isEligible ? (
                                    <button
                                      type="button"
                                      disabled={isValidatingPromo}
                                      onClick={() => handleApplyPromoCode(offer.code, true)}
                                      className="rounded-lg bg-[#FACC15] hover:bg-[#EAB308] px-3 py-1.5 text-[11px] font-bold text-[#0F172A] cursor-pointer disabled:opacity-50"
                                    >
                                      Apply
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleApplyPromoCode(offer.code, true)}
                                      className="rounded-lg border border-rose-500/40 bg-rose-950/40 hover:bg-rose-950/70 px-2.5 py-1.5 text-[11px] font-semibold text-rose-300 cursor-pointer"
                                    >
                                      Locked
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Price Totals */}
                <div className="pt-3 border-t border-white/[0.08] space-y-1.5 text-sm">
                  <div className="flex justify-between text-[#C2C4C8]">
                    <span>Base Session Price</span>
                    <span className="font-semibold text-[#FFFFFF] font-mono tabular-nums">₹{priceCalculation.basePrice.toLocaleString('en-IN')}</span>
                  </div>
                  {priceCalculation.additionalPlayerCharges > 0 && (
                    <div className="flex justify-between text-[#C2C4C8]">
                      <span>Additional Players (+{selectedPlayersCount - 1})</span>
                      <span className="font-semibold text-[#FFFFFF] font-mono tabular-nums">₹{priceCalculation.additionalPlayerCharges.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  {priceCalculation.gamePriceAdjustmentTotal !== 0 && (
                    <div className={`flex justify-between ${priceCalculation.gamePriceAdjustmentTotal > 0 ? 'text-[#FACC15]' : 'text-emerald-400'}`}>
                      <span>
                        Game Price Adjustment ({priceCalculation.gameHourlyAdjustment > 0 ? `+₹${priceCalculation.gameHourlyAdjustment}/hr` : `−₹${Math.abs(priceCalculation.gameHourlyAdjustment)}/hr`})
                      </span>
                      <span className="font-semibold font-mono tabular-nums">
                        {priceCalculation.gamePriceAdjustmentTotal > 0
                          ? `+₹${priceCalculation.gamePriceAdjustmentTotal.toLocaleString('en-IN')}`
                          : `−₹${Math.abs(priceCalculation.gamePriceAdjustmentTotal).toLocaleString('en-IN')}`}
                      </span>
                    </div>
                  )}
                  {priceCalculation.snacksTotal > 0 && (
                    <div className="flex justify-between text-[#C2C4C8]">
                      <span>Snacks &amp; Drinks</span>
                      <span className="font-semibold text-[#FFFFFF] font-mono tabular-nums">₹{priceCalculation.snacksTotal.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  {priceCalculation.discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-400">
                      <span>Promo Discount ({appliedOffer?.code})</span>
                      <span className="font-semibold font-mono tabular-nums">-₹{priceCalculation.discountAmount.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center text-sm font-extrabold text-[#FFFFFF] pt-2.5 border-t border-white/[0.08]">
                    <span>Total Payable at Counter</span>
                    <span className="text-lg text-[#FACC15] font-mono tabular-nums">₹{priceCalculation.grandTotal.toLocaleString('en-IN')}</span>
                  </div>
                  <p className="text-[11px] text-[#CBD5E1] pt-0.5">
                    Prices are final — zero hidden booking or convenience fees.
                  </p>
                </div>

                {/* Optional Special Notes */}
                <div className="pt-3 border-t border-white/[0.08]">
                  <label className="block text-xs font-semibold text-[#B4B9C4] mb-1.5">
                    Special Notes (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="Controller preference, co-op setup, or quick note for staff..."
                    value={customerNotes}
                    onChange={(e) => setCustomerNotes(e.target.value)}
                    className="w-full bg-[#0C0C0A] border border-white/[0.10] rounded-xl px-3.5 py-2.5 text-sm text-[#FFFFFF] placeholder-[#94A3B8] focus:outline-none focus:border-[#FACC15] focus:ring-1 focus:ring-[#FACC15]/35"
                  />
                </div>
              </div>

              {/* Age / Parental Consent */}
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-[#17171A] border border-white/[0.12] px-4 py-3 text-xs leading-relaxed text-[#CBD5E1]">
                <input
                  type="checkbox"
                  checked={ageConsentConfirmed}
                  onChange={(e) => {
                    setAgeConsentConfirmed(e.target.checked);
                    setActionError(null);
                  }}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#FACC15]"
                />
                <span>
                  I confirm I am 18 years or older, or I have my parent or guardian&apos;s consent to book this session and share my contact details.
                </span>
              </label>

              {/* Quiet QR + Rewards Note */}
              <div className="rounded-xl bg-[#17171A] border border-[#FACC15]/25 px-4 py-3 flex items-start gap-2.5 text-xs text-[#C2C4C8]">
                <Sparkles className="w-4 h-4 text-[#FACC15] shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  You&apos;ll receive a unique expiring QR pass right away. Present it at the desk to check in — your Nitro Credits auto-sync to your wallet once staff scans and approves your QR pass.
                </p>
              </div>

              {/* Primary Confirmation Bar */}
              <div className="pt-1 space-y-2">
                {!ageConsentConfirmed && (
                  <p className="text-xs text-amber-300 text-center sm:text-right">
                    Confirm the 18+ or parent/guardian consent checkbox above to enable booking.
                  </p>
                )}
                <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-2.5">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setStep(1)}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl text-[13px] font-semibold text-[#C2C4C8] hover:text-[#FFFFFF] bg-[#17171A] hover:bg-[#242428] border border-white/[0.10] cursor-pointer disabled:opacity-50"
                  >
                    Edit Booking
                  </button>

                  <HoldToConfirmButton
                    disabled={isSubmitting || !ageConsentConfirmed}
                    isSubmitting={isSubmitting}
                    durationMs={1150}
                    variant="confirm"
                    label={`Hold to Confirm · ₹${priceCalculation.grandTotal}`}
                    holdingLabel="Charging… keep holding"
                    earlyReleaseLabel="Hold longer to confirm"
                    submittingLabel="Confirming Booking..."
                    icon={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
                    onConfirm={handleConfirmBooking}
                    className="w-full sm:w-auto px-6 py-3"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 9: MINIMAL BOOKING CONFIRMED NOTIFICATION & EXPORT */}
          {step === 9 && completedBooking && (
            <div className="max-w-md mx-auto space-y-4 py-1">
              <div
                ref={confirmationVoucherRef}
                className="rounded-2xl bg-[var(--color-paper-2)] border border-white/10 p-4 sm:p-5 space-y-4 text-left"
              >
                {/* Minimal Confirmation Header */}
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/[0.08]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="h-8 w-8 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 flex items-center justify-center shrink-0">
                      <Check className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
                    </div>
                    <h4 className="text-base font-semibold text-[var(--color-ink)] leading-tight">
                      Booking Confirmed!
                    </h4>
                  </div>
                  <span className="font-mono text-sm font-semibold tabular-nums text-[var(--color-accent)] shrink-0">
                    {completedBooking.bookingCode}
                  </span>
                </div>

                {/* Essential 6-Field Summary */}
                <dl className="divide-y divide-white/[0.06] text-sm">
                  <div className="flex items-center justify-between gap-3 py-2">
                    <dt className="text-xs text-[var(--color-muted)]">Booking ID</dt>
                    <dd className="font-mono text-xs font-semibold tabular-nums text-[var(--color-ink)]">
                      {completedBooking.bookingCode}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2">
                    <dt className="text-xs text-[var(--color-muted)]">Experience / Game</dt>
                    <dd className="font-medium text-[var(--color-ink)] text-right truncate max-w-[62%]">
                      {completedBooking.experienceName} · {getDisplayGameTitle(completedBooking.gameName)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2">
                    <dt className="text-xs text-[var(--color-muted)]">Booking Date</dt>
                    <dd className="font-mono text-xs font-medium tabular-nums text-[var(--color-ink)]">
                      {formatDateIN(completedBooking.date)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2">
                    <dt className="text-xs text-[var(--color-muted)]">Booking Time</dt>
                    <dd className="font-mono text-xs font-semibold tabular-nums text-[var(--color-accent)]">
                      {completedBooking.displayTimeRange}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2">
                    <dt className="text-xs text-[var(--color-muted)]">Amount / Payment</dt>
                    <dd className="font-mono text-sm font-semibold tabular-nums text-[var(--color-ink)]">
                      ₹{completedBooking.pricing.grandTotal}{' '}
                      <span className="font-sans text-xs font-medium text-[var(--color-muted)]">
                        · {completedBooking.paymentStatus || completedBooking.status.replace('_', ' ')}
                      </span>
                    </dd>
                  </div>
                </dl>

                {/* Compact QR Check-In Pass */}
                <div className="pt-3 border-t border-white/[0.08] flex justify-center">
                  <BookingQrBadge
                    booking={completedBooking}
                    variant="dark"
                    size={112}
                    flat
                    showCode={false}
                  />
                </div>
              </div>

              {/* Primary CTA + Compact 5-Icon Secondary Row */}
              <div className="space-y-3">
                <button
                  type="button"
                  disabled={isExportingPdf}
                  onClick={handleDownloadPdf}
                  className="w-full min-h-[48px] flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-semibold text-sm text-[var(--color-accent-ink)] bg-[var(--color-accent)] hover:bg-[var(--color-accent-bright)] cursor-pointer disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{isExportingPdf ? 'Generating PDF…' : 'Download PDF'}</span>
                </button>

                <div className="grid grid-cols-5 gap-1.5">
                  <button
                    type="button"
                    disabled={isExportingImage}
                    onClick={handleDownloadImage}
                    aria-label="Save booking image"
                    className="min-h-[52px] flex flex-col items-center justify-center gap-1 rounded-xl bg-[var(--color-paper-2)] hover:bg-[var(--color-paper-3)] border border-white/[0.08] text-[var(--color-ink-2)] hover:text-[var(--color-ink)] cursor-pointer disabled:opacity-50 transition-colors px-1"
                  >
                    <ImageIcon className="w-4 h-4 text-[var(--color-accent)] shrink-0" aria-hidden="true" />
                    <span className="text-[11px] font-medium whitespace-nowrap">
                      {isExportingImage ? 'Saving' : 'Image'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isSharing}
                    onClick={handleShareBooking}
                    aria-label="Share booking"
                    className="min-h-[52px] flex flex-col items-center justify-center gap-1 rounded-xl bg-[var(--color-paper-2)] hover:bg-[var(--color-paper-3)] border border-white/[0.08] text-[var(--color-ink-2)] hover:text-[var(--color-ink)] cursor-pointer disabled:opacity-50 transition-colors px-1"
                  >
                    <Share2 className="w-4 h-4 text-[var(--color-accent)] shrink-0" aria-hidden="true" />
                    <span className="text-[11px] font-medium whitespace-nowrap">
                      {isSharing ? 'Wait' : 'Share'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => completedBooking && downloadBookingIcs(completedBooking)}
                    aria-label="Add to calendar"
                    className="min-h-[52px] flex flex-col items-center justify-center gap-1 rounded-xl bg-[var(--color-paper-2)] hover:bg-[var(--color-paper-3)] border border-white/[0.08] text-[var(--color-ink-2)] hover:text-[var(--color-ink)] cursor-pointer transition-colors px-1"
                  >
                    <CalendarPlus className="w-4 h-4 text-[var(--color-accent)] shrink-0" aria-hidden="true" />
                    <span className="text-[11px] font-medium whitespace-nowrap">Calendar</span>
                  </button>

                  <a
                    href={`https://maps.app.goo.gl/oNoAPxpcmVDkoER57`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Get directions"
                    className="min-h-[52px] flex flex-col items-center justify-center gap-1 rounded-xl bg-[var(--color-paper-2)] hover:bg-[var(--color-paper-3)] border border-white/[0.08] text-[var(--color-ink-2)] hover:text-[var(--color-ink)] cursor-pointer transition-colors px-1"
                  >
                    <Navigation className="w-4 h-4 text-[var(--color-accent)] shrink-0" aria-hidden="true" />
                    <span className="text-[11px] font-medium whitespace-nowrap">Map</span>
                  </a>

                  <a
                    href={`tel:+918088147099`}
                    aria-label="Call store"
                    className="min-h-[52px] flex flex-col items-center justify-center gap-1 rounded-xl bg-[var(--color-paper-2)] hover:bg-[var(--color-paper-3)] border border-white/[0.08] text-[var(--color-ink-2)] hover:text-[var(--color-ink)] cursor-pointer transition-colors px-1"
                  >
                    <Phone className="w-4 h-4 text-[var(--color-accent)] shrink-0" aria-hidden="true" />
                    <span className="text-[11px] font-medium whitespace-nowrap">Call</span>
                  </a>
                </div>

                <div className="pt-1 flex justify-center">
                  <button
                    type="button"
                    onClick={handleClose}
                    className="min-h-[44px] px-6 py-2 rounded-xl text-sm font-medium text-[var(--color-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-paper-2)] cursor-pointer transition-colors"
                  >
                    Done
                  </button>
                </div>
              </div>
            </div>
          )}

            </>
          )}
          </div>
        </div>

        {/* FIXED STICKY NAVIGATION FOOTER */}
        {isAuthReady && !isBookingBlocked && step < 9 && !holdExpired && (
          <div className="p-3 sm:p-4 border-t border-white/[0.08] bg-[#0C0C0A] flex items-center justify-between shrink-0 z-30 gap-3 shadow-2xl">
            {/* Left: Back Action */}
            {step > 1 ? (
              <button
                type="button"
                onClick={() => {
                  if (step === 3) {
                    setIsTimerActive(false);
                  }
                  setStep((prev) => Math.max(1, prev - 1));
                }}
                className="px-3.5 sm:px-4 py-2 rounded-xl text-sm font-semibold text-[#C2C4C8] hover:text-[#FFFFFF] bg-[#17171A] hover:bg-[#242428] flex items-center gap-1.5 cursor-pointer shrink-0 touch-manipulation transition-colors border border-white/[0.10]"
              >
                <ArrowLeft className="w-4 h-4 text-[#FACC15]" />
                <span>Back</span>
              </button>
            ) : (
              <span className="text-xs text-[#B4B9C4]">
                Select an experience above to proceed
              </span>
            )}

            {/* Center: Live Summary Badge */}
            {currentExperience && (
              <div className="hidden md:flex items-center gap-2.5 text-sm font-semibold text-[#C2C4C8] bg-[#17171A] px-3 py-1.5 rounded-lg border border-white/[0.08] truncate max-w-sm lg:max-w-md">
                <span className="text-[#FACC15] font-bold">{currentExperience.name}</span>
                <span className="text-[#FFFFFF] truncate max-w-[120px] lg:max-w-[180px]">{currentGame ? currentGame.name : ANY_GAME_SHORT_LABEL}</span>
                <span className="text-[#C2C4C8]">{selectedDurationMinutes >= 60 ? `${selectedDurationMinutes / 60}h` : `${selectedDurationMinutes}m`}</span>
                <span className="text-[#C2C4C8]">{selectedPlayersCount}P</span>
                <span className="font-extrabold text-[#FACC15] font-mono tabular-nums">₹{priceCalculation.grandTotal}</span>
              </div>
            )}
          </div>
        )}

      </div>

      {/* Lightbox Preview Modal */}
      {savedImageModalUrl && completedBooking && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4 bg-[#07090F]/92 animate-in fade-in duration-200 select-none overscroll-none"
          onClick={() => setSavedImageModalUrl(null)}
        >
          <div
            className="relative w-full max-w-lg bg-[#0C0C0A] text-[#FFFFFF] rounded-2xl sm:rounded-3xl shadow-2xl border border-[#FACC15]/30 p-4 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto overscroll-contain select-auto pointer-events-auto text-left"
            data-lenis-prevent
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                <h4 className="text-sm font-bold text-[#FFFFFF]">Booking Image Voucher</h4>
              </div>
              <button
                type="button"
                onClick={() => setSavedImageModalUrl(null)}
                className="p-1 rounded-lg text-[#C2C4C8] hover:text-[#FFFFFF] hover:bg-[#202020] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-[#C2C4C8]">
              The image voucher has been generated and saved to your device.
            </p>

            <div className="rounded-xl overflow-hidden border border-white/[0.08] bg-[#202020] shadow-inner flex justify-center p-2">
              <img
                src={savedImageModalUrl}
                alt="Booking Voucher"
                className="max-h-[50vh] w-auto object-contain rounded-lg shadow-sm"
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <button
                type="button"
                onClick={handleDownloadImage}
                className="flex-1 py-2.5 px-3.5 rounded-xl text-[13px] font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                <Download className="w-4 h-4" />
                <span>Download Image Again</span>
              </button>
              <button
                type="button"
                onClick={() => setSavedImageModalUrl(null)}
                className="py-2 px-3.5 rounded-xl text-[13px] font-semibold text-[#C2C4C8] hover:bg-[#17171A] border border-white/[0.10] cursor-pointer"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Share Options Dialog */}
      {showShareModal && completedBooking && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4 bg-[#07090F]/92 animate-in fade-in duration-200 select-none overscroll-none"
          onClick={() => setShowShareModal(false)}
        >
          <div
            className="relative w-full max-w-md bg-[#0C0C0A] text-[#FFFFFF] rounded-2xl sm:rounded-3xl shadow-2xl border border-[#FACC15]/30 p-4 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto overscroll-contain select-auto pointer-events-auto text-left"
            data-lenis-prevent
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div className="flex items-center gap-2">
                <Share2 className="w-5 h-5 text-[#FACC15]" />
                <div>
                  <h4 className="text-sm font-bold text-[#FFFFFF]">Share Booking Reservation</h4>
                  <span className="text-xs text-[#FACC15] font-mono">ID: {completedBooking.bookingCode}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="p-1 rounded-lg text-[#C2C4C8] hover:text-[#FFFFFF] hover:bg-[#17171A] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-[#C2C4C8]">
              Copy your reservation receipt or save your high-res QR voucher pass.
            </p>

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={async () => {
                  const copied = await copyBookingToClipboard(completedBooking);
                  setIsCopied(copied);
                  setShareFeedback('Booking details copied to clipboard!');
                  setTimeout(() => setIsCopied(false), 3000);
                }}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-[#17171A] hover:bg-[#242428] border border-white/[0.08] text-[#FFFFFF] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-[#FACC15] text-[#0F172A] flex items-center justify-center font-bold">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="text-left">
                    <span className="block text-sm font-bold text-[#FFFFFF]">
                      {isCopied ? '✓ Copied to Clipboard!' : 'Copy Details to Clipboard'}
                    </span>
                    <span className="block text-xs text-[#C2C4C8]">Copy text receipt</span>
                  </div>
                </div>
                {isCopied ? <Check className="w-4 h-4 text-[#FACC15]" /> : <ArrowRight className="w-4 h-4 text-[#FACC15]" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  handleDownloadImage();
                  setShowShareModal(false);
                }}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-[#17171A] hover:bg-[#242428] border border-white/[0.08] text-[#FFFFFF] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-[#FACC15] text-[#0F172A] flex items-center justify-center font-bold">
                    <ImageIcon className="w-5 h-5" />
                  </div>
                  <div className="text-left">
                    <span className="block text-sm font-bold text-[#FFFFFF]">Save Voucher Image + QR</span>
                    <span className="block text-xs text-[#C2C4C8]">Download high-res PNG pass</span>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#FACC15]" />
              </button>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-[#C2C4C8] hover:text-[#FFFFFF] bg-[#17171A] hover:bg-[#242428] border border-white/[0.08] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Detail & Selection Popup Modal */}
      {previewGameModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4 bg-[#07090F]/92 animate-in fade-in duration-200 select-none overscroll-none"
          onClick={() => setPreviewGameModal(null)}
        >
          <div
            className="relative w-full max-w-md bg-[#0C0C0A] text-[#FFFFFF] rounded-2xl sm:rounded-3xl shadow-2xl border border-[#FACC15]/30 p-4 sm:p-6 space-y-4 max-h-[88vh] overflow-y-auto overscroll-contain select-auto pointer-events-auto text-left"
            data-lenis-prevent
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#17171A] border border-[#FACC15]/30 flex items-center justify-center text-[#FACC15] shrink-0">
                  <Gamepad2 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-[#FFFFFF] truncate">
                    {previewGameModal.name}
                  </h4>
                  <p className="text-xs text-[#FACC15] truncate">
                    {previewGameModal.genre} • {previewGameModal.platform}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewGameModal(null)}
                className="p-1 rounded-lg text-[#C2C4C8] hover:text-[#FFFFFF] hover:bg-[#17171A] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative aspect-[16/10] w-full overflow-hidden border-0 bg-transparent flex items-center justify-center">
              <img
                src={previewGameModal.image}
                alt={previewGameModal.name}
                className="w-full h-full border-0 bg-transparent object-contain object-center"
              />
              <span className="absolute top-2.5 left-2.5 text-xs font-bold px-2 py-0.5 rounded-md bg-[#0C0C0A]/95 text-[#FACC15] border border-[#FACC15]/30 shadow-sm">
                {previewGameModal.platform}
              </span>
              <span className="absolute bottom-2.5 left-2.5 flex items-center gap-1 text-xs font-semibold text-[#FFFFFF] bg-[#0C0C0A]/95 px-2.5 py-0.5 rounded-md border border-white/[0.08] shadow-sm">
                <Users className="w-3.5 h-3.5 text-[#FACC15]" />
                <span>{previewGameModal.maxLocalPlayers === 1 ? 'Single Player' : `Up to ${previewGameModal.maxLocalPlayers} Players`}</span>
              </span>
            </div>

            <div>
              <h5 className="text-sm font-bold uppercase tracking-wider text-[#FACC15] mb-1">
                About Title
              </h5>
              <p className="text-sm text-[#C2C4C8] leading-relaxed">
                {previewGameModal.description}
              </p>
            </div>

            {previewGameModal.highlights && previewGameModal.highlights.length > 0 && (
              <div className="pt-2 border-t border-white/[0.08] space-y-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-[#FACC15] block">
                  Highlights
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-sm text-[#C2C4C8]">
                  {previewGameModal.highlights.map((h, i) => (
                    <div key={i} className="flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />
                      <span className="truncate">{h}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => setPreviewGameModal(null)}
                className="px-3.5 py-2 rounded-xl text-[13px] font-semibold text-[#C2C4C8] hover:text-[#FFFFFF] bg-[#17171A] hover:bg-[#242428] border border-white/[0.08] cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedGameId(previewGameModal.id);
                  startBookingTimer();
                  setStep(3);
                  setPreviewGameModal(null);
                }}
                className="flex-1 py-2.5 px-3.5 rounded-xl text-[13px] font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] shadow-md flex items-center justify-center gap-1.5 cursor-pointer active:translate-y-0.5 transition-all"
              >
                <Check className="w-4 h-4" />
                <span>Select This Game</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Snack Detail Modal */}
      {previewSnackModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4 bg-[#07090F]/92 animate-in fade-in duration-200 select-none overscroll-none"
          onClick={() => setPreviewSnackModal(null)}
        >
          <div
            className="relative w-full max-w-md bg-[#0C0C0A] text-[#FFFFFF] rounded-2xl sm:rounded-3xl shadow-2xl border border-[#FACC15]/30 p-4 sm:p-6 space-y-4 max-h-[88vh] overflow-y-auto overscroll-contain select-auto pointer-events-auto text-left"
            data-lenis-prevent
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#17171A] border border-[#FACC15]/30 flex items-center justify-center text-[#FACC15] shrink-0">
                  <Coffee className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-[#FFFFFF] truncate">
                    {previewSnackModal.name}
                  </h4>
                  <p className="text-xs text-[#FACC15] truncate">
                    {previewSnackModal.category} {previewSnackModal.servingSize ? `• ${previewSnackModal.servingSize}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewSnackModal(null)}
                className="p-1 rounded-lg text-[#C2C4C8] hover:text-[#FFFFFF] hover:bg-[#17171A] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative aspect-[4/3] w-full overflow-hidden border-0 bg-transparent flex items-center justify-center">
              <img
                src={previewSnackModal.image}
                alt={previewSnackModal.name}
                className="w-full h-full border-0 bg-transparent object-contain object-center"
              />
              <span className="absolute top-2.5 right-2.5 text-sm font-extrabold px-2.5 py-0.5 rounded-md bg-[#FACC15] text-[#0F172A] font-mono shadow-sm">
                ₹{previewSnackModal.price}
              </span>
            </div>

            <div>
              <h5 className="text-sm font-bold uppercase tracking-wider text-[#FACC15] mb-1">
                Details
              </h5>
              <p className="text-sm text-[#C2C4C8] leading-relaxed">
                {previewSnackModal.description}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-[#17171A] border border-white/[0.08] flex items-center justify-between">
              <span className="text-sm font-bold text-[#FFFFFF]">Quantity to Add:</span>
              <div className="flex items-center gap-2 bg-[#0C0C0A] border border-[#FACC15]/35 rounded-lg p-1 shadow-sm">
                <button
                  type="button"
                  onClick={() =>
                    setSnackQuantities((prev) => ({
                      ...prev,
                      [previewSnackModal.id]: Math.max(0, (prev[previewSnackModal.id] || 0) - 1)
                    }))
                  }
                  className="w-8 h-8 flex items-center justify-center text-[#C2C4C8] hover:text-[#FFFFFF] rounded cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-7 text-center text-sm font-bold text-[#FACC15]">
                  {snackQuantities[previewSnackModal.id] || 0}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSnackQuantities((prev) => ({
                      ...prev,
                      [previewSnackModal.id]: (prev[previewSnackModal.id] || 0) + 1
                    }))
                  }
                  className="w-8 h-8 flex items-center justify-center text-[#C2C4C8] hover:text-[#FFFFFF] rounded cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="pt-2 border-t border-white/[0.08] flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewSnackModal(null)}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl font-bold text-sm text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] shadow-sm cursor-pointer"
              >
                Save &amp; Close
              </button>
            </div>
          </div>
        </div>
      )}



      {/* Leave Booking Confirmation Dialog */}
      {showExitConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[1000] flex items-center justify-center p-3 sm:p-4 bg-[#07090F]/92 animate-in fade-in duration-200 select-none overscroll-none"
        >
          <div
            className="relative w-full max-w-sm bg-[#0C0C0A] text-[#FFFFFF] rounded-2xl shadow-2xl border border-white/[0.12] p-5 space-y-4 text-center select-auto pointer-events-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-full bg-[#17171A] border border-[#FACC15]/35 text-[#FACC15] flex items-center justify-center mx-auto shadow-xs">
              <Clock className="w-6 h-6" />
            </div>

            <div>
              <h4 className="text-base font-bold text-[#FFFFFF]">
                Leave booking?
              </h4>
              <p className="text-sm text-[#C2C4C8] mt-1.5 leading-relaxed">
                Your current booking selections may be lost.
                {activeHold && !holdExpired && (
                  <span className="block mt-1 text-[#FACC15] font-medium">
                    Your temporary slot hold will also be released for other players.
                  </span>
                )}
              </p>
            </div>

            <div className="pt-2 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="w-full py-2.5 rounded-xl font-bold text-[13px] text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] shadow-sm transition-colors cursor-pointer active:translate-y-0.5"
              >
                Continue Booking
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowExitConfirm(false);
                  handleClose();
                }}
                className="w-full py-2 rounded-xl font-semibold text-sm text-red-300 hover:bg-red-950/60 border border-red-500/40 transition-colors cursor-pointer"
              >
                Leave Booking
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};
