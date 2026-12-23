/**
 * Central Database Schemas & Shared Types for The Nitro Station – Gaming Adda
 * Step 1 Foundation
 */

// 1. Business Settings
export interface BusinessSettings {
  id: string;
  businessName: string;
  tagline: string;
  shortDescription: string;
  address: {
    shopNo: string;
    building: string;
    layout: string;
    locality: string;
    city: string;
    pincode: string;
    state: string;
    country: string;
    fullFormatted: string;
    googleMapsUrl?: string;
  };
  phone: string;
  instagram: string;
  instagramUrl: string;
  openingTime: string; // e.g. "11:00 AM"
  closingTime: string; // e.g. "11:00 PM"
  openingTimeFormatted: string;
  openDays: string; // e.g. "Monday to Sunday (All 7 Days)"
  googleMapsUrl: string;
  googleMapsEmbedQuery: string;
  websiteTitle: string;
  metaDescription: string;
  ogImageUrl?: string;
  currencySymbol: string;
  supportEmail?: string;
  slotHoldDurationMinutes?: number;
  bookingRules?: any;
  storeClosures?: StoreClosureEntry[];
  storeClosureStatus?: StoreClosureStatusPayload;
  updatedAt: string;
}

export type StoreOperatingStatus = 'open' | 'closed_today' | 'scheduled_closure';

export interface StoreClosureEntry {
  date: string; // "YYYY-MM-DD" (Asia/Kolkata)
  type: 'today' | 'scheduled';
  startTime?: string; // Optional "HH:MM" (24h, IST) for partial-day closure
  endTime?: string; // Optional "HH:MM" (24h, IST) for partial-day closure
  reason?: string;
  closedAt: string;
  closedBy: string;
  closedByUserId?: string;
}

export interface StoreClosureStatusPayload {
  status: StoreOperatingStatus;
  todayDate: string; // Asia/Kolkata YYYY-MM-DD
  isClosedToday: boolean;
  todayClosure: StoreClosureEntry | null;
  activeClosures: StoreClosureEntry[];
  upcomingClosures: StoreClosureEntry[];
  nextClosedDate: string | null;
  affectedBookingsToday: number;
}

export interface AffectedBookingSummary {
  id: string;
  bookingCode: string;
  customerName: string;
  customerPhone: string;
  date: string;
  displayTimeRange: string;
  experienceName: string;
  status: string;
  grandTotal: number;
  paidAmount: number;
}

