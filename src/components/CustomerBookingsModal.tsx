import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  X,
  Clock,
  Calendar,
  Gamepad2,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  MapPin,
  Check,
  MessageCircle,
  Download,
  Share2,
  Printer,
  CalendarPlus,
  User,
  Copy,
  Edit2,
  LogOut,
  Sliders,
  Bell,
  BellOff,
  Gift,
  Zap,
  Navigation,
  Crown,
  KeyRound,
  Eye,
  EyeOff,
  QrCode,
  Award,
  Sparkles,
  Camera,
  Crop,
  Trash2
} from 'lucide-react';
import { AvatarCropModal } from './AvatarCropModal';
import {
  Booking,
  RealtimeMessage,
  AvailableTimeSlot,
  BusinessSettings,
  SystemNotification,
  CustomerNotificationPreferences,
  Customer,
  CustomerAuthResult,
  CUSTOMER_SECURITY_QUESTIONS
} from '../../shared/types';
import { api } from '../services/api';
import { ANY_GAME_FLEX_NOTE, getDisplayGameTitle, isAnyGameBooking } from '../../shared/gameChoice';
import { useRealtimeAvailability } from '../services/realtime';
import { soundSystem } from '../utils/soundEffects';
import { hapticSystem } from '../utils/haptics';
import { useSmoothContainer } from '../gaming/useSmoothScroll';
import { useElementElasticOverscroll } from '../gaming/useElasticOverscroll';
import { formatFileSize, optimizeProfilePhoto } from '../utils/profileImageOptimizer';
import {
  NotificationListSkeleton,
  ReservationCardsSkeleton,
  TimeSlotsSkeleton,
} from './ui/skeleton';
import { HoldToConfirmButton } from './ui/hold-to-confirm-button';
import { CustomerAuthPanel, ForcePasswordChangeCard } from './CustomerAuthPanel';
import { BookingQrBadge } from './BookingQrBadge';
import { ConfirmationCelebration, CelebrationEvent } from './ui/ConfirmationCelebration';
import {
  downloadBookingPdf,
  downloadBookingImage,
  downloadBookingIcs,
  printBooking,
} from '../utils/bookingExport';
import { formatDateIN } from '../utils/financeExport';

type PrimaryTab = 'bookings' | 'rewards' | 'perks' | 'alerts';
type BookingSubFilter = 'upcoming' | 'past' | 'closed';
type PerksSubTab = 'referrals' | 'membership' | 'leaderboard';

type LegacyTabType =
  | PrimaryTab
  | 'upcoming'
  | 'past'
  | 'notifications'
  | 'referrals'
  | 'membership'
  | 'leaderboard'
  | 'cancelled'
  | 'rejected'
  | 'expired';

interface CustomerBookingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings?: BusinessSettings | null;
  initialBookingCode?: string;
  initialPhone?: string;
  initialTab?: LegacyTabType;
  authenticatedCustomer?: Customer | null;
  onCustomerAuthChange?: (customer: Customer | null) => void;
  onBookSession?: () => void;
}

function mapLegacyTab(tab?: LegacyTabType): {
  primary: PrimaryTab;
  bookingFilter?: BookingSubFilter;
  perksTab?: PerksSubTab;
} {
  switch (tab) {
    case 'rewards':
      return { primary: 'rewards' };
    case 'alerts':
    case 'notifications':
      return { primary: 'alerts' };
    case 'perks':
    case 'referrals':
      return { primary: 'perks', perksTab: 'referrals' };
    case 'membership':
      return { primary: 'perks', perksTab: 'membership' };
    case 'leaderboard':
      return { primary: 'perks', perksTab: 'leaderboard' };
    case 'past':
      return { primary: 'bookings', bookingFilter: 'past' };
    case 'cancelled':
    case 'rejected':
    case 'expired':
      return { primary: 'bookings', bookingFilter: 'closed' };
    case 'bookings':
    case 'upcoming':
    default:
      return { primary: 'bookings', bookingFilter: 'upcoming' };
  }
}

