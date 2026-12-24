import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminDashboardSkeleton } from '../ui/skeleton';
import {
  Activity,
  ArrowLeft,
  ArrowLeftRight,
  Ban,
  BarChart3,
  Bell,
  Calendar,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Clock,
  Coffee,
  CreditCard,
  Crown,
  FileSpreadsheet,
  FileText,
  Gamepad2,
  Globe,
  Image as ImageIcon,
  IndianRupee,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Megaphone,
  Menu,
  Package,
  PieChart,
  Plus,
  QrCode,
  Search,
  Settings,
  Share2,
  Shield,
  ShieldCheck,
  Tag,
  TrendingUp,
  Tv,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { adminApi, api } from '../../services/api';
import { useRealtimeAvailability } from '../../services/realtime';
import {
  Booking,
  BusinessSettings,
  GameItem,
  GamingExperience,
  PricingTier,
  SnackBeverageItem,
  User,
} from '../../../shared/types';
import { AdminDashboardHome } from './AdminDashboardHome';
import { AdminBookings } from './AdminBookings';
import { AdminCalendar } from './AdminCalendar';
import { AdminLiveFloor } from './AdminLiveFloor';
import { AdminCustomers } from './AdminCustomers';
import { AdminGames } from './AdminGames';
import { AdminExperiences } from './AdminExperiences';
import { AdminSnacksInventory } from './AdminSnacksInventory';
import { AdminEquipment } from './AdminEquipment';
import { AdminPricing } from './AdminPricing';
import { AdminUsers } from './AdminUsers';
import { AdminNotifications } from './AdminNotifications';
import { AdminAuditLog } from './AdminAuditLog';
import { AdminSettings } from './AdminSettings';
import { AdminWalkInModal } from './AdminWalkInModal';
import { AdminMaintenance } from './AdminMaintenance';
import { AdminWaitlist } from './AdminWaitlist';
import { HoldToConfirmButton } from '../ui/hold-to-confirm-button';
import { safeLocalStorageGet, safeLocalStorageSet } from '../../utils/safeBrowser';
import { isAdminOverlayOpen, useAdminAutoOverlayScrollLock } from '../../utils/adminScrollLock';
import { AdminDailyClosing } from './AdminDailyClosing';
import { AdminReferrals } from './AdminReferrals';
import { AdminMemberships } from './AdminMemberships';
import { AdminImageManagement } from './AdminImageManagement';
import { AdminAdvertising } from './AdminAdvertising';
import { AdminQrCheckIn } from './AdminQrCheckIn';
import { AdminCancellations } from './AdminCancellations';
import { AdminPayments } from './AdminPayments';
import { AdminExpenses } from './AdminExpenses';
import { AdminOffers } from './AdminOffers';
import { AdminSecurityMonitor } from './AdminSecurityMonitor';
import { AdminFinanceAnalyticsHub } from './AdminFinanceAnalyticsHub';
import { ConfirmationCelebration, CelebrationEvent } from '../ui/ConfirmationCelebration';
import { soundSystem } from '../../utils/soundEffects';
import { AdminQuickExportMenu } from './AdminQuickExportMenu';

interface AdminDashboardProps {
  currentUser: User;
  showFirstLoginCelebration?: boolean;
  onFirstLoginCelebrationDone?: () => void;
  onLogout: () => void;
  onBackToWebsite: () => void;
}

export type AdminTab =
  | 'dashboard'
  | 'business_analysis'
  | 'finance_overview'
  | 'transactions'
  | 'business'
  | 'payments'
  | 'expenses'
  | 'closing'
  | 'pnl'
  | 'qr_checkin'
  | 'arrivals'
  | 'floor'
  | 'bookings'
  | 'cancellations'
  | 'referrals'
  | 'memberships'
  | 'advertising'
  | 'site_images'
  | 'maintenance'
  | 'waitlist'
  | 'calendar'
  | 'customers'
  | 'games'
  | 'experiences'
  | 'offers'
  | 'inventory'
  | 'snacks'
  | 'equipment'
  | 'pricing'
  | 'users'
  | 'notifications'
  | 'reports'
  | 'audit'
  | 'security'
  | 'settings';

interface NavOption {
  id: AdminTab;
  label: string;
  group: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  permission?: string;
  count?: number;
}

const SIDEBAR_GROUPS_STORAGE_KEY = 'tns_admin_sidebar_expanded_v1';
const COLLAPSIBLE_GROUPS = new Set([
  'More Operations',
  'More Finance',
  'Catalog & Inventory',
  'Customers & System',
]);

function getTodayISTDate(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().split('T')[0];
  }
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  currentUser,
  showFirstLoginCelebration = false,
  onFirstLoginCelebrationDone,
  onLogout,
  onBackToWebsite,
}) => {
  const initPerms = (currentUser?.permissions || []) as string[];
  const initRole =
    currentUser?.role || (currentUser?.roleId === 'role_admin' ? 'admin' : 'staff');
  const isInitAdmin =
    initRole === 'admin' ||
    initPerms.includes('*') ||
    initPerms.includes('VIEW_PNL') ||
    initPerms.includes('MANAGE_SETTINGS') ||
    initPerms.includes('MANAGE_USERS');

  const [activeTab, setActiveTab] = useState<AdminTab>(() => {
    if (typeof window !== 'undefined' && window.location.hash.startsWith('#admin/checkin')) {
      return 'qr_checkin';
    }
    return isInitAdmin ? 'dashboard' : 'qr_checkin';
  });
  const [tabHistory, setTabHistory] = useState<AdminTab[]>([]);
  const [deepLinkQr, setDeepLinkQr] = useState<{ pass?: string; code?: string; token?: string } | null>(null);
  const [paymentsInitialSubTab, setPaymentsInitialSubTab] = useState<'payments' | 'transactions'>('payments');
  const [snacksInitialSubTab, setSnacksInitialSubTab] = useState<'menu' | 'inventory'>('menu');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [celebrationEvent, setCelebrationEvent] = useState<CelebrationEvent | null>(null);
  const celebrationFiredRef = useRef(false);
  const [navQuery, setNavQuery] = useState('');
  const navSearchRef = useRef<HTMLInputElement>(null);
  const adminRootRef = useRef<HTMLDivElement>(null);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(() => {
    try {
      const saved = safeLocalStorageGet(SIDEBAR_GROUPS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return {};
  });

  const toggleGroupExpanded = (groupName: string) => {
    setExpandedGroups((prev) => {
      const next = { ...prev, [groupName]: !prev[groupName] };
      safeLocalStorageSet(SIDEBAR_GROUPS_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  const activeTabRef = useRef<AdminTab>(activeTab);
  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  const navigateToTab = (rawNextTab: AdminTab) => {
    let nextTab: AdminTab = rawNextTab;
    if (rawNextTab === 'arrivals') {
      nextTab = 'qr_checkin';
    } else if (rawNextTab === 'finance_overview' || rawNextTab === 'business') {
      nextTab = 'business_analysis';
    } else if (rawNextTab === 'transactions') {
      setPaymentsInitialSubTab('transactions');
      nextTab = 'payments';
    } else if (rawNextTab === 'payments') {
      setPaymentsInitialSubTab('payments');
    } else if (rawNextTab === 'inventory') {
      setSnacksInitialSubTab('inventory');
      nextTab = 'snacks';
    } else if (rawNextTab === 'snacks') {
      setSnacksInitialSubTab('menu');
    }

    if (activeTab !== nextTab) {
      setTabHistory((hist) => [...hist.slice(-19), activeTab]);
      setActiveTab(nextTab);
    }
    setSidebarOpen(false);
  };

  const handleGoBack = () => {
    if (tabHistory.length > 0) {
      const previousTab = tabHistory[tabHistory.length - 1];
      setTabHistory((hist) => hist.slice(0, -1));
      setActiveTab(previousTab);
    } else {
      setActiveTab('dashboard');
    }
    setSidebarOpen(false);
  };

  // Global Admin Data states
  const [stats, setStats] = useState<any>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [experiences, setExperiences] = useState<GamingExperience[]>([]);
  const [games, setGames] = useState<GameItem[]>([]);
  const [pricingTiers, setPricingTiers] = useState<PricingTier[]>([]);
  const [snacks, setSnacks] = useState<SnackBeverageItem[]>([]);
  const [settings, setSettings] = useState<BusinessSettings | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isWalkInOpen, setIsWalkInOpen] = useState(false);
  const [unreadNotifsCount, setUnreadNotifsCount] = useState(0);
  const [notifInitialSubTab, setNotifInitialSubTab] = useState<'feed' | 'inbox' | 'fcm' | 'preferences' | undefined>(undefined);
  const [liveAlert, setLiveAlert] = useState<{
    id: string;
    type?: string;
    title: string;
    message: string;
    priority?: string;
    relatedRecordType?: string;
  } | null>(null);
  const liveAlertTimerRef = useRef<number | null>(null);

  // Inline rejection dialog state (replaces window.prompt)
  const [rejectingBookingId, setRejectingBookingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [isRejecting, setIsRejecting] = useState(false);

  const permissions = currentUser?.permissions || [];

  const displayName =
    currentUser?.fullName || currentUser?.name || currentUser?.username || 'Admin';
  const displayRole =
    currentUser?.role || (currentUser?.roleId === 'role_admin' ? 'admin' : 'staff');
  const userInitial = (
    typeof displayName === 'string' && displayName.length > 0 ? displayName.charAt(0) : 'A'
  ).toUpperCase();

  const hasPermission = (perm: string) => {
    if (displayRole === 'admin' || (permissions as any[]).includes('*')) return true;
    return (permissions as any[]).includes(perm);
  };

  const canAccessAdminDashboard =
    displayRole === 'admin' ||
    (permissions as any[]).includes('*') ||
    hasPermission('VIEW_PNL') ||
    hasPermission('MANAGE_SETTINGS') ||
    hasPermission('MANAGE_USERS');

  // Trigger celebration strictly on a staff/admin user's first successful login (never on refresh or subsequent sign-ins)
  useEffect(() => {
    if (showFirstLoginCelebration && !celebrationFiredRef.current) {
      celebrationFiredRef.current = true;
      setCelebrationEvent({
        id: Date.now(),
        title: `Welcome, ${displayName}`,
        subtitle: canAccessAdminDashboard ? 'Admin portal ready' : 'Staff portal ready',
      });
      try {
        soundSystem.playConfirmationCelebration('signin');
      } catch {
        // Ignore audio context restriction errors
      }
    }
  }, [showFirstLoginCelebration, displayName, canAccessAdminDashboard]);

  // Keep non-admin staff inside permitted front-desk tabs if they switch accounts
  useEffect(() => {
    if (!canAccessAdminDashboard) {
      if (!STAFF_PORTAL_TABS.has(activeTab) && !hasPermission('VIEW_CUSTOMERS')) {
        setActiveTab('qr_checkin');
      }
    }
  }, [canAccessAdminDashboard]);

  const isRefreshingRef = useRef(false);
  const queuedRefreshRef = useRef(false);
  const refreshSeqRef = useRef(0);

  const refreshAllData = useCallback(async () => {
    if (isRefreshingRef.current) {
      queuedRefreshRef.current = true;
      return;
    }

    isRefreshingRef.current = true;
    const seq = ++refreshSeqRef.current;

    try {
      const [
        statsRes,
        bookingsRes,
        expRes,
        gamesRes,
        pricingRes,
        snacksRes,
        settingsRes,
        notifsRes,
      ] = await Promise.all([
        adminApi.getDashboardStats().catch(() => null),
        adminApi.getBookings().catch(() => null),
        api.getExperiences().catch(() => null),
        adminApi.getGames().catch(() => api.getGames().catch(() => null)),
        api.getPricing().catch(() => null),
        api.getSnacks().catch(() => null),
        api.getSettings().catch(() => null),
        adminApi.getNotifications().catch(() => null),
      ]);

      // Guard against out-of-order stale response overwrites
      if (seq === refreshSeqRef.current) {
        if (statsRes) setStats(statsRes);
        if (bookingsRes) setBookings(bookingsRes);
        if (expRes) setExperiences(expRes);
        if (gamesRes) setGames(gamesRes);
        if (pricingRes) setPricingTiers(pricingRes);
        if (snacksRes) setSnacks(snacksRes);
        if (settingsRes) setSettings(settingsRes);
        if (notifsRes) {
          setUnreadNotifsCount(notifsRes.filter((n: any) => !n.read).length);
        }
      }
    } catch (err) {
      console.error('Error refreshing admin data:', err);
    } finally {
      isRefreshingRef.current = false;
      setIsLoading(false);
      if (queuedRefreshRef.current) {
        queuedRefreshRef.current = false;
        void refreshAllData();
      }
    }
  }, []);

  useEffect(() => {
    void refreshAllData();
    const interval = setInterval(() => {
      void refreshAllData();
    }, 15000);
    return () => clearInterval(interval);
  }, [refreshAllData]);

  // Refresh immediately whenever returning to the Overview tab so numbers are always current
  useEffect(() => {
    if (activeTab === 'dashboard') {
      void refreshAllData();
    }
  }, [activeTab, refreshAllData]);

  // Immediately refresh Overview & Admin state on ANY live server mutation event or WebSocket/SSE reconnect
  useRealtimeAvailability(
    (event) => {
      if (event.type === 'NOTIFICATION_NEW' && event.meta) {
        const meta = event.meta as any;
        const recipient = meta.recipientUserId;
        if (!recipient || recipient === 'ALL_ADMINS' || recipient === currentUser?.id) {
          setLiveAlert({
            id: String(meta.id || Date.now()),
            type: meta.type,
            title: String(meta.title || 'New alert'),
            message: String(meta.message || ''),
            priority: meta.priority,
            relatedRecordType: meta.relatedRecordType,
          });
          if (liveAlertTimerRef.current !== null) {
            window.clearTimeout(liveAlertTimerRef.current);
          }
          liveAlertTimerRef.current = window.setTimeout(() => {
            setLiveAlert(null);
            liveAlertTimerRef.current = null;
          }, 9000);
        }
      }
      if (event.type && event.type !== 'HEARTBEAT') {
        void refreshAllData();
      }
    },
    () => {
      void refreshAllData();
    }
  );

  useEffect(() => {
    return () => {
      if (liveAlertTimerRef.current !== null) {
        window.clearTimeout(liveAlertTimerRef.current);
      }
    };
  }, []);

  // Parse deep-link QR check-in URLs (#admin/checkin?pass=... or legacy ?code=...&token=...)
  useEffect(() => {
    const syncQrDeepLink = () => {
      if (typeof window === 'undefined') return;
      const hash = window.location.hash || '';
      if (!hash.startsWith('#admin/checkin')) return;
      const qIdx = hash.indexOf('?');
      const params = new URLSearchParams(qIdx >= 0 ? hash.slice(qIdx + 1) : '');
      const pass = params.get('pass')?.trim() || undefined;
      const code = params.get('code')?.trim() || undefined;
      const token = params.get('token')?.trim() || undefined;
      if (activeTabRef.current !== 'qr_checkin') {
        setTabHistory((hist) => [...hist.slice(-19), activeTabRef.current]);
      }
      setActiveTab('qr_checkin');
      if (pass || code) {
        setDeepLinkQr({ pass, code, token });
      }
    };
    syncQrDeepLink();
    window.addEventListener('hashchange', syncQrDeepLink);
    return () => window.removeEventListener('hashchange', syncQrDeepLink);
  }, []);

  // Lock background page & main workspace scroll whenever mobile drawer, walk-in, reject dialog, or ANY child modal is open
  useAdminAutoOverlayScrollLock(
    adminRootRef,
    sidebarOpen || isWalkInOpen || Boolean(rejectingBookingId)
  );

  // Keyboard shortcuts: "/" focuses sidebar jump filter, "W" opens walk-in modal (disabled while overlay is open)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        if (rejectingBookingId) {
          setRejectingBookingId(null);
          setRejectReason('');
        } else if (sidebarOpen) {
          setSidebarOpen(false);
        } else if (document.activeElement === navSearchRef.current) {
          setNavQuery('');
          navSearchRef.current?.blur();
        }
        return;
      }

      if (isAdminOverlayOpen() || sidebarOpen || isWalkInOpen || rejectingBookingId) {
        return;
      }

      if (e.key === '/' && !isTyping) {
        e.preventDefault();
        navSearchRef.current?.focus();
      } else if (
        (e.key === 'w' || e.key === 'W') &&
        !isTyping &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey
      ) {
        e.preventDefault();
        setIsWalkInOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [rejectingBookingId, sidebarOpen, isWalkInOpen]);

  const handleAcceptBooking = async (id: string) => {
    try {
      await adminApi.acceptBooking(id);
      refreshAllData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleRequestRejectBooking = (id: string) => {
    setRejectingBookingId(id);
    setRejectReason('');
  };

  const executeRejectBooking = async () => {
    if (!rejectingBookingId) return;
    try {
      setIsRejecting(true);
      await adminApi.rejectBooking(rejectingBookingId, rejectReason.trim() || undefined);
      setRejectingBookingId(null);
      setRejectReason('');
      refreshAllData();
    } catch (err) {
      console.error(err);
    } finally {
      setIsRejecting(false);
    }
  };

  const handleConfirmRejectBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeRejectBooking();
  };

  const handleStartSessionBooking = async (id: string) => {
    try {
      await adminApi.startSession(id);
      void refreshAllData();
    } catch (err) {
      console.error(err);
    }
  };

  const todayIST = getTodayISTDate();
  const todayArrivalsCount = useMemo(
    () =>
      bookings.filter(
        (b) =>
          b.date === todayIST &&
          (b.status === 'Confirmed' || b.status === 'Customer Arrived')
      ).length,
    [bookings, todayIST]
  );

  const pendingCount = useMemo(
    () => bookings.filter((b) => b.status === 'Pending').length,
    [bookings]
  );

  const cancellationPendingCount = useMemo(
    () => bookings.filter((b) => b.status === 'Cancellation Requested').length,
    [bookings]
  );

  // Simple Daily Desk Sidebar + Collapsible More Sections
  const navOptions: NavOption[] = useMemo(
    () => [
      // Always visible: Daily Desk
      {
        id: 'dashboard',
        label: 'Overview',
        group: 'Daily Desk',
        icon: LayoutDashboard,
        permission: 'VIEW_DASHBOARD',
      },
      {
        id: 'floor',
        label: 'Live Floor',
        group: 'Daily Desk',
        icon: Tv,
        permission: 'VIEW_FLOOR',
      },
      {
        id: 'qr_checkin',
        label: 'QR Check-In',
        group: 'Daily Desk',
        icon: QrCode,
        permission: 'CHECK_IN',
        count: todayArrivalsCount || undefined,
      },
      {
        id: 'bookings',
        label: 'Bookings',
        group: 'Daily Desk',
        icon: Calendar,
        permission: 'VIEW_BOOKINGS',
        count: pendingCount || undefined,
      },
      {
        id: 'cancellations',
        label: 'Cancellations',
        group: 'Daily Desk',
        icon: Ban,
        permission: 'CANCEL_BOOKING',
        count: cancellationPendingCount || undefined,
      },
      {
        id: 'notifications',
        label: 'Notifications',
        group: 'Daily Desk',
        icon: Bell,
        permission: 'VIEW_DASHBOARD',
        count: unreadNotifsCount || undefined,
      },

      // Always visible: Finance Essentials
      {
        id: 'business_analysis',
        label: 'Analytics & Reports',
        group: 'Finance Essentials',
        icon: Activity,
        permission: 'VIEW_PNL',
      },
      {
        id: 'expenses',
        label: 'Expenses',
        group: 'Finance Essentials',
        icon: IndianRupee,
        permission: 'VIEW_EXPENSES',
      },
      {
        id: 'payments',
        label: 'Income & Payments',
        group: 'Finance Essentials',
        icon: CreditCard,
        permission: 'VIEW_PAYMENTS',
      },
      {
        id: 'closing',
        label: 'Daily Closing',
        group: 'Finance Essentials',
        icon: Lock,
        permission: 'VIEW_DAILY_CLOSING',
      },

      // Collapsible: More Operations
      {
        id: 'calendar',
        label: 'Calendar',
        group: 'More Operations',
        icon: CalendarDays,
        permission: 'VIEW_BOOKINGS',
      },
      {
        id: 'waitlist',
        label: 'Waitlist',
        group: 'More Operations',
        icon: Clock,
        permission: 'VIEW_BOOKINGS',
      },

      // P&L and Financial Reports are now unified inside Analytics & Reports (AdminFinanceAnalyticsHub)

      // Collapsible: Catalog & Inventory (Snacks & Inventory unified)
      {
        id: 'equipment',
        label: 'Gaming Stations',
        group: 'Catalog & Inventory',
        icon: Tv,
        permission: 'MANAGE_EQUIPMENT',
      },
      {
        id: 'experiences',
        label: 'Experiences',
        group: 'Catalog & Inventory',
        icon: Layers,
        permission: 'MANAGE_EXPERIENCES',
      },
      {
        id: 'games',
        label: 'Games',
        group: 'Catalog & Inventory',
        icon: Gamepad2,
        permission: 'MANAGE_GAMES',
      },
      {
        id: 'pricing',
        label: 'Pricing',
        group: 'Catalog & Inventory',
        icon: IndianRupee,
        permission: 'MANAGE_PRICING',
      },
      {
        id: 'offers',
        label: 'Offers & Discounts',
        group: 'Catalog & Inventory',
        icon: Tag,
        permission: 'MANAGE_PRICING',
      },
      {
        id: 'snacks',
        label: 'Snacks & Inventory',
        group: 'Catalog & Inventory',
        icon: Coffee,
        permission: 'MANAGE_SNACKS',
      },
      {
        id: 'maintenance',
        label: 'Maintenance',
        group: 'Catalog & Inventory',
        icon: Wrench,
        permission: 'MANAGE_EQUIPMENT',
      },

      // Collapsible: Customers & System
      {
        id: 'customers',
        label: 'Customers',
        group: 'Customers & System',
        icon: Users,
        permission: 'VIEW_CUSTOMERS',
      },
      {
        id: 'memberships',
        label: 'Memberships',
        group: 'Customers & System',
        icon: Crown,
        permission: 'MANAGE_PRICING',
      },
      {
        id: 'referrals',
        label: 'Referrals',
        group: 'Customers & System',
        icon: Share2,
        permission: 'VIEW_CUSTOMERS',
      },
      {
        id: 'advertising',
        label: 'Advertising & Sponsors',
        group: 'Customers & System',
        icon: Megaphone,
        permission: 'MANAGE_SETTINGS',
      },
      {
        id: 'site_images',
        label: 'Site Images',
        group: 'Customers & System',
        icon: ImageIcon,
        permission: 'MANAGE_SETTINGS',
      },
      {
        id: 'users',
        label: 'Staff & Roles',
        group: 'Customers & System',
        icon: ShieldCheck,
        permission: 'MANAGE_USERS',
      },
      {
        id: 'security',
        label: 'Security & Backups',
        group: 'Customers & System',
        icon: Shield,
        permission: 'VIEW_AUDIT_LOG',
      },
      {
        id: 'audit',
        label: 'Audit Logs',
        group: 'Customers & System',
        icon: FileText,
        permission: 'VIEW_AUDIT_LOG',
      },
      {
        id: 'settings',
        label: 'Business Settings',
        group: 'Customers & System',
        icon: Settings,
        permission: 'MANAGE_SETTINGS',
      },
    ],
    [todayArrivalsCount, pendingCount, cancellationPendingCount, unreadNotifsCount]
  );

  const STAFF_PORTAL_TABS = useMemo(
    () =>
      new Set<AdminTab>([
        'qr_checkin',
        'floor',
        'bookings',
        'calendar',
        'waitlist',
        'notifications',
        ...(hasPermission('VIEW_CUSTOMERS') && !canAccessAdminDashboard ? (['customers'] as AdminTab[]) : []),
      ]),
    [displayRole, permissions, canAccessAdminDashboard]
  );

  const visibleNavOptions = useMemo(() => {
    const allowed = navOptions.filter((item) => {
      if (!canAccessAdminDashboard && !STAFF_PORTAL_TABS.has(item.id)) return false;
      return !item.permission || hasPermission(item.permission);
    });
    const q = navQuery.trim().toLowerCase();
    if (!q) return allowed;
    return allowed.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        (item.id === 'qr_checkin' && 'arrivals'.includes(q)) ||
        (item.id === 'payments' && 'transactions ledger'.includes(q)) ||
        (item.id === 'snacks' && 'inventory stock drinks'.includes(q)) ||
        (item.id === 'business_analysis' && 'financial overview analytics'.includes(q))
    );
  }, [navOptions, navQuery, displayRole, permissions, canAccessAdminDashboard, STAFF_PORTAL_TABS]);

  const groupedNav = useMemo(() => {
    const order = [
      'Daily Desk',
      'Finance Essentials',
      'More Operations',
      'More Finance',
      'Catalog & Inventory',
      'Customers & System',
    ];
    return order
      .map((group) => ({
        group,
        collapsible: COLLAPSIBLE_GROUPS.has(group),
        items: visibleNavOptions.filter((item) => item.group === group),
      }))
      .filter((section) => section.items.length > 0);
  }, [visibleNavOptions]);

  const activeOption = useMemo(
    () => navOptions.find((item) => item.id === activeTab) || navOptions[0],
    [navOptions, activeTab]
  );

  const previousTabId: AdminTab =
    tabHistory.length > 0 ? tabHistory[tabHistory.length - 1] : 'dashboard';

  const previousTabLabel = useMemo(
    () => navOptions.find((item) => item.id === previousTabId)?.label || 'Overview',
    [navOptions, previousTabId]
  );

  return (
    <div
      ref={adminRootRef}
      className="h-[100dvh] overflow-hidden bg-[#F8F9FB] text-[#0F172A] flex flex-col font-sans antialiased selection:bg-[#FACC15] selection:text-[#0F172A]"
    >
      {/* 56px Top Bar (fixed within viewport, zero scroll shift) */}
      <header className="relative z-40 h-14 shrink-0 bg-white border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
        {/* Left: Mobile menu + Contextual Back + Mobile Page Title / Desktop Brand & Breadcrumb */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setSidebarOpen((prev) => !prev)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors duration-150 hover:bg-slate-100 hover:text-[#0F172A] lg:hidden cursor-pointer shrink-0"
            aria-label={sidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {sidebarOpen ? (
              <X className="h-4 w-4" strokeWidth={1.75} />
            ) : (
              <Menu className="h-4 w-4" strokeWidth={1.75} />
            )}
          </button>

          {activeTab !== 'dashboard' && (
            <button
              type="button"
              onClick={handleGoBack}
              title={`Back to ${previousTabLabel}`}
              aria-label={`Back to ${previousTabLabel}`}
              className="inline-flex h-9 w-9 sm:w-auto sm:px-3 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white text-[13px] font-semibold text-[#0F172A] transition-colors duration-150 hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4 text-slate-700" strokeWidth={2} aria-hidden="true" />
              <span className="hidden sm:inline">Back</span>
            </button>
          )}

          {/* Mobile Page Title (always crisp, never clipped) */}
          <span className="sm:hidden text-[15px] font-bold tracking-tight text-[#0F172A] truncate min-w-0">
            {activeOption.label}
          </span>

          {/* Desktop Brand + Contextual Breadcrumb */}
          <div className="hidden sm:flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => navigateToTab('dashboard')}
              className="font-display text-[15px] font-bold tracking-tight text-[#0F172A] hover:text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {settings?.businessName ? settings.businessName.split('–')[0].trim() : 'The Nitro Station'}
            </button>

            <span className="text-slate-300 shrink-0" aria-hidden="true">
              /
            </span>

            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden md:inline text-slate-500 whitespace-nowrap">{activeOption.group}</span>
              <span className="hidden md:inline text-slate-300 shrink-0" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-[#0F172A] truncate">{activeOption.label}</span>
            </div>
          </div>
        </div>

        {/* Right: Compact Walk-In CTA + Notifications + Website + Account */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">

          <button
            type="button"
            onClick={() => setIsWalkInOpen(true)}
            title="New walk-in booking"
            aria-label="New walk-in booking"
            className="inline-flex h-9 w-9 sm:w-auto sm:px-3.5 items-center justify-center gap-2 rounded-lg bg-[#FACC15] text-[13px] font-semibold text-[#0F172A] transition-colors duration-150 hover:bg-[#EAB308] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4 shrink-0" strokeWidth={2.25} aria-hidden="true" />
            <span className="hidden sm:inline">New walk-in</span>
            <kbd className="hidden md:inline-flex h-5 items-center rounded border border-[#0F172A]/20 bg-[#0F172A]/10 px-1.5 font-mono text-[11px] font-medium text-[#0F172A]">
              W
            </kbd>
          </button>

          {hasPermission('EXPORT_REPORTS') && (
            <div className="hidden sm:flex shrink-0">
              <AdminQuickExportMenu currentUserName={displayName} variant="header" />
            </div>
          )}

          <button
            type="button"
            onClick={() => navigateToTab('notifications')}
            title="Notifications"
            aria-label={unreadNotifsCount > 0 ? `Notifications (${unreadNotifsCount} unread)` : 'Notifications'}
            className={`relative inline-flex h-9 w-9 md:w-auto md:px-3 items-center justify-center gap-1.5 rounded-lg border text-[13px] font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'notifications'
                ? 'border-[#EAB308] bg-[#FEF9C3] text-[#0F172A] font-semibold'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 hover:text-[#0F172A]'
            }`}
          >
            <Bell className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="hidden md:inline">Notifications</span>
            {unreadNotifsCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 md:static md:ml-0.5 inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-rose-500 px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                {unreadNotifsCount > 99 ? '99+' : unreadNotifsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onBackToWebsite}
            title="Open website (stay signed in)"
            aria-label="Open website without signing out"
            className="inline-flex h-9 w-9 md:w-auto md:px-3 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white text-[13px] font-medium text-slate-700 transition-colors duration-150 hover:bg-slate-50 hover:text-[#0F172A] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
          >
            <Globe className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="hidden md:inline">Website</span>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2 sm:pl-3 sm:border-l border-slate-200 shrink-0">
            <div
              className="hidden sm:flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 border border-amber-200 font-mono text-xs font-semibold text-[#0F172A] shrink-0"
              title={`${displayName} (${displayRole})`}
            >
              {userInitial}
            </div>
            <div className="hidden xl:block text-left leading-tight">
              <span className="block text-[13px] font-semibold text-[#0F172A]">{displayName}</span>
              <span className="block text-xs text-slate-500 capitalize">{displayRole}</span>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors duration-150 hover:bg-rose-50 hover:text-rose-600 cursor-pointer shrink-0"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace Shell */}
      <div className="flex-1 flex min-h-0">
        {/* 260px Sidebar Navigation */}
        <aside
          data-admin-ignore-lock="true"
          className={`fixed inset-y-0 left-0 z-30 w-[260px] h-full shrink-0 bg-white border-r border-slate-200 flex flex-col pt-14 lg:pt-0 transition-transform duration-150 lg:static lg:translate-x-0 ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {/* Sidebar Quick Filter */}
          <div className="p-4 pb-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <input
                ref={navSearchRef}
                type="text"
                value={navQuery}
                onChange={(e) => setNavQuery(e.target.value)}
                placeholder="Jump to option"
                aria-label="Filter admin options"
                className="h-9 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] pl-9 pr-9 text-[13px] text-[#0F172A] placeholder:text-slate-400 transition-colors duration-150 focus:border-[#EAB308] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FACC15]/25"
              />
              {navQuery ? (
                <button
                  type="button"
                  onClick={() => setNavQuery('')}
                  aria-label="Clear filter"
                  className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:text-[#0F172A] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              ) : (
                <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-5 items-center rounded border border-slate-200 bg-white px-1.5 font-mono text-[11px] text-slate-400">
                  /
                </kbd>
              )}
            </div>
          </div>

          {/* Simple Daily Desk Sidebar + Collapsible More Sections */}
          <nav
            aria-label="Admin options"
            className="flex-1 overflow-y-auto px-3.5 pb-6"
          >
            {groupedNav.length === 0 ? (
              <div className="px-2 py-8 text-center text-xs text-slate-500">
                No admin option matches &quot;{navQuery}&quot;
              </div>
            ) : (
              groupedNav.map((section, sectionIdx) => {
                const isSearching = navQuery.trim().length > 0;
                const containsActiveTab = section.items.some((item) => item.id === activeTab);
                const isExpanded =
                  !section.collapsible ||
                  isSearching ||
                  containsActiveTab ||
                  Boolean(expandedGroups[section.group]);
                const groupBadgeCount = section.items.reduce(
                  (sum, item) => sum + (item.count || 0),
                  0
                );

                return (
                  <div
                    key={section.group}
                    className={
                      sectionIdx === 0
                        ? 'mt-3'
                        : section.collapsible && !groupedNav[sectionIdx - 1]?.collapsible
                        ? 'mt-5 pt-4 border-t border-slate-200/80'
                        : section.collapsible
                        ? 'mt-2'
                        : 'mt-5'
                    }
                  >
                    {section.collapsible ? (
                      <button
                        type="button"
                        onClick={() => toggleGroupExpanded(section.group)}
                        aria-expanded={isExpanded}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 transition-colors hover:bg-slate-100/80 hover:text-[#0F172A] cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          {isExpanded ? (
                            <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          )}
                          <span className="truncate">{section.group}</span>
                        </span>
                        <span className="flex items-center gap-1 shrink-0">
                          {!isExpanded && groupBadgeCount > 0 && (
                            <span className="rounded-md bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-900 tabular-nums">
                              {groupBadgeCount}
                            </span>
                          )}
                          {!isExpanded && (
                            <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                              {section.items.length}
                            </span>
                          )}
                        </span>
                      </button>
                    ) : (
                      <div className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        {section.group}
                      </div>
                    )}

                    {isExpanded && (
                      <div className={`space-y-0.5 ${section.collapsible ? 'mt-1' : ''}`}>
                        {section.items.map((item) => {
                          const Icon = item.icon;
                          const isActive = activeTab === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => navigateToTab(item.id)}
                              aria-current={isActive ? 'page' : undefined}
                              className={`group flex h-9 w-full items-center justify-between rounded-lg px-2.5 text-[13.5px] transition-colors duration-150 cursor-pointer ${
                                isActive
                                  ? 'bg-[#FEF9C3] font-semibold text-[#0F172A] ring-1 ring-inset ring-[#FACC15]/60'
                                  : 'font-medium text-slate-600 hover:bg-slate-100/80 hover:text-[#0F172A]'
                              }`}
                            >
                              <span className="flex items-center gap-2.5 min-w-0">
                                <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                                  <Icon
                                    className={`h-4 w-4 transition-colors duration-150 ${
                                      isActive
                                        ? 'text-amber-700'
                                        : 'text-slate-400 group-hover:text-slate-700'
                                    }`}
                                    strokeWidth={isActive ? 2 : 1.75}
                                  />
                                </span>
                                <span className="truncate">{item.label}</span>
                              </span>

                              {item.count !== undefined && item.count > 0 && (
                                <span
                                  className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                                    isActive
                                      ? 'bg-[#FACC15] text-[#0F172A]'
                                      : 'bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  {item.count}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </nav>

          {/* Open Website Without Logging Out + Quiet Desk Footer */}
          <div className="border-t border-slate-200 p-3 space-y-2.5">
            <button
              type="button"
              onClick={() => {
                setSidebarOpen(false);
                onBackToWebsite();
              }}
              className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left text-[13px] font-medium text-[#0F172A] transition-colors duration-150 hover:border-slate-300 hover:bg-slate-100 cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Globe className="h-4 w-4 shrink-0 text-slate-600" strokeWidth={1.75} aria-hidden="true" />
                <span className="truncate">Open website</span>
              </span>
              <span className="text-[11px] font-normal text-slate-500 whitespace-nowrap shrink-0">
                Stay signed in
              </span>
            </button>
            <div className="px-1 text-xs text-slate-500">
              Vidya Nagar, Hubballi desk
            </div>
          </div>
        </aside>

        {/* Mobile Drawer Backdrop */}
        {sidebarOpen && (
          <div
            data-admin-ignore-lock="true"
            className="fixed inset-0 z-20 bg-slate-900/45 backdrop-blur-[1px] lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Main Content Viewport */}
        <main
          data-admin-main-scroll="true"
          className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden bg-[#F8F9FB] px-3.5 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8"
        >
          <div className="mx-auto max-w-[1440px]">
            {isLoading && !stats && activeTab === 'dashboard' ? (
              <AdminDashboardSkeleton />
            ) : (
              <>
                {activeTab === 'dashboard' && (
                  <AdminDashboardHome
                    stats={stats}
                    pendingBookings={bookings.filter((b) => b.status === 'Pending')}
                    activeBookings={bookings.filter(
                      (b) => b.status === 'Playing' || b.status === 'Customer Arrived'
                    )}
                    waitingArrivalsCount={todayArrivalsCount}
                    onOpenWalkIn={() => setIsWalkInOpen(true)}
                    onNavigate={(tab) => navigateToTab(tab as AdminTab)}
                    onAcceptBooking={handleAcceptBooking}
                    onRejectBooking={handleRequestRejectBooking}
                    onStartSession={handleStartSessionBooking}
                    onRefreshData={refreshAllData}
                    canManageStore={hasPermission('MANAGE_SETTINGS')}
                  />
                )}

                {(activeTab === 'business_analysis' ||
                  activeTab === 'finance_overview' ||
                  activeTab === 'business' ||
                  activeTab === 'pnl' ||
                  activeTab === 'reports') && (
                  <AdminFinanceAnalyticsHub
                    currentUserName={displayName}
                    userPermissions={permissions}
                    initialSubTab={
                      activeTab === 'pnl'
                        ? 'pnl'
                        : activeTab === 'reports'
                        ? 'reports'
                        : 'analysis'
                    }
                  />
                )}

                {(activeTab === 'payments' || activeTab === 'transactions') && (
                  <AdminPayments
                    bookings={bookings}
                    userPermissions={permissions}
                    currentUserName={displayName}
                    initialSubTab={activeTab === 'transactions' ? 'transactions' : paymentsInitialSubTab}
                    onRefreshGlobal={refreshAllData}
                  />
                )}

                {activeTab === 'expenses' && (
                  <AdminExpenses
                    currentUserName={displayName}
                    userPermissions={permissions}
                    onRefreshGlobal={refreshAllData}
                  />
                )}

                {activeTab === 'closing' && <AdminDailyClosing currentUser={currentUser} />}

                {(activeTab === 'qr_checkin' || activeTab === 'arrivals') && (
                  <AdminQrCheckIn
                    bookings={bookings}
                    onRefreshAll={refreshAllData}
                    initialQrPass={deepLinkQr?.pass || null}
                    initialQrCode={deepLinkQr?.code || null}
                    initialQrToken={deepLinkQr?.token || null}
                    onConsumeDeepLink={() => setDeepLinkQr(null)}
                  />
                )}

                {activeTab === 'bookings' && (
                  <AdminBookings
                    bookings={bookings}
                    experiences={experiences}
                    games={games.filter((g) => g.isActive && !g.isArchived)}
                    userPermissions={permissions}
                    onRefresh={refreshAllData}
                    onOpenWalkIn={() => setIsWalkInOpen(true)}
                  />
                )}

                {activeTab === 'cancellations' && (
                  <AdminCancellations
                    currentUser={currentUser}
                    onRefreshAll={refreshAllData}
                  />
                )}

                {activeTab === 'offers' && <AdminOffers />}

                {activeTab === 'maintenance' && (
                  <AdminMaintenance
                    userPermissions={permissions}
                    onRefreshData={refreshAllData}
                  />
                )}

                {activeTab === 'waitlist' && (
                  <AdminWaitlist
                    userPermissions={permissions}
                    onRefreshData={refreshAllData}
                  />
                )}

                {activeTab === 'calendar' && (
                  <AdminCalendar
                    bookings={bookings}
                    onSelectBooking={() => navigateToTab('bookings')}
                  />
                )}

                {activeTab === 'floor' && (
                  <AdminLiveFloor
                    userPermissions={permissions}
                    onOpenWalkIn={() => setIsWalkInOpen(true)}
                    onRefreshBookings={refreshAllData}
                  />
                )}

                {activeTab === 'customers' && (
                  <AdminCustomers canUnblock={hasPermission('EDIT_BOOKING')} />
                )}

                {activeTab === 'referrals' && <AdminReferrals />}

                {activeTab === 'memberships' && <AdminMemberships />}

                {activeTab === 'advertising' && <AdminAdvertising />}

                {activeTab === 'site_images' && (
                  <AdminImageManagement currentUser={currentUser} />
                )}

                {activeTab === 'games' && (
                  <AdminGames
                    games={games}
                    experiences={experiences}
                    onRefresh={refreshAllData}
                  />
                )}

                {activeTab === 'experiences' && (
                  <AdminExperiences
                    experiences={experiences}
                    onRefresh={refreshAllData}
                  />
                )}

                {(activeTab === 'snacks' || activeTab === 'inventory') && (
                  <AdminSnacksInventory
                    snacks={snacks}
                    snacksSummary={stats?.snacksSummary}
                    initialSubTab={activeTab === 'inventory' ? 'inventory' : snacksInitialSubTab}
                    onRefresh={refreshAllData}
                  />
                )}

                {activeTab === 'equipment' && (
                  <AdminEquipment
                    experiences={experiences}
                    onRefresh={refreshAllData}
                  />
                )}

                {activeTab === 'pricing' && (
                  <AdminPricing
                    pricingTiers={pricingTiers}
                    onRefresh={refreshAllData}
                  />
                )}

                {activeTab === 'users' && (
                  <AdminUsers
                    currentUser={currentUser}
                    onRefreshCurrentUser={refreshAllData}
                  />
                )}

                {activeTab === 'notifications' && (
                  <AdminNotifications
                    initialSubTab={notifInitialSubTab}
                    onNavigateTab={(tab) => navigateToTab(tab as AdminTab)}
                    onNotificationsUpdated={refreshAllData}
                  />
                )}

                {activeTab === 'security' && (
                  <AdminSecurityMonitor
                    currentUser={currentUser}
                    userPermissions={permissions}
                    onUserUpdated={refreshAllData}
                  />
                )}

                {activeTab === 'audit' && <AdminAuditLog currentUserName={displayName} />}

                {activeTab === 'settings' && (
                  <AdminSettings
                    settings={settings}
                    onRefresh={refreshAllData}
                    canManageStore={hasPermission('MANAGE_SETTINGS')}
                    onNavigateBookings={() => navigateToTab('bookings')}
                  />
                )}
              </>
            )}
          </div>
        </main>
      </div>

      {/* Inline Rejection Reason Dialog (replaces window.prompt) */}
      {rejectingBookingId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-booking-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
          onClick={() => {
            setRejectingBookingId(null);
            setRejectReason('');
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id="reject-booking-title"
              className="font-display text-lg font-bold text-[#0F172A]"
            >
              Reject booking request
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              The reserved slot will be released immediately. Add an optional note for the guest.
            </p>
            <form onSubmit={handleConfirmRejectBooking} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="reject-reason-input"
                  className="block text-[13px] font-medium text-slate-700 mb-1.5"
                >
                  Reason (optional)
                </label>
                <input
                  id="reject-reason-input"
                  type="text"
                  autoFocus
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Slot unavailable for maintenance"
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#EAB308] focus:ring-2 focus:ring-[#FACC15]/25 focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRejectingBookingId(null);
                    setRejectReason('');
                  }}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-[#0F172A] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Cancel
                </button>
                <HoldToConfirmButton
                  disabled={isRejecting}
                  isSubmitting={isRejecting}
                  durationMs={1050}
                  variant="danger"
                  label="Hold to reject booking"
                  holdingLabel="Keep holding…"
                  earlyReleaseLabel="Hold longer"
                  submittingLabel="Rejecting..."
                  onConfirm={executeRejectBooking}
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Global Walk-In Booking Modal */}
      <AdminWalkInModal
        isOpen={isWalkInOpen}
        onClose={() => setIsWalkInOpen(false)}
        onSuccess={() => {
          setIsWalkInOpen(false);
          refreshAllData();
        }}
        experiences={experiences}
        games={games.filter((g) => g.isActive && !g.isArchived)}
        snacks={snacks}
      />

      {/* Live Real-Time Admin Notification Toast */}
      {liveAlert && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed bottom-4 right-4 z-[90] w-[min(380px,calc(100vw-2rem))] rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <div
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
                  liveAlert.priority === 'critical'
                    ? 'border-rose-200 bg-rose-50 text-rose-600'
                    : 'border-amber-200 bg-amber-50 text-amber-700'
                }`}
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-xs font-bold text-[#0F172A] leading-snug">
                  {liveAlert.title}
                </p>
                {liveAlert.message && (
                  <p className="line-clamp-3 whitespace-pre-line text-xs text-slate-600 leading-relaxed">
                    {liveAlert.message}
                  </p>
                )}
                <div className="flex items-center gap-2 pt-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const openInbox =
                        liveAlert.type === 'customer_message' ||
                        liveAlert.type === 'privacy_request' ||
                        liveAlert.relatedRecordType === 'inquiry' ||
                        liveAlert.relatedRecordType === 'privacy';
                      setNotifInitialSubTab(openInbox ? 'inbox' : 'feed');
                      navigateToTab('notifications');
                      setLiveAlert(null);
                    }}
                    className="rounded-lg bg-[#FACC15] px-3 py-1 text-xs font-bold text-[#0F172A] transition-colors hover:bg-[#EAB308] cursor-pointer"
                  >
                    {liveAlert.type === 'customer_message' || liveAlert.type === 'privacy_request'
                      ? 'Open Inbox'
                      : 'View Alert'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLiveAlert(null)}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLiveAlert(null)}
              aria-label="Dismiss notification"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
      {/* First-Login-Only Celebration (rendered strictly once on initial staff/admin sign-in) */}
      <ConfirmationCelebration
        event={celebrationEvent}
        onDone={() => {
          setCelebrationEvent(null);
          onFirstLoginCelebrationDone?.();
        }}
      />
    </div>
  );
};