// 2. Gaming Experience
export interface GamingExperience {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  image: string;
  isActive: boolean;
  pricingReference: {
    amount: number;
    unit: string; // e.g. "player / hour" or "player / 30 minutes"
    formatted: string;
  };
  basePrice?: number;
  stationCount?: number;
  defaultDurationMinutes?: number;
  hardware?: string[];
  highlights?: string[];
  availableEquipmentCount: number;
  equipmentStationNames: string[];
  features: string[];
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

// 3. Equipment / Station
export interface EquipmentStation {
  id: string;
  experienceId: string;
  name: string;
  type: 'ps5' | 'racing_simulator' | 'vr';
  status: 'available' | 'in_session' | 'reserved' | 'maintenance' | 'offline';
  hardwareSpecs: {
    consoleOrRig: string;
    display: string;
    audio: string;
    controllers: number;
  };
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

// 4. Game Item
export interface GameItem {
  id: string;
  name: string;
  slug: string;
  platform: string; // e.g. "PS5", "Racing Sim", "VR"
  experience: 'ps5' | 'racing' | 'vr';
  experienceId: string;
  image: string; // actual corresponding game artwork
  description: string;
  isActive: boolean;
  availabilityStatus: 'available' | 'maintenance' | 'coming_soon';
  hiddenReason?: string;
  isArchived?: boolean;
  archivedAt?: string;
  maxLocalPlayers: number;
  genre: string;
  highlights?: string[];
  hourlyPriceAdjustment?: number; // Flat ₹/hr increase (+) or decrease (-)
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

// 5. Pricing Tier
export interface PricingTier {
  id: string;
  experienceId: string;
  title: string;
  label?: string;
  price?: number;
  ratePerUnit: number;
  durationMinutes: number;
  unitLabel: string;
  description: string;
  savingsText?: string;
  isPopular?: boolean;
  twoPlayerPrice?: number;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

// 6. Snack / Beverage
export interface SnackBeverageItem {
  id: string;
  name: string;
  category: 'Beverages' | 'Energy Drinks' | 'Quick Bites' | 'Snacks' | string;
  price: number; // Selling price
  costPrice?: number; // Cost price
  currentStock: number;
  minimumStock: number;
  unit: 'Packet' | 'Bottle' | 'Can' | 'Piece' | 'Box' | string;
  image: string;
  description: string;
  isAvailable: boolean;
  hiddenReason?: string;
  isArchived?: boolean;
  archivedAt?: string;
  servingSize?: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

// Step 1 Foundation Placeholders for Future Steps:

export type BookingStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Alternative Suggested'
  | 'Customer Arrived'
  | 'Playing'
  | 'Completed'
  | 'Cancellation Requested'
  | 'Cancelled'
  | 'Rejected'
  | 'No-show'
  | 'Rescheduled'
  | 'Expired';

export interface BookingSnackItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  total: number;
}

export interface BookingCancellationRequest {
  requestedAt: string;
  requestedBy: 'customer' | 'admin';
  reason: string;
  previousStatus: BookingStatus;
  status: 'pending' | 'approved' | 'rejected';
  reviewedAt?: string;
  reviewedBy?: string;
  reviewNotes?: string;
  refundAmount?: number;
  refundMethod?: 'cash' | 'upi' | 'bank';
  refundReference?: string;
  refundStatus?: 'pending_review' | 'refunded' | 'not_applicable';
  cancellationSource?: 'customer_auto' | 'admin' | 'system';
  autoCancelled?: boolean;
}

export interface Booking {
  id: string;
  bookingCode: string; // e.g. "TN-20260930-001"
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  customerNotes?: string;
  experienceId: string;
  experienceName: string;
  experienceSlug: string;
  gameId?: string;
  gameName?: string;
  stationId: string;
  stationName: string;
  date: string; // "YYYY-MM-DD"
  startTime: string; // "17:00"
  endTime: string; // "19:00"
  displayTimeRange: string; // "5:00 PM – 7:00 PM"
  durationMinutes: number;
  durationLabel: string;
  playersCount: number;
  snacks: BookingSnackItem[];
  pricing: {
    ratePerUnit: number;
    baseRatePerUnit?: number;
    unitLabel: string;
    unitsBilled: number;
    basePrice?: number;
    additionalPlayerCharges?: number;
    gamePriceAdjustmentTotal?: number;
    gamingTotal: number;
    snacksTotal: number;
    discountAmount?: number;
    offerCode?: string;
    grandTotal: number;
  };
  bookingMethod: 'website' | 'whatsapp';
  bookingSource?: 'website' | 'whatsapp' | 'walk_in' | 'admin';
  paymentStatus?: 'unpaid' | 'partially_paid' | 'paid' | 'refunded';
  paymentMethod?: 'cash' | 'upi' | 'bank';
  paymentRefNumber?: string;
  amountPaid?: number;
  holdToken?: string;
  clientRequestId?: string;
  status: BookingStatus;
  checkInTime?: string;
  checkedInBy?: string;
  checkInMethod?: 'qr' | 'manual';
  qrToken?: string;
  qrPassId?: string;
  qrNonce?: string;
  qrExpiresAt?: string;
  snacksStockDeducted?: boolean;
  sessionStartTime?: string;
  sessionEndTime?: string;
  sessionStatus?: 'not_started' | 'active' | 'ended';
  rejectionReason?: string;
  cancellationReason?: string;
  cancellationRequest?: BookingCancellationRequest;
  staffNotes?: string;
  alternativeSlot?: {
    date: string;
    startTime: string;
    endTime: string;
    stationId?: string;
    stationName?: string;
    offeredAt: string;
    offeredBy?: string;
    status: 'offered' | 'accepted' | 'declined';
  };
  whatsappOptIn?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BookingItem {
  id: string;
  bookingId: string;
  experienceId: string;
}

export type SlotAvailabilityStatus =
  | 'AVAILABLE'
  | 'LIMITED'
  | 'FULLY_BOOKED'
  | 'HELD'
  | 'CLOSED'
  | 'MAINTENANCE'
  | 'PAST'
  | 'UNAVAILABLE';

export interface TemporaryHold {
  id: string;
  holdToken: string;
  clientIdentifier?: string; // Multi-tab / session tracking
  experienceId: string;
  stationId: string;
  stationName: string;
  date: string; // "YYYY-MM-DD"
  startTime: string; // "17:00"
  endTime: string; // "19:00"
  durationMinutes: number;
  playersCount: number;
  status: 'active' | 'converted' | 'expired' | 'released';
  createdAt: string;
  expiresAt: string; // 5 mins from createdAt
}

export interface AvailableTimeSlot {
  startTime: string; // "17:00"
  endTime: string; // "19:00"
  displayLabel: string; // "5:00 PM – 7:00 PM"
  startDisplay: string; // "5:00 PM"
  endDisplay: string; // "7:00 PM"
  stationId: string;
  stationName: string;
  isAvailable: boolean;
  slotStatus: SlotAvailabilityStatus;
  availableStationsCount: number;
  totalStationsCount: number;
  reason?: string;
}

export interface CreateHoldPayload {
  experienceId: string;
  date: string; // "YYYY-MM-DD"
  startTime: string; // "17:00"
  durationMinutes: number;
  playersCount: number;
  clientIdentifier?: string;
  customerPhone?: string;
}

export interface CreateBookingPayload {
  holdToken: string;
  clientRequestId?: string; // Idempotency token to prevent duplicate bookings
  experienceId: string;
  gameId?: string;
  date: string;
  startTime: string;
  durationMinutes: number;
  playersCount: number;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  customerNotes?: string;
  snacks?: Array<{ id: string; quantity: number }>;
  offerCode?: string;
  bookingMethod: 'website' | 'whatsapp';
}

export interface GamingSession {
  id: string;
  stationId: string;
  status: string;
}

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  movementType: 'Stock Added' | 'Stock Removed' | 'Customer Sale' | 'Manual Adjustment' | 'Damaged' | 'Expired' | 'Correction';
  quantity: number;
  previousStock: number;
  newStock: number;
  reason?: string;
  recordedBy: string;
  bookingId?: string;
  bookingCode?: string;
  timestamp: string;
}

export interface InventoryRecord {
  id: string;
  itemId: string;
}

export type FinanceDatePreset =
  | 'today'
  | 'yesterday'
  | 'last_7_days'
  | 'last_30_days'
  | 'this_month'
  | 'previous_month'
  | 'this_quarter'
  | 'this_year'
  | 'custom';

export interface ExpenseRecord {
  id: string;
  expenseCode?: string; // Auto-generated e.g. EXP-20261214-0001
  title?: string;
  date: string; // "YYYY-MM-DD" (Asia/Kolkata)
  time?: string; // "HH:mm" 24-hour stored, displayed in 12-hour IST
  category: string;
  description: string;
  amount: number;
  paymentMethod: 'Cash' | 'UPI' | 'Bank Transfer' | 'Other';
  paymentStatus?: 'paid' | 'pending' | 'unpaid';
  referenceNumber?: string;
  vendorName?: string;
  invoiceNumber?: string;
  invoiceUrl?: string;
  recurringExpenseId?: string;
  billingMonth?: string; // "YYYY-MM"
  addedBy: string;
  addedById?: string;
  updatedBy?: string;
  updatedById?: string;
  notes?: string;
  status: 'active' | 'voided';
  voidReason?: string;
  voidedBy?: string;
  voidedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RecurringExpense {
  id: string;
  title: string;
  category: string;
  expectedAmount: number;
  vendorName: string;
  dueDayOfMonth: number; // 1–31
  paymentMethod: 'Cash' | 'UPI' | 'Bank Transfer' | 'Other';
  reminderDaysBefore: number;
  isActive: boolean;
  notes?: string;
  lastPaidMonth?: string; // "YYYY-MM"
  lastPaidAmount?: number;
  lastPaidAt?: string;
  lastExpenseId?: string;
  createdBy: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RecurringExpenseMonthView extends RecurringExpense {
  month: string; // "YYYY-MM"
  dueDate: string; // "YYYY-MM-DD"
  monthStatus: 'paid' | 'due_soon' | 'overdue' | 'upcoming';
  actualPaidAmount: number | null;
  variance: number | null; // actual - expected
  linkedExpenseId?: string;
  linkedExpenseDate?: string;
}

export interface ExpenseCategoryItem {
  name: string;
  isDefault: boolean;
  isDisabled: boolean;
  usageCount: number;
}

export interface ExpenseCategoriesResponse {
  defaultCategories: string[];
  customCategories: string[];
  disabledCategories: string[];
  activeCategories: string[];
  allCategories: string[];
  items: ExpenseCategoryItem[];
}

export interface ExpenseDashboardSummary {
  startDate: string;
  endDate: string;
  todayTotal: number;
  thisWeekTotal: number;
  thisMonthTotal: number;
  thisYearTotal: number;
  filteredTotal: number;
  paidBillsTotal: number;
  paidBillsCount: number;
  pendingBillsTotal: number;
  pendingBillsCount: number;
  unpaidBillsTotal: number;
  unpaidBillsCount: number;
  cashTotal: number;
  upiTotal: number;
  bankTotal: number;
  otherTotal: number;
  categoryBreakdown: Array<{
    category: string;
    amount: number;
    count: number;
    sharePercent: number;
  }>;
  vendorBreakdown: Array<{
    vendor: string;
    amount: number;
    count: number;
  }>;
}

export interface UnifiedTransaction {
  id: string;
  transactionCode: string;
  type: 'Income' | 'Expense' | 'Refund';
  category: string;
  amount: number;
  signedAmount: number;
  paymentMethod: 'Cash' | 'UPI' | 'Bank Transfer' | 'Other';
  status: 'Paid' | 'Pending' | 'Unpaid' | 'Refunded' | 'Voided';
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  timestamp: string; // ISO
  createdBy: string;
  updatedBy?: string;
  updatedAt?: string;
  description: string;
  partyName?: string;
  referenceId?: string;
  sourceModule: 'booking_payment' | 'other_income' | 'offline_revenue' | 'membership' | 'expense' | 'refund';
}

export interface MaintenanceTicket {
  id: string;
  stationId: string;
  stationName: string;
  experienceId: string;
  experienceName?: string;
  problem: string;
  description: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
  reportedBy: string;
  reportedAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
  resolutionNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WaitlistEntry {
  id: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  experienceId: string;
  experienceName: string;
  gameId?: string;
  gameName?: string;
  date: string; // "YYYY-MM-DD"
  preferredTime: string; // "17:00"
  durationMinutes: number;
  playersCount: number;
  status: 'WAITING' | 'NOTIFIED' | 'BOOKED' | 'CANCELLED' | 'EXPIRED';
  notes?: string;
  notifiedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OperationsStats {
  today: string;
  todayBookingsCount: number;
  pendingBookingsCount: number;
  confirmedBookingsCount: number;
  expectedCustomersCount: number;
  arrivedCustomersCount: number;
  activeSessionsCount: number;
  sessionsEndingSoonCount: number;
  completedSessionsCount: number;
  cancelledBookingsCount: number;
  noShowsCount: number;
  availableStationsCount: number;
  occupiedStationsCount: number;
  maintenanceStationsCount: number;
  offlineStationsCount: number;
  waitlistCount: number;
  todayGamingRevenue: number;
  todaySnacksRevenue: number;
  todayTotalRevenue: number;
}

export interface BlockedTimeSlot {
  id: string;
  experienceId?: string;
  stationId?: string; // specific station or undefined for all stations of experience
  date: string; // "YYYY-MM-DD"
  startTime: string; // "17:00"
  endTime: string; // "19:00"
  reason: 'maintenance' | 'store_closed' | 'admin_block' | 'event';
  note?: string;
  createdAt: string;
}

export type RealtimeEventType =
  | 'BOOKING_CREATED'
  | 'BOOKING_STATUS_CHANGED'
  | 'BOOKING_CANCELLED'
  | 'BOOKING_RESCHEDULED'
  | 'HOLD_CREATED'
  | 'HOLD_EXPIRED'
  | 'HOLD_RELEASED'
  | 'SLOT_AVAILABLE'
  | 'MAINTENANCE_BLOCK'
  | 'STATION_STATUS_CHANGED'
  | 'STORE_HOURS_CHANGED'
  | 'ADMIN_AVAILABILITY_CHANGE'
  | 'AVAILABILITY_INVALIDATED'
  | 'NOTIFICATION_NEW'
  | 'NOTIFICATION_READ'
  | 'BOOKING_ALTERNATIVE_OFFERED'
  | 'WHATSAPP_MESSAGE_RECEIVED'
  | 'REFERRAL_UPDATED'
  | 'REFERRAL_REWARDED'
  | 'REFERRAL_SETTINGS_UPDATED'
  | 'MEMBERSHIP_UPDATED'
  | 'SITE_IMAGE_UPDATED'
  | 'SITE_IMAGES_CHANGED'
  | 'SETTINGS_UPDATED'
  | 'EXPERIENCES_UPDATED'
  | 'GAMES_UPDATED'
  | 'SNACKS_UPDATED'
  | 'PRICING_UPDATED'
  | 'CREDIT_EARNED'
  | 'REWARDS_UPDATED'
  | 'SESSION_COMPLETED'
  | 'HERO_FRAMES_UPDATED'
  | 'ADS_UPDATED'
  | 'OFFLINE_REVENUE_UPDATED'
  | 'EXPENSE_UPDATED'
  | 'CUSTOMER_UNBLOCKED'
  | 'PAYMENT_UPDATED'
  | 'CANCELLATION_UPDATED'
  | 'OFFER_UPDATED'
  | 'INVENTORY_UPDATED'
  | 'HEARTBEAT';

export interface RealtimeMessage {
  type: RealtimeEventType;
  experienceId?: string;
  date?: string;
  startTime?: string;
  endTime?: string;
  stationId?: string;
  holdToken?: string;
  bookingCode?: string;
  timestamp: string;
  meta?: Record<string, any>;
}

export interface SystemNotification {
  id: string;
  notification_id?: string; // alias for id
  recipient_type?: 'customer' | 'admin' | 'staff' | 'all';
  recipient_id?: string;
  recipientUserId?: string; // specific user or 'ALL_ADMINS' / permission string
  recipientPhone?: string; // For customer WhatsApp / in-app / push
  type:
    | 'new_booking'
    | 'booking_accepted'
    | 'booking_confirmed'
    | 'booking_pending'
    | 'booking_rejected'
    | 'alternative_suggested'
    | 'alternative_accepted'
    | 'alternative_declined'
    | 'alternative_slot'
    | 'booking_cancelled'
    | 'booking_rescheduled'
    | 'booking_reminder'
    | 'today_reminder'
    | 'late_arrival'
    | 'check_in'
    | 'session_started'
    | 'session_ending'
    | 'session_ended'
    | 'session_completed'
    | 'credit_earned'
    | 'reward_available'
    | 'reward_redeemed'
    | 'reward_expiry'
    | 'leaderboard_top5'
    | 'leaderboard_champion'
    | 'monthly_leaderboard'
    | 'retention_inactivity'
    | 'retention_reward_close'
    | 'birthday'
    | 'payment_received'
    | 'refund_recorded'
    | 'low_stock'
    | 'out_of_stock'
    | 'daily_closing'
    | 'security_alert'
    | 'whatsapp_incoming'
    | 'customer_message'
    | 'privacy_request'
    | 'system'
    | string;
  notification_type?: string;
  title: string;
  message: string;
  relatedRecordId?: string;
  relatedRecordType?: 'booking' | 'station' | 'snack' | 'user' | 'closing' | 'security' | 'payment' | 'reward' | 'credit' | 'inquiry' | 'privacy' | string;
  related_booking_id?: string;
  related_reward_id?: string;
  related_credit_transaction_id?: string;
  channel?: 'in_app' | 'fcm' | 'whatsapp' | 'email' | 'all';
  delivery_channel?: 'in_app' | 'push' | 'whatsapp' | 'email' | 'all';
  priority: 'normal' | 'important' | 'critical' | 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL';
  read?: boolean;
  status?: 'unread' | 'read' | 'archived';
  readAt?: string;
  read_at?: string;
  createdAt: string;
  created_at?: string;
  deliveryStatus?: 'pending' | 'sent' | 'delivered' | 'failed' | 'read';
  delivery_status?: 'pending' | 'sent' | 'delivered' | 'failed' | 'read';
  deliveryError?: string;
  idempotencyKey?: string;
  idempotency_key?: string;
  action_type?: 'view_booking' | 'accept_alternative' | 'decline_alternative' | 'redeem_reward' | 'view_rewards' | 'view_leaderboard' | 'directions' | string;
  action_url?: string;
  action_payload?: Record<string, any>;
  meta?: Record<string, any>;
}

export interface NitroReward {
  id: string;
  title: string;
  description: string;
  creditsCost: number;
  icon: string;
  category: 'drink' | 'snack' | 'gaming' | 'merch';
  isActive: boolean;
  expiryDays?: number;
}

export interface CustomerRewardRedemption {
  id: string;
  rewardId: string;
  rewardTitle: string;
  rewardCode: string; // e.g. "NS-4821"
  customerPhone: string;
  customerName: string;
  creditsUsed: number;
  redeemedAt: string;
  status: 'available' | 'redeemed' | 'used' | 'expired';
  usedAt?: string;
  usedByStaffId?: string;
}

export interface NitroCreditTransaction {
  id: string;
  customerPhone: string;
  amount: number;
  type: 'session_completed' | 'reward_redemption' | 'birthday_bonus' | 'admin_adjustment' | 'challenge' | 'retention_bonus';
  reason: string;
  previousBalance: number;
  newBalance: number;
  relatedBookingId?: string;
  createdAt: string;
}

export interface CustomerNotificationPreferences {
  customerPhone: string;
  bookingNotifications: boolean;
  bookingReminders: boolean;
  creditNotifications: boolean;
  rewardNotifications: boolean;
  leaderboardNotifications: boolean;
  retentionNotifications: boolean;
  pushEnabled: boolean;
  whatsappEnabled: boolean;
  soundEnabled: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string; // "22:00"
  quietHoursEnd: string; // "08:00"
  updatedAt: string;
}

export interface AdminNotificationSettings {
  remindersEnabled: boolean;
  remind24h: boolean;
  remind2h: boolean;
  remind30m: boolean;
  lateArrivalReminderEnabled: boolean;
  retentionEnabled: boolean;
  retentionInactivityDays: number;
  birthdayBonusEnabled: boolean;
  birthdayBonusCredits: number;
  quietHoursStart: string;
  quietHoursEnd: string;
  maxDailyNotificationsPerCustomer: number;
  soundEnabled: boolean;
  channels: {
    inApp: boolean;
    fcmPush: boolean;
    whatsapp: boolean;
    email: boolean;
  };
  updatedAt?: string;
}

export interface DeviceToken {
  id: string;
  userId: string;
  token: string;
  deviceName?: string;
  platform: 'web' | 'android' | 'ios';
  createdAt: string;
  lastUsedAt: string;
  isActive: boolean;
}

export interface NotificationPreference {
  userId: string;
  newBooking: boolean;
  bookingConfirmation: boolean;
  cancellation: boolean;
  sessionWarning: boolean;
  payment: boolean;
  inventory: boolean;
  dailyClosing: boolean;
  security: boolean; // Cannot be disabled if admin
  reports: boolean;
  channels: {
    inApp: boolean;
    fcmPush: boolean;
    whatsapp: boolean;
  };
  updatedAt: string;
}

export interface WhatsAppMessage {
  id: string;
  conversationId: string;
  direction: 'inbound' | 'outbound';
  customerPhone: string;
  customerName?: string;
  text: string;
  timestamp: string;
  status: 'sent' | 'delivered' | 'read' | 'failed';
  bookingId?: string;
  metadata?: Record<string, any>;
}

export interface WhatsAppConfig {
  phoneNumberId: string;
  businessAccountId: string;
  displayPhoneNumber: string;
  webhookVerifyToken: string;
  isEnabled: boolean;
  autoReplyEnabled: boolean;
  officialMapsUrl: string;
  updatedAt: string;
}

export type AdminPermission =
  // Dashboard & Business
  | 'VIEW_DASHBOARD'
  | 'VIEW_BUSINESS_DASHBOARD'
  | 'VIEW_REVENUE'
  | 'VIEW_PNL'
  | 'VIEW_REPORTS'
  | 'EXPORT_REPORTS'

  // Bookings
  | 'VIEW_BOOKINGS'
  | 'CREATE_BOOKING'
  | 'EDIT_BOOKING'
  | 'CANCEL_BOOKING'
  | 'RESCHEDULE_BOOKING'
  | 'CONFIRM_BOOKING'
  | 'ACCEPT_BOOKING'
  | 'REJECT_BOOKING'
  | 'CREATE_WALKIN'

  // Operations
  | 'VIEW_OPERATIONS'
  | 'CHECKIN_CUSTOMER'
  | 'CHECK_IN'
  | 'START_SESSION'
  | 'END_SESSION'
  | 'EXTEND_SESSION'
  | 'ASSIGN_STATION'
  | 'REASSIGN_STATION'
  | 'MANAGE_MAINTENANCE'
  | 'MANAGE_BLOCKED_TIME'
  | 'MANAGE_WAITLIST'

  // Payments
  | 'VIEW_PAYMENTS'
  | 'RECORD_PAYMENT'
  | 'EDIT_PAYMENT'
  | 'REFUND_PAYMENT'
  | 'MANAGE_PAYMENTS'

  // Inventory
  | 'VIEW_INVENTORY'
  | 'MANAGE_INVENTORY'
  | 'ADD_PRODUCT'
  | 'EDIT_PRODUCT'
  | 'DEACTIVATE_PRODUCT'
  | 'ADJUST_STOCK'
  | 'MANAGE_SNACKS'

  // Expenses
  | 'VIEW_EXPENSES'
  | 'CREATE_EXPENSE'
  | 'EDIT_EXPENSE'
  | 'VOID_EXPENSE'

  // Daily Closing
  | 'VIEW_DAILY_CLOSING'
  | 'CREATE_DAILY_CLOSING'
  | 'REOPEN_DAILY_CLOSING'

  // Customers
  | 'VIEW_CUSTOMERS'
  | 'VIEW_CUSTOMER_HISTORY'
  | 'VIEW_CUSTOMER_ANALYTICS'

  // Catalog & Hardware
  | 'VIEW_GAMES'
  | 'MANAGE_GAMES'
  | 'VIEW_EXPERIENCES'
  | 'MANAGE_EXPERIENCES'
  | 'VIEW_EQUIPMENT'
  | 'MANAGE_EQUIPMENT'
  | 'VIEW_PRICING'
  | 'MANAGE_PRICING'

  // Users & Staff
  | 'VIEW_USERS'
  | 'CREATE_USER'
  | 'EDIT_USER'
  | 'DEACTIVATE_USER'
  | 'MANAGE_ROLES'
  | 'MANAGE_PERMISSIONS'
  | 'MANAGE_USERS'
  | 'VIEW_STAFF_ANALYTICS'

  // Security & Audit
  | 'VIEW_AUDIT_LOG'
  | 'MANAGE_SECURITY_SETTINGS'
  | 'MANAGE_SETTINGS'
  | '*';

export type UserStatus = 'active' | 'inactive' | 'suspended';

export interface User {
  id: string;
  username: string;
  name: string;
  fullName?: string;
  email: string;
  phone: string;
  passwordHash?: string;
  salt?: string;
  roleId: string;
  role?: string;
  permissions: AdminPermission[];
  customPermissionsOverride?: AdminPermission[];
  status?: UserStatus;
  isActive: boolean;
  lastLoginAt?: string;
  lastActivityAt?: string;
  lastLoginIp?: string;
  lastLoginDevice?: string;
  firstLoginCelebrationShown?: boolean;
  mustChangePassword?: boolean;
  mfaEnabled?: boolean;
  mfaEnabledAt?: string;
  // Server-only MFA secrets (always stripped before sending to clients)
  mfaSecret?: string;
  mfaPendingSecret?: string;
  mfaRecoveryCodeHashes?: string[];
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SecurityEvent {
  id: string;
  severity: 'info' | 'warning' | 'high' | 'critical';
  category:
    | 'auth'
    | 'mfa'
    | 'session'
    | 'access_control'
    | 'rate_limit'
    | 'finance'
    | 'booking'
    | 'backup'
    | 'system';
  action: string;
  actorId?: string;
  actorName?: string;
  ipAddress?: string;
  userAgent?: string;
  path?: string;
  summary: string;
  details?: Record<string, any>;
  requestId?: string;
  prevHash?: string;
  integrityHash?: string;
  timestamp: string;
}

export interface AdminSessionInfo {
  sessionId: string;
  userId: string;
  userName: string;
  role: string;
  ipAddress: string;
  deviceLabel: string;
  createdAt: string;
  lastActivityAt: string;
  expiresAt: string;
  isCurrent?: boolean;
}

export interface SecurityMonitoringOverview {
  status: 'healthy' | 'attention' | 'critical';
  postureScore: number;
  lastAuditAt: string;
  activeSessionsCount: number;
  failedLogins24h: number;
  rateLimitBlocks24h: number;
  suspiciousEvents24h: number;
  criticalAlertsCount: number;
  mfaAdoption: {
    enabledCount: number;
    totalActiveAdmins: number;
  };
  activeSessions: AdminSessionInfo[];
  recentEvents: SecurityEvent[];
  backupsCount: number;
  latestBackupAt?: string;
  checks: Array<{
    id: string;
    label: string;
    status: 'pass' | 'warn';
    detail: string;
  }>;
}

export interface PermissionRole {
  id: string;
  name: string;
  description: string;
  permissions: AdminPermission[];
  isSystem?: boolean;
}

export interface SecuritySettings {
  inactivityTimeoutMinutes: number; // default 5
  maxFailedLoginAttempts: number; // default 5
  lockoutDurationMinutes: number; // default 15
  requireSensitiveActionConfirmation: boolean; // default true
  passwordMinLength: number; // default 8
  updatedAt?: string;
  updatedBy?: string;
}

export interface AuditLog {
  id: string;
  userId: string;
  userName: string;
  action: string;
  entityType?: string;
  entityId?: string;
  details?: any;
  recordType?: 'booking' | 'payment' | 'expense' | 'recurring_expense' | 'daily_closing' | 'equipment' | 'game' | 'snack' | 'pricing' | 'user' | 'settings' | 'block' | 'session' | 'waitlist' | 'maintenance' | string;
  recordId?: string;
  oldValue?: any;
  newValue?: any;
  reason?: string;
  deviceInfo?: string;
  timestamp: string;
  ipAddress?: string;
}

export interface PaymentRecord {
  id: string;
  bookingId: string;
  bookingCode: string;
  entryType?: 'booking_payment' | 'refund' | 'other_income';
  category?: string;
  customerName?: string;
  customerPhone?: string;
  bookingSource?: string;
  amount: number;
  gamingAmount?: number;
  snacksAmount?: number;
  paymentMethod: 'cash' | 'upi' | 'bank';
  paymentStatus: 'unpaid' | 'partially_paid' | 'paid' | 'refunded';
  referenceNumber?: string;
  recordedBy: string;
  recordedAt: string;
  notes?: string;
}

export interface OfferDiscount {
  id: string;
  code: string;
  title: string;
  description?: string;
  discountType: 'percentage' | 'flat';
  discountValue: number;
  minBookingAmount: number;
  maxDiscountAmount?: number;
  applicableExperienceIds?: string[];
  validFrom: string; // YYYY-MM-DD
  validUntil: string; // YYYY-MM-DD
  usageLimit?: number;
  usedCount: number;
  isActive: boolean;
  isArchived?: boolean;
  archivedAt?: string;
  archivedBy?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicOffer {
  id: string;
  code: string;
  title: string;
  description?: string;
  discountType: 'percentage' | 'flat';
  discountValue: number;
  minBookingAmount: number;
  maxDiscountAmount?: number;
  applicableExperienceIds?: string[];
  validFrom: string; // YYYY-MM-DD
  validUntil: string; // YYYY-MM-DD
}

export interface ProfitLossStatement {
  period: FinanceDatePreset | 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual' | 'custom';
  periodLabel: string;
  startDate: string;
  endDate: string;
  generatedAt: string;
  revenueRecognitionBasis: string;
  // 1-4: Revenue section
  bookingCollections: number;
  walkInCollections: number;
  membershipCollections: number;
  otherIncome: number;
  // Granular Revenue Breakdown (non-double-counted view)
  revenueBreakdown?: {
    ps5Bookings: number;
    racingSimBookings: number;
    vrBookings: number;
    otherGamingBookings: number;
    walkInRevenue: number;
    snacksRevenue: number;
    beverageRevenue: number;
    membershipRevenue: number;
    otherIncome: number;
  };
  grossRevenue: number;
  discounts: number;
  refunds: number;
  netRevenue: number;
  // 5-13: Costs & Operating Expenses
  directOperatingCosts: number;
  grossProfit: number;
  operatingExpenses: {
    employeeExpenses: number;
    rent: number;
    electricity: number;
    internet: number;
    maintenance: number;
    repairs?: number;
    marketing: number;
    transportation?: number;
    snacksPurchases?: number;
    beveragePurchases?: number;
    otherExpenses: number;
  };
  totalOperatingExpenses: number;
  totalAllExpenses?: number;
  // 14: Operating Profit/Loss
  operatingProfitLoss: number;
  operatingMarginPercent: number;
  expensePercentage?: number | null;
  revenueGrowthPercent?: number | null;
  expenseGrowthPercent?: number | null;
  profitGrowthPercent?: number | null;
  // Collections & Receivables Memo
  bookingValue?: number;
  actualCollections?: number;
  cashCollections: number;
  upiCollections: number;
  bankCollections?: number;
  cashExpenses?: number;
  upiExpenses?: number;
  bankExpenses?: number;
  pendingBillsTotal?: number;
  outstandingReceivables: number;
  totalCompletedSessions: number;
  totalBookingsCount: number;
}

export interface FinancialAnalyticsPayload {
  preset: FinanceDatePreset;
  startDate: string;
  endDate: string;
  periodLabel: string;
  pnl: ProfitLossStatement;
  expenseSummary: ExpenseDashboardSummary;
  revenueVsExpenseSeries: Array<{
    key: string;
    label: string;
    revenue: number;
    expenses: number;
    profit: number;
  }>;
  expenseByCategory: Array<{
    category: string;
    amount: number;
    count: number;
    sharePercent: number;
  }>;
  monthlyPerformance: Array<{
    month: string; // YYYY-MM
    label: string; // e.g. Dec 2026
    revenue: number;
    expenses: number;
    profit: number;
    loss: number;
  }>;
  paymentMethodBreakdown: Array<{
    method: 'Cash' | 'UPI' | 'Bank Transfer' | 'Other';
    collections: number;
    expenses: number;
    netFlow: number;
  }>;
}

export type BusinessHealthStatus = 'GREEN' | 'RED' | 'YELLOW' | 'BLUE';

export type FinancialPeriodType = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export interface GrowthMetric {
  current: number;
  previous: number;
  delta: number;
  percent: number | null; // null when baseline is 0 or profit<->loss transition would be misleading
  displayPercent: string; // e.g. "+30.00%", "-12.50%", "New (from ₹0)", "Loss → Profit"
  direction: 'up' | 'down' | 'flat';
  transition?: 'normal' | 'zero_baseline' | 'loss_to_profit' | 'profit_to_loss' | 'both_loss';
}

export interface MultiPeriodPnlCard {
  id: 'today' | 'yesterday' | 'weekly' | 'monthly' | 'previous_month' | 'yearly';
  label: string;
  startDate: string;
  endDate: string;
  previousStartDate: string;
  previousEndDate: string;
  grossIncome: number;
  discounts: number;
  refunds: number;
  netRevenue: number;
  totalExpenses: number;
  operatingProfitLoss: number;
  isLoss: boolean;
  profitMarginPercent: number;
  expensePercentage: number | null;
  revenueGrowth: GrowthMetric;
  expenseGrowth: GrowthMetric;
  profitGrowth: GrowthMetric;
}

export interface FinancialInsightItem {
  id: string;
  severity: 'positive' | 'warning' | 'critical' | 'neutral';
  category: 'growth' | 'revenue' | 'expenses' | 'profitability' | 'experience' | 'period' | 'recommendation';
  headline: string;
  detail: string;
  metricValue?: string;
}

export interface CategoryComparisonItem {
  category: string;
  currentAmount: number;
  previousAmount: number;
  delta: number;
  growth: GrowthMetric;
  sharePercent: number;
  count: number;
}

export interface ExperienceRevenueComparisonItem {
  key: string;
  label: string;
  currentAmount: number;
  previousAmount: number;
  delta: number;
  growth: GrowthMetric;
  sharePercent: number;
}

export interface MonthlyGrowthTrendPoint {
  month: string; // YYYY-MM
  label: string; // e.g. Dec 26
  revenue: number;
  previousRevenue: number;
  expenses: number;
  previousExpenses: number;
  netProfit: number;
  previousNetProfit: number;
  profit: number;
  loss: number;
  revenueGrowthPercent: number | null;
  revenueGrowthLabel: string;
  expenseGrowthPercent: number | null;
  expenseGrowthLabel: string;
  profitGrowthPercent: number | null;
  profitGrowthLabel: string;
}

export interface FinancialPeriodSnapshot {
  id: string;
  periodType: FinancialPeriodType;
  periodKey: string; // e.g. 2026-12-14, 2026-W50, 2026-12, 2026-Q4, 2026
  periodLabel: string;
  startDate: string;
  endDate: string;
  previousStartDate: string;
  previousEndDate: string;
  version: number;
  isLatest: boolean;
  supersededById?: string;
  supersededAt?: string;
  previousSnapshotId?: string;
  recalculationReason?: string;

  totalGrossIncome: number;
  totalDiscounts: number;
  totalRefunds: number;
  netRevenue: number;
  totalExpenses: number;
  operatingProfitLoss: number;
  profitMarginPercent: number;
  expensePercentage: number | null;
  bookingValue: number;
  actualCollections: number;
  outstandingReceivables: number;

  revenueGrowth: GrowthMetric;
  expenseGrowth: GrowthMetric;
  profitGrowth: GrowthMetric;
  previousPeriodSummary: {
    netRevenue: number;
    totalExpenses: number;
    operatingProfitLoss: number;
    profitMarginPercent: number;
  };

  businessStatus: BusinessHealthStatus;
  businessStatusLabel: string;

  sourceTrace: {
    paymentCount: number;
    expenseCount: number;
    bookingCount: number;
    offlineRevenueCount: number;
    membershipTxCount: number;
    sourceHash: string;
  };

  calculatedAt: string;
  generatedBy: string;
  generationTrigger: 'auto' | 'manual' | 'recalculation';
}

export interface AutomatedBusinessAnalysisPayload {
  preset: FinanceDatePreset;
  startDate: string;
  endDate: string;
  previousStartDate: string;
  previousEndDate: string;
  periodLabel: string;
  previousPeriodLabel: string;
  generatedAt: string;

  // Core current & previous statements
  currentPnl: ProfitLossStatement;
  previousPnl: ProfitLossStatement;

  // Authoritative summary & growth metrics
  summary: {
    bookingValue: number;
    actualCollections: number;
    outstandingPayments: number;
    recognisedNetRevenue: number;
    totalGrossIncome: number;
    totalDiscounts: number;
    totalRefunds: number;
    totalExpenses: number;
    operatingProfit: number;
    operatingLoss: number;
    netProfitOrLoss: number;
    profitMarginPercent: number;
    expensePercentage: number | null;
    revenueGrowth: GrowthMetric;
    expenseGrowth: GrowthMetric;
    profitGrowth: GrowthMetric;
  };

  // Business health status indicator (4-state deterministic evaluation)
  healthStatus: {
    code: BusinessHealthStatus;
    label: string; // e.g. PROFITABLE & GROWING, OPERATING LOSS, COST PRESSURE WARNING, STABLE PERFORMANCE
    shortBadge: string; // e.g. PROFITABLE, NET LOSS, WATCH COSTS, STABLE
    summary: string;
    criteria: string[];
  };

  // Multi-period automatic P&L scoreboard (Today, Yesterday, Weekly, Monthly, Previous Month, Yearly)
  multiPeriodPnl: MultiPeriodPnlCard[];

  // Intelligent deterministic analysis insights & management recommendations
  insights: FinancialInsightItem[];
  recommendations: string[];

  // Highlights
  highlights: {
    highestExpenseCategory: { category: string; amount: number; sharePercent: number } | null;
    fastestGrowingExpense: { category: string; currentAmount: number; previousAmount: number; growthLabel: string } | null;
    topRevenueExperience: { label: string; amount: number; sharePercent: number } | null;
    bestMonth: { label: string; month: string; netProfit: number; revenue: number } | null;
    worstMonth: { label: string; month: string; netProfit: number; revenue: number } | null;
  };

  // 7 Interactive Graph Datasets
  graphs: {
    // Graph 1: Income vs Expenses (period buckets)
    incomeVsExpenses: Array<{
      key: string;
      label: string;
      revenue: number;
      expenses: number;
      netProfit: number;
    }>;
    // Graph 2, 3, 4, 5: 12-month trend with Profit/Loss + Revenue Growth % + Expense Growth % + Net Profit Growth %
    monthlyGrowthTrends: MonthlyGrowthTrendPoint[];
    // Graph 6: Category-wise Expenses (current vs previous period)
    categoryExpenses: CategoryComparisonItem[];
    // Graph 7: Experience-wise Revenue (current vs previous period)
    experienceRevenue: ExperienceRevenueComparisonItem[];
  };

  // Snapshot freshness status for current active period
  snapshotStatus: {
    latestSnapshot: FinancialPeriodSnapshot | null;
    hasUnderlyingChanges: boolean;
    activeSnapshotsCount: number;
  };
}

export interface AdminQrLookupResult {
  booking: Booking;
  qrVerified: boolean;
  qrExpired: boolean;
  qrExpiresAt?: string;
  qrRejectionReason?: string;
  alreadyCheckedIn: boolean;
  alreadyPaid: boolean;
  gamingTotal: number;
  snacksTotal: number;
  grandTotal: number;
  amountPaid: number;
  remainingBalance: number;
  customerCredits: number;
  availableSnacks: SnackBeverageItem[];
}

export interface OfflineDailyRevenueEntry {
  id: string;
  date: string; // "YYYY-MM-DD"
  amount: number;
  paymentMethod: 'cash' | 'upi' | 'mixed';
  note?: string;
  recordedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminQrCheckInPayload {
  bookingIdOrCode: string;
  qrToken?: string;
  checkInMethod: 'qr' | 'manual';
  extraSnacks?: Array<{ id: string; quantity: number }>;
  collectPayment: boolean;
  paymentAmount?: number;
  paymentMethod?: 'cash' | 'upi';
  referenceNumber?: string;
  notes?: string;
  startSessionNow?: boolean;
}

export interface AdminQrCheckInResult {
  booking: Booking;
  payment?: PaymentRecord;
  qrVerified: boolean;
  snacksAddedCount: number;
  creditsEarned?: number;
  newCreditBalance?: number;
  rewardsAutoAwarded?: boolean;
  dashboardStats: any;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  avatarUrl?: string;
  avatarStoragePath?: string;
  notes?: string;
  nitroCredits?: number;
  lifetimeCredits?: number;
  birthday?: string; // YYYY-MM-DD
  birthdayBonusYear?: number;
  lastActiveAt?: string;
  leaderboardOptOut?: boolean;
  referralCode?: string;
  referredByCode?: string;
  referredByPhone?: string;
  activeMembershipId?: string;
  membershipPlanName?: string;
  membershipExpiryDate?: string;
  totalBookings?: number;
  completedBookings?: number;
  cancelledBookings?: number;
  totalSpent?: number;
  firstVisit?: string;
  lastVisit?: string;
  createdAt?: string;
  updatedAt?: string;
  // Server-only credential fields (stripped before sending to clients)
  passwordHash?: string;
  passwordSalt?: string;
  securityQuestion?: string;
  securityAnswerHash?: string;
  securityAnswerSalt?: string;
  // Safe auth status metadata returned to clients / admin
  hasPassword?: boolean;
  hasSecurityQuestion?: boolean;
  mustChangePassword?: boolean;
  passwordUpdatedAt?: string;
  passwordResetByStaff?: string;
  // Automatic no-show tracking & booking block state
  consecutiveNoShows?: number;
  totalNoShows?: number;
  bookingBlocked?: boolean;
  bookingBlockedAt?: string;
  bookingBlockedReason?: string;
  bookingBlockHistory?: CustomerBookingBlockEvent[];
}

export interface CustomerBookingBlockEvent {
  action: 'auto_blocked' | 'unblocked';
  reason: string;
  staffName?: string;
  staffId?: string;
  at: string;
  noShowCountAtTime: number;
}

export const CUSTOMER_SECURITY_QUESTIONS = [
  'What was the name of your first school?',
  'What is your all-time favorite video game?',
  'What was your childhood nickname?',
  "What is your mother's first name?",
  'In which city were you born?',
  'What was the name of your first pet?'
] as const;

export interface CustomerPhoneStatus {
  status: 'password_protected' | 'guest_unclaimed' | 'new';
  hasPassword: boolean;
  hasSecurityQuestion: boolean;
  hasExistingHistory: boolean;
}

export interface CustomerAuthResult {
  success: boolean;
  customer: Customer;
  sessionToken: string;
  isNew?: boolean;
  claimedExisting?: boolean;
  preservedBookingsCount?: number;
  preservedCredits?: number;
  mustChangePassword?: boolean;
}

// Step 12: Customer Referral & Membership System Types
export interface ReferralRecord {
  id: string;
  referrerCustomerId: string;
  referrerPhone: string;
  referrerName: string;
  referrerCode: string;
  referredCustomerId: string;
  referredPhone: string;
  referredName: string;
  status: 'Pending' | 'Registered' | 'Successful' | 'Rewarded' | 'Rejected';
  registeredAt: string;
  firstSessionCompletedAt?: string;
  firstBookingId?: string;
  referrerCreditsEarned: number;
  referredCreditsEarned: number;
  rewardedAt?: string;
  notes?: string;
}

export interface ReferralSettings {
  enabled: boolean;
  referrerCredits: number;
  referredCredits: number;
  monthlyLimitPerCustomer: number;
  leaderboardEnabled: boolean;
  allowStackingWithMembership: boolean;
  updatedAt?: string;
}

export interface AbuseFlagItem {
  id: string;
  severity: 'high' | 'medium';
  category: 'referral_burst' | 'unconverted_referrals' | 'no_show_pattern' | 'rapid_cancellations';
  customerName: string;
  customerPhone: string;
  referralCode?: string;
  reason: string;
  count: number;
  isBlocked: boolean;
  detectedAt: string;
}

export interface PublicLiveZoneStatus {
  experienceId: string;
  experienceName: string;
  totalStations: number;
  onlineStations: number;
  availableNow: number;
  occupiedNow: number;
  reservedNow: number;
  offlineOrMaintenance: number;
}

export interface MembershipPlan {
  id: string;
  name: string; // e.g. "Bronze", "Silver", "Gold"
  tagline?: string;
  badgeColor?: string;
  durationDays: number;
  price: number;
  gamingDiscountPercent: number; // e.g. 10 = 10% off
  snackDiscountPercent: number; // e.g. 5 = 5% off
  bonusCreditsMultiplier: number; // e.g. 1.2
  benefits: string[];
  isActive: boolean;
  isHidden?: boolean;
  hiddenReason?: string;
  isArchived?: boolean;
  archivedAt?: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerMembership {
  id: string;
  customerId: string;
  customerPhone: string;
  customerName: string;
  planId: string;
  planName: string;
  status: 'Pending' | 'Active' | 'Expired' | 'Cancelled' | 'Rejected';
  startDate: string; // YYYY-MM-DD (set on approval)
  expiryDate: string; // YYYY-MM-DD (set on approval)
  pricePaid: number;
  requestedPrice?: number;
  gamingDiscountPercent: number;
  snackDiscountPercent: number;
  paymentRecordId?: string;
  paymentMethod?: string;
  requestedAt?: string;
  approvedAt?: string;
  approvedBy?: string;
  rejectedAt?: string;
  rejectionReason?: string;
  autoRenew?: boolean;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MembershipTransaction {
  id: string;
  membershipId: string;
  customerId: string;
  customerPhone: string;
  planId: string;
  planName: string;
  amount: number;
  action: 'Purchase' | 'Renewal' | 'Cancellation' | 'Admin_Adjustment';
  paymentMethod?: string;
  recordedBy?: string;
  createdAt: string;
}

export interface DailyClosingRecord {
  id: string;
  closingDate: string; // "YYYY-MM-DD"
  status: 'OPEN' | 'IN_PROGRESS' | 'CLOSED' | 'REOPENED';
  openedAt?: string;
  closedAt?: string;
  closedBy?: string;
  closedByUserId?: string;
  reopenedAt?: string;
  reopenedBy?: string;
  reopenReason?: string;

  // Bookings Summary
  totalBookings: number;
  confirmedBookings: number;
  completedBookings: number;
  cancelledBookings: number;
  noShowBookings: number;
  walkInBookings: number;

  // Revenue
  gamingRevenue: number;
  snackRevenue: number;
  offlineRevenue?: number;
  otherIncome?: number;
  discounts?: number;
  grossRevenue: number;
  refunds: number;
  cashRefunds?: number;
  upiRefunds?: number;
  netRevenue: number;

  // Payments Collected
  cashCollected: number;
  upiCollected: number;
  otherPayments: number;
  unpaidAmount: number;
  partiallyPaidAmount: number;

  // Expenses
  totalExpenses: number;
  cashExpenses: number;
  upiExpenses: number;
  bankExpenses?: number;
  otherExpenses: number;
  outstandingBillsAmount?: number;
  outstandingBillsCount?: number;
  actualCollections?: number;

  // Cash Reconciliation
  openingCashBalance?: number;
  expectedCash: number;
  actualCash: number;
  cashDifference: number;
  cashDifferenceReason?: string;

  // UPI & Bank Reconciliation
  expectedUpi: number;
  recordedUpi: number;
  upiDifference: number;
  upiDifferenceReason?: string;
  expectedBank?: number;
  recordedBank?: number;
  bankDifference?: number;
  bankDifferenceReason?: string;

  // Net Result & Ops
  netProfitOrLoss: number;
  snacksSoldQuantity: number;
  lowStockItemsCount: number;
  outOfStockItemsCount: number;
  completedSessionsCount: number;
  activeSessionsCount: number;
  maintenanceIncidentsCount: number;
  blockedTimeSlotsCount: number;

  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessAnalyticsSummary {
  dateRangeLabel: string;
  startDate: string;
  endDate: string;

  // Main Cards
  todayRevenue: number;
  todayGamingRevenue: number;
  todaySnacksRevenue: number;
  todayOfflineRevenue?: number;
  todayRefunds: number;
  todayExpenses: number;
  todayNetResult: number;
  todayBookings: number;
  todayCompletedSessions: number;
  todayCustomers: number;
  todayOccupancyPercentage: number;

  // Revenue Breakdown
  gamingRevenue: number;
  snackRevenue: number;
  offlineRevenue?: number;
  grossRevenue: number;
  refunds: number;
  netRevenue: number;
  expenses: number;
  netProfit: number;
  profitMarginPercentage: number;

  // Trends
  dailyTrends: {
    date: string;
    gamingRevenue: number;
    snackRevenue: number;
    offlineRevenue?: number;
    expenses: number;
    netProfit: number;
    bookingsCount: number;
  }[];

  // Detailed Breakdowns
  gamingByExperience?: GamingRevenueItem[];
  gamingByGame?: GamePerformanceItem[];
  gamingByStation?: { stationName: string; experienceName: string; sessions: number; revenue: number }[];
  gamingByChannel?: ChannelAnalyticsItem[];
  topSellingSnacks?: SnackSalesItem[];
  expensesByCategory?: { category: string; count: number; total: number }[];
  staffPerformance?: StaffPerformanceItem[];
  stationUtilization?: StationUtilizationItem[];
  customerAnalytics?: {
    totalCustomers: number;
    newCustomers: number;
    returningCustomers: number;
    totalSessions: number;
    totalSpent: number;
    avgBookingValue: number;
  };
}

export interface GamingRevenueItem {
  experienceId: string;
  experienceName: string;
  stationId?: string;
  stationName?: string;
  gameId?: string;
  gameName?: string;
  sessionsCount: number;
  playersCount: number;
  revenue: number;
  avgValue: number;
}

export interface SnackSalesItem {
  productId: string;
  productName: string;
  category: string;
  quantitySold: number;
  sellingPrice: number;
  totalRevenue: number;
}

export interface StaffPerformanceItem {
  staffUserId: string;
  staffName: string;
  bookingsHandled: number;
  walkInsCreated: number;
  checkIns: number;
  sessionsCompleted: number;
  paymentsRecordedCount: number;
  paymentsRecordedSum: number;
  snacksSoldQuantity: number;
  expensesRecordedCount: number;
  expensesRecordedSum: number;
  cancellationsHandled: number;
}

export interface StationUtilizationItem {
  stationId: string;
  stationName: string;
  experienceName: string;
  availableHours: number;
  bookedHours: number;
  actualSessionHours: number;
  maintenanceHours: number;
  blockedHours: number;
  utilizationPercentage: number;
}

export interface GamePerformanceItem {
  gameId: string;
  gameName: string;
  platform: string;
  sessionsCount: number;
  playersCount: number;
  revenue: number;
  avgValue: number;
}

export interface ChannelAnalyticsItem {
  channel: 'website' | 'whatsapp' | 'walkin' | 'admin';
  channelLabel: string;
  bookingCount: number;
  completedCount: number;
  cancelledCount: number;
  revenue: number;
}

export interface ReportSummary {
  id: string;
  type: string;
}

export interface SlotInquiry {
  id: string;
  customerName: string;
  phone: string;
  experienceId?: string;
  message?: string;
  createdAt: string;
}

// Site Image Management Types
export type LosslessCompressionMode = 'auto' | 'webp' | 'png';

export interface SiteImage {
  id: string;
  category: 'HOME' | 'EXPERIENCE' | 'GAME' | 'STORE' | 'SNACK' | 'EVENT' | 'OTHER';
  itemType?: string;
  itemId?: string;
  title: string;
  imageUrl: string;
  defaultImageUrl?: string;
  isCustomUploaded?: boolean;
  storagePath?: string;
  fileType?: string;
  originalFormat?: string;
  outputFormat?: 'webp' | 'png' | 'jpg' | 'gif' | 'avif';
  compressionMode?: LosslessCompressionMode;
  originalSizeBytes?: number;
  savedSizeBytes?: number;
  savingsPercent?: number;
  width?: number;
  height?: number;
  hasAlpha?: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  updatedBy?: string;
}

// Advertising & Monetisation Types (Google AdSense + Direct Brand Sponsorships)
export type AdChannel = 'google_adsense' | 'direct_sponsor';

// Strictly safe placements — Hero and Booking Flow are permanently excluded by policy
export type AdPlacementId =
  | 'featured_partners'
  | 'below_games_banner'
  | 'between_store_and_pricing'
  | 'above_location_banner'
  | 'games_catalogue_footer';

export type AdSenseApprovalStatus =
  | 'not_configured'
  | 'pending_review'
  | 'approved'
  | 'paused';

export type AdFormatType = 'responsive' | 'horizontal' | 'in_feed' | 'card';

export type SponsorTier = 'title' | 'featured' | 'community';

export interface AdSensePlacementConfig {
  placement: AdPlacementId;
  label: string;
  description: string;
  enabled: boolean;
  adSlotId: string;
  adFormat: AdFormatType;
}

export interface AdMonetizationConfig {
  adsenseEnabled: boolean;
  adsenseApprovalStatus: AdSenseApprovalStatus;
  publisherId: string; // Strictly validated ca-pub-XXXXXXXXXXXXXXXX
  requireConsent: boolean;
  consentRegionMode: 'global' | 'eea_uk_only';
  partnerInquiryCta: string;
  placements: Record<AdPlacementId, AdSensePlacementConfig>;
  updatedAt: string;
  updatedBy?: string;
}

export interface AdCampaign {
  id: string;
  channel: AdChannel;
  placement: AdPlacementId;
  sponsorName: string;
  title: string;
  tagline?: string;
  description: string;
  ctaLabel: string;
  destinationUrl: string;
  logoUrl?: string;
  bannerUrl?: string;
  tier: SponsorTier;
  adSlotId?: string;
  adFormat?: AdFormatType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  isActive: boolean;
  priority: number; // Higher renders first
  impressions: number;
  clicks: number;
  revenueAmount: number;
  revenueCurrency: string;
  billingStatus: 'pending' | 'invoiced' | 'paid';
  contractNotes?: string;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdRevenueRecord {
  id: string;
  campaignId?: string;
  sponsorName: string;
  amount: number;
  currency: string;
  paymentMethod: 'UPI' | 'Bank Transfer' | 'Cash' | 'Cheque' | 'Other';
  invoiceRef?: string;
  receivedDate: string; // YYYY-MM-DD
  status: 'paid' | 'pending' | 'invoiced';
  notes?: string;
  recordedBy: string;
  createdAt: string;
}

export interface AdDailyStat {
  date: string; // YYYY-MM-DD
  impressions: number;
  clicks: number;
}

export interface PublicAdItem {
  id: string;
  channel: AdChannel;
  placement: AdPlacementId;
  sponsorName: string;
  title: string;
  tagline?: string;
  description: string;
  ctaLabel: string;
  destinationUrl: string;
  logoUrl?: string;
  bannerUrl?: string;
  tier: SponsorTier;
  adSlotId?: string;
  adFormat?: AdFormatType;
  priority: number;
}

export interface PublicAdsPayload {
  adsenseReady: boolean; // True ONLY when approved + enabled + valid publisherId supplied
  publisherId: string | null;
  requireConsent: boolean;
  consentRegionMode: 'global' | 'eea_uk_only';
  partnerInquiryCta: string;
  adsensePlacements: Partial<
    Record<AdPlacementId, { adSlotId: string; adFormat: AdFormatType }>
  >;
  campaigns: PublicAdItem[];
}

export interface AdAnalyticsSummary {
  totalImpressions: number;
  totalClicks: number;
  averageCtr: number;
  activeCampaignsCount: number;
  scheduledCampaignsCount: number;
  pausedCampaignsCount: number;
  endedCampaignsCount: number;
  totalContractedRevenue: number;
  totalCollectedRevenue: number;
  pendingRevenue: number;
  byPlacement: Array<{
    placement: AdPlacementId;
    label: string;
    activeSponsors: number;
    adsenseEnabled: boolean;
    impressions: number;
    clicks: number;
    ctr: number;
    revenue: number;
  }>;
  dailyTrend: AdDailyStat[];
}

export interface AdminAdsOverview {
  config: AdMonetizationConfig;
  campaigns: AdCampaign[];
  revenueRecords: AdRevenueRecord[];
  analytics: AdAnalyticsSummary;
}

// Full Database Schema Envelope
export interface DatabaseSchema {
  version: string;
  lastUpdated: string;
  businessSettings: BusinessSettings;
  gamingExperiences: GamingExperience[];
  equipmentStations: EquipmentStation[];
  games: GameItem[];
  pricingTiers: PricingTier[];
  snacksAndBeverages: SnackBeverageItem[];
  customers: Customer[];
  bookings: Booking[];
  bookingItems: BookingItem[];
  temporaryHolds: TemporaryHold[];
  gamingSessions: GamingSession[];
  paymentRecords: PaymentRecord[];
  inventoryRecords: InventoryRecord[];
  stockMovements: StockMovement[];
  expenseRecords: ExpenseRecord[];
  waitlistEntries: WaitlistEntry[];
  blockedTimeSlots: BlockedTimeSlot[];
  maintenanceTickets: MaintenanceTicket[];
  systemNotifications: SystemNotification[];
  nitroRewards?: NitroReward[];
  rewardRedemptions?: CustomerRewardRedemption[];
  creditTransactions?: NitroCreditTransaction[];
  customerNotificationPreferences?: CustomerNotificationPreferences[];
  adminNotificationSettings?: AdminNotificationSettings;
  deviceTokens?: DeviceToken[];
  notificationPreferences?: NotificationPreference[];
  whatsAppMessages?: WhatsAppMessage[];
  whatsAppConfig?: WhatsAppConfig;
  securitySettings?: SecuritySettings;
  users: User[];
  permissionRoles: PermissionRole[];
  auditLogs: AuditLog[];
  dailyClosingRecords: DailyClosingRecord[];
  reportSummaries: ReportSummary[];
  slotInquiries: SlotInquiry[];
  referrals?: ReferralRecord[];
  referralSettings?: ReferralSettings;
  membershipPlans?: MembershipPlan[];
  customerMemberships?: CustomerMembership[];
  membershipTransactions?: MembershipTransaction[];
  siteImages?: SiteImage[];
  adMonetizationConfig?: AdMonetizationConfig;
  adCampaigns?: AdCampaign[];
  adRevenueRecords?: AdRevenueRecord[];
  adDailyStats?: AdDailyStat[];
  offlineDailyRevenues?: OfflineDailyRevenueEntry[];
  offers?: OfferDiscount[];
  recurringExpenses?: RecurringExpense[];
  customExpenseCategories?: string[];
  disabledExpenseCategories?: string[];
  hiddenDefaultExpenseCategories?: string[];
  financialPeriodSnapshots?: FinancialPeriodSnapshot[];
  securityEvents?: SecurityEvent[];
  adminBootstrapClaimed?: boolean;
}
