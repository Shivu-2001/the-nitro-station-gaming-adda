import React, { useState, useEffect } from 'react';
import {
  Bell,
  Check,
  Clock,
  Calendar,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  ShoppingBag,
  Shield,
  RefreshCw,
  Smartphone,
  Sliders,
  Lock,
  X,
  CreditCard,
  ChevronRight,
  Sparkles,
  Trash2,
  MessageSquare,
  ShieldAlert
} from 'lucide-react';
import { SystemNotification, DeviceToken, NotificationPreference } from '../../../shared/types';
import { adminApi } from '../../services/api';
import { formatDateIN, formatDateTimeIN } from '../../utils/financeExport';
import { HoldToConfirmButton } from '../ui/hold-to-confirm-button';

interface ContactInquiryItem {
  id: string;
  name: string;
  contact: string;
  message: string;
  ageConsentConfirmed: boolean;
  status: 'open' | 'resolved';
  createdAt: string;
}

interface DeletionRequestItem {
  id: string;
  ticketCode: string;
  name: string;
  contact: string;
  reason: string;
  status: 'pending' | 'processing' | 'completed' | 'declined';
  requestedAt: string;
  updatedAt?: string;
}

interface AdminNotificationsProps {
  onSelectBooking?: (bookingId: string) => void;
  onNavigateTab?: (tab: string) => void;
  onNotificationsUpdated?: () => void;
  initialSubTab?: 'feed' | 'inbox' | 'fcm' | 'preferences';
}

