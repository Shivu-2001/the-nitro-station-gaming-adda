import {
  BusinessSettings,
  GamingExperience,
  GameItem,
  PricingTier,
  SnackBeverageItem,
  SlotInquiry,
  AvailableTimeSlot,
  TemporaryHold,
  Booking,
  CreateHoldPayload,
  CreateBookingPayload,
  PublicAdsPayload,
  AdminAdsOverview,
  AdMonetizationConfig,
  AdCampaign,
  AdRevenueRecord,
  AdPlacementId,
  MembershipPlan,
  SiteImage,
  Customer,
  CustomerPhoneStatus,
  CustomerAuthResult,
  AdminQrLookupResult,
  AdminQrCheckInPayload,
  AdminQrCheckInResult,
  ExpenseRecord,
  PaymentRecord,
  OfferDiscount,
  PublicOffer,
  ProfitLossStatement,
  SecurityMonitoringOverview,
  StockMovement,
  FinanceDatePreset,
  RecurringExpense,
  RecurringExpenseMonthView,
  ExpenseCategoriesResponse,
  ExpenseDashboardSummary,
  UnifiedTransaction,
  FinancialAnalyticsPayload,
  AutomatedBusinessAnalysisPayload,
  FinancialPeriodSnapshot,
  FinancialPeriodType,
  StoreClosureStatusPayload,
  AffectedBookingSummary
} from '../../shared/types';
import {
  safeLocalStorageRemove,
  safeSessionStorageGet,
  safeSessionStorageRemove,
  safeSessionStorageSet,
} from '../utils/safeBrowser';