export const CustomerBookingsModal: React.FC<CustomerBookingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  initialBookingCode,
  initialPhone,
  initialTab,
  authenticatedCustomer,
  onCustomerAuthChange,
  onBookSession
}) => {
  const modalBodyRef = useRef<HTMLDivElement>(null);
  const modalElasticRef = useRef<HTMLDivElement>(null);
  useSmoothContainer(modalBodyRef, isOpen);
  useElementElasticOverscroll(modalBodyRef, modalElasticRef, {
    axis: 'y',
    disabled: !isOpen,
    maxPull: 46,
  });

  // Server-verified customer session state
  const [activeCustomer, setActiveCustomer] = useState<Customer | null>(authenticatedCustomer || null);
  const [customerPhone, setCustomerPhone] = useState<string>(authenticatedCustomer?.phone || '');

  useEffect(() => {
    if (authenticatedCustomer) {
      setActiveCustomer(authenticatedCustomer);
      setCustomerPhone(authenticatedCustomer.phone);
    } else if (authenticatedCustomer === null) {
      setActiveCustomer(null);
      setCustomerPhone('');
    }
  }, [authenticatedCustomer]);

  // 4 clean primary tabs + sub-filters
  const initialMapped = useMemo(() => mapLegacyTab(initialTab), [initialTab]);
  const [activeTab, setActiveTab] = useState<PrimaryTab>(initialMapped.primary);
  const [bookingFilter, setBookingFilter] = useState<BookingSubFilter>(initialMapped.bookingFilter || 'upcoming');
  const [perksSubTab, setPerksSubTab] = useState<PerksSubTab>(initialMapped.perksTab || 'referrals');

  // Bookings & global feedback state
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && initialTab) {
      const mapped = mapLegacyTab(initialTab);
      setActiveTab(mapped.primary);
      if (mapped.bookingFilter) setBookingFilter(mapped.bookingFilter);
      if (mapped.perksTab) setPerksSubTab(mapped.perksTab);
    }
  }, [isOpen, initialTab]);

  // Haptics on tab change or error
  const prevTabRef = useRef<PrimaryTab>(activeTab);
  useEffect(() => {
    if (isOpen && activeTab !== prevTabRef.current) {
      hapticSystem.filterDetent();
    }
    prevTabRef.current = activeTab;
  }, [isOpen, activeTab]);

  useEffect(() => {
    if (isOpen && error) {
      hapticSystem.errorBuzz();
    }
  }, [isOpen, error]);

  // Notifications state
  const [notifications, setNotifications] = useState<SystemNotification[]>([]);
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread' | 'bookings' | 'rewards'>('all');
  const [isLoadingNotifs, setIsLoadingNotifs] = useState(false);
  const [isNotifPrefsOpen, setIsNotifPrefsOpen] = useState(false);
  const [notifPrefs, setNotifPrefs] = useState<CustomerNotificationPreferences | null>(null);
  const [isSavingNotifPrefs, setIsSavingNotifPrefs] = useState(false);

  // Credits, Rewards & Leaderboard State
  const [creditInfo, setCreditInfo] = useState<{
    balance: number;
    lifetimeCredits: number;
    transactions: any[];
  } | null>(null);
  const [rewardsList, setRewardsList] = useState<any[]>([]);
  const [redemptionsList, setRedemptionsList] = useState<any[]>([]);
  const [leaderboardList, setLeaderboardList] = useState<any[]>([]);
  const [leaderboardPeriod, setLeaderboardPeriod] = useState<'monthly' | 'lifetime'>('monthly');
  const [isLoadingRewards, setIsLoadingRewards] = useState(false);
  const [isRedeemingReward, setIsRedeemingReward] = useState(false);
  const [selectedMilestoneReward, setSelectedMilestoneReward] = useState<any | null>(null);

  // Referral State
  const [referralInfo, setReferralInfo] = useState<{
    referralCode: string;
    shareUrl: string;
    totalReferrals: number;
    successfulReferrals: number;
    pendingReferrals: number;
    rewardsEarnedCredits: number;
    history: any[];
    settings: any;
    leaderboard: any[];
    appliedReferral?: {
      code: string;
      status: string;
      appliedAt?: string;
      rewardedAt?: string;
      creditsEarned: number;
      referrerFirstName?: string;
    } | null;
  } | null>(null);
  const [applyReferralCodeInput, setApplyReferralCodeInput] = useState('');
  const [isApplyingReferral, setIsApplyingReferral] = useState(false);
  const [referralFeedbackMsg, setReferralFeedbackMsg] = useState<string | null>(null);
  const [copiedReferralCode, setCopiedReferralCode] = useState(false);

  // Membership State
  const [membershipInfo, setMembershipInfo] = useState<{
    activeMembership: any | null;
    pendingMembership?: any | null;
    history: any[];
    availablePlans: any[];
  } | null>(null);
  const [purchasingPlanId, setPurchasingPlanId] = useState<string | null>(null);

  // Selected Booking Details Modal
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);

  // Cancellation Modal
  const [cancellingBooking, setCancellingBooking] = useState<Booking | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);

  // Rescheduling Modal
  const [reschedulingBooking, setReschedulingBooking] = useState<Booking | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>('');
  const [rescheduleDuration, setRescheduleDuration] = useState<number>(60);
  const [rescheduleSlots, setRescheduleSlots] = useState<AvailableTimeSlot[]>([]);
  const [selectedRescheduleSlot, setSelectedRescheduleSlot] = useState<AvailableTimeSlot | null>(null);
  const [isLoadingSlots, setIsLoadingSlots] = useState(false);
  const [isSubmittingReschedule, setIsSubmittingReschedule] = useState(false);
  const [rescheduleHoldSeconds, setRescheduleHoldSeconds] = useState<number | null>(null);
  const [rescheduleHoldToken, setRescheduleHoldToken] = useState<string | null>(null);
  const [rescheduleHoldExpired, setRescheduleHoldExpired] = useState(false);

  // Profile & Security Modal
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [profileModalTab, setProfileModalTab] = useState<'details' | 'security'>('details');
  const [customerProfile, setCustomerProfile] = useState<{
    name: string;
    phone: string;
    email?: string;
    avatarUrl?: string;
    totalBookings?: number;
    totalSpent?: number;
    lastVisit?: string;
    hasSecurityQuestion?: boolean;
    securityQuestion?: string;
    passwordUpdatedAt?: string;
  } | null>(null);
  const [profileNameInput, setProfileNameInput] = useState('');
  const [profileEmailInput, setProfileEmailInput] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarInfo, setAvatarInfo] = useState<string | null>(null);
  const [cropState, setCropState] = useState<{ src: string; fileName: string; isObjectUrl: boolean } | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const [secCurrentPassword, setSecCurrentPassword] = useState('');
  const [secNewPassword, setSecNewPassword] = useState('');
  const [secConfirmPassword, setSecConfirmPassword] = useState('');
  const [secQuestionInput, setSecQuestionInput] = useState<string>(CUSTOMER_SECURITY_QUESTIONS[0]);
  const [secAnswerInput, setSecAnswerInput] = useState('');
  const [secShowPwd, setSecShowPwd] = useState(false);
  const [isSavingSecurity, setIsSavingSecurity] = useState(false);
  const [securityError, setSecurityError] = useState<string | null>(null);
  const [securitySuccess, setSecuritySuccess] = useState<string | null>(null);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [celebration, setCelebration] = useState<CelebrationEvent | null>(null);
  const clearCelebration = useCallback(() => setCelebration(null), []);

  // Data loaders
  const loadNotificationsForPhone = useCallback(async (phone: string, filter?: string) => {
    if (!phone) return;
    setIsLoadingNotifs(true);
    try {
      const data = await api.customerGetNotifications(phone, filter);
      setNotifications(data || []);
    } catch {
      // ignore
    } finally {
      setIsLoadingNotifs(false);
    }
  }, []);

  const loadNotifPrefsForPhone = useCallback(async (phone: string) => {
    if (!phone) return;
    try {
      const data = await api.customerGetNotificationPreferences(phone);
      setNotifPrefs(data);
    } catch {
      // ignore
    }
  }, []);

  const loadRewardsAndCredits = useCallback(async (phone: string) => {
    if (!phone) return;
    setIsLoadingRewards(true);
    try {
      const [rwds, redemp, creds] = await Promise.all([
        api.customerGetRewards(),
        api.customerGetRedemptions(phone),
        api.customerGetCreditBalance(phone)
      ]);
      setRewardsList(rwds || []);
      setRedemptionsList(redemp || []);
      setCreditInfo(creds || null);
      if (creds && activeCustomer && creds.balance !== activeCustomer.nitroCredits) {
        const synced = {
          ...activeCustomer,
          nitroCredits: creds.balance,
          lifetimeCredits: creds.lifetimeCredits
        };
        setActiveCustomer(synced);
        onCustomerAuthChange?.(synced);
      }
    } catch {
      // ignore
    } finally {
      setIsLoadingRewards(false);
    }
  }, [activeCustomer, onCustomerAuthChange]);

  const loadLeaderboardData = useCallback(async (period: 'monthly' | 'lifetime') => {
    try {
      const data = await api.getLeaderboard(period);
      setLeaderboardList(data || []);
    } catch {
      // ignore
    }
  }, []);

  const loadReferralsForPhone = useCallback(async (phone: string) => {
    if (!phone) return;
    try {
      const data = await api.customerGetReferrals(phone);
      setReferralInfo(data);
    } catch {
      // ignore
    }
  }, []);

  const loadMembershipsForPhone = useCallback(async (phone: string) => {
    if (!phone) return;
    try {
      const data = await api.customerGetMemberships(phone);
      setMembershipInfo(data);
    } catch {
      // ignore
    }
  }, []);

  const loadBookingsForPhone = useCallback(async (phone: string) => {
    if (!phone) return;
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    if (cleanPhone.length !== 10) return;

    setIsLoading(true);
    setError(null);
    try {
      const data = await api.customerGetBookings(cleanPhone);
      setBookings(data);
      setCustomerPhone(cleanPhone);
      try {
        localStorage.setItem(`tns_offline_passes_${cleanPhone}`, JSON.stringify(data));
      } catch {
        // Ignore storage quota errors
      }

      api.customerGetProfile(cleanPhone)
        .then((prof) => {
          setCustomerProfile(prof);
          setProfileNameInput(prof.name || '');
          setProfileEmailInput(prof.email || '');
          if (prof.securityQuestion) {
            setSecQuestionInput(prof.securityQuestion);
          }
        })
        .catch(() => {});

      loadNotificationsForPhone(cleanPhone, notifFilter);
      loadNotifPrefsForPhone(cleanPhone);
      loadRewardsAndCredits(cleanPhone);
      loadLeaderboardData(leaderboardPeriod);
      loadReferralsForPhone(cleanPhone);
      loadMembershipsForPhone(cleanPhone);
    } catch (err: any) {
      if (err?.status === 401 || err?.code === 'CUSTOMER_AUTH_REQUIRED' || err?.code === 'CUSTOMER_SESSION_EXPIRED') {
        try {
          localStorage.removeItem(`tns_offline_passes_${cleanPhone}`);
        } catch {
          // ignore
        }
        setActiveCustomer(null);
        setCustomerPhone('');
        setBookings([]);
        setCustomerProfile(null);
        onCustomerAuthChange?.(null);
        setError('Your session expired. Please sign in with your mobile number and password.');
      } else {
        // Offline fallback: show cached booking passes so customers can still display QR at the desk
        let restored = false;
        try {
          const cached = localStorage.getItem(`tns_offline_passes_${cleanPhone}`);
          if (cached) {
            const parsed = JSON.parse(cached);
            if (Array.isArray(parsed) && parsed.length > 0) {
              setBookings(parsed);
              setCustomerPhone(cleanPhone);
              restored = true;
              setError('You are offline — showing your saved booking passes.');
            }
          }
        } catch {
          // ignore cache parse errors
        }
        if (!restored) {
          setError(err.message || 'Failed to load reservations.');
        }
      }
    } finally {
      setIsLoading(false);
    }
  }, [
    loadNotificationsForPhone,
    loadNotifPrefsForPhone,
    loadRewardsAndCredits,
    loadLeaderboardData,
    loadReferralsForPhone,
    loadMembershipsForPhone,
    notifFilter,
    leaderboardPeriod,
    onCustomerAuthChange
  ]);

  // Single booking lookup by Booking ID (guest receipt view)
  const handleSingleLookup = async (codeToSearch: string) => {
    const code = codeToSearch.trim();
    if (!code) {
      setError('Please enter your Booking ID (e.g. NS-20261004-0001).');
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const data = await api.lookupBooking(code);
      setSelectedBooking(data);
    } catch (err: any) {
      setError(err.message || 'Booking not found. Please verify the Booking ID.');
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  // Load data on open
  useEffect(() => {
    if (!isOpen) return;
    if (initialBookingCode) {
      handleSingleLookup(initialBookingCode);
      return;
    }
    if (activeCustomer && !activeCustomer.mustChangePassword && customerPhone) {
      loadBookingsForPhone(customerPhone);
    }
  }, [isOpen, initialBookingCode, activeCustomer?.id, activeCustomer?.mustChangePassword, customerPhone]);

  // Live Realtime Sync for bookings AND auto-awarded QR check-in rewards
  const handleRealtimeMessage = useCallback(
    (lastEvent: RealtimeMessage) => {
      if (!activeCustomer || activeCustomer.mustChangePassword || !customerPhone) return;

      if (
        lastEvent.type === 'BOOKING_STATUS_CHANGED' ||
        lastEvent.type === 'BOOKING_ALTERNATIVE_OFFERED' ||
        lastEvent.type === 'BOOKING_CREATED' ||
        lastEvent.type === 'SESSION_COMPLETED' ||
        lastEvent.type === 'CANCELLATION_UPDATED'
      ) {
        api.customerGetBookings(customerPhone)
          .then((data) => {
            setBookings(data);
            if (selectedBooking) {
              const refreshed = data.find((b) => b.id === selectedBooking.id);
              if (refreshed) setSelectedBooking(refreshed);
            }
          })
          .catch(() => {});
        loadRewardsAndCredits(customerPhone);
        loadLeaderboardData(leaderboardPeriod);
      }

      if (
        lastEvent.type === 'CREDIT_EARNED' ||
        lastEvent.type === 'REWARDS_UPDATED' ||
        lastEvent.type === 'NOTIFICATION_NEW'
      ) {
        const eventPhone = String(lastEvent.meta?.customerPhone || '').replace(/\D/g, '').slice(-10);
        if (!eventPhone || eventPhone === customerPhone) {
          loadRewardsAndCredits(customerPhone);
          loadNotificationsForPhone(customerPhone, notifFilter);
          loadLeaderboardData(leaderboardPeriod);

          if (lastEvent.type === 'CREDIT_EARNED' && Number(lastEvent.meta?.creditsEarned || 0) > 0) {
            soundSystem.playCreditsEarned();
            setActionSuccess(
              `+${lastEvent.meta?.creditsEarned} Nitro Credits added after QR check-in!`
            );
            setTimeout(() => setActionSuccess(null), 6500);
          }
        }
      }

      if (lastEvent.type === 'REFERRAL_UPDATED' || lastEvent.type === 'REFERRAL_REWARDED') {
        const referredPhone = String(lastEvent.meta?.referredPhone || '').replace(/\D/g, '').slice(-10);
        const referrerPhone = String(lastEvent.meta?.referrerPhone || '').replace(/\D/g, '').slice(-10);
        if (!referredPhone || referredPhone === customerPhone || referrerPhone === customerPhone) {
          loadReferralsForPhone(customerPhone);
          loadRewardsAndCredits(customerPhone);
          loadLeaderboardData(leaderboardPeriod);
        }
      }
    },
    [
      activeCustomer,
      customerPhone,
      selectedBooking,
      loadRewardsAndCredits,
      loadNotificationsForPhone,
      loadLeaderboardData,
      loadReferralsForPhone,
      notifFilter,
      leaderboardPeriod
    ]
  );

  useRealtimeAvailability(handleRealtimeMessage);

  // Silent auto-refresh rewards & leaderboard when user returns to tab/window while modal is open
  useEffect(() => {
    if (!isOpen || !activeCustomer || activeCustomer.mustChangePassword || !customerPhone) return;
    const refreshOnReturn = () => {
      if (document.visibilityState === 'visible') {
        loadRewardsAndCredits(customerPhone);
        loadLeaderboardData(leaderboardPeriod);
      }
    };
    window.addEventListener('focus', refreshOnReturn);
    document.addEventListener('visibilitychange', refreshOnReturn);
    return () => {
      window.removeEventListener('focus', refreshOnReturn);
      document.removeEventListener('visibilitychange', refreshOnReturn);
    };
  }, [isOpen, activeCustomer, customerPhone, leaderboardPeriod, loadRewardsAndCredits, loadLeaderboardData]);

  // Reschedule 5-minute countdown
  useEffect(() => {
    if (rescheduleHoldSeconds === null || rescheduleHoldSeconds <= 0) {
      if (rescheduleHoldSeconds === 0) {
        setRescheduleHoldExpired(true);
        setSelectedRescheduleSlot(null);
      }
      return;
    }
    const timer = setInterval(() => {
      setRescheduleHoldSeconds((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => clearInterval(timer);
  }, [rescheduleHoldSeconds]);

  // Auth handlers
  const handleAuthSuccess = async (result: CustomerAuthResult) => {
    setError(null);
    setActiveCustomer(result.customer);
    setCustomerPhone(result.customer.phone);
    setCustomerProfile((prev) => ({
      ...prev,
      name: result.customer.name,
      phone: result.customer.phone,
      email: result.customer.email,
      hasSecurityQuestion: result.customer.hasSecurityQuestion,
      securityQuestion: result.customer.securityQuestion,
      passwordUpdatedAt: result.customer.passwordUpdatedAt
    }));
    setProfileNameInput(result.customer.name || '');
    setProfileEmailInput(result.customer.email || '');
    if (result.customer.securityQuestion) {
      setSecQuestionInput(result.customer.securityQuestion);
    }
    onCustomerAuthChange?.(result.customer);

    if (result.claimedExisting) {
      setActionSuccess('Account secured! Your bookings and Nitro Credits are linked to your password.');
      setTimeout(() => setActionSuccess(null), 6000);
    } else if (result.isNew) {
      setActionSuccess('Welcome to The Nitro Station! Your account is ready.');
      setTimeout(() => setActionSuccess(null), 5000);
    }

    soundSystem.playConfirmationCelebration('signin');
    setCelebration({
      id: Date.now() + Math.floor(Math.random() * 1000),
      title: result.claimedExisting
        ? 'Account claimed'
        : result.isNew
        ? 'Account created'
        : 'Signed in',
      subtitle: result.customer.name || undefined,
    });

    if (!result.mustChangePassword) {
      await loadBookingsForPhone(result.customer.phone);
    }
  };

  const handleLogoutPhone = async () => {
    const logoutPhone = customerPhone.replace(/\D/g, '').slice(-10);
    if (logoutPhone) {
      try {
        localStorage.removeItem(`tns_offline_passes_${logoutPhone}`);
      } catch {
        // ignore
      }
    }
    await api.customerLogout().catch(() => {});
    setActiveCustomer(null);
    setCustomerPhone('');
    setBookings([]);
    setSelectedBooking(null);
    setCustomerProfile(null);
    setCreditInfo(null);
    setReferralInfo(null);
    setMembershipInfo(null);
    setNotifications([]);
    setIsProfileModalOpen(false);
    onCustomerAuthChange?.(null);
  };

  // Grouping bookings into 3 simple buckets: upcoming | past | closed
  const groupedBookings = useMemo(() => {
    const now = new Date();
    const upcoming: Booking[] = [];
    const past: Booking[] = [];
    const closed: Booking[] = [];

    bookings.forEach((b) => {
      const status = b.status;
      if (status === 'Cancelled' || status === 'Rejected' || status === 'Expired') {
        closed.push(b);
      } else if (status === 'Completed' || status === 'No-show') {
        past.push(b);
      } else {
        const endDateTime = new Date(`${b.date}T${b.endTime}:00`);
        if (endDateTime < now && status !== 'Playing') {
          past.push(b);
        } else {
          upcoming.push(b);
        }
      }
    });

    return { upcoming, past, closed };
  }, [bookings]);

  const currentBookingsList = groupedBookings[bookingFilter];

  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const todayBooking = useMemo(() => {
    if (!bookings.length) return null;
    const todayStr = new Date().toISOString().split('T')[0];
    return bookings.find(
      (b) =>
        b.date === todayStr &&
        ['Confirmed', 'Pending', 'Alternative Suggested', 'Customer Arrived', 'Playing'].includes(b.status)
    );
  }, [bookings]);

  // Utility actions
  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleApplyReferralCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerPhone || !applyReferralCodeInput.trim()) return;
    setIsApplyingReferral(true);
    setReferralFeedbackMsg(null);
    setError(null);
    try {
      const res = await api.customerApplyReferralCode(customerPhone, applyReferralCodeInput.trim(), customerProfile?.name);
      soundSystem.playCreditsEarned();
      hapticSystem.bookingSymphony();
      setReferralFeedbackMsg(res.message);
      setApplyReferralCodeInput('');
      if (res.appliedReferral) {
        setReferralInfo((prev) =>
          prev ? { ...prev, appliedReferral: res.appliedReferral } : prev
        );
      }
      loadReferralsForPhone(customerPhone);
      loadNotificationsForPhone(customerPhone, notifFilter);
    } catch (err: any) {
      setError(err.message || 'Failed to apply referral code.');
      loadReferralsForPhone(customerPhone);
    } finally {
      setIsApplyingReferral(false);
    }
  };

  const handlePurchaseMembership = async (planId: string) => {
    if (!customerPhone) return;
    setPurchasingPlanId(planId);
    setError(null);
    try {
      const res = await api.customerPurchaseMembership(customerPhone, planId, 'UPI');
      soundSystem.playRewardUnlocked();
      hapticSystem.bookingSymphony();
      setActionSuccess(
        `Request submitted for ${res.planName}. Pass offers apply on bookings after admin approval.`
      );
      setTimeout(() => setActionSuccess(null), 6500);
      loadMembershipsForPhone(customerPhone);
      loadNotificationsForPhone(customerPhone, notifFilter);
    } catch (err: any) {
      setError(err.message || 'Failed to submit membership pass request.');
    } finally {
      setPurchasingPlanId(null);
    }
  };

  const handleShareNativeReferral = async () => {
    if (!referralInfo?.referralCode) return;
    const code = referralInfo.referralCode;
    const text = `Join The Nitro Station – Gaming Adda! Use my referral code ${code} and earn Nitro Credits.`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'The Nitro Station Referral',
          text,
          url: referralInfo.shareUrl || 'https://thenitrostation.com'
        });
      } catch {
        // cancelled
      }
    } else {
      navigator.clipboard.writeText(`${text}\n${referralInfo.shareUrl || ''}`);
      setCopiedReferralCode(true);
      setTimeout(() => setCopiedReferralCode(false), 2500);
    }
  };

  const handleRedeemReward = async (reward: any) => {
    if (!customerPhone) return;
    setIsRedeemingReward(true);
    setError(null);
    try {
      const redemption = await api.customerRedeemReward(customerPhone, reward.id);
      soundSystem.playRewardRedeemed();
      hapticSystem.bookingSymphony();
      setActionSuccess(`Redeemed ${reward.title}! Show code ${redemption.rewardCode} at the counter.`);
      setTimeout(() => setActionSuccess(null), 7000);
      setSelectedMilestoneReward(null);
      loadRewardsAndCredits(customerPhone);
      loadNotificationsForPhone(customerPhone, notifFilter);
    } catch (err: any) {
      setError(err.message || 'Failed to redeem reward.');
    } finally {
      setIsRedeemingReward(false);
    }
  };

  const handleMarkNotifRead = async (id: string) => {
    if (!customerPhone) return;
    try {
      await api.customerMarkNotificationRead(id, customerPhone);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true, status: 'read' } : n))
      );
    } catch {
      // ignore
    }
  };

  const handleMarkAllNotifsRead = async () => {
    if (!customerPhone) return;
    try {
      await api.customerMarkAllNotificationsRead(customerPhone);
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true, status: 'read' })));
      setActionSuccess('All alerts marked as read.');
      setTimeout(() => setActionSuccess(null), 3000);
    } catch {
      // ignore
    }
  };

  const handleSaveNotifPrefs = async () => {
    if (!customerPhone || !notifPrefs) return;
    setIsSavingNotifPrefs(true);
    try {
      const updated = await api.customerUpdateNotificationPreferences(customerPhone, notifPrefs);
      setNotifPrefs(updated);
      soundSystem.setMuted(!updated.soundEnabled);
      setIsNotifPrefsOpen(false);
      setActionSuccess('Alert preferences saved.');
      setTimeout(() => setActionSuccess(null), 3000);
    } catch (err: any) {
      setError(err.message || 'Failed to save preferences.');
    } finally {
      setIsSavingNotifPrefs(false);
    }
  };

  // Eligibility helpers
  const isCancellable = (booking: Booking) => {
    if (['Completed', 'Cancelled', 'Cancellation Requested', 'Rejected', 'Expired', 'No-show'].includes(booking.status)) return false;
    const sessionStart = new Date(`${booking.date}T${booking.startTime}:00`);
    return new Date() < sessionStart;
  };

  const isReschedulable = (booking: Booking) => {
    if (['Completed', 'Cancelled', 'Cancellation Requested', 'Rejected', 'Expired', 'No-show', 'Playing'].includes(booking.status)) return false;
    const sessionStart = new Date(`${booking.date}T${booking.startTime}:00`);
    return new Date() < sessionStart;
  };

  // Cancellation Request (routed for Admin approval & refund)
  const handleConfirmCancel = async () => {
    if (!cancellingBooking) return;
    setIsCancelling(true);
    setError(null);
    try {
      const updated = await api.customerCancelBooking(
        cancellingBooking.id,
        cancellingBooking.customerPhone,
        cancelReason || 'Cancellation requested by customer online'
      );
      setActionSuccess(
        updated.status === 'Cancellation Requested'
          ? `Cancellation request submitted for ${updated.bookingCode}. Counter staff will review & process any applicable refund.`
          : `Booking ${updated.bookingCode} cancelled.`
      );
      setTimeout(() => setActionSuccess(null), 6000);
      setCancellingBooking(null);
      setCancelReason('');
      if (customerPhone) loadBookingsForPhone(customerPhone);
      if (selectedBooking && selectedBooking.id === updated.id) {
        setSelectedBooking(updated);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to cancel reservation.');
    } finally {
      setIsCancelling(false);
    }
  };

  // Reschedule
  const fetchRescheduleSlots = async (
    bookingId: string,
    date: string,
    durationMinutes: number,
    playersCount: number
  ) => {
    setIsLoadingSlots(true);
    setError(null);
    try {
      const slots = await api.customerGetRescheduleAvailability(bookingId, date, durationMinutes, playersCount);
      setRescheduleSlots(slots);
    } catch (err: any) {
      setError(err.message || 'Failed to load available slots.');
      setRescheduleSlots([]);
    } finally {
      setIsLoadingSlots(false);
    }
  };

  const handleStartReschedule = async (booking: Booking) => {
    setReschedulingBooking(booking);
    setRescheduleDate(booking.date);
    setRescheduleDuration(booking.durationMinutes);
    setSelectedRescheduleSlot(null);
    setRescheduleHoldSeconds(null);
    setRescheduleHoldToken(null);
    setRescheduleHoldExpired(false);
    fetchRescheduleSlots(booking.id, booking.date, booking.durationMinutes, booking.playersCount);
  };

  const handleSelectRescheduleSlot = async (slot: AvailableTimeSlot) => {
    if (!reschedulingBooking || !slot.isAvailable) return;
    setSelectedRescheduleSlot(slot);
    setRescheduleHoldExpired(false);

    try {
      const holdRes = await api.createHold({
        experienceId: reschedulingBooking.experienceId,
        date: rescheduleDate,
        startTime: slot.startTime,
        durationMinutes: rescheduleDuration,
        playersCount: reschedulingBooking.playersCount,
        customerPhone: (reschedulingBooking.customerPhone || customerPhone || '').replace(/\D/g, '').slice(-10) || undefined
      });
      setRescheduleHoldToken(holdRes.holdToken);
      const rem = holdRes.expiresAt
        ? Math.max(0, Math.floor((new Date(holdRes.expiresAt).getTime() - Date.now()) / 1000))
        : 300;
      setRescheduleHoldSeconds(rem);
    } catch (err: any) {
      if (err?.message && /paused|blocked/i.test(err.message)) {
        setSelectedRescheduleSlot(null);
        setError(err.message);
        return;
      }
      setRescheduleHoldSeconds(300);
    }
  };

  const handleConfirmReschedule = async () => {
    if (!reschedulingBooking || !selectedRescheduleSlot) return;
    if (rescheduleHoldExpired) {
      setError('Your 5-minute hold expired. Please pick an available slot again.');
      return;
    }

    setIsSubmittingReschedule(true);
    setError(null);
    try {
      const updated = await api.customerRescheduleBooking(
        reschedulingBooking.id,
        reschedulingBooking.customerPhone,
        {
          newDate: rescheduleDate,
          newStartTime: selectedRescheduleSlot.startTime,
          holdToken: rescheduleHoldToken || undefined,
          durationMinutes: rescheduleDuration,
          playersCount: reschedulingBooking.playersCount
        }
      );

      setActionSuccess(`Booking ${updated.bookingCode} moved to ${formatDateIN(updated.date)} · ${updated.displayTimeRange}.`);
      setTimeout(() => setActionSuccess(null), 6000);
      setReschedulingBooking(null);
      setSelectedRescheduleSlot(null);

      if (customerPhone) loadBookingsForPhone(customerPhone);
      if (selectedBooking && selectedBooking.id === updated.id) {
        setSelectedBooking(updated);
      }
    } catch (err: any) {
      setError(err.message || 'This slot is no longer available. Please select another.');
    } finally {
      setIsSubmittingReschedule(false);
    }
  };

  const reschedulePriceDiff = useMemo(() => {
    if (!reschedulingBooking || !selectedRescheduleSlot) return null;
    const originalGrandTotal = reschedulingBooking.pricing?.grandTotal || 0;
    const ratePerMin = reschedulingBooking.pricing?.gamingTotal
      ? reschedulingBooking.pricing.gamingTotal / (reschedulingBooking.durationMinutes || 60)
      : 300 / 60;
    const newGaming = Math.round(ratePerMin * rescheduleDuration);
    const newSnacks = reschedulingBooking.pricing?.snacksTotal || 0;
    const newGrandTotal = newGaming + newSnacks;
    const diff = newGrandTotal - originalGrandTotal;
    return { originalGrandTotal, newGrandTotal, diff };
  }, [reschedulingBooking, selectedRescheduleSlot, rescheduleDuration]);

  // Profile & Security
  const handleSaveProfile = async () => {
    if (!customerPhone) return;
    setIsSavingProfile(true);
    setError(null);
    try {
      const updated = await api.customerUpdateProfile(customerPhone, {
        name: profileNameInput.trim(),
        email: profileEmailInput.trim() || undefined
      });
      setCustomerProfile((prev) => ({
        ...prev,
        name: updated.name,
        email: updated.email,
        phone: customerPhone
      }));
      if (activeCustomer) {
        const nextCustomer = { ...activeCustomer, name: updated.name, email: updated.email };
        setActiveCustomer(nextCustomer);
        onCustomerAuthChange?.(nextCustomer);
      }
      setIsProfileModalOpen(false);
      setActionSuccess('Profile updated.');
      setTimeout(() => setActionSuccess(null), 4000);
      loadBookingsForPhone(customerPhone);
    } catch (err: any) {
      setError(err.message || 'Failed to update profile.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const closeCropModal = useCallback(() => {
    setCropState((prev) => {
      if (prev?.isObjectUrl) {
        URL.revokeObjectURL(prev.src);
      }
      return null;
    });
  }, []);

  const handleAvatarSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarError(null);
    setAvatarInfo(null);
    if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
      setAvatarError('Please select a JPG, PNG, or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setAvatarError('Image must be 5 MB or smaller.');
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    setCropState((prev) => {
      if (prev?.isObjectUrl) URL.revokeObjectURL(prev.src);
      return { src: objectUrl, fileName: file.name || 'profile-photo.webp', isObjectUrl: true };
    });
  };

  const handleOpenCropExisting = () => {
    const existingUrl = customerProfile?.avatarUrl || activeCustomer?.avatarUrl;
    if (!existingUrl) return;
    setAvatarError(null);
    setAvatarInfo(null);
    setCropState({ src: existingUrl, fileName: 'profile-photo.webp', isObjectUrl: false });
  };

  const handleConfirmCroppedAvatar = async (croppedFile: File) => {
    setAvatarBusy(true);
    setAvatarError(null);
    setAvatarInfo(null);
    try {
      const optimized = await optimizeProfilePhoto(croppedFile);
      URL.revokeObjectURL(optimized.previewUrl);
      const uploaded = await api.customerUploadAvatar(optimized.file);
      setCustomerProfile((prev) =>
        prev
          ? { ...prev, avatarUrl: uploaded.avatarUrl }
          : { name: activeCustomer?.name || 'Customer', phone: customerPhone, avatarUrl: uploaded.avatarUrl }
      );
      if (activeCustomer) {
        const nextCustomer = { ...activeCustomer, avatarUrl: uploaded.avatarUrl };
        setActiveCustomer(nextCustomer);
        onCustomerAuthChange?.(nextCustomer);
      }
      closeCropModal();
      setAvatarInfo(
        `Photo saved (${formatFileSize(optimized.originalBytes)} → ${formatFileSize(uploaded.sizeBytes)} ${uploaded.format.toUpperCase()}).`
      );
    } catch (err: any) {
      setAvatarError(err?.message || 'Could not upload profile photo. Please try another image.');
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarBusy(true);
    setAvatarError(null);
    setAvatarInfo(null);
    try {
      await api.customerRemoveAvatar();
      setCustomerProfile((prev) => (prev ? { ...prev, avatarUrl: undefined } : prev));
      if (activeCustomer) {
        const nextCustomer = { ...activeCustomer, avatarUrl: undefined };
        setActiveCustomer(nextCustomer);
        onCustomerAuthChange?.(nextCustomer);
      }
      setAvatarInfo('Profile photo removed.');
    } catch (err: any) {
      setAvatarError(err?.message || 'Could not remove profile photo.');
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecurityError(null);
    setSecuritySuccess(null);
    if (!secCurrentPassword) {
      setSecurityError('Please enter your current password.');
      return;
    }
    if (secNewPassword.length < 6) {
      setSecurityError('New password must be at least 6 characters.');
      return;
    }
    if (secNewPassword !== secConfirmPassword) {
      setSecurityError('New passwords do not match.');
      return;
    }
    setIsSavingSecurity(true);
    try {
      const res = await api.customerChangePassword({
        currentPassword: secCurrentPassword,
        newPassword: secNewPassword
      });
      setActiveCustomer(res.customer);
      onCustomerAuthChange?.(res.customer);
      setSecCurrentPassword('');
      setSecNewPassword('');
      setSecConfirmPassword('');
      setSecuritySuccess('Password updated.');
    } catch (err: any) {
      setSecurityError(err.message || 'Unable to change password.');
    } finally {
      setIsSavingSecurity(false);
    }
  };

  const handleUpdateSecurityQuestionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecurityError(null);
    setSecuritySuccess(null);
    if (!secCurrentPassword) {
      setSecurityError('Enter your current password above to save a new recovery question.');
      return;
    }
    if (secAnswerInput.trim().length < 2) {
      setSecurityError('Recovery answer must be at least 2 characters.');
      return;
    }
    setIsSavingSecurity(true);
    try {
      const updated = await api.customerUpdateSecurityQuestion({
        currentPassword: secCurrentPassword,
        securityQuestion: secQuestionInput,
        securityAnswer: secAnswerInput.trim()
      });
      setActiveCustomer(updated);
      setCustomerProfile((prev) =>
        prev
          ? { ...prev, hasSecurityQuestion: true, securityQuestion: updated.securityQuestion }
          : prev
      );
      onCustomerAuthChange?.(updated);
      setSecAnswerInput('');
      setSecuritySuccess('Recovery question updated.');
    } catch (err: any) {
      setSecurityError(err.message || 'Unable to update recovery question.');
    } finally {
      setIsSavingSecurity(false);
    }
  };

  // Minimal semantic status text + icon (zero pill noise)
  const renderStatus = (status: Booking['status']) => {
    switch (status) {
      case 'Confirmed':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Confirmed
          </span>
        );
      case 'Playing':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FACC15]">
            <Gamepad2 className="w-3.5 h-3.5" />
            Playing
          </span>
        );
      case 'Customer Arrived':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
            <MapPin className="w-3.5 h-3.5" />
            Checked In
          </span>
        );
      case 'Pending':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FACC15]">
            <Clock className="w-3.5 h-3.5" />
            Pending
          </span>
        );
      case 'Alternative Suggested':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400">
            <AlertCircle className="w-3.5 h-3.5" />
            Alternative Offered
          </span>
        );
      case 'Completed':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#94A3B8]">
            <Check className="w-3.5 h-3.5 text-emerald-400" />
            Completed
          </span>
        );
      case 'Cancellation Requested':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400">
            <Clock className="w-3.5 h-3.5" />
            Cancellation Requested
          </span>
        );
      case 'Cancelled':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-400">
            <AlertTriangle className="w-3.5 h-3.5" />
            Cancelled
          </span>
        );
      case 'Rejected':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-400">
            <X className="w-3.5 h-3.5" />
            Rejected
          </span>
        );
      case 'Expired':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B]">
            <Clock className="w-3.5 h-3.5" />
            Expired
          </span>
        );
      default:
        return <span className="text-xs font-semibold text-[#94A3B8]">{status}</span>;
    }
  };

  const renderPaymentLabel = (status: Booking['paymentStatus']) => {
    switch (status) {
      case 'paid':
        return <span className="text-xs font-semibold text-emerald-400">Paid</span>;
      case 'partially_paid':
        return <span className="text-xs font-semibold text-[#FACC15]">Partial</span>;
      case 'refunded':
        return <span className="text-xs font-semibold text-[#94A3B8]">Refunded</span>;
      default:
        return <span className="text-xs font-medium text-[#94A3B8]">Pay at Counter</span>;
    }
  };

  if (!isOpen) return null;

  const currentCredits = creditInfo?.balance ?? activeCustomer?.nitroCredits ?? 0;
  const whatsappReferralUrl = referralInfo?.referralCode
    ? `https://wa.me/?text=${encodeURIComponent(
        `Join The Nitro Station – Gaming Adda! Use my referral code: ${referralInfo.referralCode} and earn Nitro Credits. ${referralInfo.shareUrl || 'https://thenitrostation.com'}`
      )}`
    : '#';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="My Bookings"
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/85 backdrop-blur-xs overscroll-none"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl bg-[#0D0D10] text-[#F8FAFC] rounded-t-2xl sm:rounded-3xl shadow-2xl border-t sm:border border-white/[0.08] h-[94dvh] sm:h-auto sm:max-h-[90dvh] flex flex-col overflow-hidden text-left"
        onClick={(e) => e.stopPropagation()}
      >
        <ConfirmationCelebration event={celebration} onDone={clearCelebration} />
        {/* MINIMAL HEADER */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-white/[0.08] flex items-center justify-between gap-3 bg-[#0D0D10] shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#FACC15] text-[#0F172A] flex items-center justify-center shrink-0">
              <Gamepad2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-[#F8FAFC] tracking-tight truncate">
                My Bookings
              </h2>
              <p className="text-[11px] sm:text-xs text-[#94A3B8] truncate">
                The Nitro Station · Vidyanagar, Hubli
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {onBookSession && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onBookSession();
                }}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#FACC15] px-3 sm:px-3.5 text-xs font-bold text-[#0F172A] transition-colors hover:bg-[#EAB308] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CalendarPlus className="w-3.5 h-3.5 shrink-0" />
                <span>Book Now</span>
              </button>
            )}
            {customerPhone && (
              <button
                type="button"
                onClick={() => loadBookingsForPhone(customerPhone)}
                disabled={isLoading}
                title="Refresh"
                className="h-9 w-9 flex items-center justify-center rounded-xl text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#16161B] border border-white/[0.08] transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-[#FACC15]' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="h-9 w-9 flex items-center justify-center rounded-xl text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#16161B] transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* FEEDBACK BANNERS */}
        {error && (
          <div className="mx-3.5 sm:mx-6 mt-3 px-3.5 py-2.5 rounded-xl bg-rose-950/60 border border-rose-500/35 text-rose-200 text-xs sm:text-sm flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span className="truncate">{error}</span>
            </div>
            <button type="button" onClick={() => setError(null)} className="text-rose-300 hover:text-white cursor-pointer shrink-0">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {actionSuccess && (
          <div className="mx-3.5 sm:mx-6 mt-3 px-3.5 py-2.5 rounded-xl bg-emerald-950/60 border border-emerald-500/35 text-emerald-200 text-xs sm:text-sm flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="font-medium">{actionSuccess}</span>
            </div>
            <button type="button" onClick={() => setActionSuccess(null)} className="text-emerald-300 hover:text-white cursor-pointer shrink-0">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* SCROLLABLE BODY */}
        <div
          ref={modalBodyRef}
          data-lenis-prevent
          className="flex-1 overflow-y-auto overscroll-contain p-3.5 sm:p-6"
        >
          <div ref={modalElasticRef} className="space-y-4 sm:space-y-5">
            {/* STATE 1: SIGN IN */}
            {!activeCustomer || !customerPhone ? (
              <CustomerAuthPanel
                initialView={initialBookingCode ? 'code' : 'signin'}
                initialPhone={initialPhone}
                initialBookingCode={initialBookingCode}
                settings={settings}
                onAuthSuccess={handleAuthSuccess}
                onLookupBookingCode={handleSingleLookup}
              />
            ) : activeCustomer.mustChangePassword ? (
              <ForcePasswordChangeCard
                customer={activeCustomer}
                onUpdated={handleAuthSuccess}
                onSignOut={handleLogoutPhone}
              />
            ) : (
              /* STATE 2: AUTHENTICATED MINIMAL 4-TAB PORTAL */
              <div className="space-y-4 sm:space-y-5">
                {activeCustomer.bookingBlocked && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-xl bg-red-950/35 border border-red-500/35 text-xs text-red-100 space-y-1"
                  >
                    <p className="font-semibold text-red-200">New bookings are paused</p>
                    <p className="leading-relaxed text-red-100/90">
                      Your mobile number was paused after 3 consecutive missed bookings without desk check-in. You can still view your bookings and rewards here. Contact the counter desk to unblock your account.
                    </p>
                  </div>
                )}

                {/* Compact Account Strip */}
                <div className="p-3.5 sm:px-4 sm:py-3 rounded-2xl bg-[#16161B] border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#0D0D10] border border-white/[0.08] overflow-hidden flex items-center justify-center text-[#FACC15] shrink-0">
                      {(customerProfile?.avatarUrl || activeCustomer.avatarUrl) ? (
                        <img
                          src={customerProfile?.avatarUrl || activeCustomer.avatarUrl}
                          alt={customerProfile?.name || activeCustomer.name || 'Customer'}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <User className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#F8FAFC] truncate">
                        {customerProfile?.name || activeCustomer.name || 'Player'}
                      </p>
                      <p className="text-xs text-[#94A3B8] font-mono tabular-nums truncate">
                        +91 {customerPhone}
                        {membershipInfo?.activeMembership
                          ? ` · ${membershipInfo.activeMembership.planName}`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 sm:flex items-center gap-1.5 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileModalTab('details');
                        setSecurityError(null);
                        setSecuritySuccess(null);
                        setIsProfileModalOpen(true);
                      }}
                      className="flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 py-2 sm:py-1.5 rounded-xl sm:rounded-lg text-[11px] sm:text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] bg-[#0D0D10] hover:bg-white/[0.05] border border-white/[0.08] cursor-pointer transition-colors"
                    >
                      <Edit2 className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                      <span>Profile</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setProfileModalTab('security');
                        setSecurityError(null);
                        setSecuritySuccess(null);
                        setIsProfileModalOpen(true);
                      }}
                      className="flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 py-2 sm:py-1.5 rounded-xl sm:rounded-lg text-[11px] sm:text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] bg-[#0D0D10] hover:bg-white/[0.05] border border-white/[0.08] cursor-pointer transition-colors"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                      <span>Security</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsNotifPrefsOpen(true)}
                      title="Alert Preferences"
                      className="flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-2 py-2 sm:py-1.5 rounded-xl sm:rounded-lg text-[11px] sm:text-xs font-medium text-[#CBD5E1] sm:text-[#94A3B8] hover:text-[#F8FAFC] bg-[#0D0D10] hover:bg-white/[0.05] border border-white/[0.08] cursor-pointer transition-colors"
                    >
                      <Sliders className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                      <span className="sm:hidden">Prefs</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleLogoutPhone}
                      className="flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 py-2 sm:py-1.5 rounded-xl sm:rounded-lg text-[11px] sm:text-xs font-medium text-rose-300 hover:text-rose-200 bg-rose-950/40 hover:bg-rose-950/70 border border-rose-500/25 cursor-pointer transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5 shrink-0" />
                      <span className="whitespace-nowrap">Sign Out</span>
                    </button>
                  </div>
                </div>

                {/* 4 CLEAN PRIMARY TABS */}
                <div
                  role="tablist"
                  aria-label="Customer portal sections"
                  className="grid grid-cols-4 gap-1 sm:gap-1.5 p-1 rounded-xl bg-[#16161B] border border-white/[0.08]"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'bookings'}
                    onClick={() => setActiveTab('bookings')}
                    className={`py-2 px-1 sm:py-2.5 sm:px-3 min-h-[50px] sm:min-h-0 rounded-lg text-[11px] sm:text-sm font-semibold transition-all cursor-pointer flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 ${
                      activeTab === 'bookings'
                        ? 'bg-[#FACC15] text-[#0F172A] shadow-sm font-bold'
                        : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.04]'
                    }`}
                  >
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 shrink-0" />
                      {groupedBookings.upcoming.length > 0 && (
                        <span
                          className={`sm:hidden text-[10px] font-mono tabular-nums leading-none ${
                            activeTab === 'bookings' ? 'text-[#0F172A]/85 font-bold' : 'text-[#94A3B8]'
                          }`}
                        >
                          {groupedBookings.upcoming.length}
                        </span>
                      )}
                    </span>
                    <span className="leading-none">Bookings</span>
                    {groupedBookings.upcoming.length > 0 && (
                      <span
                        className={`hidden sm:inline text-[11px] font-mono tabular-nums ${
                          activeTab === 'bookings' ? 'text-[#0F172A]/80 font-bold' : 'text-[#64748B]'
                        }`}
                      >
                        ({groupedBookings.upcoming.length})
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'rewards'}
                    onClick={() => {
                      setActiveTab('rewards');
                      loadRewardsAndCredits(customerPhone);
                    }}
                    className={`py-2 px-1 sm:py-2.5 sm:px-3 min-h-[50px] sm:min-h-0 rounded-lg text-[11px] sm:text-sm font-semibold transition-all cursor-pointer flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 ${
                      activeTab === 'rewards'
                        ? 'bg-[#FACC15] text-[#0F172A] shadow-sm font-bold'
                        : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.04]'
                    }`}
                  >
                    <Gift className="w-3.5 h-3.5 shrink-0" />
                    <span className="leading-none">Rewards</span>
                    <span
                      className={`hidden sm:inline text-[11px] font-mono tabular-nums ${
                        activeTab === 'rewards' ? 'text-[#0F172A]/80 font-bold' : 'text-[#FACC15]'
                      }`}
                    >
                      {currentCredits}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'perks'}
                    onClick={() => {
                      setActiveTab('perks');
                      loadReferralsForPhone(customerPhone);
                      loadMembershipsForPhone(customerPhone);
                      loadLeaderboardData(leaderboardPeriod);
                    }}
                    className={`py-2 px-1 sm:py-2.5 sm:px-3 min-h-[50px] sm:min-h-0 rounded-lg text-[11px] sm:text-sm font-semibold transition-all cursor-pointer flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 ${
                      activeTab === 'perks'
                        ? 'bg-[#FACC15] text-[#0F172A] shadow-sm font-bold'
                        : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.04]'
                    }`}
                  >
                    <Crown className="w-3.5 h-3.5 shrink-0" />
                    <span className="leading-none">Perks</span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'alerts'}
                    onClick={() => {
                      setActiveTab('alerts');
                      loadNotificationsForPhone(customerPhone, notifFilter);
                    }}
                    className={`py-2 px-1 sm:py-2.5 sm:px-3 min-h-[50px] sm:min-h-0 rounded-lg text-[11px] sm:text-sm font-semibold transition-all cursor-pointer flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 ${
                      activeTab === 'alerts'
                        ? 'bg-[#FACC15] text-[#0F172A] shadow-sm font-bold'
                        : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.04]'
                    }`}
                  >
                    <span className="flex items-center gap-1">
                      <Bell className="w-3.5 h-3.5 shrink-0" />
                      {unreadNotifCount > 0 && (
                        <span
                          className={`sm:hidden text-[10px] font-mono tabular-nums font-bold leading-none ${
                            activeTab === 'alerts' ? 'text-[#0F172A]' : 'text-[#FACC15]'
                          }`}
                        >
                          {unreadNotifCount}
                        </span>
                      )}
                    </span>
                    <span className="leading-none">Alerts</span>
                    {unreadNotifCount > 0 && (
                      <span
                        className={`hidden sm:inline text-[11px] font-mono tabular-nums font-bold ${
                          activeTab === 'alerts' ? 'text-[#0F172A]' : 'text-[#FACC15]'
                        }`}
                      >
                        ({unreadNotifCount})
                      </span>
                    )}
                  </button>
                </div>

                {/* ====================================================
                    TAB 1: BOOKINGS (Upcoming / Past / Closed)
                    ==================================================== */}
                {activeTab === 'bookings' && (
                  <div className="space-y-4">
                    {/* Today's Session Highlight (Only on Upcoming) */}
                    {todayBooking && bookingFilter === 'upcoming' && (
                      <div className="p-3.5 sm:p-4 rounded-2xl bg-[#16161B] border border-[#FACC15]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#FACC15] block">
                            Today&apos;s Session · {todayBooking.bookingCode}
                          </span>
                          <p className="text-sm sm:text-base font-bold text-[#F8FAFC] truncate">
                            {todayBooking.experienceName}
                            {todayBooking.gameName ? ` · ${todayBooking.gameName}` : ''}
                          </p>
                          <p className="text-xs text-[#94A3B8] font-mono tabular-nums">
                            {todayBooking.displayTimeRange} · {todayBooking.stationName}
                          </p>
                        </div>

                        <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto shrink-0">
                          <button
                            type="button"
                            onClick={() => setSelectedBooking(todayBooking)}
                            className="px-3.5 py-2.5 sm:py-2 rounded-xl text-xs sm:text-sm font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <QrCode className="w-4 h-4 shrink-0" />
                            <span>Show QR Pass</span>
                          </button>
                          <a
                            href="https://maps.app.goo.gl/oNoAPxpcmVDkoER57"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-2.5 sm:py-2 rounded-xl text-xs sm:text-sm font-semibold text-[#CBD5E1] hover:text-[#F8FAFC] bg-[#0D0D10] hover:bg-white/[0.05] border border-white/[0.08] flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <Navigation className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />
                            <span>Directions</span>
                          </a>
                        </div>
                      </div>
                    )}

                    {/* Clean 3-way Sub-filter */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="grid grid-cols-3 sm:inline-flex w-full sm:w-auto items-center gap-1 p-1 rounded-xl bg-[#16161B] border border-white/[0.08]">
                        {(
                          [
                            { id: 'upcoming', label: 'Upcoming', count: groupedBookings.upcoming.length },
                            { id: 'past', label: 'Past', count: groupedBookings.past.length },
                            { id: 'closed', label: 'Closed', count: groupedBookings.closed.length }
                          ] as const
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setBookingFilter(f.id)}
                            className={`px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                              bookingFilter === f.id
                                ? 'bg-white/[0.10] text-[#F8FAFC]'
                                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                            }`}
                          >
                            <span>{f.label}</span>
                            <span className="font-mono tabular-nums text-[11px] text-[#64748B]">
                              {f.count}
                            </span>
                          </button>
                        ))}
                      </div>

                      <span className="text-xs text-[#64748B] px-1 sm:px-0">
                        {bookings.length} total booking{bookings.length === 1 ? '' : 's'}
                      </span>
                    </div>

                    {/* Bookings List */}
                    {isLoading ? (
                      <ReservationCardsSkeleton count={4} />
                    ) : currentBookingsList.length === 0 ? (
                      <div className="py-12 px-6 text-center rounded-2xl bg-[#16161B] border border-white/[0.08] space-y-2">
                        <Calendar className="w-7 h-7 mx-auto text-[#64748B]" />
                        <h4 className="text-sm font-bold text-[#F8FAFC]">
                          No {bookingFilter} bookings
                        </h4>
                        <p className="text-xs text-[#94A3B8] max-w-xs mx-auto">
                          {bookingFilter === 'upcoming'
                            ? 'You have no upcoming sessions right now. Book a PS5, Racing Sim, or VR slot anytime.'
                            : bookingFilter === 'past'
                            ? 'Your completed sessions will appear here.'
                            : 'Cancelled, rejected, or expired bookings will appear here.'}
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {currentBookingsList.map((b) => (
                          <div
                            key={b.id}
                            className="p-4 rounded-2xl bg-[#16161B] border border-white/[0.08] hover:border-white/[0.16] transition-colors flex flex-col justify-between gap-3.5"
                          >
                            <div className="space-y-3">
                              {/* Row 1: Code + Status */}
                              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/[0.06]">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="font-mono text-xs font-bold text-[#CBD5E1] truncate">
                                    {b.bookingCode}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(b.bookingCode, b.id)}
                                    title="Copy Booking ID"
                                    className="text-[#64748B] hover:text-[#F8FAFC] p-0.5 cursor-pointer"
                                  >
                                    {copiedId === b.id ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </div>
                                {renderStatus(b.status)}
                              </div>

                              {/* Alternative Offered Banner */}
                              {b.status === 'Alternative Suggested' && b.alternativeSlot && (
                                <div className="p-2.5 rounded-xl bg-amber-950/40 border border-amber-500/30 text-xs space-y-0.5">
                                  <span className="font-semibold text-amber-300 block">
                                    Alternative time offered by staff
                                  </span>
                                  <span className="font-mono text-[#CBD5E1]">
                                    {formatDateIN(b.alternativeSlot.date)} · {b.alternativeSlot.startTime} – {b.alternativeSlot.endTime}
                                  </span>
                                </div>
                              )}

                              {/* Cancellation Requested Banner */}
                              {b.status === 'Cancellation Requested' && (
                                <div className="p-2.5 rounded-xl bg-amber-950/40 border border-amber-500/30 text-xs space-y-0.5">
                                  <span className="font-semibold text-amber-300 block">
                                    Cancellation pending staff review
                                  </span>
                                  <span className="text-[#CBD5E1]">
                                    Your request is with the counter team for approval &amp; refund processing.
                                  </span>
                                </div>
                              )}

                              {/* Title & Clean Metadata */}
                              <div className="space-y-1">
                                <h4 className="text-sm font-bold text-[#F8FAFC]">
                                  {b.experienceName}
                                </h4>
                                <p className="text-xs text-[#94A3B8]">
                                  {getDisplayGameTitle(b.gameName)} · {b.durationLabel} · {b.playersCount} {b.playersCount === 1 ? 'Player' : 'Players'}
                                </p>
                                {isAnyGameBooking(b.gameName) && (
                                  <p className="text-[11px] text-[#94A3B8]/80">{ANY_GAME_FLEX_NOTE}</p>
                                )}
                              </div>

                              {/* Schedule & Total Strip */}
                              <div className="p-3 rounded-xl bg-[#101014] border border-white/[0.06] flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                  <span className="text-xs font-mono tabular-nums text-[#F8FAFC] font-semibold block">
                                    {formatDateIN(b.date)}
                                  </span>
                                  <span className="text-xs font-mono tabular-nums text-[#FACC15] block">
                                    {b.displayTimeRange}
                                  </span>
                                </div>

                                <div className="text-right shrink-0">
                                  <span className="text-sm font-extrabold font-mono tabular-nums text-[#F8FAFC] block">
                                    ₹{b.pricing?.grandTotal || 0}
                                  </span>
                                  {renderPaymentLabel(b.paymentStatus)}
                                </div>
                              </div>

                              {b.snacks && b.snacks.length > 0 && (
                                <p className="text-xs text-[#94A3B8] truncate">
                                  Snacks: {b.snacks.map((s) => `${s.quantity}× ${s.name}`).join(', ')}
                                </p>
                              )}
                            </div>

                            {/* Responsive Card Actions: 2-row on mobile, 1-row on sm+ */}
                            <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-3 border-t border-white/[0.06]">
                              <button
                                type="button"
                                onClick={() => setSelectedBooking(b)}
                                className="w-full sm:flex-1 py-2.5 sm:py-2 px-3 rounded-xl text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
                              >
                                <QrCode className="w-3.5 h-3.5 shrink-0" />
                                <span>View Pass</span>
                              </button>

                              {(isReschedulable(b) || isCancellable(b)) && (
                                <div
                                  className={`grid ${
                                    isReschedulable(b) && isCancellable(b)
                                      ? 'grid-cols-2'
                                      : 'grid-cols-1'
                                  } sm:flex items-center gap-2`}
                                >
                                  {isReschedulable(b) && (
                                    <button
                                      type="button"
                                      onClick={() => handleStartReschedule(b)}
                                      className="py-2.5 sm:py-2 px-3 rounded-xl text-xs font-semibold text-[#CBD5E1] hover:text-[#F8FAFC] bg-[#0D0D10] hover:bg-white/[0.05] border border-white/[0.08] transition-colors cursor-pointer flex items-center justify-center whitespace-nowrap"
                                    >
                                      Reschedule
                                    </button>
                                  )}

                                  {isCancellable(b) && (
                                    <button
                                      type="button"
                                      onClick={() => setCancellingBooking(b)}
                                      className="py-2.5 sm:py-2 px-3 rounded-xl text-xs font-semibold text-rose-300 hover:text-rose-200 bg-rose-950/35 hover:bg-rose-950/60 border border-rose-500/25 transition-colors cursor-pointer flex items-center justify-center whitespace-nowrap"
                                    >
                                      Cancel
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* ====================================================
                    TAB 2: REWARDS (Live Auto-Synced Nitro Credits)
                    ==================================================== */}
                {activeTab === 'rewards' && (
                  <div className="space-y-5">
                    {/* Credits Balance Summary */}
                    <div className="p-5 rounded-2xl bg-[#16161B] border border-[#FACC15]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <span className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8] block">
                          Nitro Credit Balance
                        </span>
                        <div className="flex items-baseline gap-2 mt-1">
                          <span className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-[#FACC15]">
                            {currentCredits}
                          </span>
                          <span className="text-sm font-medium text-[#CBD5E1]">pts</span>
                        </div>
                        <p className="text-xs text-[#94A3B8] mt-1.5">
                          Auto-updated when staff scans and approves your QR pass at check-in.
                        </p>
                      </div>

                      <div className="sm:text-right border-t sm:border-t-0 border-white/[0.08] pt-3 sm:pt-0">
                        <span className="text-xs text-[#94A3B8] block">Lifetime Earned</span>
                        <span className="text-base font-bold font-mono tabular-nums text-[#F8FAFC]">
                          {creditInfo?.lifetimeCredits ?? activeCustomer.lifetimeCredits ?? 0} pts
                        </span>
                      </div>
                    </div>

                    {/* Available Rewards Catalog */}
                    <div className="space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                        Redeem Rewards
                      </h3>

                      {isLoadingRewards && rewardsList.length === 0 ? (
                        <ReservationCardsSkeleton count={2} />
                      ) : rewardsList.length === 0 ? (
                        <div className="p-6 rounded-2xl bg-[#16161B] border border-white/[0.08] text-center text-xs text-[#94A3B8]">
                          No reward perks available right now.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {rewardsList.map((r) => {
                            const canAfford = currentCredits >= r.creditsCost;
                            const missing = Math.max(0, r.creditsCost - currentCredits);
                            return (
                              <div
                                key={r.id}
                                className="p-4 rounded-2xl bg-[#16161B] border border-white/[0.08] flex flex-col justify-between gap-3"
                              >
                                <div className="space-y-1.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <h4 className="text-sm font-bold text-[#F8FAFC]">{r.title}</h4>
                                    <span className="text-xs font-mono tabular-nums font-bold text-[#FACC15] shrink-0">
                                      {r.creditsCost} pts
                                    </span>
                                  </div>
                                  <p className="text-xs text-[#94A3B8] leading-relaxed">
                                    {r.description}
                                  </p>
                                </div>

                                <button
                                  type="button"
                                  disabled={!canAfford || isRedeemingReward}
                                  onClick={() => setSelectedMilestoneReward(r)}
                                  className={`w-full py-2 px-3 rounded-xl text-xs font-bold transition-colors ${
                                    canAfford
                                      ? 'bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] cursor-pointer'
                                      : 'bg-[#101014] text-[#64748B] border border-white/[0.06] cursor-not-allowed'
                                  }`}
                                >
                                  {canAfford ? 'Redeem Reward' : `Need ${missing} more pts`}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Claimed Reward Codes */}
                    {redemptionsList.length > 0 && (
                      <div className="space-y-3 pt-2 border-t border-white/[0.08]">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                          Claimed Reward Codes
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {redemptionsList.map((rdm) => (
                            <div
                              key={rdm.id}
                              className="p-3.5 rounded-2xl bg-[#16161B] border border-white/[0.08] space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-bold text-[#F8FAFC] truncate">
                                  {rdm.rewardTitle}
                                </span>
                                <span className="text-xs font-semibold text-emerald-400 capitalize shrink-0">
                                  {rdm.status}
                                </span>
                              </div>
                              <div className="px-3 py-2 rounded-xl bg-[#101014] border border-white/[0.06] flex items-center justify-between">
                                <span className="text-xs text-[#94A3B8]">Code</span>
                                <span className="font-mono font-bold text-[#FACC15] text-sm tracking-wider">
                                  {rdm.rewardCode}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Recent Credit Activity */}
                    {creditInfo?.transactions && creditInfo.transactions.length > 0 && (
                      <div className="space-y-2.5 pt-2 border-t border-white/[0.08]">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                          Recent Credit Activity
                        </h3>
                        <div className="rounded-2xl bg-[#16161B] border border-white/[0.08] divide-y divide-white/[0.06]">
                          {creditInfo.transactions.slice(0, 8).map((tx: any) => (
                            <div
                              key={tx.id}
                              className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-[#F8FAFC] truncate">
                                  {tx.description || tx.type}
                                </p>
                                <p className="text-[#64748B] font-mono tabular-nums mt-0.5">
                                  {formatDateIN(tx.timestamp)}
                                </p>
                              </div>
                              <span
                                className={`font-mono tabular-nums font-bold shrink-0 ${
                                  tx.amount >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {tx.amount >= 0 ? `+${tx.amount}` : tx.amount} pts
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* ====================================================
                    TAB 3: PERKS (Refer & Earn | Membership | Leaderboard)
                    ==================================================== */}
                {activeTab === 'perks' && (
                  <div className="space-y-4">
                    {/* Clean 3-way Sub-switcher */}
                    <div className="grid grid-cols-3 sm:inline-flex w-full sm:w-auto items-center gap-1 p-1 rounded-xl bg-[#16161B] border border-white/[0.08]">
                      {(
                        [
                          { id: 'referrals', label: 'Refer & Earn' },
                          { id: 'membership', label: 'Membership' },
                          { id: 'leaderboard', label: 'Leaderboard' }
                        ] as const
                      ).map((sub) => (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => {
                            setPerksSubTab(sub.id);
                            if (sub.id === 'referrals') loadReferralsForPhone(customerPhone);
                            if (sub.id === 'membership') loadMembershipsForPhone(customerPhone);
                            if (sub.id === 'leaderboard') loadLeaderboardData(leaderboardPeriod);
                          }}
                          className={`px-2 sm:px-3.5 py-2 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer text-center whitespace-nowrap ${
                            perksSubTab === sub.id
                              ? 'bg-white/[0.10] text-[#F8FAFC]'
                              : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                          }`}
                        >
                          {sub.label}
                        </button>
                      ))}
                    </div>

                    {/* SUB-TAB 3A: REFER & EARN */}
                    {perksSubTab === 'referrals' && (
                      <div className="space-y-4">
                        <div className="p-4 sm:p-5 rounded-2xl bg-[#16161B] border border-white/[0.08] space-y-4">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                              <span className="text-xs text-[#94A3B8] block">Your Referral Code</span>
                              <span className="text-xl font-extrabold font-mono tracking-wider text-[#FACC15] block mt-0.5">
                                {referralInfo?.referralCode || 'NITRO'}
                              </span>
                            </div>

                            <div className="grid grid-cols-3 sm:flex items-center gap-2 w-full sm:w-auto">
                              <button
                                type="button"
                                onClick={() => {
                                  if (referralInfo?.referralCode) {
                                    navigator.clipboard.writeText(referralInfo.referralCode);
                                    setCopiedReferralCode(true);
                                    setTimeout(() => setCopiedReferralCode(false), 2000);
                                  }
                                }}
                                className="px-2.5 sm:px-3.5 py-2.5 sm:py-2 rounded-xl text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                              >
                                {copiedReferralCode ? <Check className="w-3.5 h-3.5 shrink-0" /> : <Copy className="w-3.5 h-3.5 shrink-0" />}
                                <span>{copiedReferralCode ? 'Copied' : 'Copy'}</span>
                              </button>

                              <a
                                href={whatsappReferralUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2.5 sm:px-3.5 py-2.5 sm:py-2 rounded-xl text-xs font-semibold text-emerald-300 bg-emerald-950/50 hover:bg-emerald-950/80 border border-emerald-500/30 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                              >
                                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                                <span>WhatsApp</span>
                              </a>

                              <button
                                type="button"
                                onClick={handleShareNativeReferral}
                                className="px-2.5 sm:px-3.5 py-2.5 sm:py-2 rounded-xl text-xs font-semibold text-[#CBD5E1] hover:text-[#F8FAFC] bg-[#0D0D10] hover:bg-white/[0.05] border border-white/[0.08] flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                              >
                                <Share2 className="w-3.5 h-3.5 shrink-0" />
                                <span>Share</span>
                              </button>
                            </div>
                          </div>

                          <p className="text-xs text-[#94A3B8] pt-3 border-t border-white/[0.06]">
                            Invite friends! When they complete their first session, you earn{' '}
                            <strong className="text-[#FACC15] font-mono">
                              +{referralInfo?.settings?.referrerCredits || 150} pts
                            </strong>{' '}
                            and they receive{' '}
                            <strong className="text-[#F8FAFC] font-mono">
                              +{referralInfo?.settings?.referredCredits || 100} pts
                            </strong>
                            .
                          </p>
                        </div>

                        {/* Apply Friend's Code (hidden once applied or approved) */}
                        <div className="p-4 rounded-2xl bg-[#16161B] border border-white/[0.08] space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                              {referralInfo?.appliedReferral ? "Friend's Code Applied" : "Apply a Friend's Code"}
                            </span>
                            {referralInfo?.appliedReferral && (() => {
                              const st = String(referralInfo.appliedReferral.status || 'Pending');
                              const isApproved = st === 'Successful' || st === 'Rewarded';
                              return (
                                <span
                                  className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                                    isApproved
                                      ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                                      : 'bg-amber-950/60 border-amber-500/40 text-amber-300'
                                  }`}
                                >
                                  {isApproved ? 'Approved & Rewarded' : 'Pending first session'}
                                </span>
                              );
                            })()}
                          </div>

                          {referralInfo?.appliedReferral ? (() => {
                            const applied = referralInfo.appliedReferral;
                            const st = String(applied.status || 'Pending');
                            const isApproved = st === 'Successful' || st === 'Rewarded';
                            return (
                              <div className="space-y-2">
                                <div className="p-3 rounded-xl bg-[#0D0D10] border border-white/[0.08] flex items-center justify-between gap-3">
                                  <div className="min-w-0">
                                    <span className="text-[11px] text-[#94A3B8] block">Referral code used</span>
                                    <span className="text-sm font-bold font-mono tracking-wider text-[#F8FAFC]">
                                      {applied.code}
                                    </span>
                                  </div>
                                  <CheckCircle2
                                    className={`w-5 h-5 shrink-0 ${
                                      isApproved ? 'text-emerald-400' : 'text-amber-400'
                                    }`}
                                  />
                                </div>
                                <p className="text-xs text-[#94A3B8] leading-relaxed">
                                  {isApproved
                                    ? `Approved — +${applied.creditsEarned || 0} bonus Nitro Credits earned${applied.rewardedAt ? ` on ${formatDateIN(applied.rewardedAt.split('T')[0])}` : ''}.`
                                    : `Applied${applied.appliedAt ? ` on ${formatDateIN(applied.appliedAt.split('T')[0])}` : ''}. You will receive +${applied.creditsEarned || 0} bonus Nitro Credits after completing your first paid session.`}
                                </p>
                              </div>
                            );
                          })() : (
                            <>
                              {referralFeedbackMsg && (
                                <div className="p-2.5 rounded-xl bg-emerald-950/50 border border-emerald-500/30 text-emerald-200 text-xs font-medium">
                                  {referralFeedbackMsg}
                                </div>
                              )}
                              <form onSubmit={handleApplyReferralCode} className="flex gap-2">
                                <input
                                  type="text"
                                  placeholder="Enter code (e.g. NITRO4821)"
                                  value={applyReferralCodeInput}
                                  onChange={(e) => setApplyReferralCodeInput(e.target.value.toUpperCase())}
                                  className="flex-1 bg-[#0D0D10] border border-white/[0.10] rounded-xl px-3.5 py-2 text-sm text-[#F8FAFC] font-mono focus:border-[#FACC15] focus:outline-none placeholder:text-[#64748B]"
                                />
                                <button
                                  type="submit"
                                  disabled={isApplyingReferral || !applyReferralCodeInput.trim()}
                                  className="px-4 py-2 rounded-xl text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                                >
                                  {isApplyingReferral ? 'Applying...' : 'Apply'}
                                </button>
                              </form>
                            </>
                          )}
                        </div>

                        {/* Referral Stats */}
                        <div className="grid grid-cols-3 gap-3">
                          <div className="p-3.5 rounded-2xl bg-[#16161B] border border-white/[0.08]">
                            <span className="text-xs text-[#94A3B8] block">Invited</span>
                            <span className="text-lg font-extrabold font-mono tabular-nums text-[#F8FAFC]">
                              {referralInfo?.totalReferrals || 0}
                            </span>
                          </div>
                          <div className="p-3.5 rounded-2xl bg-[#16161B] border border-white/[0.08]">
                            <span className="text-xs text-[#94A3B8] block">Successful</span>
                            <span className="text-lg font-extrabold font-mono tabular-nums text-emerald-400">
                              {referralInfo?.successfulReferrals || 0}
                            </span>
                          </div>
                          <div className="p-3.5 rounded-2xl bg-[#16161B] border border-white/[0.08]">
                            <span className="text-xs text-[#94A3B8] block">Earned</span>
                            <span className="text-lg font-extrabold font-mono tabular-nums text-[#FACC15]">
                              +{referralInfo?.rewardsEarnedCredits || 0}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* SUB-TAB 3B: MEMBERSHIP */}
                    {perksSubTab === 'membership' && (() => {
                      const availablePlans = membershipInfo?.availablePlans || [];
                      const activePass = membershipInfo?.activeMembership || null;
                      const pendingPass = membershipInfo?.pendingMembership || null;
                      const passHistory = (membershipInfo?.history || []).filter(
                        (item: any) => item.id !== activePass?.id && item.id !== pendingPass?.id
                      );

                      const getTierStyle = (index: number, total: number) => {
                        if (total >= 3 && index === 1) {
                          return {
                            card: 'bg-[#121922] border-[#38BDF8]/40',
                            topBar: 'bg-[#38BDF8]',
                            label: 'Most popular',
                            labelClass: 'text-[#7DD3FC]',
                            titleClass: 'text-[#F8FAFC]',
                            priceClass: 'text-[#F8FAFC]',
                            checkClass: 'text-[#38BDF8]',
                            statBox: 'bg-[#0D131A] border-[#38BDF8]/20',
                            statVal: 'text-[#7DD3FC]',
                            button:
                              'bg-[#38BDF8] hover:bg-[#0EA5E9] text-[#082F49] border border-transparent',
                          };
                        }
                        if (total >= 2 && index === total - 1) {
                          return {
                            card: 'bg-[#1A1710] border-[#FACC15]/45',
                            topBar: 'bg-[#FACC15]',
                            label: 'Best value',
                            labelClass: 'text-[#FACC15]',
                            titleClass: 'text-[#FEF08A]',
                            priceClass: 'text-[#FACC15]',
                            checkClass: 'text-[#FACC15]',
                            statBox: 'bg-[#13100A] border-[#FACC15]/20',
                            statVal: 'text-[#FACC15]',
                            button:
                              'bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] border border-transparent',
                          };
                        }
                        return {
                          card: 'bg-[#16161B] border-white/[0.10]',
                          topBar: 'bg-white/20',
                          label: 'Starter pass',
                          labelClass: 'text-[#94A3B8]',
                          titleClass: 'text-[#F8FAFC]',
                          priceClass: 'text-[#F8FAFC]',
                          checkClass: 'text-[#CBD5E1]',
                          statBox: 'bg-[#101014] border-white/[0.07]',
                          statVal: 'text-[#F8FAFC]',
                          button:
                            'bg-white/[0.08] hover:bg-white/[0.14] text-[#F8FAFC] border border-white/[0.12]',
                        };
                      };

                      return (
                        <div className="space-y-4">
                          {/* Active Pass Summary */}
                          {activePass ? (
                            <div className="p-4 sm:p-5 rounded-2xl bg-[#111914] border border-emerald-500/35 space-y-3">
                              <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-white/[0.07]">
                                <div>
                                  <span className="text-xs text-emerald-300 block">Active pass</span>
                                  <h3 className="text-base font-bold text-[#F8FAFC] mt-0.5">
                                    {activePass.planName}
                                  </h3>
                                </div>
                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                                  <Check className="w-3.5 h-3.5" />
                                  Approved &amp; active
                                </span>
                              </div>
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                                <div>
                                  <span className="text-[#94A3B8] block">Gaming discount</span>
                                  <span className="font-mono tabular-nums font-bold text-[#FACC15] text-sm">
                                    -{activePass.gamingDiscountPercent}%
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[#94A3B8] block">Snack discount</span>
                                  <span className="font-mono tabular-nums font-bold text-[#F8FAFC] text-sm">
                                    -{activePass.snackDiscountPercent}%
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[#94A3B8] block">Start date</span>
                                  <span className="font-mono tabular-nums text-[#CBD5E1]">
                                    {activePass.startDate ? formatDateIN(activePass.startDate) : '—'}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[#94A3B8] block">Valid till</span>
                                  <span className="font-mono tabular-nums font-semibold text-[#F8FAFC]">
                                    {activePass.expiryDate ? formatDateIN(activePass.expiryDate) : '—'}
                                  </span>
                                </div>
                              </div>
                            </div>
                          ) : !pendingPass ? (
                            <div className="p-4 sm:p-5 rounded-2xl bg-[#16161B] border border-white/[0.08] flex flex-col sm:flex-row sm:items-center gap-3">
                              <div className="w-10 h-10 rounded-xl bg-[#FACC15]/10 border border-[#FACC15]/25 flex items-center justify-center shrink-0">
                                <Crown className="w-5 h-5 text-[#FACC15]" />
                              </div>
                              <div className="space-y-0.5">
                                <h4 className="text-sm font-bold text-[#F8FAFC]">No active membership</h4>
                                <p className="text-xs text-[#94A3B8] leading-relaxed">
                                  Apply for a pass request below. Member discounts start applying to bookings once admin approves your request.
                                </p>
                              </div>
                            </div>
                          ) : null}

                          {/* Pending Request Banner */}
                          {pendingPass && (
                            <div className="p-4 sm:p-5 rounded-2xl bg-[#1A160E] border border-amber-400/35 space-y-2.5">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                  <span className="text-xs text-amber-300 block">Pending admin approval</span>
                                  <h4 className="text-sm sm:text-base font-bold text-[#F8FAFC] mt-0.5">
                                    {pendingPass.planName}
                                  </h4>
                                </div>
                                <span className="text-xs font-mono tabular-nums font-semibold text-amber-300">
                                  ₹{(pendingPass.requestedPrice ?? pendingPass.pricePaid ?? 0).toLocaleString('en-IN')}
                                </span>
                              </div>
                              <p className="text-xs text-[#CBD5E1] leading-relaxed">
                                Your pass request is waiting for review by our team. Discounts will not apply on bookings until approved.
                              </p>
                              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-white/[0.07] text-xs">
                                <div>
                                  <span className="text-[#94A3B8] block">Requested on</span>
                                  <span className="font-mono tabular-nums text-[#F8FAFC]">
                                    {pendingPass.requestedAt || pendingPass.createdAt
                                      ? formatDateIN((pendingPass.requestedAt || pendingPass.createdAt).slice(0, 10))
                                      : 'Today'}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[#94A3B8] block">Gaming offer</span>
                                  <span className="font-mono tabular-nums text-[#CBD5E1]">
                                    -{pendingPass.gamingDiscountPercent}% after approval
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[#94A3B8] block">Snack offer</span>
                                  <span className="font-mono tabular-nums text-[#CBD5E1]">
                                    -{pendingPass.snackDiscountPercent}% after approval
                                  </span>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Tier Grid */}
                          {availablePlans.length === 0 ? (
                            <div className="p-6 rounded-2xl bg-[#16161B] border border-white/[0.08] text-center space-y-1.5">
                              <h4 className="text-sm font-semibold text-[#F8FAFC]">
                                No passes available right now
                              </h4>
                              <p className="text-xs text-[#94A3B8] max-w-sm mx-auto">
                                Check back later for open membership plans at The Nitro Station.
                              </p>
                            </div>
                          ) : (
                            <div
                              className={`grid grid-cols-1 gap-4 ${
                                availablePlans.length === 2
                                  ? 'sm:grid-cols-2'
                                  : availablePlans.length >= 3
                                  ? 'sm:grid-cols-2 lg:grid-cols-3'
                                  : 'sm:grid-cols-1 max-w-md'
                              }`}
                            >
                              {availablePlans.map((plan: any, idx: number) => {
                                const tier = getTierStyle(idx, availablePlans.length);
                                const isThisPending = pendingPass?.planId === plan.id;
                                const isAnotherPending = Boolean(pendingPass && pendingPass.planId !== plan.id);
                                const isCurrentActive = activePass?.planId === plan.id;
                                const isBusy = purchasingPlanId === plan.id;
                                const isDisabled = isBusy || isThisPending || isAnotherPending;

                                return (
                                  <div
                                    key={plan.id}
                                    className={`relative overflow-hidden rounded-2xl border flex flex-col justify-between transition-colors ${tier.card}`}
                                  >
                                    <div className={`h-1 w-full ${tier.topBar}`} />
                                    <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-5">
                                      <div className="space-y-3.5">
                                        <div className="flex items-start justify-between gap-2">
                                          <div className="min-w-0">
                                            <span className={`text-xs font-medium block ${tier.labelClass}`}>
                                              {isCurrentActive ? 'Current plan' : tier.label}
                                            </span>
                                            <h3 className={`text-base font-bold leading-snug mt-0.5 ${tier.titleClass}`}>
                                              {plan.name}
                                            </h3>
                                          </div>
                                          <span className="text-xs font-mono tabular-nums text-[#94A3B8] shrink-0">
                                            {plan.durationDays}d
                                          </span>
                                        </div>

                                        <div className="flex items-baseline gap-1.5">
                                          <span className={`text-2xl font-bold font-mono tabular-nums ${tier.priceClass}`}>
                                            ₹{Number(plan.price || 0).toLocaleString('en-IN')}
                                          </span>
                                          <span className="text-xs text-[#94A3B8]">
                                            for {plan.durationDays} days
                                          </span>
                                        </div>

                                        {plan.tagline && (
                                          <p className="text-xs text-[#CBD5E1] leading-relaxed">
                                            {plan.tagline}
                                          </p>
                                        )}

                                        <div className="grid grid-cols-3 gap-2">
                                          <div className={`p-2 rounded-lg border text-center ${tier.statBox}`}>
                                            <span className="text-[11px] text-[#94A3B8] block">Gaming</span>
                                            <span className={`text-xs font-mono tabular-nums font-bold ${tier.statVal}`}>
                                              -{plan.gamingDiscountPercent}%
                                            </span>
                                          </div>
                                          <div className={`p-2 rounded-lg border text-center ${tier.statBox}`}>
                                            <span className="text-[11px] text-[#94A3B8] block">Snacks</span>
                                            <span className={`text-xs font-mono tabular-nums font-bold ${tier.statVal}`}>
                                              -{plan.snackDiscountPercent}%
                                            </span>
                                          </div>
                                          <div className={`p-2 rounded-lg border text-center ${tier.statBox}`}>
                                            <span className="text-[11px] text-[#94A3B8] block">Credits</span>
                                            <span className={`text-xs font-mono tabular-nums font-bold ${tier.statVal}`}>
                                              {plan.bonusCreditsMultiplier || 1}×
                                            </span>
                                          </div>
                                        </div>

                                        <ul className="space-y-2 text-xs text-[#CBD5E1] pt-3 border-t border-white/[0.07]">
                                          {(plan.benefits || []).map((b: string, bIdx: number) => (
                                            <li key={bIdx} className="flex items-start gap-2">
                                              <Check className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${tier.checkClass}`} />
                                              <span className="leading-snug">{b}</span>
                                            </li>
                                          ))}
                                        </ul>
                                      </div>

                                      <div className="space-y-2">
                                        <button
                                          type="button"
                                          disabled={isDisabled}
                                          onClick={() => handlePurchaseMembership(plan.id)}
                                          className={`w-full py-2.5 px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${tier.button}`}
                                        >
                                          {isBusy
                                            ? 'Submitting request...'
                                            : isThisPending
                                            ? 'Awaiting admin approval'
                                            : isAnotherPending
                                            ? 'Pending request active'
                                            : isCurrentActive
                                            ? `Request renewal`
                                            : `Request ${plan.name}`}
                                        </button>
                                        <p className="text-[11px] text-[#94A3B8] text-center">
                                          Approval required before offers apply
                                        </p>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* Visible Pass History */}
                          {passHistory.length > 0 && (
                            <div className="pt-2 space-y-2">
                              <h4 className="text-xs font-semibold text-[#94A3B8]">
                                Past pass activity
                              </h4>
                              <div className="divide-y divide-white/[0.06] rounded-xl bg-[#16161B] border border-white/[0.08] overflow-hidden">
                                {passHistory.slice(0, 6).map((entry: any) => (
                                  <div
                                    key={entry.id}
                                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                                  >
                                    <div className="min-w-0">
                                      <span className="font-medium text-[#F8FAFC] block truncate">
                                        {entry.planName}
                                      </span>
                                      <span className="text-[11px] font-mono tabular-nums text-[#94A3B8]">
                                        {entry.startDate
                                          ? `${formatDateIN(entry.startDate)} – ${formatDateIN(entry.expiryDate)}`
                                          : entry.requestedAt
                                          ? `Requested ${formatDateIN(entry.requestedAt.slice(0, 10))}`
                                          : 'Request logged'}
                                      </span>
                                    </div>
                                    <span
                                      className={`text-xs font-medium ${
                                        entry.status === 'Active'
                                          ? 'text-emerald-400'
                                          : entry.status === 'Pending'
                                          ? 'text-amber-300'
                                          : entry.status === 'Rejected'
                                          ? 'text-rose-400'
                                          : 'text-[#94A3B8]'
                                      }`}
                                    >
                                      {entry.status}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* SUB-TAB 3C: LEADERBOARD */}
                    {perksSubTab === 'leaderboard' && (
                      <div className="space-y-3.5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <span className="text-xs text-[#94A3B8]">
                            Top players ranked by Nitro Credits
                          </span>
                          <div className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto items-center gap-1 p-1 rounded-xl bg-[#16161B] border border-white/[0.08]">
                            {(['monthly', 'lifetime'] as const).map((period) => (
                              <button
                                key={period}
                                type="button"
                                onClick={() => {
                                  setLeaderboardPeriod(period);
                                  loadLeaderboardData(period);
                                }}
                                className={`px-3 py-2 sm:py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors text-center ${
                                  leaderboardPeriod === period
                                    ? 'bg-[#FACC15] text-[#0F172A] font-bold'
                                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                                }`}
                              >
                                {period === 'monthly' ? 'This Month' : 'Lifetime'}
                              </button>
                            ))}
                          </div>
                        </div>

                        {leaderboardList.length === 0 ? (
                          <div className="py-10 text-center rounded-2xl bg-[#16161B] border border-white/[0.08] space-y-1.5">
                            <Award className="w-7 h-7 mx-auto text-[#64748B]" />
                            <p className="text-sm font-bold text-[#F8FAFC]">No rankings yet</p>
                            <p className="text-xs text-[#94A3B8]">
                              Complete a QR-verified gaming session to enter the leaderboard.
                            </p>
                          </div>
                        ) : (
                          <div className="rounded-2xl bg-[#16161B] border border-white/[0.08] divide-y divide-white/[0.06]">
                            {leaderboardList.map((entry) => (
                              <div
                                key={`${entry.rank}_${entry.customerPhoneFormatted}`}
                                className="px-4 py-3 flex items-center justify-between gap-3"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <span
                                    className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-mono font-bold shrink-0 ${
                                      entry.rank === 1
                                        ? 'bg-[#FACC15] text-[#0F172A]'
                                        : 'bg-[#0D0D10] text-[#CBD5E1] border border-white/[0.08]'
                                    }`}
                                  >
                                    #{entry.rank}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="text-sm font-bold text-[#F8FAFC] truncate">
                                      {entry.customerName}
                                    </p>
                                    <p className="text-xs text-[#64748B] font-mono">
                                      {entry.customerPhoneFormatted}
                                    </p>
                                  </div>
                                </div>
                                <span className="font-mono tabular-nums text-sm font-bold text-[#FACC15] shrink-0">
                                  {entry.credits} pts
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* ====================================================
                    TAB 4: ALERTS (Clean Notifications Feed)
                    ==================================================== */}
                {activeTab === 'alerts' && (
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="grid grid-cols-4 sm:inline-flex w-full sm:w-auto items-center gap-1 p-1 rounded-xl bg-[#16161B] border border-white/[0.08]">
                        {(['all', 'unread', 'bookings', 'rewards'] as const).map((flt) => (
                          <button
                            key={flt}
                            type="button"
                            onClick={() => {
                              setNotifFilter(flt);
                              loadNotificationsForPhone(customerPhone, flt);
                            }}
                            className={`px-2 sm:px-3 py-2 sm:py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer text-center ${
                              notifFilter === flt
                                ? 'bg-white/[0.10] text-[#F8FAFC]'
                                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                            }`}
                          >
                            {flt}
                          </button>
                        ))}
                      </div>

                      {unreadNotifCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllNotifsRead}
                          className="self-end sm:self-auto text-xs font-semibold text-[#FACC15] hover:text-[#FDE047] cursor-pointer px-1 py-0.5"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>

                    {isLoadingNotifs ? (
                      <NotificationListSkeleton count={4} />
                    ) : notifications.length === 0 ? (
                      <div className="py-12 px-6 text-center rounded-2xl bg-[#16161B] border border-white/[0.08] space-y-2">
                        <BellOff className="w-7 h-7 mx-auto text-[#64748B]" />
                        <h4 className="text-sm font-bold text-[#F8FAFC]">No alerts right now</h4>
                        <p className="text-xs text-[#94A3B8] max-w-xs mx-auto">
                          Booking confirmations, QR check-in updates, and Nitro Credit alerts appear here.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {notifications.map((n) => (
                          <div
                            key={n.id}
                            className={`p-4 rounded-2xl border transition-colors space-y-2.5 ${
                              !n.read
                                ? 'bg-[#16161B] border-[#FACC15]/30'
                                : 'bg-[#16161B]/60 border-white/[0.06]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-start gap-3 min-w-0">
                                <div
                                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                                    !n.read
                                      ? 'bg-[#FACC15]/15 text-[#FACC15]'
                                      : 'bg-[#0D0D10] text-[#64748B]'
                                  }`}
                                >
                                  {n.type.includes('reward') ? (
                                    <Gift className="w-4 h-4" />
                                  ) : n.type.includes('credit') ? (
                                    <Zap className="w-4 h-4" />
                                  ) : (
                                    <Bell className="w-4 h-4" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <h4 className="text-sm font-bold text-[#F8FAFC]">{n.title}</h4>
                                  <p className="text-xs text-[#94A3B8] mt-0.5 whitespace-pre-line leading-relaxed">
                                    {n.message}
                                  </p>
                                </div>
                              </div>

                              <span className="text-[11px] text-[#64748B] font-mono tabular-nums shrink-0">
                                {formatDateIN(n.createdAt)}
                              </span>
                            </div>

                            {((n.relatedRecordType === 'booking' && n.relatedRecordId) || !n.read) && (
                              <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.06]">
                                {n.relatedRecordType === 'booking' && n.relatedRecordId && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const found = bookings.find(
                                        (bk) => bk.id === n.relatedRecordId || bk.bookingCode === n.relatedRecordId
                                      );
                                      if (found) setSelectedBooking(found);
                                    }}
                                    className="px-2.5 py-1 rounded-lg text-xs font-semibold text-[#FACC15] hover:bg-white/[0.05] cursor-pointer"
                                  >
                                    View Booking
                                  </button>
                                )}
                                {!n.read && (
                                  <button
                                    type="button"
                                    onClick={() => handleMarkNotifRead(n.id)}
                                    className="px-2.5 py-1 rounded-lg text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] bg-[#0D0D10] border border-white/[0.08] cursor-pointer"
                                  >
                                    Mark Read
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ========================================================
            SUB-MODAL: BOOKING DETAILS + UNIQUE QR PASS
            ======================================================== */}
        {selectedBooking && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-4 bg-black/85 overscroll-none"
            onClick={() => setSelectedBooking(null)}
          >
            <div
              className="relative w-full max-w-xl bg-[#0D0D10] text-[#F8FAFC] rounded-2xl sm:rounded-3xl shadow-2xl border border-white/[0.10] p-4 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto overscroll-contain text-left"
              data-lenis-prevent
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#F8FAFC]">Booking Pass</h3>
                  <p className="text-xs text-[#FACC15] font-mono font-bold">
                    {selectedBooking.bookingCode}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {renderStatus(selectedBooking.status)}
                  <button
                    type="button"
                    onClick={() => setSelectedBooking(null)}
                    className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#16161B] cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Alternative Offered */}
              {selectedBooking.status === 'Alternative Suggested' && selectedBooking.alternativeSlot && (
                <div className="p-3.5 rounded-xl bg-[#16161B] border border-amber-500/35 space-y-2.5">
                  <span className="text-xs font-bold text-amber-300 block">
                    Alternative Time Offered by Staff
                  </span>
                  <p className="text-sm font-mono text-[#F8FAFC]">
                    {formatDateIN(selectedBooking.alternativeSlot.date)} · {selectedBooking.alternativeSlot.startTime} – {selectedBooking.alternativeSlot.endTime}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const updated = await api.acceptAlternativeSlot(selectedBooking.id);
                          setSelectedBooking(updated);
                          if (customerPhone) loadBookingsForPhone(customerPhone);
                          setActionSuccess('Alternative slot accepted.');
                        } catch (err: any) {
                          setError(err.message || 'Failed to accept alternative');
                        }
                      }}
                      className="flex-1 py-2 px-3 rounded-xl text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] cursor-pointer"
                    >
                      Accept Time
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const updated = await api.declineAlternativeSlot(selectedBooking.id);
                          setSelectedBooking(updated);
                          if (customerPhone) loadBookingsForPhone(customerPhone);
                          setActionSuccess('Alternative slot declined.');
                        } catch (err: any) {
                          setError(err.message || 'Failed to decline alternative');
                        }
                      }}
                      className="py-2 px-3 rounded-xl text-xs font-semibold text-rose-300 bg-rose-950/40 hover:bg-rose-950/70 border border-rose-500/25 cursor-pointer"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              )}

              {/* Unique Check-In QR Pass */}
              <BookingQrBadge booking={selectedBooking} variant="dark" size={136} compact />

              {/* Session Details Grid */}
              <div className="grid grid-cols-2 gap-3 text-sm bg-[#16161B] p-4 rounded-xl border border-white/[0.08]">
                <div>
                  <span className="text-xs text-[#94A3B8] block">Experience</span>
                  <span className="font-bold text-[#F8FAFC]">{selectedBooking.experienceName}</span>
                </div>
                <div>
                  <span className="text-xs text-[#94A3B8] block">Game</span>
                  <span className="font-semibold text-[#F8FAFC] block">{getDisplayGameTitle(selectedBooking.gameName)}</span>
                  {isAnyGameBooking(selectedBooking.gameName) && (
                    <span className="text-[11px] text-[#94A3B8] block mt-0.5">{ANY_GAME_FLEX_NOTE}</span>
                  )}
                </div>
                <div>
                  <span className="text-xs text-[#94A3B8] block">Date</span>
                  <span className="font-mono font-semibold text-[#F8FAFC]">{formatDateIN(selectedBooking.date)}</span>
                </div>
                <div>
                  <span className="text-xs text-[#94A3B8] block">Time</span>
                  <span className="font-mono font-bold text-[#FACC15]">{selectedBooking.displayTimeRange}</span>
                </div>
                <div>
                  <span className="text-xs text-[#94A3B8] block">Duration · Players</span>
                  <span className="font-semibold text-[#F8FAFC]">
                    {selectedBooking.durationLabel} · {selectedBooking.playersCount}P
                  </span>
                </div>
                <div>
                  <span className="text-xs text-[#94A3B8] block">Station</span>
                  <span className="font-semibold text-[#F8FAFC]">{selectedBooking.stationName || 'Assigned at Desk'}</span>
                </div>
              </div>

              {/* Financial Summary */}
              <div className="bg-[#16161B] p-4 rounded-xl border border-white/[0.08] space-y-1.5 text-sm">
                <div className="flex justify-between text-[#94A3B8]">
                  <span>Gaming Fee</span>
                  <span className="font-mono tabular-nums text-[#F8FAFC]">₹{selectedBooking.pricing?.gamingTotal || 0}</span>
                </div>
                {selectedBooking.pricing?.snacksTotal ? (
                  <div className="flex justify-between text-[#94A3B8]">
                    <span>Snacks &amp; Drinks</span>
                    <span className="font-mono tabular-nums text-[#F8FAFC]">₹{selectedBooking.pricing.snacksTotal}</span>
                  </div>
                ) : null}
                {selectedBooking.snacks && selectedBooking.snacks.length > 0 && (
                  <div className="pl-3 py-1 space-y-0.5 text-xs text-[#94A3B8] border-l border-white/[0.10]">
                    {selectedBooking.snacks.map((s) => (
                      <div key={s.id} className="flex justify-between">
                        <span>{s.quantity}× {s.name}</span>
                        <span className="font-mono">₹{s.price * s.quantity}</span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="pt-2 border-t border-white/[0.08] flex justify-between items-center font-bold">
                  <span className="text-[#F8FAFC]">Grand Total</span>
                  <div className="flex items-center gap-2">
                    {renderPaymentLabel(selectedBooking.paymentStatus)}
                    <span className="text-base text-[#FACC15] font-mono tabular-nums">
                      ₹{selectedBooking.pricing?.grandTotal || 0}
                    </span>
                  </div>
                </div>
              </div>

              {/* Store Address */}
              <div className="bg-[#16161B] px-4 py-3 rounded-xl border border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A3B8]">
                <span className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />
                  <span>Channamma Arcade, Vidyanagar, Hubli</span>
                </span>
                <a
                  href="https://maps.app.goo.gl/oNoAPxpcmVDkoER57"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#FACC15] hover:text-[#FDE047]"
                >
                  <span>Directions</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              {/* Export Actions */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => downloadBookingPdf(selectedBooking, settings || null)}
                  className="py-2 px-3 rounded-xl text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadBookingImage(selectedBooking)}
                  className="py-2 px-3 rounded-xl text-xs font-semibold text-[#F8FAFC] bg-[#16161B] hover:bg-white/[0.06] border border-white/[0.08] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5 text-[#FACC15]" />
                  <span>Image</span>
                </button>
                <button
                  type="button"
                  onClick={() => printBooking(selectedBooking)}
                  className="py-2 px-3 rounded-xl text-xs font-semibold text-[#F8FAFC] bg-[#16161B] hover:bg-white/[0.06] border border-white/[0.08] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-[#94A3B8]" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadBookingIcs(selectedBooking)}
                  className="py-2 px-3 rounded-xl text-xs font-semibold text-[#F8FAFC] bg-[#16161B] hover:bg-white/[0.06] border border-white/[0.08] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CalendarPlus className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Calendar</span>
                </button>
              </div>

              {/* Reschedule / Cancel */}
              {(isReschedulable(selectedBooking) || isCancellable(selectedBooking)) && (
                <div className="flex gap-2 pt-2 border-t border-white/[0.08]">
                  {isReschedulable(selectedBooking) && (
                    <button
                      type="button"
                      onClick={() => {
                        const b = selectedBooking;
                        setSelectedBooking(null);
                        handleStartReschedule(b);
                      }}
                      className="flex-1 py-2 rounded-xl text-xs font-semibold text-[#F8FAFC] bg-[#16161B] hover:bg-white/[0.06] border border-white/[0.10] cursor-pointer"
                    >
                      Reschedule
                    </button>
                  )}
                  {isCancellable(selectedBooking) && (
                    <button
                      type="button"
                      onClick={() => {
                        const b = selectedBooking;
                        setSelectedBooking(null);
                        setCancellingBooking(b);
                      }}
                      className="flex-1 py-2 rounded-xl text-xs font-semibold text-rose-300 bg-rose-950/35 hover:bg-rose-950/60 border border-rose-500/25 cursor-pointer"
                    >
                      Cancel Booking
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================
            SUB-MODAL: REDEEM REWARD CONFIRMATION
            ======================================================== */}
        {selectedMilestoneReward && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[140] flex items-center justify-center p-3 sm:p-4 bg-black/85 overscroll-none"
            onClick={() => !isRedeemingReward && setSelectedMilestoneReward(null)}
          >
            <div
              className="relative w-full max-w-sm bg-[#0D0D10] text-[#F8FAFC] rounded-2xl shadow-2xl border border-white/[0.10] p-5 space-y-4 text-left"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-[#FACC15]" />
                  <h3 className="text-base font-bold">Redeem Reward</h3>
                </div>
                <button
                  type="button"
                  disabled={isRedeemingReward}
                  onClick={() => setSelectedMilestoneReward(null)}
                  className="p-1 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3.5 rounded-xl bg-[#16161B] border border-white/[0.08] space-y-1">
                <p className="text-sm font-bold text-[#F8FAFC]">{selectedMilestoneReward.title}</p>
                <p className="text-xs text-[#94A3B8]">{selectedMilestoneReward.description}</p>
                <p className="text-xs font-mono font-bold text-[#FACC15] pt-1">
                  Cost: {selectedMilestoneReward.creditsCost} Nitro Credits
                </p>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={isRedeemingReward}
                  onClick={() => setSelectedMilestoneReward(null)}
                  className="flex-1 py-2 rounded-xl text-xs font-semibold text-[#CBD5E1] bg-[#16161B] border border-white/[0.08] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isRedeemingReward}
                  onClick={() => handleRedeemReward(selectedMilestoneReward)}
                  className="flex-1 py-2 rounded-xl text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer"
                >
                  {isRedeemingReward ? 'Redeeming...' : 'Confirm Redeem'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            SUB-MODAL: CANCELLATION CONFIRMATION
            ======================================================== */}
        {cancellingBooking && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[140] flex items-center justify-center p-3 sm:p-4 bg-black/85 overscroll-none"
            onClick={() => !isCancelling && setCancellingBooking(null)}
          >
            <div
              className="relative w-full max-w-md bg-[#0D0D10] text-[#F8FAFC] rounded-2xl shadow-2xl border border-rose-500/35 p-5 sm:p-6 space-y-4 text-left"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-3 pb-3 border-b border-white/[0.08]">
                <div className="w-9 h-9 rounded-xl bg-rose-950/60 border border-rose-500/35 flex items-center justify-center text-rose-400 shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#F8FAFC]">Request Cancellation?</h3>
                  <span className="text-xs text-[#94A3B8] font-mono">
                    {cancellingBooking.bookingCode}
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#16161B] border border-white/[0.08] space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#94A3B8]">Experience</span>
                  <span className="font-semibold text-[#F8FAFC]">{cancellingBooking.experienceName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94A3B8]">Schedule</span>
                  <span className="font-mono text-[#FACC15]">
                    {formatDateIN(cancellingBooking.date)} · {cancellingBooking.displayTimeRange}
                  </span>
                </div>
              </div>

              <p className="text-xs text-[#94A3B8] leading-relaxed">
                Submitting this request notifies counter staff immediately to release your slot and process any eligible Cash/UPI refund.
              </p>

              <div>
                <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                  Reason for Cancellation
                </label>
                <input
                  type="text"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Schedule conflict or change of plans"
                  className="w-full bg-[#16161B] border border-white/[0.10] rounded-xl px-3 py-2 text-sm text-[#F8FAFC] placeholder-[#64748B] focus:outline-none focus:border-[#FACC15]"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row gap-2 pt-1">
                <button
                  type="button"
                  disabled={isCancelling}
                  onClick={() => setCancellingBooking(null)}
                  className="py-2 px-4 rounded-xl text-xs font-semibold text-[#CBD5E1] bg-[#16161B] hover:bg-white/[0.06] border border-white/[0.08] cursor-pointer disabled:opacity-50"
                >
                  Keep Booking
                </button>
                <HoldToConfirmButton
                  disabled={isCancelling}
                  isSubmitting={isCancelling}
                  durationMs={1050}
                  variant="danger"
                  label="Hold to Request Cancel"
                  holdingLabel="Keep holding…"
                  submittingLabel="Submitting…"
                  icon={<AlertTriangle className="h-3 w-3" aria-hidden="true" />}
                  onConfirm={handleConfirmCancel}
                  className="flex-1"
                />
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            SUB-MODAL: RESCHEDULE WIZARD
            ======================================================== */}
        {reschedulingBooking && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[140] flex items-center justify-center p-3 sm:p-4 bg-black/85 overscroll-none"
            onClick={() => !isSubmittingReschedule && setReschedulingBooking(null)}
          >
            <div
              className="relative w-full max-w-xl bg-[#0D0D10] text-[#F8FAFC] rounded-2xl shadow-2xl border border-white/[0.10] p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto overscroll-contain text-left"
              data-lenis-prevent
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                <div>
                  <h3 className="text-base font-bold">Reschedule Booking</h3>
                  <span className="text-xs text-[#FACC15] font-mono">{reschedulingBooking.bookingCode}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setReschedulingBooking(null)}
                  className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#94A3B8] mb-1">New Date</label>
                  <input
                    type="date"
                    min={new Date().toISOString().split('T')[0]}
                    value={rescheduleDate}
                    onChange={(e) => {
                      setRescheduleDate(e.target.value);
                      setSelectedRescheduleSlot(null);
                      setRescheduleHoldSeconds(null);
                      fetchRescheduleSlots(
                        reschedulingBooking.id,
                        e.target.value,
                        rescheduleDuration,
                        reschedulingBooking.playersCount
                      );
                    }}
                    className="w-full bg-[#16161B] border border-white/[0.10] rounded-xl px-3 py-2 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#FACC15]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#94A3B8] mb-1">Duration</label>
                  <select
                    value={rescheduleDuration}
                    onChange={(e) => {
                      const dur = parseInt(e.target.value, 10);
                      setRescheduleDuration(dur);
                      setSelectedRescheduleSlot(null);
                      setRescheduleHoldSeconds(null);
                      fetchRescheduleSlots(
                        reschedulingBooking.id,
                        rescheduleDate,
                        dur,
                        reschedulingBooking.playersCount
                      );
                    }}
                    className="w-full bg-[#16161B] border border-white/[0.10] rounded-xl px-3 py-2 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#FACC15]"
                  >
                    <option value={30}>30 Minutes</option>
                    <option value={60}>1 Hour</option>
                    <option value={90}>1.5 Hours</option>
                    <option value={120}>2 Hours</option>
                    <option value={180}>3 Hours</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                  <span>Available Slots ({rescheduleDate})</span>
                  {isLoadingSlots && <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#FACC15]" />}
                </div>

                {isLoadingSlots ? (
                  <TimeSlotsSkeleton variant="reschedule" />
                ) : rescheduleSlots.length === 0 ? (
                  <div className="p-4 rounded-xl bg-[#16161B] border border-white/[0.08] text-center text-xs text-[#94A3B8]">
                    No available slots for this date and duration.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-52 overflow-y-auto pr-1">
                    {rescheduleSlots.map((slot) => {
                      const isSelected = selectedRescheduleSlot?.startTime === slot.startTime;
                      return (
                        <button
                          key={slot.startTime}
                          type="button"
                          disabled={!slot.isAvailable}
                          onClick={() => handleSelectRescheduleSlot(slot)}
                          className={`p-2.5 rounded-xl text-xs font-mono tabular-nums font-bold transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#FACC15] text-[#0F172A]'
                              : slot.isAvailable
                              ? 'bg-[#16161B] text-[#F8FAFC] hover:border-[#FACC15]/50 border border-white/[0.08]'
                              : 'bg-[#101014] text-[#475569] border border-white/[0.05] cursor-not-allowed line-through'
                          }`}
                        >
                          {slot.startTime}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {selectedRescheduleSlot && (
                <div className="p-3 rounded-xl bg-[#16161B] border border-white/[0.08] flex items-center justify-between text-xs">
                  <span className={rescheduleHoldExpired ? 'text-rose-400 font-semibold' : 'text-[#CBD5E1]'}>
                    {rescheduleHoldExpired ? 'Slot hold expired — pick again' : 'Temporary slot hold active'}
                  </span>
                  {rescheduleHoldSeconds !== null && !rescheduleHoldExpired && (
                    <span className="font-mono tabular-nums font-bold text-[#FACC15]">
                      {Math.floor(rescheduleHoldSeconds / 60)}:{String(rescheduleHoldSeconds % 60).padStart(2, '0')}
                    </span>
                  )}
                </div>
              )}

              {reschedulePriceDiff && selectedRescheduleSlot && !rescheduleHoldExpired && (
                <div className="p-3.5 rounded-xl bg-[#16161B] border border-white/[0.08] space-y-1 text-xs">
                  <div className="flex justify-between text-[#94A3B8]">
                    <span>New Total</span>
                    <span className="font-mono font-bold text-[#F8FAFC]">₹{reschedulePriceDiff.newGrandTotal}</span>
                  </div>
                  <div className="flex justify-between text-[#94A3B8]">
                    <span>Difference</span>
                    <span className="font-mono font-bold text-[#FACC15]">
                      {reschedulePriceDiff.diff > 0
                        ? `+₹${reschedulePriceDiff.diff}`
                        : reschedulePriceDiff.diff < 0
                        ? `-₹${Math.abs(reschedulePriceDiff.diff)}`
                        : '₹0'}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row gap-2 pt-2 border-t border-white/[0.08]">
                <button
                  type="button"
                  disabled={isSubmittingReschedule}
                  onClick={() => setReschedulingBooking(null)}
                  className="py-2 px-4 rounded-xl text-xs font-semibold text-[#CBD5E1] bg-[#16161B] border border-white/[0.08] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSubmittingReschedule || !selectedRescheduleSlot || rescheduleHoldExpired}
                  onClick={handleConfirmReschedule}
                  className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer"
                >
                  {isSubmittingReschedule ? 'Rescheduling...' : 'Confirm Reschedule'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            SUB-MODAL: PROFILE & ACCOUNT SECURITY
            ======================================================== */}
        {isProfileModalOpen && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[140] flex items-center justify-center p-3 sm:p-4 bg-black/85 overscroll-none"
            onClick={() => !isSavingProfile && !isSavingSecurity && setIsProfileModalOpen(false)}
          >
            <div
              className="relative w-full max-w-md max-h-[90vh] overflow-y-auto bg-[#0D0D10] text-[#F8FAFC] rounded-2xl shadow-2xl border border-white/[0.10] p-5 sm:p-6 space-y-4 text-left"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                <h3 className="text-base font-bold">
                  {profileModalTab === 'security' ? 'Account Security' : 'Profile'}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsProfileModalOpen(false)}
                  className="p-1 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-2 p-1 rounded-xl bg-[#16161B] border border-white/[0.08] text-xs font-semibold gap-1">
                <button
                  type="button"
                  onClick={() => setProfileModalTab('details')}
                  className={`py-2 rounded-lg cursor-pointer transition-colors ${
                    profileModalTab === 'details'
                      ? 'bg-[#FACC15] text-[#0F172A] font-bold'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  Profile Details
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileModalTab('security');
                    setSecurityError(null);
                    setSecuritySuccess(null);
                  }}
                  className={`py-2 rounded-lg cursor-pointer transition-colors ${
                    profileModalTab === 'security'
                      ? 'bg-[#FACC15] text-[#0F172A] font-bold'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  Password &amp; Recovery
                </button>
              </div>

              {profileModalTab === 'details' ? (
                <div className="space-y-4">
                  {/* Profile Photo Upload (Up to 5 MB -> Auto-optimized <= 500 KB) */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 rounded-xl bg-[#16161B] border border-white/[0.08] p-3.5">
                    <div className="w-16 h-16 rounded-2xl bg-[#0D0D10] border border-white/[0.12] overflow-hidden flex items-center justify-center text-[#FACC15] shrink-0">
                      {(customerProfile?.avatarUrl || activeCustomer?.avatarUrl) ? (
                        <img
                          src={customerProfile?.avatarUrl || activeCustomer?.avatarUrl}
                          alt="Profile"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <User className="w-7 h-7" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-2">
                      <div>
                        <p className="text-xs font-semibold text-[#F8FAFC]">Profile photo</p>
                        <p className="text-[11px] text-[#94A3B8] leading-snug">
                          JPG, PNG, or WebP up to 5 MB. Automatically optimized to 500 KB or less.
                        </p>
                      </div>
                      <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/jpeg,image/jpg,image/png,image/webp"
                        onChange={handleAvatarSelected}
                        className="hidden"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={avatarBusy}
                          onClick={() => avatarInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#FACC15] hover:bg-[#EAB308] px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          {avatarBusy ? (
                            <RefreshCw className="w-3.5 h-3.5 motion-safe:animate-spin" />
                          ) : (
                            <Camera className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {avatarBusy
                              ? 'Optimizing…'
                              : (customerProfile?.avatarUrl || activeCustomer?.avatarUrl)
                              ? 'Change photo'
                              : 'Upload photo'}
                          </span>
                        </button>
                        {(customerProfile?.avatarUrl || activeCustomer?.avatarUrl) && (
                          <>
                            <button
                              type="button"
                              disabled={avatarBusy}
                              onClick={handleOpenCropExisting}
                              className="inline-flex items-center gap-1 rounded-lg border border-white/[0.12] bg-[#0D0D10] hover:bg-[#1E1E24] hover:border-[#FACC15]/45 px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] hover:text-[#FACC15] transition-colors disabled:opacity-50 cursor-pointer"
                            >
                              <Crop className="w-3.5 h-3.5" />
                              <span>Crop</span>
                            </button>
                            <button
                              type="button"
                              disabled={avatarBusy}
                              onClick={handleRemoveAvatar}
                              className="inline-flex items-center gap-1 rounded-lg border border-white/[0.12] bg-[#0D0D10] hover:bg-rose-950/50 hover:border-rose-500/40 px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] hover:text-rose-200 transition-colors disabled:opacity-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  {cropState && (
                    <AvatarCropModal
                      imageSrc={cropState.src}
                      fileName={cropState.fileName}
                      isBusy={avatarBusy}
                      onCancel={closeCropModal}
                      onConfirm={handleConfirmCroppedAvatar}
                    />
                  )}

                  {avatarError && (
                    <div role="alert" className="p-2.5 rounded-xl bg-rose-950/50 border border-rose-500/35 text-xs text-rose-200">
                      {avatarError}
                    </div>
                  )}
                  {avatarInfo && (
                    <div role="status" className="p-2.5 rounded-xl bg-emerald-950/50 border border-emerald-500/35 text-xs text-emerald-200">
                      {avatarInfo}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-[#94A3B8] mb-1">Name</label>
                    <input
                      type="text"
                      value={profileNameInput}
                      onChange={(e) => setProfileNameInput(e.target.value)}
                      className="w-full bg-[#16161B] border border-white/[0.10] rounded-xl px-3 py-2 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#FACC15]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#94A3B8] mb-1">Mobile Number</label>
                    <input
                      type="text"
                      disabled
                      value={`+91 ${customerPhone}`}
                      className="w-full bg-[#101014] border border-white/[0.06] rounded-xl px-3 py-2 text-sm text-[#64748B] font-mono cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#94A3B8] mb-1">Email (Optional)</label>
                    <input
                      type="email"
                      value={profileEmailInput}
                      onChange={(e) => setProfileEmailInput(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full bg-[#16161B] border border-white/[0.10] rounded-xl px-3 py-2 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#FACC15]"
                    />
                  </div>

                  <div className="flex gap-2 pt-2 border-t border-white/[0.08]">
                    <button
                      type="button"
                      disabled={isSavingProfile}
                      onClick={() => setIsProfileModalOpen(false)}
                      className="flex-1 py-2 rounded-xl text-xs font-semibold text-[#CBD5E1] bg-[#16161B] border border-white/[0.08] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={isSavingProfile || !profileNameInput.trim()}
                      onClick={handleSaveProfile}
                      className="flex-1 py-2 rounded-xl text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer"
                    >
                      {isSavingProfile ? 'Saving...' : 'Save'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {securityError && (
                    <div className="p-2.5 rounded-xl bg-rose-950/50 border border-rose-500/35 text-xs text-rose-200">
                      {securityError}
                    </div>
                  )}
                  {securitySuccess && (
                    <div className="p-2.5 rounded-xl bg-emerald-950/50 border border-emerald-500/35 text-xs text-emerald-200">
                      {securitySuccess}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-[#94A3B8] mb-1">Current Password</label>
                    <div className="relative">
                      <input
                        type={secShowPwd ? 'text' : 'password'}
                        value={secCurrentPassword}
                        onChange={(e) => setSecCurrentPassword(e.target.value)}
                        placeholder="Enter current password"
                        className="w-full bg-[#16161B] border border-white/[0.10] rounded-xl px-3 pr-9 py-2 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#FACC15]"
                      />
                      <button
                        type="button"
                        onClick={() => setSecShowPwd((p) => !p)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#F8FAFC] cursor-pointer"
                      >
                        {secShowPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <form onSubmit={handleChangePasswordSubmit} className="p-3.5 rounded-xl bg-[#16161B] border border-white/[0.08] space-y-2.5">
                    <h4 className="text-xs font-bold text-[#FACC15]">Change Password</h4>
                    <input
                      type={secShowPwd ? 'text' : 'password'}
                      value={secNewPassword}
                      onChange={(e) => setSecNewPassword(e.target.value)}
                      placeholder="New password (min 6 characters)"
                      className="w-full bg-[#0D0D10] border border-white/[0.10] rounded-lg px-3 py-2 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#FACC15]"
                    />
                    <input
                      type={secShowPwd ? 'text' : 'password'}
                      value={secConfirmPassword}
                      onChange={(e) => setSecConfirmPassword(e.target.value)}
                      placeholder="Confirm new password"
                      className="w-full bg-[#0D0D10] border border-white/[0.10] rounded-lg px-3 py-2 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#FACC15]"
                    />
                    <button
                      type="submit"
                      disabled={isSavingSecurity || !secCurrentPassword || secNewPassword.length < 6}
                      className="w-full py-2 rounded-lg text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer"
                    >
                      {isSavingSecurity ? 'Updating...' : 'Update Password'}
                    </button>
                  </form>

                  <form onSubmit={handleUpdateSecurityQuestionSubmit} className="p-3.5 rounded-xl bg-[#16161B] border border-white/[0.08] space-y-2.5">
                    <h4 className="text-xs font-bold text-[#CBD5E1]">Recovery Question</h4>
                    <select
                      value={secQuestionInput}
                      onChange={(e) => setSecQuestionInput(e.target.value)}
                      className="w-full bg-[#0D0D10] border border-white/[0.10] rounded-lg px-3 py-2 text-xs text-[#F8FAFC] focus:outline-none focus:border-[#FACC15]"
                    >
                      {CUSTOMER_SECURITY_QUESTIONS.map((q) => (
                        <option key={q} value={q}>
                          {q}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={secAnswerInput}
                      onChange={(e) => setSecAnswerInput(e.target.value)}
                      placeholder="Enter recovery answer"
                      className="w-full bg-[#0D0D10] border border-white/[0.10] rounded-lg px-3 py-2 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#FACC15]"
                    />
                    <button
                      type="submit"
                      disabled={isSavingSecurity || !secCurrentPassword || secAnswerInput.trim().length < 2}
                      className="w-full py-2 rounded-lg text-xs font-semibold text-[#F8FAFC] bg-[#0D0D10] hover:bg-white/[0.06] border border-white/[0.10] disabled:opacity-50 cursor-pointer"
                    >
                      Save Recovery Question
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================
            SUB-MODAL: ALERT PREFERENCES
            ======================================================== */}
        {isNotifPrefsOpen && notifPrefs && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-4 bg-black/85 overscroll-none"
            onClick={() => setIsNotifPrefsOpen(false)}
          >
            <div
              className="relative w-full max-w-md bg-[#0D0D10] text-[#F8FAFC] rounded-2xl shadow-2xl border border-white/[0.10] p-5 space-y-4 text-left"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                <h3 className="text-base font-bold">Alert Preferences</h3>
                <button
                  type="button"
                  onClick={() => setIsNotifPrefsOpen(false)}
                  className="p-1 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3 rounded-xl bg-[#16161B] border border-white/[0.08] p-4 text-sm">
                {[
                  { key: 'bookingReminders', label: 'Booking Reminders' },
                  { key: 'creditNotifications', label: 'Nitro Credit Alerts' },
                  { key: 'rewardNotifications', label: 'Reward Alerts' },
                  { key: 'leaderboardNotifications', label: 'Leaderboard Alerts' },
                  { key: 'soundEnabled', label: 'Sound Effects' },
                ].map((item) => (
                  <label key={item.key} className="flex items-center justify-between cursor-pointer">
                    <span className="text-xs font-medium text-[#CBD5E1]">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean((notifPrefs as any)[item.key])}
                      onChange={(e) => setNotifPrefs({ ...notifPrefs, [item.key]: e.target.checked })}
                      className="w-4 h-4 accent-[#FACC15] rounded cursor-pointer"
                    />
                  </label>
                ))}
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={isSavingNotifPrefs}
                  onClick={() => setIsNotifPrefsOpen(false)}
                  className="flex-1 py-2 rounded-xl text-xs font-semibold text-[#CBD5E1] bg-[#16161B] border border-white/[0.08] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSavingNotifPrefs}
                  onClick={handleSaveNotifPrefs}
                  className="flex-1 py-2 rounded-xl text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer"
                >
                  {isSavingNotifPrefs ? 'Saving...' : 'Save Preferences'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