export const AdminNotifications: React.FC<AdminNotificationsProps> = ({
  onSelectBooking,
  onNavigateTab,
  onNotificationsUpdated,
  initialSubTab,
}) => {
  const [activeTab, setActiveTab] = useState<'feed' | 'inbox' | 'fcm' | 'preferences'>(initialSubTab || 'feed');
  const [inquiries, setInquiries] = useState<ContactInquiryItem[]>([]);
  const [deletionRequests, setDeletionRequests] = useState<DeletionRequestItem[]>([]);
  const [inboxLoading, setInboxLoading] = useState(false);

  useEffect(() => {
    if (initialSubTab) {
      setActiveTab(initialSubTab);
    }
  }, [initialSubTab]);

  // Notifications State
  const [notifications, setNotifications] = useState<SystemNotification[]>([]);
  const [filterPriority, setFilterPriority] = useState<string>('all');
  const [filterType, setFilterType] = useState<string>('all');
  const [unreadOnly, setUnreadOnly] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Test Notification Modal
  const [isTestModalOpen, setIsTestModalOpen] = useState(false);
  const [testTitle, setTestTitle] = useState('New Booking Received (Test)');
  const [testMessage, setTestMessage] = useState('Booking ID: TNS-15122026-999 | Experience: PS5 Gaming | Players: 2 | Status: Pending Staff Review');
  const [testPriority, setTestPriority] = useState<'normal' | 'important' | 'critical'>('important');
  const [isSendingTest, setIsSendingTest] = useState(false);

  // FCM Device Tokens State
  const [deviceTokens, setDeviceTokens] = useState<DeviceToken[]>([]);
  const [pushPermissionStatus, setPushPermissionStatus] = useState<string>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [pushFeedback, setPushFeedback] = useState<string>('');

  // Preferences State
  const [preferences, setPreferences] = useState<NotificationPreference | null>(null);
  const [isSavingPrefs, setIsSavingPrefs] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState('');

  // Lock body scroll on modal
  useEffect(() => {
    if (isTestModalOpen) {
      document.body.classList.add('modal-open');
    } else {
      document.body.classList.remove('modal-open');
    }
    return () => {
      document.body.classList.remove('modal-open');
    };
  }, [isTestModalOpen]);

  // Load Notifications
  const loadNotifs = async () => {
    try {
      setIsLoading(true);
      const data = await adminApi.getNotifications({
        unreadOnly,
        priority: filterPriority !== 'all' ? filterPriority : undefined,
        type: filterType !== 'all' ? filterType : undefined
      });
      setNotifications(data || []);
    } catch (err) {
      console.error('Failed to load notifications:', err);
    } finally {
      setIsLoading(false);
    }
  };

  // Load FCM Tokens
  const loadDeviceTokens = async () => {
    try {
      const tokens = await adminApi.getDeviceTokens();
      setDeviceTokens(tokens || []);
    } catch (err) {
      console.error('Failed to load device tokens:', err);
    }
  };

  // Load Preferences
  const loadPreferences = async () => {
    try {
      const prefs = await adminApi.getNotificationPreferences();
      setPreferences(prefs);
    } catch (err) {
      console.error('Failed to load preferences:', err);
    }
  };

  // Load Customer Inquiries & Privacy Deletion Requests
  const loadInbox = async () => {
    try {
      setInboxLoading(true);
      const data = await adminApi.getPrivacyRequests();
      setInquiries(Array.isArray(data?.contactInquiries) ? data.contactInquiries : []);
      setDeletionRequests(Array.isArray(data?.dataDeletionRequests) ? data.dataDeletionRequests : []);
    } catch (err) {
      console.error('Failed to load customer messages & privacy requests:', err);
    } finally {
      setInboxLoading(false);
    }
  };

  const handleToggleInquiryStatus = async (item: ContactInquiryItem) => {
    const nextStatus: 'open' | 'resolved' = item.status === 'open' ? 'resolved' : 'open';
    try {
      const updated = await adminApi.updateContactInquiryStatus(item.id, nextStatus);
      setInquiries((prev) => prev.map((r) => (r.id === item.id ? updated : r)));
    } catch (err) {
      console.error(err);
    }
  };

  const handleUpdateDeletionStatus = async (
    item: DeletionRequestItem,
    nextStatus: DeletionRequestItem['status']
  ) => {
    try {
      const updated = await adminApi.updateDeletionRequestStatus(item.id, nextStatus);
      setDeletionRequests((prev) => prev.map((r) => (r.id === item.id ? updated : r)));
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadNotifs();
    loadInbox();
    loadDeviceTokens();
    loadPreferences();

    const interval = setInterval(() => {
      loadNotifs();
      loadInbox();
    }, 8000);

    return () => clearInterval(interval);
  }, [filterPriority, filterType, unreadOnly]);

  // Handle Mark Single Read
  const handleMarkRead = async (id: string) => {
    try {
      await adminApi.markNotificationRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
      onNotificationsUpdated?.();
    } catch (err) {
      console.error(err);
    }
  };

  // Handle Mark All Read
  const handleMarkAllRead = async () => {
    try {
      await adminApi.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      onNotificationsUpdated?.();
    } catch (err) {
      console.error(err);
    }
  };

  // Send Test Notification
  const handleSendTestNotification = async () => {
    try {
      setIsSendingTest(true);
      await adminApi.sendTestNotification(testTitle, testMessage, testPriority);
      setIsTestModalOpen(false);
      await loadNotifs();
      onNotificationsUpdated?.();
    } catch (err) {
      console.error(err);
    } finally {
      setIsSendingTest(false);
    }
  };

  // Register Current Browser for Push
  const handleRequestPushPermission = async () => {
    if (!('Notification' in window)) {
      setPushFeedback('This browser does not support desktop push notifications.');
      return;
    }
    const perm = await Notification.requestPermission();
    setPushPermissionStatus(perm);

    if (perm === 'granted') {
      const mockToken = `fcm_token_${Math.random().toString(36).substring(2, 10)}_${Date.now()}`;
      const userAgent = navigator.userAgent;
      const deviceName = userAgent.includes('Mobile') ? 'Mobile Browser' : 'Desktop Admin Console';
      await adminApi.registerDeviceToken(mockToken, deviceName, 'web');
      loadDeviceTokens();
      setPushFeedback('Device registered for real-time push alerts.');
      new Notification('The Nitro Station Push Enabled', {
        body: 'You will receive real-time alerts for new bookings and critical updates.',
        icon: '/favicon.ico'
      });
    } else {
      setPushFeedback('Browser notification permission was not granted.');
    }
  };

  // Deregister Device Token
  const handleRemoveDeviceToken = async (token: string) => {
    try {
      await adminApi.removeDeviceToken(token);
      loadDeviceTokens();
      setPushFeedback('Device unregistered from push alerts.');
    } catch (err) {
      console.error(err);
    }
  };

  // Save Preferences
  const handleSavePreferences = async () => {
    if (!preferences) return;
    try {
      setIsSavingPrefs(true);
      const updated = await adminApi.updateNotificationPreferences(preferences);
      setPreferences(updated);
      setSaveSuccessMsg('Notification preferences updated successfully!');
      setTimeout(() => setSaveSuccessMsg(''), 4000);
    } catch (err) {
      console.error(err);
    } finally {
      setIsSavingPrefs(false);
    }
  };

  // Notification Icon Helper
  const getIcon = (type?: string, priority?: string) => {
    if (priority === 'critical') {
      return <AlertCircle className="w-4 h-4 text-rose-600" />;
    }
    switch (type) {
      case 'new_booking':
        return <Calendar className="w-4 h-4 text-emerald-600" />;
      case 'booking_accepted':
        return <CheckCircle2 className="w-4 h-4 text-emerald-600" />;
      case 'booking_rejected':
      case 'cancellation':
      case 'booking_cancelled':
        return <AlertTriangle className="w-4 h-4 text-rose-600" />;
      case 'alternative_suggested':
      case 'alternative_accepted':
      case 'alternative_declined':
        return <Clock className="w-4 h-4 text-[#b45309]" />;
      case 'check_in':
        return <CheckCircle2 className="w-4 h-4 text-[#b45309]" />;
      case 'session_ending':
      case 'session_ended':
      case 'session_started':
        return <Clock className="w-4 h-4 text-amber-600" />;
      case 'low_stock':
      case 'out_of_stock':
        return <ShoppingBag className="w-4 h-4 text-orange-600" />;
      case 'payment_received':
      case 'refund_recorded':
        return <CreditCard className="w-4 h-4 text-emerald-600" />;
      case 'daily_closing':
        return <Lock className="w-4 h-4 text-[#b45309]" />;
      case 'security_alert':
        return <Shield className="w-4 h-4 text-rose-600" />;
      case 'customer_message':
        return <MessageSquare className="w-4 h-4 text-sky-600" />;
      case 'privacy_request':
        return <ShieldAlert className="w-4 h-4 text-rose-600" />;
      default:
        return <Bell className="w-4 h-4 text-[#b45309]" />;
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;
  const openInquiriesCount = inquiries.filter((i) => i.status === 'open').length;
  const pendingDeletionsCount = deletionRequests.filter(
    (d) => d.status === 'pending' || d.status === 'processing'
  ).length;
  const totalOpenInboxCount = openInquiriesCount + pendingDeletionsCount;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight">
              Notifications
            </h1>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-500 text-white">
                {unreadCount} Unread
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Real-time alerts for bookings, sessions, payments, stock, and store operations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Mark All Read</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsTestModalOpen(true)}
            className="px-3 py-1.5 rounded-xl text-xs font-bold text-[#171717] bg-[#f4f4f5] hover:bg-[#f4f4f5] border border-neutral-900/[0.10] flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Send Test Alert</span>
          </button>

          <button
            type="button"
            onClick={() => {
              loadNotifs();
            }}
            className="p-2 rounded-xl text-slate-500 hover:text-[#171717] hover:bg-slate-100 border border-slate-200 cursor-pointer flex items-center justify-center transition-colors"
            title="Refresh feed"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-[#b45309]' : ''}`} />
          </button>
        </div>
      </div>

      {/* Sub Navigation Tabs */}
      <div className="flex border-b border-slate-200 gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setActiveTab('feed')}
          className={`px-4 py-2.5 text-xs font-bold rounded-xl border transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'feed'
              ? 'bg-[#FACC15] text-[#0F172A] border-[#EAB308] font-semibold shadow-xs'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Bell className="w-3.5 h-3.5" />
          <span>Activity Feed</span>
          {unreadCount > 0 && (
            <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-semibold ${
              activeTab === 'feed' ? 'bg-rose-500 text-white' : 'bg-rose-100 text-rose-700'
            }`}>
              {unreadCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('inbox');
            loadInbox();
          }}
          className={`px-4 py-2.5 text-xs font-bold rounded-xl border transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'inbox'
              ? 'bg-[#FACC15] text-[#0F172A] border-[#EAB308] font-semibold shadow-xs'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Messages &amp; Privacy</span>
          {totalOpenInboxCount > 0 && (
            <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-semibold ${
              activeTab === 'inbox' ? 'bg-rose-500 text-white' : 'bg-sky-100 text-sky-800'
            }`}>
              {totalOpenInboxCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('fcm')}
          className={`px-4 py-2.5 text-xs font-bold rounded-xl border transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'fcm'
              ? 'bg-[#FACC15] text-[#0F172A] border-[#EAB308] font-semibold shadow-xs'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span>Push Devices</span>
          <span className="text-[10px] px-1.5 py-0.2 rounded-full font-bold bg-[#f4f4f5] text-[#171717]">
            {deviceTokens.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('preferences')}
          className={`px-4 py-2.5 text-xs font-bold rounded-xl border transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'preferences'
              ? 'bg-[#FACC15] text-[#0F172A] border-[#EAB308] font-semibold shadow-xs'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>Preferences</span>
        </button>
      </div>

      {/* TAB 1: NOTIFICATIONS FEED */}
      {activeTab === 'feed' && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setUnreadOnly(!unreadOnly)}
                className={`px-3 py-1.5 rounded-xl font-bold transition-colors cursor-pointer ${
                  unreadOnly
                    ? 'bg-[#FACC15] text-[#0F172A] font-semibold shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Unread Only ({unreadCount})
              </button>

              <select
                value={filterPriority}
                onChange={(e) => setFilterPriority(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-slate-700 font-semibold focus:outline-none"
              >
                <option value="all">All Priorities</option>
                <option value="critical">Critical Only</option>
                <option value="important">Important Only</option>
                <option value="normal">Normal Only</option>
              </select>

              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-slate-700 font-semibold focus:outline-none"
              >
                <option value="all">All Types</option>
                <option value="customer_message">Customer Messages</option>
                <option value="privacy_request">Data Deletion Requests</option>
                <option value="new_booking">Bookings</option>
                <option value="session_ending">Session Countdown</option>
                <option value="payment_received">Payments &amp; Refunds</option>
                <option value="low_stock">Snacks Inventory</option>
                <option value="daily_closing">Daily Closing</option>
                <option value="security_alert">Security Alerts</option>
              </select>
            </div>

            <span className="text-slate-400 text-[11px] font-medium">
              Showing {notifications.length} notifications
            </span>
          </div>

          {/* Notification List */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden divide-y divide-slate-100">
            {notifications.length === 0 ? (
              <div className="py-16 text-center text-slate-400 text-xs">
                <Bell className="w-8 h-8 text-slate-300 mx-auto mb-2 opacity-60" />
                <p className="font-bold text-slate-600">No notifications match your current filter.</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Alerts trigger automatically across all operational events.</p>
              </div>
            ) : (
              notifications.map((n) => {
                const isCritical = n.priority === 'critical';
                const isImportant = n.priority === 'important';

                return (
                  <div
                    key={n.id}
                    className={`p-4 sm:p-5 flex items-start justify-between gap-4 transition-colors ${
                      n.read ? 'bg-white hover:bg-slate-50/80' : 'bg-[#f4f4f5] hover:bg-[#f4f4f5]'
                    } ${isCritical ? 'border-l-4 border-l-rose-500' : isImportant ? 'border-l-4 border-l-amber-500' : ''}`}
                  >
                    <div className="flex items-start gap-3.5">
                      <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 shadow-2xs mt-0.5 ${
                        isCritical
                          ? 'bg-rose-50 border-rose-200'
                          : isImportant
                          ? 'bg-amber-50 border-amber-200'
                          : 'bg-white border-slate-200'
                      }`}>
                        {getIcon(n.type, n.priority)}
                      </div>

                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs sm:text-sm font-bold text-slate-900 tracking-tight">
                            {n.title}
                          </span>

                          {!n.read && (
                            <span className="w-2 h-2 rounded-full bg-[#EAB308] shrink-0" />
                          )}

                          {/* Priority badge */}
                          {isCritical && (
                            <span className="text-[10px] font-semibold uppercase px-2 py-0.2 rounded-md bg-rose-100 text-rose-700 border border-rose-200">
                              Critical
                            </span>
                          )}
                          {isImportant && (
                            <span className="text-[10px] font-bold uppercase px-2 py-0.2 rounded-md bg-amber-100 text-amber-800 border border-amber-200">
                              Important
                            </span>
                          )}

                          {/* Channel Badge */}
                          <span className="text-[10px] font-semibold px-2 py-0.2 rounded-md bg-slate-100 text-slate-600 border border-slate-200">
                            {n.channel === 'whatsapp' ? 'WhatsApp' : n.channel === 'fcm' ? 'FCM Push' : 'Multi-Channel'}
                          </span>
                        </div>

                        {/* Formatted Message */}
                        <div className="text-xs text-slate-600 whitespace-pre-line leading-relaxed font-sans">
                          {n.message}
                        </div>

                        {/* Metadata Footer */}
                        <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-400 font-mono">
                          <span>
                            {n.createdAt ? formatDateTimeIN(n.createdAt) : 'Just now'}
                          </span>

                          {n.relatedRecordId && (
                            <span className="text-slate-400">
                              Ref: {n.relatedRecordId}
                            </span>
                          )}

                          {n.recipientPhone && (
                            <span className="text-emerald-600 font-semibold">
                              To: {n.recipientPhone}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right action buttons */}
                    <div className="flex flex-col sm:flex-row items-end sm:items-center gap-2 shrink-0">
                      {n.relatedRecordType === 'booking' && onNavigateTab && (
                        <button
                          type="button"
                          onClick={() => {
                            if (onSelectBooking && n.relatedRecordId) onSelectBooking(n.relatedRecordId);
                            onNavigateTab('bookings');
                          }}
                          className="px-2.5 py-1 rounded-lg text-xs font-bold text-[#171717] bg-[#f4f4f5] hover:bg-[#f4f4f5] border border-neutral-900/[0.10] flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <span>Review</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {n.relatedRecordType === 'snack' && onNavigateTab && (
                        <button
                          type="button"
                          onClick={() => onNavigateTab('snacks')}
                          className="px-2.5 py-1 rounded-lg text-xs font-bold text-orange-700 bg-orange-50 hover:bg-orange-100 border border-orange-200 flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <span>Inventory</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {n.relatedRecordType === 'closing' && onNavigateTab && (
                        <button
                          type="button"
                          onClick={() => onNavigateTab('closing')}
                          className="px-2.5 py-1 rounded-lg text-xs font-bold text-[#171717] bg-[#f4f4f5] hover:bg-[#f4f4f5] border border-neutral-900/[0.10] flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <span>Closing</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {(n.relatedRecordType === 'inquiry' ||
                        n.relatedRecordType === 'privacy' ||
                        n.type === 'customer_message' ||
                        n.type === 'privacy_request') && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('inbox');
                            loadInbox();
                          }}
                          className="px-2.5 py-1 rounded-lg text-xs font-bold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <span>Open Inbox</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {!n.read && (
                        <button
                          type="button"
                          onClick={() => handleMarkRead(n.id)}
                          className="px-2.5 py-1 rounded-lg text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer flex items-center gap-1"
                        >
                          <Check className="w-3 h-3" />
                          <span>Mark Read</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 1B: CUSTOMER MESSAGES & PRIVACY REQUESTS INBOX */}
      {activeTab === 'inbox' && (
        <div className="space-y-6">
          {/* Customer Messages from About Us / Contact */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Customer Messages ({inquiries.length})
                </h2>
                <p className="text-[11px] text-slate-500">
                  Messages submitted from the public About us &amp; Contact forms.
                </p>
              </div>
              <button
                type="button"
                onClick={loadInbox}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                title="Refresh messages"
              >
                <RefreshCw className={`w-4 h-4 ${inboxLoading ? 'animate-spin text-[#b45309]' : ''}`} />
              </button>
            </div>

            {inquiries.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-xs">
                <MessageSquare className="w-7 h-7 mx-auto mb-2 opacity-50" />
                <p className="font-semibold text-slate-600">No customer messages yet.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {inquiries.map((item) => (
                  <div
                    key={item.id}
                    className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 ${
                      item.status === 'open' ? 'bg-sky-50/40' : 'bg-white'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{item.name}</span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                            item.status === 'open'
                              ? 'bg-sky-100 text-sky-800 border-sky-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {item.status === 'open' ? 'Open' : 'Resolved'}
                        </span>
                      </div>
                      <p className="text-xs font-mono text-slate-600">{item.contact}</p>
                      <p className="text-xs sm:text-[13px] text-slate-800 whitespace-pre-line leading-relaxed">
                        {item.message}
                      </p>
                      <p className="text-[11px] font-mono text-slate-400">
                        {formatDateTimeIN(item.createdAt)} · Ref: {item.id}
                      </p>
                    </div>

                    <div className="shrink-0 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleInquiryStatus(item)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                          item.status === 'open'
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                        }`}
                      >
                        {item.status === 'open' ? 'Mark Resolved' : 'Reopen'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Data Deletion Tickets */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100">
              <h2 className="text-sm font-bold text-slate-900">
                Data Deletion Requests ({deletionRequests.length})
              </h2>
              <p className="text-[11px] text-slate-500">
                Self-service privacy erasure tickets. Respond within 7 business days.
              </p>
            </div>

            {deletionRequests.length === 0 ? (
              <div className="py-10 text-center text-slate-400 text-xs">
                <ShieldAlert className="w-7 h-7 mx-auto mb-2 opacity-50" />
                <p className="font-semibold text-slate-600">No data deletion requests pending.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {deletionRequests.map((reqItem) => (
                  <div
                    key={reqItem.id}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-rose-700">
                          {reqItem.ticketCode}
                        </span>
                        <span className="text-sm font-bold text-slate-900">{reqItem.name}</span>
                      </div>
                      <p className="text-xs font-mono text-slate-600">{reqItem.contact}</p>
                      <p className="text-xs text-slate-700 whitespace-pre-line">{reqItem.reason}</p>
                      <p className="text-[11px] font-mono text-slate-400">
                        Requested: {formatDateTimeIN(reqItem.requestedAt)}
                      </p>
                    </div>

                    <select
                      aria-label={`Status for ${reqItem.ticketCode}`}
                      value={reqItem.status}
                      onChange={(e) =>
                        handleUpdateDeletionStatus(
                          reqItem,
                          e.target.value as DeletionRequestItem['status']
                        )
                      }
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 shrink-0"
                    >
                      <option value="pending">Pending</option>
                      <option value="processing">Processing</option>
                      <option value="completed">Completed</option>
                      <option value="declined">Declined</option>
                    </select>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: FCM PUSH DEVICES */}
      {activeTab === 'fcm' && (
        <div className="space-y-6">
          {pushFeedback && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-center justify-between">
              <span>{pushFeedback}</span>
              <button
                type="button"
                onClick={() => setPushFeedback('')}
                className="text-amber-700 hover:text-amber-950 cursor-pointer"
                aria-label="Dismiss message"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {/* Push Status Banner */}
          <div className="bg-white border border-slate-200 text-[#0F172A] p-5 rounded-2xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-amber-600" />
                <h3 className="font-display font-bold text-sm sm:text-base text-[#0F172A]">Firebase Cloud Messaging (FCM) Push Service</h3>
              </div>
              <p className="text-xs text-slate-600 max-w-xl">
                Staff devices receive high-priority push notifications for new website bookings, 10-minute session countdowns, customer arrivals, and critical system alerts.
              </p>
            </div>

            <button
              type="button"
              onClick={handleRequestPushPermission}
              className="px-4 py-2.5 rounded-lg bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] text-xs font-semibold transition-colors cursor-pointer shadow-xs whitespace-nowrap shrink-0 flex items-center gap-2"
            >
              <Bell className="w-4 h-4" />
              <span>{pushPermissionStatus === 'granted' ? 'Device Registered (Re-sync)' : 'Enable Browser Push Alerts'}</span>
            </button>
          </div>

          {/* Devices Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-slate-900">Registered Staff Devices ({deviceTokens.length})</h3>
                <span className="text-[11px] text-slate-400">Tokens are securely stored and validated server-side.</span>
              </div>
              <button
                type="button"
                onClick={loadDeviceTokens}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                title="Refresh devices"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 border-b border-slate-100 text-[10px] uppercase font-bold text-slate-400">
                  <tr>
                    <th className="p-3.5">Device Name</th>
                    <th className="p-3.5">Platform</th>
                    <th className="p-3.5">Device Token Reference</th>
                    <th className="p-3.5">Registered</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {deviceTokens.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400 text-xs">
                        No devices currently registered for FCM push. Click "Enable Browser Push Alerts" to register this device.
                      </td>
                    </tr>
                  ) : (
                    deviceTokens.map((dev) => (
                      <tr key={dev.id} className="hover:bg-slate-50 transition-colors">
                        <td className="p-3.5 font-bold text-slate-800">
                          {dev.deviceName || 'Admin Station Console'}
                        </td>
                        <td className="p-3.5">
                          <span className="px-2 py-0.5 rounded-md font-mono text-[10px] font-bold uppercase bg-slate-100 text-slate-700">
                            {dev.platform}
                          </span>
                        </td>
                        <td className="p-3.5 font-mono text-[11px] text-slate-500">
                          {dev.token.substring(0, 24)}...
                        </td>
                        <td className="p-3.5 text-slate-500">
                          {formatDateIN(dev.createdAt)}
                        </td>
                        <td className="p-3.5">
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            Active
                          </span>
                        </td>
                        <td className="p-3.5 text-right">
                          <HoldToConfirmButton
                            size="sm"
                            variant="danger"
                            durationMs={1150}
                            label="Hold to delete"
                            holdingLabel="Keep holding…"
                            earlyReleaseLabel="Hold longer"
                            icon={<Trash2 className="w-3 h-3" aria-hidden="true" />}
                            onConfirm={() => handleRemoveDeviceToken(dev.token)}
                            className="shrink-0 whitespace-nowrap"
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: NOTIFICATION PREFERENCES */}
      {activeTab === 'preferences' && preferences && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-6 max-w-4xl">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 tracking-tight">Notification Channels & Event Subscriptions</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Customize which operational alerts are dispatched to your account. Security alerts cannot be disabled per store policy.
            </p>
          </div>

          {saveSuccessMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{saveSuccessMsg}</span>
            </div>
          )}

          {/* Delivery Channels */}
          <div className="space-y-3 border-b border-slate-100 pb-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Delivery Channels</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="p-3 rounded-xl border border-slate-200 flex items-center justify-between cursor-pointer hover:bg-slate-50 transition-colors">
                <span className="text-xs font-bold text-slate-800">In-App Dashboard Feed</span>
                <input
                  type="checkbox"
                  checked={preferences.channels?.inApp ?? true}
                  onChange={(e) =>
                    setPreferences({
                      ...preferences,
                      channels: { ...preferences.channels, inApp: e.target.checked }
                    })
                  }
                  className="w-4 h-4 accent-amber-600"
                />
              </label>

              <label className="p-3 rounded-xl border border-slate-200 flex items-center justify-between cursor-pointer hover:bg-slate-50 transition-colors">
                <span className="text-xs font-bold text-slate-800">Browser Push Notifications</span>
                <input
                  type="checkbox"
                  checked={preferences.channels?.fcmPush ?? true}
                  onChange={(e) =>
                    setPreferences({
                      ...preferences,
                      channels: { ...preferences.channels, fcmPush: e.target.checked }
                    })
                  }
                  className="w-4 h-4 accent-amber-600"
                />
              </label>
            </div>
          </div>

          {/* Category Subscriptions */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Event Subscriptions</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="p-3 rounded-xl border border-slate-200 flex items-center justify-between cursor-pointer hover:bg-slate-50">
                <div>
                  <span className="font-bold text-slate-800 block">New Online Bookings</span>
                  <span className="text-[11px] text-slate-400">Triggered whenever a customer reserves a slot</span>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.newBooking}
                  onChange={(e) => setPreferences({ ...preferences, newBooking: e.target.checked })}
                  className="w-4 h-4 accent-indigo-600"
                />
              </label>

              <label className="p-3 rounded-xl border border-slate-200 flex items-center justify-between cursor-pointer hover:bg-slate-50">
                <div>
                  <span className="font-bold text-slate-800 block">Booking Confirmations</span>
                  <span className="text-[11px] text-slate-400">When staff accepts or customer accepts an alternative slot</span>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.bookingConfirmation}
                  onChange={(e) => setPreferences({ ...preferences, bookingConfirmation: e.target.checked })}
                  className="w-4 h-4 accent-indigo-600"
                />
              </label>

              <label className="p-3 rounded-xl border border-slate-200 flex items-center justify-between cursor-pointer hover:bg-slate-50">
                <div>
                  <span className="font-bold text-slate-800 block">Cancellations & Rejections</span>
                  <span className="text-[11px] text-slate-400">Customer cancellations, admin rejections, or no-show updates</span>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.cancellation}
                  onChange={(e) => setPreferences({ ...preferences, cancellation: e.target.checked })}
                  className="w-4 h-4 accent-indigo-600"
                />
              </label>

              <label className="p-3 rounded-xl border border-slate-200 flex items-center justify-between cursor-pointer hover:bg-slate-50">
                <div>
                  <span className="font-bold text-slate-800 block">10-Minute Session Warning</span>
                  <span className="text-[11px] text-slate-400">Operational alerts before a customer's booked duration runs out</span>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.sessionWarning}
                  onChange={(e) => setPreferences({ ...preferences, sessionWarning: e.target.checked })}
                  className="w-4 h-4 accent-indigo-600"
                />
              </label>

              <label className="p-3 rounded-xl border border-slate-200 flex items-center justify-between cursor-pointer hover:bg-slate-50">
                <div>
                  <span className="font-bold text-slate-800 block">Payments & Refunds</span>
                  <span className="text-[11px] text-slate-400">Recorded cash/UPI settlements or processed customer refunds</span>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.payment}
                  onChange={(e) => setPreferences({ ...preferences, payment: e.target.checked })}
                  className="w-4 h-4 accent-indigo-600"
                />
              </label>

              <label className="p-3 rounded-xl border border-slate-200 flex items-center justify-between cursor-pointer hover:bg-slate-50">
                <div>
                  <span className="font-bold text-slate-800 block">Low Stock & Out-of-Stock</span>
                  <span className="text-[11px] text-slate-400">When café snacks or energy drinks hit reorder thresholds</span>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.inventory}
                  onChange={(e) => setPreferences({ ...preferences, inventory: e.target.checked })}
                  className="w-4 h-4 accent-indigo-600"
                />
              </label>

              <label className="p-3 rounded-xl border border-slate-200 flex items-center justify-between cursor-pointer hover:bg-slate-50">
                <div>
                  <span className="font-bold text-slate-800 block">Daily Business Closing</span>
                  <span className="text-[11px] text-slate-400">Summary when daily register is finalized and closed</span>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.dailyClosing}
                  onChange={(e) => setPreferences({ ...preferences, dailyClosing: e.target.checked })}
                  className="w-4 h-4 accent-indigo-600"
                />
              </label>

              <label className="p-3 rounded-xl border border-slate-200 flex items-center justify-between bg-slate-50 cursor-not-allowed">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-slate-800 block">Security & Access Alerts</span>
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-rose-100 text-rose-700">Policy Required</span>
                  </div>
                  <span className="text-[11px] text-slate-400">Failed logins, lockouts, password resets, role changes</span>
                </div>
                <input
                  type="checkbox"
                  checked={true}
                  disabled={true}
                  className="w-4 h-4 accent-rose-600 cursor-not-allowed"
                />
              </label>
            </div>
          </div>

          <div className="flex justify-end pt-4 border-t border-slate-100">
            <button
              type="button"
              disabled={isSavingPrefs}
              onClick={handleSavePreferences}
              className="px-5 py-2.5 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] text-xs font-bold transition-colors cursor-pointer shadow-sm disabled:opacity-50"
            >
              {isSavingPrefs ? 'Saving Settings...' : 'Save Notification Preferences'}
            </button>
          </div>
        </div>
      )}

      {/* TEST NOTIFICATION MODAL */}
      {isTestModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md"
          onClick={() => setIsTestModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl p-5 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Send Test Alert</h3>
              <button
                type="button"
                onClick={() => setIsTestModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-bold mb-1">Notification Title</label>
                <input
                  type="text"
                  value={testTitle}
                  onChange={(e) => setTestTitle(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs text-slate-900"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Message Content</label>
                <textarea
                  rows={3}
                  value={testMessage}
                  onChange={(e) => setTestMessage(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs text-slate-900"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Priority Level</label>
                <select
                  value={testPriority}
                  onChange={(e) => setTestPriority(e.target.value as any)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs text-slate-900"
                >
                  <option value="normal">Normal (Feed & In-App)</option>
                  <option value="important">Important (Yellow Banner)</option>
                  <option value="critical">Critical (High-Priority Alert)</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsTestModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSendingTest}
                onClick={handleSendTestNotification}
                className="px-4 py-2 rounded-xl text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] cursor-pointer disabled:opacity-50"
              >
                {isSendingTest ? 'Dispatching...' : 'Dispatch Alert'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