// Session/Tab identifier for cross-device & cross-tab synchronization
function getClientIdentifier(): string {
  if (typeof window === 'undefined') return 'server';
  let id = safeSessionStorageGet('tns_client_id');
  if (!id) {
    id = `client_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    safeSessionStorageSet('tns_client_id', id);
  }
  return id;
}

// In-memory customer session token (never written to localStorage/sessionStorage)
let customerAuthToken: string | null = null;

export function setCustomerAuthToken(token: string | null): void {
  customerAuthToken = token;
}

export function getCustomerAuthToken(): string | null {
  return customerAuthToken;
}

async function customerFetch(endpoint: string, options: RequestInit = {}): Promise<any> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...((options.headers as Record<string, string>) || {})
  };
  if (customerAuthToken) {
    headers['Authorization'] = `Bearer ${customerAuthToken}`;
  }
  const res = await fetch(endpoint, {
    ...options,
    headers,
    credentials: 'include'
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) {
      customerAuthToken = null;
    }
    const err: any = new Error(json.message || 'Request failed');
    err.code = json.code;
    err.status = res.status;
    throw err;
  }
  return json;
}

export const api = {
  getClientIdentifier,
  setCustomerAuthToken,
  getCustomerAuthToken,

  async getSettings(): Promise<BusinessSettings> {
    const res = await fetch('/api/settings');
    if (!res.ok) throw new Error('Failed to load business settings');
    const json = await res.json();
    return json.data;
  },

  async getExperiences(): Promise<GamingExperience[]> {
    const res = await fetch('/api/experiences');
    if (!res.ok) throw new Error('Failed to load experiences');
    const json = await res.json();
    return json.data;
  },

  async getGames(experience?: string): Promise<GameItem[]> {
    const url = experience && experience !== 'all' ? `/api/games?experience=${experience}` : '/api/games';
    const res = await fetch(url);
    if (!res.ok) throw new Error('Failed to load games');
    const json = await res.json();
    return json.data;
  },

  async getPricing(): Promise<PricingTier[]> {
    const res = await fetch('/api/pricing');
    if (!res.ok) throw new Error('Failed to load pricing');
    const json = await res.json();
    return json.data;
  },

  async getSnacks(): Promise<SnackBeverageItem[]> {
    const res = await fetch('/api/snacks');
    if (!res.ok) throw new Error('Failed to load snacks');
    const json = await res.json();
    return json.data;
  },

  async getOffers(): Promise<PublicOffer[]> {
    const res = await fetch('/api/offers');
    if (!res.ok) throw new Error('Failed to load offers');
    const json = await res.json();
    return json.data || [];
  },

  async getHeroSequence(): Promise<{ frameCount: number; frames: string[] }> {
    try {
      const res = await fetch('/api/hero-sequence');
      if (!res.ok) return { frameCount: 0, frames: [] };
      return await res.json();
    } catch {
      return { frameCount: 0, frames: [] };
    }
  },

  async getLiveStatus(): Promise<Array<{
    experienceId: string;
    experienceName: string;
    totalStations: number;
    onlineStations: number;
    availableNow: number;
    occupiedNow: number;
    reservedNow: number;
    offlineOrMaintenance: number;
  }>> {
    const res = await fetch('/api/public/live-status');
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json?.data) ? json.data : [];
  },

  async getServerTime(): Promise<{ nowIso: string; todayDate: string; currentHour: number; currentMinute: number; currentMinutes: number }> {
    const res = await fetch('/api/server-time');
    if (!res.ok) throw new Error('Failed to fetch server time');
    const json = await res.json();
    return json.data;
  },

  async getStoreStatus(): Promise<StoreClosureStatusPayload> {
    const res = await fetch('/api/public/store-status');
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch store status');
    return json.data;
  },

  async getAvailability(
    experienceId: string,
    date: string,
    durationMinutes: number,
    playersCount: number = 1,
    signal?: AbortSignal
  ): Promise<AvailableTimeSlot[]> {
    const params = new URLSearchParams({
      experienceId,
      date,
      durationMinutes: String(durationMinutes),
      playersCount: String(playersCount)
    });
    const res = await fetch(`/api/availability?${params.toString()}`, { signal });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch available time slots');
    return json.data;
  },

  async createHold(payload: CreateHoldPayload): Promise<TemporaryHold> {
    const fullPayload = {
      ...payload,
      clientIdentifier: payload.clientIdentifier || getClientIdentifier()
    };
    const res = await fetch('/api/holds', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fullPayload)
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Sorry, this time is no longer available.');
    return json.data;
  },

  async getHold(holdToken: string): Promise<{ hold: TemporaryHold; remainingSeconds: number; isExpired: boolean }> {
    const res = await fetch(`/api/holds/${holdToken}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Hold expired or invalid');
    return {
      hold: json.data,
      remainingSeconds: json.remainingSeconds,
      isExpired: json.isExpired
    };
  },

  async releaseHold(holdToken: string): Promise<boolean> {
    try {
      const res = await fetch(`/api/holds/${holdToken}/release`, { method: 'POST' });
      const json = await res.json();
      return json.released;
    } catch {
      return false;
    }
  },

  async createBooking(payload: CreateBookingPayload): Promise<Booking> {
    const res = await fetch('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to submit booking');
    return json.data;
  },

  async validateOfferCode(payload: {
    code: string;
    bookingAmount: number;
    experienceId?: string;
  }): Promise<{ code: string; title: string; discountType: 'percentage' | 'flat'; discountValue: number; discountAmount: number }> {
    const res = await fetch('/api/offers/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Invalid offer code');
    return json.data;
  },

  async submitInquiry(payload: {
    customerName: string;
    phone: string;
    experienceId?: string;
    message?: string;
  }): Promise<{ success: boolean; data: SlotInquiry; message: string }> {
    const res = await fetch('/api/inquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to submit inquiry');
    return json;
  },

  // Customer Booking Lookup & Status Tracking
  async lookupBooking(codeOrPhone: string, phoneLast4?: string): Promise<Booking> {
    const clean = codeOrPhone.trim();
    const isCode = clean.toUpperCase().startsWith('TNS-') || clean.startsWith('bk_');
    const params = new URLSearchParams();
    if (isCode) {
      params.set('code', clean);
      if (phoneLast4 && phoneLast4.trim()) {
        params.set('phoneLast4', phoneLast4.trim());
      }
    } else {
      params.set('phone', clean);
    }
    const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
    if (customerAuthToken) {
      headers['Authorization'] = `Bearer ${customerAuthToken}`;
    }
    const res = await fetch(`/api/bookings/lookup?${params.toString()}`, {
      headers,
      credentials: 'include'
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.message || 'Booking not found');
    return json.data;
  },

  async acceptAlternativeSlot(bookingId: string): Promise<Booking> {
    const json = await customerFetch(`/api/bookings/${encodeURIComponent(bookingId)}/accept-alternative`, {
      method: 'POST',
      body: JSON.stringify({})
    });
    return json.data;
  },

  async declineAlternativeSlot(bookingId: string): Promise<Booking> {
    const json = await customerFetch(`/api/bookings/${encodeURIComponent(bookingId)}/decline-alternative`, {
      method: 'POST',
      body: JSON.stringify({})
    });
    return json.data;
  },

  // Step 10 Customer Booking Management & Protected Wallet APIs
  async customerGetBookings(_phone?: string): Promise<Booking[]> {
    const json = await customerFetch('/api/customer/bookings');
    return json.data;
  },

  async customerGetBooking(id: string, _phone?: string): Promise<Booking> {
    const json = await customerFetch(`/api/customer/bookings/${encodeURIComponent(id)}`);
    return json.data;
  },

  async customerCancelBooking(id: string, _phone: string, reason?: string): Promise<Booking> {
    const json = await customerFetch(`/api/customer/bookings/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    });
    return json.data;
  },

  async customerGetRescheduleAvailability(
    id: string,
    date: string,
    durationMinutes?: number,
    playersCount?: number
  ): Promise<AvailableTimeSlot[]> {
    const params = new URLSearchParams({ date });
    if (durationMinutes) params.append('durationMinutes', String(durationMinutes));
    if (playersCount) params.append('playersCount', String(playersCount));
    const json = await customerFetch(`/api/customer/bookings/${encodeURIComponent(id)}/reschedule-availability?${params.toString()}`);
    return json.data;
  },

  async customerRescheduleBooking(
    id: string,
    _phone: string,
    payload: {
      newDate: string;
      newStartTime: string;
      holdToken?: string;
      durationMinutes?: number;
      playersCount?: number;
    }
  ): Promise<Booking> {
    const json = await customerFetch(`/api/customer/bookings/${encodeURIComponent(id)}/reschedule`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    return json.data;
  },

  async customerGetProfile(_phone?: string) {
    const json = await customerFetch('/api/customer/profile');
    return json.data;
  },

  async customerUpdateProfile(_phone: string, updates: { name?: string; email?: string }) {
    const json = await customerFetch('/api/customer/profile', {
      method: 'PUT',
      body: JSON.stringify(updates)
    });
    return json.data;
  },

  async customerUploadAvatar(file: File): Promise<{
    avatarUrl: string;
    sizeBytes: number;
    format: string;
    storage: 'supabase' | 'local';
  }> {
    const formData = new FormData();
    formData.append('avatar', file);
    const headers: Record<string, string> = {
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (customerAuthToken) {
      headers.Authorization = `Bearer ${customerAuthToken}`;
    }
    const res = await fetch('/api/customer/profile/avatar', {
      method: 'POST',
      credentials: 'include',
      headers,
      body: formData,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      if (res.status === 401) {
        customerAuthToken = null;
      }
      throw new Error(json.message || 'Failed to upload profile photo.');
    }
    return json.data;
  },

  async customerRemoveAvatar(): Promise<void> {
    await customerFetch('/api/customer/profile/avatar', {
      method: 'DELETE',
    });
  },

  async customerGetNotifications(_phone?: string, filter?: string) {
    const query = filter ? `?filter=${encodeURIComponent(filter)}` : '';
    const json = await customerFetch(`/api/customer/notifications${query}`);
    return json.data;
  },

  async customerMarkNotificationRead(id: string, _phone?: string) {
    const json = await customerFetch(`/api/customer/notifications/${encodeURIComponent(id)}/read`, {
      method: 'POST',
      body: JSON.stringify({})
    });
    return json.success;
  },

  async customerMarkAllNotificationsRead(_phone?: string) {
    const json = await customerFetch('/api/customer/notifications/read-all', {
      method: 'POST',
      body: JSON.stringify({})
    });
    return json.count;
  },

  async customerGetNotificationPreferences(_phone?: string) {
    const json = await customerFetch('/api/customer/notification-preferences');
    return json.data;
  },

  async customerUpdateNotificationPreferences(_phone: string, updates: any) {
    const json = await customerFetch('/api/customer/notification-preferences', {
      method: 'PUT',
      body: JSON.stringify(updates)
    });
    return json.data;
  },

  async customerGetRewards() {
    const res = await fetch('/api/customer/rewards');
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to load rewards');
    return json.data;
  },

  async customerGetRedemptions(_phone?: string) {
    const json = await customerFetch('/api/customer/redemptions');
    return json.data;
  },

  // Step 12: Customer Referral & Membership API Methods
  async customerGetReferrals(_phone?: string) {
    const json = await customerFetch('/api/customer/referrals');
    return json.data;
  },

  async customerApplyReferralCode(_phone: string, referralCode: string, _name?: string) {
    return customerFetch('/api/customer/referrals/apply', {
      method: 'POST',
      body: JSON.stringify({ referralCode })
    });
  },

  async customerGetMemberships(_phone?: string) {
    const json = await customerFetch('/api/customer/memberships');
    return json.data;
  },

  async customerPurchaseMembership(_phone: string, planId: string, paymentMethod = 'UPI') {
    const json = await customerFetch('/api/customer/memberships/purchase', {
      method: 'POST',
      body: JSON.stringify({ planId, paymentMethod })
    });
    return json.data;
  },

  async customerCalculateMembershipDiscount(phone: string, gamingTotal: number, snacksTotal: number) {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest'
    };
    if (customerAuthToken) {
      headers['Authorization'] = `Bearer ${customerAuthToken}`;
    }
    const res = await fetch('/api/customer/memberships/calculate-discount', {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify({ phone, gamingTotal, snacksTotal })
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to calculate discount');
    return json.data;
  },

  // Admin Referral & Membership Methods
  async adminGetReferralDashboard() {
    return adminFetch('/api/admin/referrals/dashboard');
  },

  async adminUpdateReferralSettings(updates: any) {
    return adminFetch('/api/admin/referrals/settings', {
      method: 'PUT',
      body: JSON.stringify(updates)
    });
  },

  async adminGetMembershipDashboard() {
    return adminFetch('/api/admin/memberships/dashboard');
  },

  async adminSaveMembershipPlan(planData: any) {
    return adminFetch('/api/admin/memberships/plans', {
      method: 'POST',
      body: JSON.stringify(planData)
    });
  },

  async adminArchiveMembershipPlan(id: string, reason?: string) {
    return adminFetch(`/api/admin/memberships/plans/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason })
    });
  },

  async adminUpdateCustomerMembership(id: string, updates: any) {
    return adminFetch(`/api/admin/memberships/customer/${id}`, {
      method: 'PUT',
      body: JSON.stringify(updates)
    });
  },

  async customerGetCreditBalance(_phone?: string) {
    const json = await customerFetch('/api/customer/credits');
    return json.data;
  },

  async customerRedeemReward(_phone: string, rewardId: string) {
    const json = await customerFetch('/api/customer/rewards/redeem', {
      method: 'POST',
      body: JSON.stringify({ rewardId })
    });
    return json.data;
  },

  async getLeaderboard(period: 'monthly' | 'lifetime' = 'monthly'): Promise<Array<{
    rank: number;
    customerName: string;
    avatarUrl?: string;
    rewardTier?: string;
    winsCount?: number;
    lifetimeCredits: number;
    monthlyCredits: number;
    displayCredits: number;
    isChampion: boolean;
  }>> {
    const res = await fetch(`/api/leaderboard?period=${period}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to load leaderboard');
    return json.data;
  },

  // Admin APIs (authenticated via adminFetch)
  async blockSlot(payload: {
    experienceId?: string;
    stationId?: string;
    date: string;
    startTime: string;
    endTime: string;
    reason: string;
    note?: string;
  }) {
    return adminFetch('/api/admin/block-slot', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  async unblockSlot(id: string) {
    const res = await adminFetch(`/api/admin/blocked-slots/${id}`, { method: 'DELETE' });
    return res?.unblocked ?? true;
  },

  async getBlockedSlots(date?: string) {
    const url = date ? `/api/admin/blocked-slots?date=${date}` : '/api/admin/blocked-slots';
    return adminFetch(url);
  },

  async updateStationStatus(stationId: string, status: string) {
    return adminFetch(`/api/admin/stations/${stationId}/status`, {
      method: 'POST',
      body: JSON.stringify({ status })
    });
  },

  async cancelBooking(bookingId: string, reason?: string) {
    return adminFetch(`/api/admin/bookings/${bookingId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    });
  },

  async joinWaitlist(payload: any) {
    const res = await fetch('/api/waitlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to join waitlist');
    return json.data;
  },

  async rescheduleBooking(bookingId: string, newDate: string, newStartTime: string, holdToken?: string) {
    return adminFetch(`/api/admin/bookings/${bookingId}/reschedule`, {
      method: 'POST',
      body: JSON.stringify({ newDate, newStartTime, holdToken })
    });
  },

  async customerCheckPhoneStatus(phone: string): Promise<CustomerPhoneStatus> {
    const json = await customerFetch(`/api/customer/auth/status?phone=${encodeURIComponent(phone.trim())}`);
    return json.data;
  },

  async customerGetMe(): Promise<{ authenticated: boolean; customer: Customer | null; sessionToken?: string }> {
    const json = await customerFetch('/api/customer/me');
    if (json.authenticated && json.sessionToken) {
      setCustomerAuthToken(json.sessionToken);
    } else if (!json.authenticated) {
      setCustomerAuthToken(null);
    }
    return {
      authenticated: Boolean(json.authenticated),
      customer: json.customer || null,
      sessionToken: json.sessionToken
    };
  },

  async customerRegisterOrClaim(payload: {
    phone: string;
    name: string;
    email?: string;
    password: string;
    securityQuestion: string;
    securityAnswer: string;
  }): Promise<CustomerAuthResult> {
    const json = await customerFetch('/api/customer/register', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    if (json.sessionToken) {
      setCustomerAuthToken(json.sessionToken);
    }
    return json;
  },

  async customerLogin(phone: string, password: string): Promise<CustomerAuthResult> {
    const json = await customerFetch('/api/customer/login', {
      method: 'POST',
      body: JSON.stringify({ phone, password })
    });
    if (json.sessionToken) {
      setCustomerAuthToken(json.sessionToken);
    }
    return json;
  },

  async customerLogout(): Promise<void> {
    try {
      await customerFetch('/api/customer/logout', { method: 'POST', body: JSON.stringify({}) });
    } finally {
      setCustomerAuthToken(null);
    }
  },

  async customerGetSecurityQuestion(phone: string): Promise<{
    status: 'ready' | 'no_security_question' | 'unclaimed' | 'not_found';
    securityQuestion?: string;
  }> {
    const json = await customerFetch('/api/customer/forgot-password/question', {
      method: 'POST',
      body: JSON.stringify({ phone })
    });
    return json.data;
  },

  async customerResetPasswordWithSecurityAnswer(
    phone: string,
    securityAnswer: string,
    newPassword: string
  ): Promise<CustomerAuthResult> {
    const json = await customerFetch('/api/customer/forgot-password/reset', {
      method: 'POST',
      body: JSON.stringify({ phone, securityAnswer, newPassword })
    });
    if (json.sessionToken) {
      setCustomerAuthToken(json.sessionToken);
    }
    return json;
  },

  async customerChangePassword(payload: {
    currentPassword?: string;
    newPassword: string;
    securityQuestion?: string;
    securityAnswer?: string;
  }): Promise<CustomerAuthResult> {
    const json = await customerFetch('/api/customer/change-password', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    if (json.sessionToken) {
      setCustomerAuthToken(json.sessionToken);
    }
    return json;
  },

  async customerUpdateSecurityQuestion(payload: {
    currentPassword: string;
    securityQuestion: string;
    securityAnswer: string;
  }): Promise<Customer> {
    const json = await customerFetch('/api/customer/security-question', {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
    return json.data;
  },

  async getSiteImages(category?: string): Promise<SiteImage[]> {
    const query = category ? `?category=${encodeURIComponent(category)}` : '';
    const res = await fetch(`/api/site-images${query}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch site images');
    return json.data || [];
  },

  async getPublicMembershipPlans(): Promise<MembershipPlan[]> {
    const res = await fetch('/api/memberships/plans');
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch membership plans');
    return json.data || [];
  },

  async getPublicAds(): Promise<PublicAdsPayload> {
    const res = await fetch('/api/ads/public');
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch advertisements');
    return json.data;
  },

  async trackAdEvent(payload: {
    adId: string;
    eventType: 'impression' | 'click';
    placement?: AdPlacementId;
    visitorKey?: string;
  }): Promise<void> {
    try {
      await fetch('/api/ads/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: payload.eventType === 'click'
      });
    } catch {
      // Non-blocking analytics call
    }
  }
};

// ==========================================
// ADMIN DASHBOARD CLIENT API SERVICE
// ==========================================

const LEGACY_ADMIN_TOKEN_KEY = 'tns_admin_auth_token';

// Strictly in-memory admin session token (backed by HttpOnly cookie for persistence; never stored in Web Storage)
let inMemoryAdminToken: string | null = null;

// Immediately purge any legacy tokens from prior versions out of localStorage/sessionStorage
if (typeof window !== 'undefined') {
  safeLocalStorageRemove(LEGACY_ADMIN_TOKEN_KEY);
  safeSessionStorageRemove(LEGACY_ADMIN_TOKEN_KEY);
}

function getAdminToken(): string | null {
  return inMemoryAdminToken;
}

function setAdminToken(token: string | null, _remember: boolean = true): void {
  inMemoryAdminToken = token || null;
  if (typeof window !== 'undefined') {
    safeLocalStorageRemove(LEGACY_ADMIN_TOKEN_KEY);
    safeSessionStorageRemove(LEGACY_ADMIN_TOKEN_KEY);
  }
}

function clearAdminToken(): void {
  inMemoryAdminToken = null;
  if (typeof window !== 'undefined') {
    safeLocalStorageRemove(LEGACY_ADMIN_TOKEN_KEY);
    safeSessionStorageRemove(LEGACY_ADMIN_TOKEN_KEY);
  }
}

async function adminFetch(endpoint: string, options: RequestInit = {}, rawEnvelope: boolean = false): Promise<any> {
  const token = getAdminToken();
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
    ...(!isFormData ? { 'Content-Type': 'application/json' } : {}),
    ...((options.headers as Record<string, string>) || {})
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(endpoint, {
    ...options,
    headers,
    cache: 'no-store',
    credentials: 'include'
  });

  const rawText = await res.text();
  let json: any = null;
  if (rawText && rawText.trim().length > 0) {
    try {
      json = JSON.parse(rawText);
    } catch {
      if (!res.ok) {
        throw new Error(`Server returned error (${res.status}): ${rawText.slice(0, 150)}`);
      }
      return { success: true, text: rawText };
    }
  }

  if (!res.ok) {
    if (res.status === 401) {
      clearAdminToken();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('tns:admin:unauthorized'));
      }
    }
    const message = json?.message || `Request to ${endpoint} failed with status ${res.status}`;
    const err: any = new Error(message);
    err.status = res.status;
    throw err;
  }

  if (!json) {
    return { success: true };
  }

  if (rawEnvelope) {
    return json;
  }

  return json.data !== undefined ? json.data : json;
}

export const adminApi = {
  getAdminToken,
  setAdminToken,
  clearAdminToken,

  async getBootstrapStatus(): Promise<{ needsSetup: boolean; hasEnvOverride: boolean; username: string }> {
    const res = await fetch('/api/admin/auth/bootstrap-status', {
      credentials: 'include',
      headers: { 'X-Requested-With': 'XMLHttpRequest' }
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.message || 'Unable to verify setup status');
    return json.data;
  },

  async claimInitialAdmin(password: string) {
    const res = await fetch('/api/admin/auth/claim', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest'
      },
      body: JSON.stringify({ password })
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.message || 'Initial setup failed');
    if (json.data?.token) {
      setAdminToken(json.data.token);
    }
    return json.data;
  },

  async login(identifier: string, password: string, remember: boolean = true) {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest'
      },
      body: JSON.stringify({ identifier, password })
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.message || 'Login failed');
    if (!json.data?.mfaRequired && json.data?.token) {
      setAdminToken(json.data.token, remember);
    }
    return json.data;
  },

  async verifyMfaLogin(mfaToken: string, code: string) {
    const res = await fetch('/api/admin/mfa/verify', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest'
      },
      body: JSON.stringify({ mfaToken, code })
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.message || 'MFA verification failed');
    if (json.data?.token) {
      setAdminToken(json.data.token);
    }
    return json.data;
  },

  async startMfaSetup(): Promise<{ secret: string; otpauthUrl: string; issuer: string; accountLabel: string }> {
    return adminFetch('/api/admin/mfa/setup', { method: 'POST', body: JSON.stringify({}) });
  },

  async confirmMfaSetup(code: string): Promise<{ enabled: boolean; recoveryCodes: string[] }> {
    return adminFetch('/api/admin/mfa/confirm', {
      method: 'POST',
      body: JSON.stringify({ code })
    });
  },

  async disableMfa(currentPassword: string, code: string): Promise<{ success: boolean }> {
    return adminFetch('/api/admin/mfa/disable', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, code })
    });
  },

  async logout() {
    try {
      await adminFetch('/api/admin/logout', { method: 'POST', body: JSON.stringify({}) });
    } finally {
      clearAdminToken();
    }
  },

  async getMe() {
    const data = await adminFetch('/api/admin/me');
    if (data?.sessionToken) {
      setAdminToken(data.sessionToken);
    }
    const user = data?.user || (data?.id ? data : null);
    return { user, sessionToken: data?.sessionToken };
  },

  async getDashboardStats() {
    return adminFetch('/api/admin/dashboard/stats');
  },

  async getBookings(filters: Record<string, any> = {}) {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') params.append(k, String(v));
    });
    return adminFetch(`/api/admin/bookings?${params.toString()}`);
  },

  async getBookingById(id: string) {
    return adminFetch(`/api/admin/bookings/${id}`);
  },

  async createWalkIn(payload: any) {
    return adminFetch('/api/admin/bookings/walk-in', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  async acceptBooking(id: string) {
    return adminFetch(`/api/admin/bookings/${id}/accept`, { method: 'POST' });
  },

  async rejectBooking(id: string, reason?: string) {
    return adminFetch(`/api/admin/bookings/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    });
  },

  async checkInBooking(id: string) {
    return adminFetch(`/api/admin/bookings/${id}/check-in`, { method: 'POST' });
  },

  async lookupBookingForCheckIn(payload: { pass?: string; code?: string; qrToken?: string; query?: string }): Promise<AdminQrLookupResult> {
    return adminFetch('/api/admin/bookings/qr-lookup', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  async completeQrCheckIn(payload: AdminQrCheckInPayload): Promise<AdminQrCheckInResult> {
    return adminFetch('/api/admin/bookings/qr-checkin', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  async getOfflineRevenues(startDate?: string, endDate?: string) {
    const params = new URLSearchParams();
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    const qs = params.toString();
    return adminFetch(`/api/admin/offline-revenue${qs ? `?${qs}` : ''}`);
  },

  async addOfflineRevenue(payload: {
    date?: string;
    amount: number;
    paymentMethod?: 'cash' | 'upi' | 'mixed';
    note?: string;
  }) {
    return adminFetch('/api/admin/offline-revenue', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  async deleteOfflineRevenue(id: string) {
    return adminFetch(`/api/admin/offline-revenue/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  },

  async startSession(id: string) {
    return adminFetch(`/api/admin/bookings/${id}/start-session`, { method: 'POST' });
  },

  async extendSession(id: string, extensionMinutes: number) {
    return adminFetch(`/api/admin/bookings/${id}/extend-session`, {
      method: 'POST',
      body: JSON.stringify({ extensionMinutes })
    });
  },

  async completeSession(id: string) {
    return adminFetch(`/api/admin/bookings/${id}/complete-session`, { method: 'POST' });
  },

  async noShowBooking(id: string, reason?: string) {
    return adminFetch(`/api/admin/bookings/${id}/no-show`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    });
  },

  async reassignStation(id: string, newStationId: string) {
    return adminFetch(`/api/admin/bookings/${id}/reassign-station`, {
      method: 'POST',
      body: JSON.stringify({ newStationId })
    });
  },

  async addBookingNote(id: string, noteText: string) {
    return adminFetch(`/api/admin/bookings/${id}/notes`, {
      method: 'POST',
      body: JSON.stringify({ noteText })
    });
  },

  async getMaintenanceTickets() {
    return adminFetch('/api/admin/maintenance');
  },

  async reportMaintenance(payload: { stationId: string; problem: string; description: string; priority: string }) {
    return adminFetch('/api/admin/maintenance', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  async resolveMaintenance(id: string, resolutionNotes?: string) {
    return adminFetch(`/api/admin/maintenance/${id}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ resolutionNotes })
    });
  },

  async getWaitlist(date?: string) {
    const q = date ? `?date=${encodeURIComponent(date)}` : '';
    return adminFetch(`/api/admin/waitlist${q}`);
  },

  async addWaitlistEntry(payload: any) {
    return adminFetch('/api/waitlist', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  async notifyWaitlist(id: string) {
    return adminFetch(`/api/admin/waitlist/${id}/notify`, { method: 'POST' });
  },

  async cancelBooking(id: string, reason?: string) {
    return adminFetch(`/api/admin/bookings/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    });
  },

  async recordPayment(id: string, payload: any) {
    return adminFetch(`/api/admin/bookings/${id}/payments`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  async getLiveFloor() {
    return adminFetch('/api/admin/floor/stations');
  },

  async getCalendarBookings(startDate?: string, endDate?: string) {
    const params = new URLSearchParams();
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    return adminFetch(`/api/admin/calendar?${params.toString()}`);
  },

  async getCustomers(search?: string) {
    const q = search ? `?search=${encodeURIComponent(search)}` : '';
    return adminFetch(`/api/admin/customers${q}`);
  },

  async getCustomerHistory(id: string) {
    return adminFetch(`/api/admin/customers/${id}/history`);
  },

  async resetCustomerPassword(id: string, tempPassword: string, requirePasswordChange = true) {
    return adminFetch(`/api/admin/customers/${encodeURIComponent(id)}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ tempPassword, requirePasswordChange })
    });
  },

  async unblockCustomer(id: string, reason: string) {
    return adminFetch(`/api/admin/customers/${encodeURIComponent(id)}/unblock`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    });
  },

  async updateExperience(id: string, data: any) {
    return adminFetch(`/api/admin/experiences/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  async toggleExperience(id: string, isActive: boolean) {
    return adminFetch(`/api/admin/experiences/${id}/toggle`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive })
    });
  },

  async getGames(): Promise<GameItem[]> {
    const res = await adminFetch('/api/admin/games');
    if (Array.isArray(res)) return res;
    return Array.isArray(res?.data) ? res.data : [];
  },

  async addGame(data: any) {
    return adminFetch('/api/admin/games', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  async updateGame(id: string, data: any) {
    return adminFetch(`/api/admin/games/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  async toggleGame(id: string, isActive: boolean, hiddenReason?: string) {
    return adminFetch(`/api/admin/games/${id}/toggle`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive, hiddenReason })
    });
  },

  async deleteGame(id: string, reason?: string) {
    return adminFetch(`/api/admin/games/${id}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason })
    });
  },

  async addSnack(data: any) {
    return adminFetch('/api/admin/snacks', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  async updateSnack(id: string, data: any) {
    return adminFetch(`/api/admin/snacks/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  async toggleSnack(id: string, isAvailable: boolean, hiddenReason?: string) {
    return adminFetch(`/api/admin/snacks/${id}/toggle`, {
      method: 'PATCH',
      body: JSON.stringify({ isAvailable, hiddenReason })
    });
  },

  async deleteSnack(id: string, reason?: string) {
    return adminFetch(`/api/admin/snacks/${id}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason })
    });
  },

  async updateEquipmentStatus(id: string, status: string) {
    return adminFetch(`/api/admin/equipment/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status })
    });
  },

  async updatePricing(id: string, data: any) {
    return adminFetch(`/api/admin/pricing/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  async getUsers() {
    return adminFetch('/api/admin/users');
  },

  async createUser(data: any) {
    return adminFetch('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  async updateUser(id: string, data: any) {
    return adminFetch(`/api/admin/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  async toggleUser(id: string, isActive: boolean) {
    return adminFetch(`/api/admin/users/${id}/toggle`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive })
    });
  },

  async resetPassword(id: string, newPassword: string) {
    return adminFetch(`/api/admin/users/${id}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword })
    });
  },

  async changePassword(currentPassword: string, newPassword: string) {
    const res = await adminFetch('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword })
    });
    if (res?.token) {
      setAdminToken(res.token);
    }
    return res;
  },

  async getRoles() {
    return adminFetch('/api/admin/roles');
  },

  async updateRolePermissions(roleId: string, permissions: string[]) {
    return adminFetch(`/api/admin/roles/${roleId}`, {
      method: 'PUT',
      body: JSON.stringify({ permissions })
    });
  },

  async getSecuritySettings() {
    return adminFetch('/api/admin/security/settings');
  },

  async updateSecuritySettings(settings: any) {
    return adminFetch('/api/admin/security/settings', {
      method: 'PUT',
      body: JSON.stringify(settings)
    });
  },

  async getBusinessAnalytics(period: string, customStart?: string, customEnd?: string) {
    const params = new URLSearchParams({ period });
    if (customStart) params.append('customStart', customStart);
    if (customEnd) params.append('customEnd', customEnd);
    return adminFetch(`/api/admin/analytics/summary?${params.toString()}`);
  },

  async getDailyClosingPreview(date?: string) {
    const params = new URLSearchParams();
    if (date) params.append('date', date);
    return adminFetch(`/api/admin/closing/preview?${params.toString()}`);
  },

  async createDailyClosing(payload: any) {
    return adminFetch('/api/admin/closing/close', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  async reopenDailyClosing(date: string, reason: string) {
    return adminFetch('/api/admin/closing/reopen', {
      method: 'POST',
      body: JSON.stringify({ date, reason })
    });
  },

  async getDailyClosingRecords() {
    return adminFetch('/api/admin/closing/records');
  },

  async getReports(period: string, customStart?: string, customEnd?: string) {
    const params = new URLSearchParams({ period });
    if (customStart) params.append('customStart', customStart);
    if (customEnd) params.append('customEnd', customEnd);
    return adminFetch(`/api/admin/reports?${params.toString()}`);
  },

  async exportAllData(startDate: string, endDate: string, label?: string) {
    const params = new URLSearchParams({ startDate, endDate });
    if (label) params.append('label', label);
    return adminFetch(`/api/admin/export-all?${params.toString()}`);
  },

  async getAuditLogs(limit?: number, filterType?: string) {
    const params = new URLSearchParams();
    if (limit) params.append('limit', String(limit));
    if (filterType) params.append('filterType', filterType);
    return adminFetch(`/api/admin/audit-logs?${params.toString()}`);
  },

  async getNotifications(filter?: { unreadOnly?: boolean; priority?: string; type?: string; limit?: number }) {
    const params = new URLSearchParams();
    if (filter?.unreadOnly) params.append('unreadOnly', 'true');
    if (filter?.priority) params.append('priority', filter.priority);
    if (filter?.type) params.append('type', filter.type);
    if (filter?.limit) params.append('limit', String(filter.limit));
    return adminFetch(`/api/notifications?${params.toString()}`);
  },

  async markNotificationRead(id: string) {
    return adminFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
  },

  async markAllNotificationsRead() {
    return adminFetch('/api/notifications/read-all', { method: 'POST' });
  },

  async getNotificationPreferences() {
    return adminFetch('/api/notifications/preferences');
  },

  async updateNotificationPreferences(prefs: any) {
    return adminFetch('/api/notifications/preferences', {
      method: 'PUT',
      body: JSON.stringify(prefs)
    });
  },

  async getDeviceTokens() {
    return adminFetch('/api/notifications/device-tokens');
  },

  async registerDeviceToken(token: string, deviceName?: string, platform?: string) {
    return adminFetch('/api/notifications/device-tokens', {
      method: 'POST',
      body: JSON.stringify({ token, deviceName, platform })
    });
  },

  async removeDeviceToken(token: string) {
    return adminFetch('/api/notifications/device-tokens', {
      method: 'DELETE',
      body: JSON.stringify({ token })
    });
  },

  async sendTestNotification(title: string, message: string, priority: string = 'normal') {
    return adminFetch('/api/notifications/test', {
      method: 'POST',
      body: JSON.stringify({ title, message, priority })
    });
  },

  async getPrivacyRequests() {
    return adminFetch('/api/admin/privacy-requests');
  },

  async updateContactInquiryStatus(id: string, status: 'open' | 'resolved') {
    return adminFetch(`/api/admin/contact-inquiries/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
  },

  async updateDeletionRequestStatus(id: string, status: 'pending' | 'processing' | 'completed' | 'declined') {
    return adminFetch(`/api/admin/privacy-requests/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
  },

  async suggestAlternativeSlot(bookingId: string, date: string, startTime: string, note?: string) {
    return adminFetch(`/api/admin/bookings/${bookingId}/alternative`, {
      method: 'POST',
      body: JSON.stringify({ date, startTime, note })
    });
  },

  async acceptAlternativeSlot(bookingId: string) {
    return api.acceptAlternativeSlot(bookingId);
  },

  async declineAlternativeSlot(bookingId: string) {
    return api.declineAlternativeSlot(bookingId);
  },

  async getWhatsAppConfig() {
    return adminFetch('/api/admin/whatsapp/config');
  },

  async updateWhatsAppConfig(config: any) {
    return adminFetch('/api/admin/whatsapp/config', {
      method: 'PUT',
      body: JSON.stringify(config)
    });
  },

  async getWhatsAppMessages(phone?: string, limit?: number) {
    const params = new URLSearchParams();
    if (phone) params.append('phone', phone);
    if (limit) params.append('limit', String(limit));
    return adminFetch(`/api/admin/whatsapp/messages?${params.toString()}`);
  },

  async simulateWhatsAppMessage(phone: string, text: string, name?: string) {
    return adminFetch('/api/whatsapp/simulate', {
      method: 'POST',
      body: JSON.stringify({ phone, text, name })
    });
  },

  async updateSettings(data: any) {
    return adminFetch('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  async getStoreStatus(): Promise<StoreClosureStatusPayload> {
    return adminFetch('/api/admin/store-status');
  },

  async getAffectedBookings(
    dates: string[],
    timeRange?: { startTime?: string; endTime?: string }
  ): Promise<AffectedBookingSummary[]> {
    const data = await adminFetch('/api/admin/store-status/affected-bookings', {
      method: 'POST',
      body: JSON.stringify({
        dates,
        ...(timeRange?.startTime && timeRange?.endTime
          ? { startTime: timeRange.startTime, endTime: timeRange.endTime }
          : {})
      })
    });
    return Array.isArray(data) ? data : [];
  },

  async closeStore(payload: {
    mode: 'today' | 'dates';
    dates?: string[];
    reason?: string;
    startTime?: string;
    endTime?: string;
  }): Promise<{
    data: StoreClosureStatusPayload;
    affectedBookings: AffectedBookingSummary[];
    message: string;
  }> {
    return adminFetch(
      '/api/admin/store-status/close',
      {
        method: 'POST',
        body: JSON.stringify(payload)
      },
      true
    );
  },

  async reopenStore(payload: { mode: 'today' | 'dates' | 'all'; dates?: string[]; reason?: string }): Promise<{
    data: StoreClosureStatusPayload;
    message: string;
  }> {
    return adminFetch(
      '/api/admin/store-status/reopen',
      {
        method: 'POST',
        body: JSON.stringify(payload)
      },
      true
    );
  },

  async uploadSiteImage(
    file: File,
    meta: {
      id: string;
      category: string;
      itemType?: string;
      itemId?: string;
      title: string;
      compressionMode: 'auto' | 'webp' | 'png';
    }
  ): Promise<SiteImage> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('id', meta.id);
    formData.append('category', meta.category);
    if (meta.itemType) formData.append('itemType', meta.itemType);
    if (meta.itemId) formData.append('itemId', meta.itemId);
    formData.append('title', meta.title);
    formData.append('compressionMode', meta.compressionMode);

    return adminFetch('/api/admin/site-images/upload', {
      method: 'POST',
      body: formData
    });
  },

  async resetSiteImage(id: string): Promise<SiteImage> {
    return adminFetch(`/api/admin/site-images/${encodeURIComponent(id)}/reset`, {
      method: 'POST'
    });
  },

  async saveSiteImage(imageData: any) {
    return adminFetch('/api/admin/site-images', {
      method: 'POST',
      body: JSON.stringify(imageData)
    });
  },

  async getSiteImages(category?: string) {
    const query = category ? `?category=${encodeURIComponent(category)}` : '';
    const res = await fetch(`/api/site-images${query}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch site images');
    return json.data;
  },

  async getHeroSequence(): Promise<{ frameCount: number; frames: string[] }> {
    try {
      const res = await fetch('/api/hero-sequence');
      if (!res.ok) return { frameCount: 0, frames: [] };
      return await res.json();
    } catch {
      return { frameCount: 0, frames: [] };
    }
  },

  async deleteSiteImage(id: string) {
    return adminFetch(`/api/admin/site-images/${id}`, {
      method: 'DELETE'
    });
  },

  // Advertising & Monetisation Management APIs
  async getAdsOverview(): Promise<AdminAdsOverview> {
    return adminFetch('/api/admin/ads/overview');
  },

  async updateAdConfig(updates: Partial<AdMonetizationConfig>): Promise<AdMonetizationConfig> {
    return adminFetch('/api/admin/ads/config', {
      method: 'PUT',
      body: JSON.stringify(updates)
    });
  },

  async createAdCampaign(payload: Partial<AdCampaign>): Promise<AdCampaign> {
    return adminFetch('/api/admin/ads/campaigns', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  async updateAdCampaign(id: string, payload: Partial<AdCampaign>): Promise<AdCampaign> {
    return adminFetch(`/api/admin/ads/campaigns/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },

  async toggleAdCampaign(id: string, isActive: boolean): Promise<AdCampaign> {
    return adminFetch(`/api/admin/ads/campaigns/${encodeURIComponent(id)}/toggle`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive })
    });
  },

  async deleteAdCampaign(id: string): Promise<{ success: boolean }> {
    return adminFetch(`/api/admin/ads/campaigns/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  },

  async uploadAdCreative(file: File): Promise<{
    url: string;
    sizeBytes: number;
    originalSizeBytes?: number;
    savingsPercent?: number;
    outputFormat?: string;
    extension: string;
  }> {
    const formData = new FormData();
    formData.append('file', file);
    return adminFetch('/api/admin/ads/upload-creative', {
      method: 'POST',
      body: formData
    });
  },

  async recordAdRevenue(payload: {
    campaignId?: string;
    sponsorName: string;
    amount: number;
    paymentMethod: AdRevenueRecord['paymentMethod'];
    invoiceRef?: string;
    receivedDate: string;
    status: AdRevenueRecord['status'];
    notes?: string;
  }): Promise<AdRevenueRecord> {
    return adminFetch('/api/admin/ads/revenue', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  async deleteAdRevenue(id: string): Promise<{ success: boolean }> {
    return adminFetch(`/api/admin/ads/revenue/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  },

  // --- CANCELLATION MANAGEMENT ---
  async getCancellationRequests(): Promise<Booking[]> {
    return adminFetch('/api/admin/cancellations');
  },

  async reviewCancellationRequest(
    id: string,
    payload: {
      decision: 'approve' | 'reject';
      reviewNotes?: string;
      refundAmount?: number;
      refundMethod?: 'cash' | 'upi' | 'bank';
      refundReference?: string;
    }
  ): Promise<Booking> {
    return adminFetch(`/api/admin/cancellations/${encodeURIComponent(id)}/review`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  // --- ADMIN EDIT BOOKING ---
  async updateBooking(
    id: string,
    updates: {
      customerName?: string;
      customerPhone?: string;
      customerEmail?: string;
      customerNotes?: string;
      staffNotes?: string;
      date?: string;
      startTime?: string;
      durationMinutes?: number;
      playersCount?: number;
      stationId?: string;
    }
  ): Promise<Booking> {
    return adminFetch(`/api/admin/bookings/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(updates)
    });
  },

  // --- WAITLIST CONVERSION & EXPIRED PURGE ---
  async convertWaitlistToBooking(
    id: string,
    overrides?: { date?: string; startTime?: string; stationId?: string }
  ): Promise<{ entry: any; booking: Booking }> {
    return adminFetch(`/api/admin/waitlist/${encodeURIComponent(id)}/convert`, {
      method: 'POST',
      body: JSON.stringify(overrides || {})
    });
  },

  async purgeExpiredWaitlist(): Promise<{ removedCount: number }> {
    return adminFetch('/api/admin/waitlist/expired', {
      method: 'DELETE'
    });
  },

  // --- PAYMENTS, REFUNDS & OTHER INCOME ---
  async getPayments(filters?: {
    dateFilter?: string;
    fromDate?: string;
    toDate?: string;
    paymentMethod?: string;
    paymentStatus?: string;
    search?: string;
  }): Promise<PaymentRecord[]> {
    const params = new URLSearchParams();
    if (filters?.dateFilter) params.set('dateFilter', filters.dateFilter);
    if (filters?.fromDate) params.set('fromDate', filters.fromDate);
    if (filters?.toDate) params.set('toDate', filters.toDate);
    if (filters?.paymentMethod) params.set('paymentMethod', filters.paymentMethod);
    if (filters?.paymentStatus) params.set('paymentStatus', filters.paymentStatus);
    if (filters?.search) params.set('search', filters.search);
    const qs = params.toString();
    return adminFetch(`/api/admin/payments${qs ? `?${qs}` : ''}`);
  },

  async recordRefund(payload: {
    bookingId: string;
    refundAmount: number;
    paymentMethod: 'cash' | 'upi' | 'bank';
    referenceNumber?: string;
    reason: string;
  }): Promise<PaymentRecord> {
    return adminFetch('/api/admin/payments/refund', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  async recordOtherIncome(payload: {
    date?: string;
    category: string;
    description: string;
    amount: number;
    paymentMethod: 'cash' | 'upi' | 'bank';
    referenceNumber?: string;
    customerName?: string;
  }): Promise<PaymentRecord> {
    return adminFetch('/api/admin/payments/other-income', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  // --- EXPENSES ---
  async getExpenseCategories(): Promise<ExpenseCategoriesResponse> {
    return adminFetch('/api/admin/expenses/categories');
  },

  async addExpenseCategory(name: string): Promise<ExpenseCategoriesResponse> {
    return adminFetch('/api/admin/expenses/categories', {
      method: 'POST',
      body: JSON.stringify({ name })
    });
  },

  async updateExpenseCategory(oldName: string, newName: string): Promise<ExpenseCategoriesResponse> {
    return adminFetch('/api/admin/expenses/categories', {
      method: 'PUT',
      body: JSON.stringify({ oldName, newName })
    });
  },

  async toggleExpenseCategory(name: string, isDisabled: boolean): Promise<ExpenseCategoriesResponse> {
    return adminFetch('/api/admin/expenses/categories/toggle', {
      method: 'PATCH',
      body: JSON.stringify({ name, isDisabled })
    });
  },

  async deleteExpenseCategory(name: string, reassignTo?: string): Promise<ExpenseCategoriesResponse> {
    return adminFetch('/api/admin/expenses/categories', {
      method: 'DELETE',
      body: JSON.stringify({ name, reassignTo })
    });
  },

  async getExpenseDashboard(preset: FinanceDatePreset | string = 'this_month', fromDate?: string, toDate?: string): Promise<ExpenseDashboardSummary> {
    const params = new URLSearchParams({ preset });
    if (fromDate) params.set('fromDate', fromDate);
    if (toDate) params.set('toDate', toDate);
    return adminFetch(`/api/admin/expenses/dashboard?${params.toString()}`);
  },

  async uploadExpenseInvoice(file: File): Promise<{ url: string; filename: string; sizeBytes: number; extension: string }> {
    const formData = new FormData();
    formData.append('file', file);
    return adminFetch('/api/admin/expenses/upload-invoice', {
      method: 'POST',
      body: formData
    });
  },

  async getExpenses(filters?: {
    dateFilter?: string;
    preset?: string;
    fromDate?: string;
    toDate?: string;
    category?: string;
    paymentMethod?: string;
    paymentStatus?: string;
    vendor?: string;
    staff?: string;
    search?: string;
    includeVoided?: boolean;
  }): Promise<ExpenseRecord[]> {
    const params = new URLSearchParams();
    if (filters?.dateFilter) params.set('dateFilter', filters.dateFilter);
    if (filters?.preset) params.set('preset', filters.preset);
    if (filters?.fromDate) params.set('fromDate', filters.fromDate);
    if (filters?.toDate) params.set('toDate', filters.toDate);
    if (filters?.category) params.set('category', filters.category);
    if (filters?.paymentMethod) params.set('paymentMethod', filters.paymentMethod);
    if (filters?.paymentStatus) params.set('paymentStatus', filters.paymentStatus);
    if (filters?.vendor) params.set('vendor', filters.vendor);
    if (filters?.staff) params.set('staff', filters.staff);
    if (filters?.search) params.set('search', filters.search);
    if (filters?.includeVoided === false) params.set('includeVoided', 'false');
    const qs = params.toString();
    return adminFetch(`/api/admin/expenses${qs ? `?${qs}` : ''}`);
  },

  async createExpense(payload: {
    date: string;
    time?: string;
    title?: string;
    category: string;
    description: string;
    amount: number;
    paymentMethod: 'Cash' | 'UPI' | 'Bank Transfer' | 'Other';
    paymentStatus?: 'paid' | 'pending' | 'unpaid';
    referenceNumber?: string;
    vendorName?: string;
    invoiceNumber?: string;
    invoiceUrl?: string;
    notes?: string;
  }): Promise<ExpenseRecord> {
    return adminFetch('/api/admin/expenses', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  async updateExpense(
    id: string,
    payload: {
      date?: string;
      time?: string;
      title?: string;
      category?: string;
      description?: string;
      amount?: number;
      paymentMethod?: 'Cash' | 'UPI' | 'Bank Transfer' | 'Other';
      paymentStatus?: 'paid' | 'pending' | 'unpaid';
      referenceNumber?: string;
      vendorName?: string;
      invoiceNumber?: string;
      invoiceUrl?: string;
      notes?: string;
      reason: string;
    }
  ): Promise<ExpenseRecord> {
    return adminFetch(`/api/admin/expenses/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },

  async voidExpense(id: string, reason: string): Promise<ExpenseRecord> {
    return adminFetch(`/api/admin/expenses/${encodeURIComponent(id)}/void`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    });
  },

  // --- RECURRING EXPENSES ---
  async getRecurringExpenses(month?: string): Promise<RecurringExpenseMonthView[]> {
    const qs = month ? `?month=${encodeURIComponent(month)}` : '';
    return adminFetch(`/api/admin/recurring-expenses${qs}`);
  },

  async createRecurringExpense(payload: {
    title: string;
    category: string;
    expectedAmount: number;
    vendorName: string;
    dueDayOfMonth: number;
    paymentMethod: 'Cash' | 'UPI' | 'Bank Transfer' | 'Other';
    reminderDaysBefore?: number;
    notes?: string;
  }): Promise<RecurringExpense> {
    return adminFetch('/api/admin/recurring-expenses', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  async updateRecurringExpense(
    id: string,
    payload: {
      title?: string;
      category?: string;
      expectedAmount?: number;
      vendorName?: string;
      dueDayOfMonth?: number;
      paymentMethod?: 'Cash' | 'UPI' | 'Bank Transfer' | 'Other';
      reminderDaysBefore?: number;
      notes?: string;
      reason: string;
    }
  ): Promise<RecurringExpense> {
    return adminFetch(`/api/admin/recurring-expenses/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },

  async toggleRecurringExpense(id: string, isActive: boolean): Promise<RecurringExpense> {
    return adminFetch(`/api/admin/recurring-expenses/${encodeURIComponent(id)}/toggle`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive })
    });
  },

  async deleteRecurringExpense(id: string, reason?: string): Promise<{ deletedId: string }> {
    return adminFetch(`/api/admin/recurring-expenses/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason })
    });
  },

  async confirmRecurringExpensePayment(
    id: string,
    payload: {
      month: string;
      actualAmount: number;
      paymentDate: string;
      paymentTime?: string;
      paymentMethod: 'Cash' | 'UPI' | 'Bank Transfer' | 'Other';
      referenceNumber?: string;
      invoiceNumber?: string;
      invoiceUrl?: string;
      notes?: string;
    }
  ): Promise<{ recurring: RecurringExpense; expense: ExpenseRecord }> {
    return adminFetch(`/api/admin/recurring-expenses/${encodeURIComponent(id)}/confirm-payment`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  // --- CA PROFIT & LOSS, FINANCIAL ANALYTICS & UNIFIED TRANSACTIONS ---
  async getProfitLossStatement(
    period: FinanceDatePreset | 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual' | 'custom',
    startDate?: string,
    endDate?: string
  ): Promise<ProfitLossStatement> {
    const params = new URLSearchParams({ period });
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    return adminFetch(`/api/admin/finance/pnl?${params.toString()}`);
  },

  async getFinancialAnalytics(
    preset: FinanceDatePreset | string = 'this_month',
    startDate?: string,
    endDate?: string
  ): Promise<FinancialAnalyticsPayload> {
    const params = new URLSearchParams({ preset });
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    return adminFetch(`/api/admin/finance/analytics?${params.toString()}`);
  },

  async getUnifiedTransactions(filters?: {
    preset?: string;
    fromDate?: string;
    toDate?: string;
    type?: string;
    category?: string;
    paymentMethod?: string;
    staff?: string;
    status?: string;
    search?: string;
  }): Promise<UnifiedTransaction[]> {
    const params = new URLSearchParams();
    if (filters?.preset) params.set('preset', filters.preset);
    if (filters?.fromDate) params.set('fromDate', filters.fromDate);
    if (filters?.toDate) params.set('toDate', filters.toDate);
    if (filters?.type) params.set('type', filters.type);
    if (filters?.category) params.set('category', filters.category);
    if (filters?.paymentMethod) params.set('paymentMethod', filters.paymentMethod);
    if (filters?.staff) params.set('staff', filters.staff);
    if (filters?.status) params.set('status', filters.status);
    if (filters?.search) params.set('search', filters.search);
    const qs = params.toString();
    return adminFetch(`/api/admin/finance/transactions${qs ? `?${qs}` : ''}`);
  },

  async getBusinessFinancialAnalysis(
    preset: FinanceDatePreset | string = 'this_month',
    startDate?: string,
    endDate?: string
  ): Promise<AutomatedBusinessAnalysisPayload> {
    const params = new URLSearchParams({ preset });
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    return adminFetch(`/api/admin/finance/business-analysis?${params.toString()}`);
  },

  async getFinancialSnapshots(
    periodType: FinancialPeriodType | 'all' = 'all',
    includeSuperseded = false
  ): Promise<FinancialPeriodSnapshot[]> {
    const params = new URLSearchParams({
      periodType,
      includeSuperseded: String(includeSuperseded)
    });
    return adminFetch(`/api/admin/finance/snapshots?${params.toString()}`);
  },

  async recalculateFinancialSnapshot(payload: {
    preset?: FinanceDatePreset;
    startDate?: string;
    endDate?: string;
    periodType?: FinancialPeriodType;
    periodKey?: string;
    reason: string;
  }): Promise<FinancialPeriodSnapshot> {
    return adminFetch('/api/admin/finance/snapshots/recalculate', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  // --- INVENTORY & STOCK ---
  async getInventoryDashboard(): Promise<{
    totalProducts: number;
    inStockCount: number;
    lowStockCount: number;
    outOfStockCount: number;
    totalInventoryValue: number;
    products: SnackBeverageItem[];
  }> {
    return adminFetch('/api/admin/inventory');
  },

  async getStockMovements(productId?: string): Promise<StockMovement[]> {
    const qs = productId ? `?productId=${encodeURIComponent(productId)}` : '';
    return adminFetch(`/api/admin/inventory/movements${qs}`);
  },

  async adjustStock(payload: {
    productId: string;
    movementType: 'Stock Added' | 'Stock Removed' | 'Manual Adjustment' | 'Damaged' | 'Expired' | 'Correction';
    quantity: number;
    reason: string;
    logPurchaseExpense?: boolean;
    purchaseAmount?: number;
    paymentMethod?: 'Cash' | 'UPI' | 'Bank Transfer' | 'Other';
  }): Promise<StockMovement> {
    return adminFetch('/api/admin/inventory/adjust', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  // --- OFFERS & DISCOUNTS ---
  async getOffers(): Promise<OfferDiscount[]> {
    return adminFetch('/api/admin/offers');
  },

  async createOffer(payload: {
    code: string;
    title: string;
    description?: string;
    discountType: 'percentage' | 'flat';
    discountValue: number;
    minBookingAmount?: number;
    maxDiscountAmount?: number;
    applicableExperienceIds?: string[];
    validFrom: string;
    validUntil: string;
    usageLimit?: number;
  }): Promise<OfferDiscount> {
    return adminFetch('/api/admin/offers', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  async updateOffer(
    id: string,
    payload: {
      code?: string;
      title?: string;
      description?: string;
      discountType?: 'percentage' | 'flat';
      discountValue?: number;
      minBookingAmount?: number;
      maxDiscountAmount?: number | null;
      applicableExperienceIds?: string[] | null;
      validFrom?: string;
      validUntil?: string;
      usageLimit?: number | null;
      isActive?: boolean;
      isArchived?: boolean;
    }
  ): Promise<OfferDiscount> {
    return adminFetch(`/api/admin/offers/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },

  async toggleOffer(id: string, isActive: boolean): Promise<OfferDiscount> {
    return adminFetch(`/api/admin/offers/${encodeURIComponent(id)}/toggle`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive })
    });
  },

  async deleteOffer(id: string): Promise<{ success: boolean }> {
    return adminFetch(`/api/admin/offers/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  },

  // --- SECURITY MONITORING, SESSIONS & BACKUPS ---
  async getSecurityMonitor(): Promise<SecurityMonitoringOverview> {
    return adminFetch('/api/admin/security/monitor');
  },

  async revokeSession(sessionId: string): Promise<{ success: boolean }> {
    return adminFetch(`/api/admin/security/sessions/${encodeURIComponent(sessionId)}/revoke`, {
      method: 'POST',
      body: JSON.stringify({})
    });
  },

  async listBackups(): Promise<any[]> {
    return adminFetch('/api/admin/security/backups');
  },

  async createBackup(reason?: string): Promise<any> {
    return adminFetch('/api/admin/security/backups', {
      method: 'POST',
      body: JSON.stringify({ reason: reason || 'Manual Security Snapshot' })
    });
  },

  async verifyBackup(id: string): Promise<{ valid: boolean; sha256?: string; message: string }> {
    return adminFetch(`/api/admin/security/backups/${encodeURIComponent(id)}/verify`, {
      method: 'POST',
      body: JSON.stringify({})
    });
  },

  async testRestoreBackup(id: string): Promise<{ ok: boolean; recordCounts: Record<string, number>; message: string }> {
    return adminFetch(`/api/admin/security/backups/${encodeURIComponent(id)}/test-restore`, {
      method: 'POST',
      body: JSON.stringify({})
    });
  }
};
