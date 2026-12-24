import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { AsyncLocalStorage } from 'async_hooks';
import { deleteManagedSiteImageFile } from '../utils/losslessImageProcessor';
import {
  scheduleSupabaseSync,
  syncDatabaseSnapshotToSupabase,
  restoreDatabaseFromSupabase,
  isStartupCloudSyncReady,
  SupabaseSyncSummary,
  SupabaseSyncOptions,
  SupabaseRestoreSummary,
} from './supabaseSync';
import {
  DatabaseSchema,
  BusinessSettings,
  GamingExperience,
  GameItem,
  PricingTier,
  SnackBeverageItem,
  EquipmentStation,
  SlotInquiry,
  AvailableTimeSlot,
  CreateHoldPayload,
  TemporaryHold,
  CreateBookingPayload,
  Booking,
  BookingSnackItem,
  BlockedTimeSlot,
  SlotAvailabilityStatus,
  RealtimeMessage,
  User,
  PermissionRole,
  AdminPermission,
  AuditLog,
  PaymentRecord,
  Customer,
  SystemNotification,
  MaintenanceTicket,
  WaitlistEntry,
  StockMovement,
  ExpenseRecord,
  OperationsStats,
  DailyClosingRecord,
  BusinessAnalyticsSummary,
  GamingRevenueItem,
  SnackSalesItem,
  StaffPerformanceItem,
  StationUtilizationItem,
  GamePerformanceItem,
  ChannelAnalyticsItem,
  SecuritySettings,
  UserStatus,
  DeviceToken,
  SecurityEvent,
  AdminSessionInfo,
  SecurityMonitoringOverview,
  NotificationPreference,
  WhatsAppMessage,
  WhatsAppConfig,
  NitroReward,
  CustomerRewardRedemption,
  NitroCreditTransaction,
  CustomerNotificationPreferences,
  AdminNotificationSettings,
  ReferralRecord,
  AbuseFlagItem,
  PublicLiveZoneStatus,
  StoreClosureEntry,
  StoreClosureStatusPayload,
  AffectedBookingSummary,
  ReferralSettings,
  MembershipPlan,
  CustomerMembership,
  MembershipTransaction,
  SiteImage,
  OfferDiscount,
  PublicOffer,
  ProfitLossStatement,
  AdChannel,
  AdminQrLookupResult,
  AdminQrCheckInPayload,
  AdminQrCheckInResult,
  OfflineDailyRevenueEntry,
  AdPlacementId,
  AdSenseApprovalStatus,
  AdFormatType,
  SponsorTier,
  AdSensePlacementConfig,
  AdMonetizationConfig,
  AdCampaign,
  AdRevenueRecord,
  AdDailyStat,
  PublicAdItem,
  PublicAdsPayload,
  AdAnalyticsSummary,
  AdminAdsOverview,
  CustomerPhoneStatus,
  CustomerAuthResult,
  FinanceDatePreset,
  RecurringExpense,
  RecurringExpenseMonthView,
  ExpenseCategoryItem,
  ExpenseCategoriesResponse,
  ExpenseDashboardSummary,
  UnifiedTransaction,
  FinancialAnalyticsPayload,
  BusinessHealthStatus,
  FinancialPeriodType,
  GrowthMetric,
  MultiPeriodPnlCard,
  FinancialInsightItem,
  CategoryComparisonItem,
  ExperienceRevenueComparisonItem,
  MonthlyGrowthTrendPoint,
  FinancialPeriodSnapshot,
  AutomatedBusinessAnalysisPayload
} from '../../shared/types';
import {
  ANY_GAME_SENTINEL,
  ANY_GAME_SHORT_LABEL,
  getDisplayGameWithNote
} from '../../shared/gameChoice';
import { realtimeHub } from '../realtime';
import {
  generateBase32Secret,
  verifyTotpCode,
  buildOtpAuthUri,
  generateRecoveryCodes,
  hashSecretCode,
  timingSafeHashEquals,
  validateStrongPassword
} from '../security/totp';
import {
  hashPasswordArgon2id,
  verifyPasswordWithUpgrade,
  performDummyPasswordVerify,
  validateAdminPasswordPolicy,
  validateCustomerPasswordPolicy
} from '../security/passwordSecurity';
import { getProgressiveDelayMs } from '../security/rateLimiter';
import { backupManager, DatabaseBackupEntry } from '../security/backupManager';
import { encryptSecret, decryptSecret } from '../security/dataEncryption';

class AsyncMutex {
  private queue: Promise<void> = Promise.resolve();
  private storage = new AsyncLocalStorage<boolean>();

  public async run<T>(fn: () => Promise<T> | T): Promise<T> {
    if (this.storage.getStore()) {
      // Re-entrant lock in same asynchronous context
      return await fn();
    }
    const next = this.queue.then(async () => {
      return await this.storage.run(true, async () => {
        return await fn();
      });
    });
    this.queue = next.then(() => {}, () => {});
    return next;
  }
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'nitro_station_db.json');

// Business Settings Foundation (Editable later via Admin)
const initialSettings: BusinessSettings = {
  id: 'biz_nitro_main',
  businessName: 'The Nitro Station – Gaming Adda',
  tagline: 'ENTER THE GAME. OWN THE VICTORY.',
  shortDescription: 'Hubli’s premier modern gaming centre featuring high-performance PS5 consoles on 4K HDR displays, a professional force-feedback racing simulator cockpit, and 360° immersive VR setups.',
  address: {
    shopNo: 'Shop No. 6',
    building: 'Channamma Arcade',
    layout: 'Prashant Layout',
    locality: 'Vidyanagar',
    city: 'Hubli',
    pincode: '580031',
    state: 'Karnataka',
    country: 'India',
    fullFormatted: 'Shop No. 6, Channamma Arcade, Prashant Layout, Vidyanagar, Hubli – 580031, Karnataka, India'
  },
  phone: '8088147099',
  instagram: '@the_nitro_station',
  instagramUrl: 'https://instagram.com/the_nitro_station',
  openingTime: '11:00 AM',
  closingTime: '11:00 PM',
  openingTimeFormatted: '11:00 AM onwards (Open Daily)',
  openDays: 'Monday to Sunday (All 7 Days)',
  googleMapsUrl: 'https://maps.app.goo.gl/oNoAPxpcmVDkoER57',
  googleMapsEmbedQuery: 'Channamma Arcade, Prashant Layout, Vidyanagar, Hubli, Karnataka 580031',
  websiteTitle: 'The Nitro Station – Gaming Adda | Hubballi',
  metaDescription: 'PS5 lounges, direct-drive racing simulator, and room-scale VR arena at Channamma Arcade, Vidya Nagar, Hubballi. Sessions from ₹120 an hour. Open daily from 11:00 AM.',
  ogImageUrl: '/og-preview.jpg',
  currencySymbol: '₹',
  supportEmail: 'contact@thenitrostation.com',
  updatedAt: new Date().toISOString()
};

// 3 Core Gaming Experiences (As specified: PS5, Racing Simulator, VR Gaming)
const initialExperiences: GamingExperience[] = [
  {
    id: 'exp_ps5',
    slug: 'ps5-gaming',
    name: 'PS5 Gaming',
    tagline: 'Pure 4K HDR Next-Gen Console Action',
    description: 'Immerse yourself in high refresh-rate 4K HDR gaming with official Sony DualSense haptic wireless controllers, fast SSD loading, and premium noise-isolating headsets.',
    image: 'https://images.unsplash.com/photo-1606813907291-d86efa9b94db?auto=format&fit=crop&w=1000&q=80',
    isActive: true,
    pricingReference: {
      amount: 100,
      unit: 'player / hour',
      formatted: '₹100 / player / hour'
    },
    availableEquipmentCount: 4,
    equipmentStationNames: ['PS5 Station #1', 'PS5 Station #2', 'PS5 Station #3', 'PS5 Station #4'],
    features: [
      'Dedicated 55" 4K HDR 120Hz Displays',
      'DualSense Haptic Wireless Controllers',
      'Extensive Library of Single-Player & Co-op Hits',
      'Sony Pulse 3D Audio Headsets'
    ],
    sortOrder: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'exp_racing_sim',
    slug: 'racing-simulator',
    name: 'Racing Simulator',
    tagline: 'Feel Every Apex with Direct Force-Feedback',
    description: 'Step into an authentic racing cockpit rig with direct-drive force-feedback steering wheel, load-cell pedal set with clutch, paddle shifters, and ultra-wide display.',
    image: 'https://images.unsplash.com/photo-1547949003-9792a18a2601?auto=format&fit=crop&w=1000&q=80',
    isActive: true,
    pricingReference: {
      amount: 120,
      unit: 'player / hour',
      formatted: '₹120 / player / hour'
    },
    availableEquipmentCount: 1,
    equipmentStationNames: ['Nitro Pro Sim Rig #1'],
    features: [
      'Direct-Drive Force Feedback Wheel System',
      'Load-Cell 3-Pedal Assembly with Progressive Brake',
      'Full Bucket Seat Racing Cockpit',
      'Forza Horizon 5, F1 Series, Gran Turismo & more'
    ],
    sortOrder: 2,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'exp_vr',
    slug: 'vr-gaming',
    name: 'VR Gaming',
    tagline: '360° Total Reality Immersion',
    description: 'Break free from flat screens into 360-degree virtual worlds. High-resolution optics, spatial 3D audio, and intuitive 6DOF motion tracking controllers.',
    image: 'https://images.unsplash.com/photo-1622979135225-d2ba269bc1df?auto=format&fit=crop&w=1000&q=80',
    isActive: true,
    pricingReference: {
      amount: 120,
      unit: '30 mins',
      formatted: '₹120/30 mins'
    },
    availableEquipmentCount: 1,
    equipmentStationNames: ['Nitro VR Arena Station'],
    features: [
      'High-Definition 6DOF VR Headset with 3D Spatial Audio',
      'Dual Precision Motion Hand Controllers',
      'Padded Safe Play Boundary Zone',
      'Sanitized and refreshed after every session'
    ],
    sortOrder: 3,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
];

// Equipment Stations
const initialEquipment: EquipmentStation[] = [
  {
    id: 'eq_ps5_01',
    experienceId: 'exp_ps5',
    name: 'PS5 Station #1',
    type: 'ps5',
    status: 'available',
    hardwareSpecs: {
      consoleOrRig: 'Sony PlayStation 5 Disc Edition',
      display: '55" 4K HDR 120Hz',
      audio: 'Sony Pulse 3D Headset',
      controllers: 2
    },
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'eq_ps5_02',
    experienceId: 'exp_ps5',
    name: 'PS5 Station #2',
    type: 'ps5',
    status: 'available',
    hardwareSpecs: {
      consoleOrRig: 'Sony PlayStation 5 Disc Edition',
      display: '55" 4K HDR 120Hz',
      audio: 'Sony Pulse 3D Headset',
      controllers: 2
    },
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'eq_ps5_03',
    experienceId: 'exp_ps5',
    name: 'PS5 Station #3',
    type: 'ps5',
    status: 'available',
    hardwareSpecs: {
      consoleOrRig: 'Sony PlayStation 5 Digital Edition',
      display: '65" 4K HDR',
      audio: 'Sony Pulse 3D Headset',
      controllers: 4
    },
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'eq_ps5_04',
    experienceId: 'exp_ps5',
    name: 'PS5 Station #4',
    type: 'ps5',
    status: 'available',
    hardwareSpecs: {
      consoleOrRig: 'Sony PlayStation 5 Disc Edition',
      display: '55" 4K HDR 120Hz',
      audio: 'Sony Pulse 3D Headset',
      controllers: 2
    },
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'eq_sim_01',
    experienceId: 'exp_racing_sim',
    name: 'Nitro Pro Sim Rig #1',
    type: 'racing_simulator',
    status: 'available',
    hardwareSpecs: {
      consoleOrRig: 'Pro Direct-Drive Wheel Base & Pedals',
      display: 'Curved Ultra-Wide 4K Gaming Display',
      audio: 'Surround Bass Sound Setup',
      controllers: 1
    },
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'eq_vr_01',
    experienceId: 'exp_vr',
    name: 'Nitro VR Arena Station',
    type: 'vr',
    status: 'available',
    hardwareSpecs: {
      consoleOrRig: '6DOF Virtual Reality System with Spatial Audio',
      display: 'Dual High-PPI Lenses',
      audio: 'Integrated Spatial Audio',
      controllers: 2
    },
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
];

// Initial Games Database Foundation (11 specified PS5 titles + GTA V + Racing & VR)
const initialGames: GameItem[] = [
  // 1. GTA V (Grand Theft Auto V)
  {
    id: 'game_gta_v',
    name: 'GTA V (Grand Theft Auto V)',
    slug: 'gta-v',
    platform: 'PS5',
    experience: 'ps5',
    experienceId: 'exp_ps5',
    image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/271590/capsule_616x353.jpg',
    description: 'Los Santos and Blaine County. Explore the lives of Michael, Franklin, and Trevor in Rockstar Games’ record-shattering open world masterpiece with DualSense haptic feedback.',
    isActive: true,
    availabilityStatus: 'available',
    maxLocalPlayers: 1,
    genre: 'Open World Action-Adventure',
    sortOrder: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  // 2. GTA VI
  {
    id: 'game_gta_vi',
    name: 'GTA VI',
    slug: 'gta-vi',
    platform: 'PS5',
    experience: 'ps5',
    experienceId: 'exp_ps5',
    image: 'https://upload.wikimedia.org/wikipedia/en/4/46/Grand_Theft_Auto_VI.png',
    description: 'Vice City awaits. Rockstar Games’ next-generation open world with unprecedented detail, ray tracing, and dual protagonists.',
    isActive: true,
    availabilityStatus: 'available',
    maxLocalPlayers: 1,
    genre: 'Open World Action-Adventure',
    sortOrder: 2,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  // 3. EA Sports FC 26
  {
    id: 'game_fc_26',
    name: 'EA Sports FC 26',
    slug: 'ea-sports-fc-26',
    platform: 'PS5',
    experience: 'ps5',
    experienceId: 'exp_ps5',
    image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2195250/header.jpg',
    description: 'The world’s game with HyperMotionV realism, authentic club competitions, and exhilarating 1v1 and 2v2 couch multiplayer matches.',
    isActive: true,
    availabilityStatus: 'available',
    maxLocalPlayers: 4,
    genre: 'Sports / Football',
    sortOrder: 3,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  // 4. Call of Duty: Black Ops 6
  {
    id: 'game_cod_bo6',
    name: 'Call of Duty: Black Ops 6',
    slug: 'call-of-duty-black-ops-6',
    platform: 'PS5',
    experience: 'ps5',
    experienceId: 'exp_ps5',
    image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1938090/header.jpg',
    description: 'Mind-bending spy campaign, signature multiplayer with Omnimovement mechanics, and intense round-based Zombies co-op.',
    isActive: true,
    availabilityStatus: 'available',
    maxLocalPlayers: 2,
    genre: 'First-Person Shooter',
    sortOrder: 4,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  // 5. Forza Horizon 5
  {
    id: 'game_forza_horizon_5',
    name: 'Forza Horizon 5',
    slug: 'forza-horizon-5',
    platform: 'PS5 & Racing Simulator',
    experience: 'racing',
    experienceId: 'exp_racing_sim',
    image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1551360/header.jpg',
    description: 'Explore the vibrant landscapes of Mexico behind the wheel of the world’s greatest supercars with full force-feedback steering support.',
    isActive: true,
    availabilityStatus: 'available',
    maxLocalPlayers: 1,
    genre: 'Racing / Open World',
    sortOrder: 5,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  // 6. Mortal Kombat 1
  {
    id: 'game_mk1',
    name: 'Mortal Kombat 1',
    slug: 'mortal-kombat-1',
    platform: 'PS5',
    experience: 'ps5',
    experienceId: 'exp_ps5',
    image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1971870/header.jpg',
    description: 'A reborn Mortal Kombat Universe created by the Fire God Liu Kang. Features bone-crushing Kameo fighter assists and visceral Fatalities.',
    isActive: true,
    availabilityStatus: 'available',
    maxLocalPlayers: 2,
    genre: 'Fighting / Versus',
    sortOrder: 6,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  // 7. WWE 2K26
  {
    id: 'game_wwe_2k26',
    name: 'WWE 2K26',
    slug: 'wwe-2k26',
    platform: 'PS5',
    experience: 'ps5',
    experienceId: 'exp_ps5',
    image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2315690/header.jpg',
    description: 'Step into the ring with WWE Legends and Superstars. Enjoy intense 4-player multiplayer cage matches, TLC bouts, and Royal Rumbles.',
    isActive: true,
    availabilityStatus: 'available',
    maxLocalPlayers: 4,
    genre: 'Sports / Wrestling',
    sortOrder: 7,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  // 8. God of War Ragnarök
  {
    id: 'game_gow_ragnarok',
    name: 'God of War Ragnarök',
    slug: 'god-of-war-ragnarok',
    platform: 'PS5',
    experience: 'ps5',
    experienceId: 'exp_ps5',
    image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1593500/header.jpg',
    description: 'Kratos and Atreus embark on a mythic journey across the Nine Realms. Experience 60 FPS combat, haptic DualSense feedback, and 3D audio.',
    isActive: true,
    availabilityStatus: 'available',
    maxLocalPlayers: 1,
    genre: 'Action-Adventure',
    sortOrder: 8,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  // 9. The Last of Us Part I
  {
    id: 'game_tlou_part1',
    name: 'The Last of Us Part I',
    slug: 'the-last-of-us-part-1',
    platform: 'PS5',
    experience: 'ps5',
    experienceId: 'exp_ps5',
    image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1888930/header.jpg',
    description: 'Rebuilt for PS5: The unforgettable emotional storytelling of Joel and Ellie in an unforgiving post-pandemic world.',
    isActive: true,
    availabilityStatus: 'available',
    maxLocalPlayers: 1,
    genre: 'Cinematic Action / Survival',
    sortOrder: 9,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  // 10. Uncharted: Legacy of Thieves Collection
  {
    id: 'game_uncharted_lotc',
    name: 'Uncharted: Legacy of Thieves Collection',
    slug: 'uncharted-legacy-of-thieves',
    platform: 'PS5',
    experience: 'ps5',
    experienceId: 'exp_ps5',
    image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1659420/header.jpg',
    description: 'Seek your fortune across globe-trotting adventures with Nathan Drake and Chloe Frazer. Cinematic set pieces and ancient mystery.',
    isActive: true,
    availabilityStatus: 'available',
    maxLocalPlayers: 1,
    genre: 'Action-Adventure',
    sortOrder: 10,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  // 11. Marvel’s Spider-Man 2
  {
    id: 'game_spider_man_2',
    name: 'Marvel’s Spider-Man 2',
    slug: 'marvels-spider-man-2',
    platform: 'PS5',
    experience: 'ps5',
    experienceId: 'exp_ps5',
    image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1817070/header.jpg',
    description: 'Peter Parker and Miles Morales return. Swing, glide with Web Wings, and switch between heroes to face off against Kraven and Venom.',
    isActive: true,
    availabilityStatus: 'available',
    maxLocalPlayers: 1,
    genre: 'Action / Superhero',
    sortOrder: 11,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  // 12. Horizon Forbidden West
  {
    id: 'game_horizon_fw',
    name: 'Horizon Forbidden West',
    slug: 'horizon-forbidden-west',
    platform: 'PS5',
    experience: 'ps5',
    experienceId: 'exp_ps5',
    image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1151640/header.jpg',
    description: 'Join Aloy as she braves a majestic but dangerous frontier concealing mysterious new threats and colossal machine titans.',
    isActive: true,
    availabilityStatus: 'available',
    maxLocalPlayers: 1,
    genre: 'Open-World Action RPG',
    sortOrder: 12,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },

  // Additional titles for Racing Simulator
  {
    id: 'game_gt7',
    name: 'Gran Turismo 7',
    slug: 'gran-turismo-7',
    platform: 'Racing Simulator / PS5',
    experience: 'racing',
    experienceId: 'exp_racing_sim',
    image: 'https://upload.wikimedia.org/wikipedia/en/1/14/Gran_Turismo_7_cover_art.jpg',
    description: 'The real driving simulator. Complete force-feedback tuning, hundreds of licensed cars, and authentic world racing circuits.',
    isActive: true,
    availabilityStatus: 'available',
    maxLocalPlayers: 1,
    genre: 'Racing Simulator',
    sortOrder: 13,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'game_f1_24',
    name: 'F1 24',
    slug: 'f1-24',
    platform: 'Racing Simulator',
    experience: 'racing',
    experienceId: 'exp_racing_sim',
    image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2488620/header.jpg',
    description: 'Official 2024 FIA Formula One World Championship with authentic vehicle dynamics and telemetry on our pro cockpit.',
    isActive: true,
    availabilityStatus: 'available',
    maxLocalPlayers: 1,
    genre: 'Formula Racing',
    sortOrder: 14,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'game_assetto_corsa',
    name: 'Assetto Corsa Competizione',
    slug: 'assetto-corsa-competizione',
    platform: 'Racing Simulator',
    experience: 'racing',
    experienceId: 'exp_racing_sim',
    image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/805550/header.jpg',
    description: 'The official GT World Challenge videogame. Exceptional simulation realism with pinpoint laser-scanned tracks and force feedback.',
    isActive: true,
    availabilityStatus: 'available',
    maxLocalPlayers: 1,
    genre: 'GT Racing Simulator',
    sortOrder: 15,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },

  // Additional titles for VR Gaming
  {
    id: 'game_beat_saber',
    name: 'Beat Saber',
    slug: 'beat-saber',
    platform: 'VR Gaming',
    experience: 'vr',
    experienceId: 'exp_vr',
    image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/620980/header.jpg',
    description: 'High-energy rhythm game where you slash adrenaline-pumping beats with dual energy sabers in an electric VR neon arena.',
    isActive: true,
    availabilityStatus: 'available',
    maxLocalPlayers: 1,
    genre: 'VR Rhythm / Action',
    sortOrder: 16,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'game_superhot_vr',
    name: 'SUPERHOT VR',
    slug: 'superhot-vr',
    platform: 'VR Gaming',
    experience: 'vr',
    experienceId: 'exp_vr',
    image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/617830/header.jpg',
    description: 'Time moves only when you move. Dodge bullets, grab weapons mid-air, and solve thrilling slow-motion combat puzzles.',
    isActive: true,
    availabilityStatus: 'available',
    maxLocalPlayers: 1,
    genre: 'VR Action / Puzzle',
    sortOrder: 17,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
];

// Initial Pricing Tiers
const initialPricing: PricingTier[] = [
  {
    id: 'price_ps5',
    experienceId: 'exp_ps5',
    title: 'PS5 Gaming',
    ratePerUnit: 100,
    durationMinutes: 60,
    unitLabel: 'player / hour',
    description: 'Dedicated PS5 station on 4K HDR display with DualSense wireless controller and full game library access.',
    isActive: true,
    sortOrder: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'price_racing_sim',
    experienceId: 'exp_racing_sim',
    title: 'Racing Simulator',
    ratePerUnit: 120,
    durationMinutes: 60,
    unitLabel: 'player / hour',
    description: 'Direct-drive force-feedback steering rig with bucket seat, load-cell pedals, and panoramic display.',
    isActive: true,
    sortOrder: 2,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'price_vr',
    experienceId: 'exp_vr',
    title: 'VR Gaming',
    ratePerUnit: 120,
    durationMinutes: 30,
    unitLabel: 'player / 30 minutes',
    description: 'High-resolution 360-degree spatial virtual reality experience with dual 6DOF motion controllers.',
    isActive: true,
    sortOrder: 3,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
];

// Initial Snacks & Beverages (No offers section)
const initialSnacks: SnackBeverageItem[] = [
  {
    id: 'snack_redbull',
    name: 'Red Bull Energy Drink (250ml)',
    category: 'Energy Drinks',
    price: 125,
    costPrice: 85,
    currentStock: 18,
    minimumStock: 5,
    unit: 'Can',
    image: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?auto=format&fit=crop&w=600&q=80',
    description: 'Vitalizes body and mind for long gaming sessions and clutch tournament rounds.',
    isAvailable: true,
    servingSize: '250 ml Can',
    sortOrder: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'snack_monster',
    name: 'Monster Energy Ultra (350ml)',
    category: 'Energy Drinks',
    price: 130,
    costPrice: 90,
    currentStock: 12,
    minimumStock: 4,
    unit: 'Can',
    image: 'https://images.unsplash.com/photo-1622543925917-763c34d1a86e?auto=format&fit=crop&w=600&q=80',
    description: 'Crisp citrus energy boost with zero calories to keep you energized between matches.',
    isAvailable: true,
    servingSize: '350 ml Can',
    sortOrder: 2,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'snack_cold_coffee',
    name: 'Chilled Frappe Cold Coffee',
    category: 'Beverages',
    price: 80,
    costPrice: 35,
    currentStock: 25,
    minimumStock: 6,
    unit: 'Bottle',
    image: 'https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5?auto=format&fit=crop&w=600&q=80',
    description: 'Rich, creamy espresso and chilled milk blended fresh with ice.',
    isAvailable: true,
    servingSize: '300 ml Glass',
    sortOrder: 3,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'snack_mountain_dew',
    name: 'Mountain Dew / Thums Up Chilled',
    category: 'Beverages',
    price: 40,
    costPrice: 22,
    currentStock: 30,
    minimumStock: 8,
    unit: 'Bottle',
    image: 'https://images.unsplash.com/photo-1629203851122-3726ecdf080e?auto=format&fit=crop&w=600&q=80',
    description: 'Chilled bottle of classic high-fizz refreshment.',
    isAvailable: true,
    servingSize: '250 ml Bottle',
    sortOrder: 4,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'snack_water',
    name: 'Packaged Mineral Water',
    category: 'Beverages',
    price: 20,
    costPrice: 8,
    currentStock: 40,
    minimumStock: 10,
    unit: 'Bottle',
    image: 'https://images.unsplash.com/photo-1548839140-29a749e1bc4e?auto=format&fit=crop&w=600&q=80',
    description: 'Chilled mineral water for gaming hydration.',
    isAvailable: true,
    servingSize: '1 Litre',
    sortOrder: 5,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'snack_nachos_cheese',
    name: 'Loaded Nachos with Warm Cheese Dip',
    category: 'Snacks',
    price: 90,
    costPrice: 40,
    currentStock: 15,
    minimumStock: 5,
    unit: 'Packet',
    image: 'https://images.unsplash.com/photo-1513456852971-30c0b8199d4d?auto=format&fit=crop&w=600&q=80',
    description: 'Crispy corn tortilla chips paired with seasoned warm cheese dip and salsa.',
    isAvailable: true,
    servingSize: '1 Basket',
    sortOrder: 6,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'snack_peri_fries',
    name: 'Crispy Peri-Peri French Fries',
    category: 'Quick Bites',
    price: 80,
    costPrice: 30,
    currentStock: 20,
    minimumStock: 5,
    unit: 'Packet',
    image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?auto=format&fit=crop&w=600&q=80',
    description: 'Golden fried potato batons tossed in spicy peri-peri rub.',
    isAvailable: true,
    servingSize: 'Regular Plate',
    sortOrder: 7,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'snack_grilled_sandwich',
    name: 'Grilled Cheese & Corn Sandwich',
    category: 'Quick Bites',
    price: 90,
    costPrice: 38,
    currentStock: 14,
    minimumStock: 4,
    unit: 'Piece',
    image: 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?auto=format&fit=crop&w=600&q=80',
    description: 'Toasted golden bread layered with melted cheese, sweet corn, and house spread.',
    isAvailable: true,
    servingSize: '2 Wedges',
    sortOrder: 8,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
];

// Baseline DB Schema
const baselineDatabase: DatabaseSchema = {
  version: '1.1.0',
  lastUpdated: new Date().toISOString(),
  businessSettings: initialSettings,
  gamingExperiences: initialExperiences,
  equipmentStations: initialEquipment,
  games: initialGames,
  pricingTiers: initialPricing,
  snacksAndBeverages: initialSnacks,
  customers: [],
  bookings: [],
  bookingItems: [],
  temporaryHolds: [],
  gamingSessions: [],
  paymentRecords: [],
  inventoryRecords: [],
  stockMovements: [],
  expenseRecords: [],
  waitlistEntries: [],
  blockedTimeSlots: [],
  maintenanceTickets: [],
  systemNotifications: [],
  users: [],
  permissionRoles: [],
  auditLogs: [
    {
      id: `audit_init_${Date.now()}`,
      userId: 'system',
      userName: 'System',
      action: 'STEP_1_BOOTSTRAP',
      timestamp: new Date().toISOString()
    }
  ],
  dailyClosingRecords: [],
  reportSummaries: [],
  slotInquiries: [],
  deviceTokens: [],
  notificationPreferences: [],
  whatsAppMessages: [],
  whatsAppConfig: {
    phoneNumberId: 'wh_pn_hubli_prod_01',
    businessAccountId: 'wh_waba_nitro_hubli',
    displayPhoneNumber: '+91 8088147099',
    webhookVerifyToken: 'nitro_wh_verify_hubli_2026',
    isEnabled: true,
    autoReplyEnabled: true,
    officialMapsUrl: 'https://maps.app.goo.gl/oNoAPxpcmVDkoER57',
    updatedAt: new Date().toISOString()
  }
};

class CentralDatabase {
  private data: DatabaseSchema;
  private isWriting: boolean = false;
  private writeQueue: Array<() => void> = [];
  private mutex: AsyncMutex = new AsyncMutex();
  private expiryTimer: NodeJS.Timeout | null = null;
  private activeSessions: Map<
    string,
    {
      sessionId: string;
      user: User;
      ipAddress: string;
      userAgent: string;
      deviceLabel: string;
      createdAt: number;
      lastActivityAt: number;
      expiresAt: number;
    }
  > = new Map();
  private pendingMfaChallenges: Map<
    string,
    {
      userId: string;
      ipAddress: string;
      userAgent: string;
      expiresAt: number;
    }
  > = new Map();
  private failedLoginAttempts: Map<string, { count: number; lockedUntil: number }> = new Map();
  private customerSessions: Map<string, { customerId: string; phone: string; expiresAt: number }> = new Map();
  private customerAuthAttempts: Map<string, { count: number; lockedUntil: number }> = new Map();
  private adTrackingCache: Map<string, number> = new Map();

  public sanitizeAdminUser(user: User): Omit<User, 'passwordHash' | 'salt' | 'mfaSecret' | 'mfaPendingSecret' | 'mfaRecoveryCodeHashes'> {
    const {
      passwordHash: _p,
      salt: _s,
      mfaSecret: _ms,
      mfaPendingSecret: _mp,
      mfaRecoveryCodeHashes: _mr,
      ...safeUser
    } = user;
    return safeUser;
  }

  private parseDeviceLabel(userAgent?: string): string {
    const ua = String(userAgent || '').trim();
    if (!ua) return 'Unknown Device';
    const isMobile = /Mobile|Android|iPhone|iPad/i.test(ua);
    let browser = 'Browser';
    if (/Edg\//i.test(ua)) browser = 'Edge';
    else if (/Chrome\//i.test(ua)) browser = 'Chrome';
    else if (/Firefox\//i.test(ua)) browser = 'Firefox';
    else if (/Safari\//i.test(ua)) browser = 'Safari';
    let os = 'Desktop';
    if (/iPhone|iPad/i.test(ua)) os = 'iOS';
    else if (/Android/i.test(ua)) os = 'Android';
    else if (/Mac OS/i.test(ua)) os = 'macOS';
    else if (/Windows/i.test(ua)) os = 'Windows';
    else if (/Linux/i.test(ua)) os = 'Linux';
    return `${browser} on ${os}${isMobile ? ' (Mobile)' : ''}`;
  }

  public resolveUserPermissions(user: User): AdminPermission[] {
    const role = (this.data.permissionRoles || []).find((r) => r.id === user.roleId);
    const rolePerms = role ? role.permissions : (user.permissions || []);
    const overrides = user.customPermissionsOverride || [];

    if (rolePerms.includes('*') || overrides.includes('*')) {
      return ['*'];
    }

    return Array.from(new Set([...rolePerms, ...overrides]));
  }

  constructor() {
    this.data = this.loadFromDisk();
    this.startExpiryWorker();
    backupManager.ensureInitialBackup();
  }

  private reminderCounter = 0;
  private startExpiryWorker(): void {
    if (this.expiryTimer) clearInterval(this.expiryTimer);
    // Check every 5 seconds for expired holds and broadcast real-time availability updates
    this.expiryTimer = setInterval(() => {
      this.purgeExpiredHolds();
      this.checkActiveSessionsForWarnings();
      this.reminderCounter++;
      if (this.reminderCounter >= 12) {
        // Run every 60 seconds (12 * 5s)
        this.reminderCounter = 0;
        this.checkAndSendBookingReminders();
        this.sweepExpiredPendingBookings().catch(() => {});
        this.sweepMissedBookingsToNoShow().catch(() => {});
      }
    }, 5000);
  }

  private loadFromDisk(): DatabaseSchema {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(DB_FILE)) {
        const fileContent = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(fileContent);
        // Ensure updated fields are merged seamlessly without wiping admin edits
        const merged: DatabaseSchema = {
          ...baselineDatabase,
          ...parsed,
          businessSettings: { ...baselineDatabase.businessSettings, ...(parsed.businessSettings || {}) },
          gamingExperiences: parsed.gamingExperiences?.length ? parsed.gamingExperiences : initialExperiences,
          pricingTiers: parsed.pricingTiers?.length ? parsed.pricingTiers : initialPricing,
          games: parsed.games?.length ? parsed.games : initialGames,
          snacksAndBeverages: parsed.snacksAndBeverages?.length ? parsed.snacksAndBeverages : initialSnacks,
          equipmentStations: parsed.equipmentStations?.length ? parsed.equipmentStations : initialEquipment,
          users: parsed.users || [],
          permissionRoles: parsed.permissionRoles || [],
          auditLogs: parsed.auditLogs || [],
          paymentRecords: parsed.paymentRecords || [],
          systemNotifications: parsed.systemNotifications || [],
          deviceTokens: parsed.deviceTokens || [],
          notificationPreferences: parsed.notificationPreferences || [],
          whatsAppMessages: parsed.whatsAppMessages || [],
          whatsAppConfig: parsed.whatsAppConfig || baselineDatabase.whatsAppConfig,
          customers: parsed.customers || [],
          adMonetizationConfig: this.mergeAdMonetizationConfig(parsed.adMonetizationConfig),
          adCampaigns: Array.isArray(parsed.adCampaigns) ? parsed.adCampaigns : [],
          adRevenueRecords: Array.isArray(parsed.adRevenueRecords) ? parsed.adRevenueRecords : [],
          adDailyStats: Array.isArray(parsed.adDailyStats) ? parsed.adDailyStats : []
        };
        this.ensureDefaultUsersAndRoles(merged);
        return merged;
      }
    } catch (err) {
      console.error('Failed to load database from disk, using baseline seed:', err);
    }

    const initial = JSON.parse(JSON.stringify(baselineDatabase));
    this.ensureDefaultUsersAndRoles(initial);
    this.saveToDiskSync(initial);
    return initial;
  }

  private ensureDefaultUsersAndRoles(target: DatabaseSchema): void {
    target.securitySettings = target.securitySettings || {
      inactivityTimeoutMinutes: 30,
      maxFailedLoginAttempts: 5,
      lockoutDurationMinutes: 15,
      requireSensitiveActionConfirmation: true,
      passwordMinLength: 8,
      updatedAt: new Date().toISOString()
    };

    const initialRoles: PermissionRole[] = [
      {
        id: 'role_super_admin',
        name: 'Super Admin',
        description: 'Complete unrestricted authority over all business, security, financial, and user management systems.',
        permissions: ['*'],
        isSystem: true
      },
      {
        id: 'role_admin',
        name: 'Admin',
        description: 'Store administrator with authority over bookings, catalog, inventory, pricing, operations, and staff.',
        permissions: [
          'VIEW_DASHBOARD',
          'VIEW_BUSINESS_DASHBOARD',
          'VIEW_REVENUE',
          'VIEW_PNL',
          'VIEW_REPORTS',
          'EXPORT_REPORTS',
          'VIEW_BOOKINGS',
          'CREATE_BOOKING',
          'EDIT_BOOKING',
          'CANCEL_BOOKING',
          'RESCHEDULE_BOOKING',
          'CONFIRM_BOOKING',
          'ACCEPT_BOOKING',
          'REJECT_BOOKING',
          'CREATE_WALKIN',
          'VIEW_OPERATIONS',
          'CHECKIN_CUSTOMER',
          'CHECK_IN',
          'START_SESSION',
          'END_SESSION',
          'EXTEND_SESSION',
          'ASSIGN_STATION',
          'REASSIGN_STATION',
          'MANAGE_MAINTENANCE',
          'MANAGE_BLOCKED_TIME',
          'MANAGE_WAITLIST',
          'VIEW_PAYMENTS',
          'RECORD_PAYMENT',
          'EDIT_PAYMENT',
          'REFUND_PAYMENT',
          'MANAGE_PAYMENTS',
          'VIEW_INVENTORY',
          'MANAGE_INVENTORY',
          'ADD_PRODUCT',
          'EDIT_PRODUCT',
          'DEACTIVATE_PRODUCT',
          'ADJUST_STOCK',
          'MANAGE_SNACKS',
          'VIEW_EXPENSES',
          'CREATE_EXPENSE',
          'EDIT_EXPENSE',
          'VOID_EXPENSE',
          'VIEW_DAILY_CLOSING',
          'CREATE_DAILY_CLOSING',
          'REOPEN_DAILY_CLOSING',
          'VIEW_CUSTOMERS',
          'VIEW_CUSTOMER_HISTORY',
          'VIEW_CUSTOMER_ANALYTICS',
          'VIEW_GAMES',
          'MANAGE_GAMES',
          'VIEW_EXPERIENCES',
          'MANAGE_EXPERIENCES',
          'VIEW_EQUIPMENT',
          'MANAGE_EQUIPMENT',
          'VIEW_PRICING',
          'MANAGE_PRICING',
          'VIEW_USERS',
          'CREATE_USER',
          'EDIT_USER',
          'DEACTIVATE_USER',
          'MANAGE_ROLES',
          'MANAGE_PERMISSIONS',
          'MANAGE_USERS',
          'VIEW_STAFF_ANALYTICS',
          'VIEW_AUDIT_LOG',
          'MANAGE_SETTINGS'
        ]
      },
      {
        id: 'role_manager',
        name: 'Manager',
        description: 'Shift supervisor running live floor operations, check-ins, customer bookings, snacks billing, and daily closing.',
        permissions: [
          'VIEW_DASHBOARD',
          'VIEW_BUSINESS_DASHBOARD',
          'VIEW_REVENUE',
          'VIEW_PNL',
          'VIEW_REPORTS',
          'VIEW_BOOKINGS',
          'CREATE_BOOKING',
          'EDIT_BOOKING',
          'RESCHEDULE_BOOKING',
          'CONFIRM_BOOKING',
          'ACCEPT_BOOKING',
          'REJECT_BOOKING',
          'CREATE_WALKIN',
          'VIEW_OPERATIONS',
          'CHECKIN_CUSTOMER',
          'CHECK_IN',
          'START_SESSION',
          'END_SESSION',
          'EXTEND_SESSION',
          'ASSIGN_STATION',
          'REASSIGN_STATION',
          'MANAGE_MAINTENANCE',
          'MANAGE_BLOCKED_TIME',
          'MANAGE_WAITLIST',
          'VIEW_PAYMENTS',
          'RECORD_PAYMENT',
          'MANAGE_PAYMENTS',
          'VIEW_INVENTORY',
          'MANAGE_SNACKS',
          'ADJUST_STOCK',
          'VIEW_EXPENSES',
          'CREATE_EXPENSE',
          'VIEW_DAILY_CLOSING',
          'CREATE_DAILY_CLOSING',
          'VIEW_CUSTOMERS',
          'VIEW_CUSTOMER_HISTORY',
          'VIEW_GAMES',
          'VIEW_EXPERIENCES',
          'VIEW_EQUIPMENT',
          'VIEW_PRICING'
        ]
      },
      {
        id: 'role_operations',
        name: 'Operations Staff',
        description: 'Floor operator managing gaming consoles, racing cockpits, VR sets, customer check-ins, timers, and maintenance.',
        permissions: [
          'VIEW_DASHBOARD',
          'VIEW_OPERATIONS',
          'VIEW_BOOKINGS',
          'CHECKIN_CUSTOMER',
          'CHECK_IN',
          'START_SESSION',
          'END_SESSION',
          'EXTEND_SESSION',
          'ASSIGN_STATION',
          'REASSIGN_STATION',
          'MANAGE_MAINTENANCE',
          'MANAGE_WAITLIST',
          'MANAGE_BLOCKED_TIME',
          'VIEW_CUSTOMERS',
          'VIEW_GAMES',
          'VIEW_EXPERIENCES',
          'VIEW_EQUIPMENT'
        ]
      },
      {
        id: 'role_booking',
        name: 'Booking Staff',
        description: 'Front-desk attendant handling incoming reservations, customer inquiries, walk-ins, and schedule checks.',
        permissions: [
          'VIEW_DASHBOARD',
          'VIEW_BOOKINGS',
          'CREATE_BOOKING',
          'EDIT_BOOKING',
          'RESCHEDULE_BOOKING',
          'CONFIRM_BOOKING',
          'ACCEPT_BOOKING',
          'REJECT_BOOKING',
          'CREATE_WALKIN',
          'VIEW_CUSTOMERS',
          'VIEW_OPERATIONS',
          'VIEW_GAMES',
          'VIEW_EXPERIENCES',
          'VIEW_PRICING'
        ]
      },
      {
        id: 'role_finance',
        name: 'Finance Staff',
        description: 'Cashier & accountant handling cash/UPI reconciliation, customer payments, store expenses, P&L, and daily closing.',
        permissions: [
          'VIEW_DASHBOARD',
          'VIEW_BUSINESS_DASHBOARD',
          'VIEW_REVENUE',
          'VIEW_PNL',
          'VIEW_PAYMENTS',
          'RECORD_PAYMENT',
          'EDIT_PAYMENT',
          'REFUND_PAYMENT',
          'MANAGE_PAYMENTS',
          'VIEW_EXPENSES',
          'CREATE_EXPENSE',
          'EDIT_EXPENSE',
          'VOID_EXPENSE',
          'VIEW_DAILY_CLOSING',
          'CREATE_DAILY_CLOSING',
          'VIEW_REPORTS',
          'EXPORT_REPORTS'
        ]
      },
      {
        id: 'role_inventory',
        name: 'Inventory Staff',
        description: 'Inventory manager tracking snacks, energy drinks, beverage stock, stock movements, and product status.',
        permissions: [
          'VIEW_DASHBOARD',
          'VIEW_INVENTORY',
          'MANAGE_INVENTORY',
          'ADD_PRODUCT',
          'EDIT_PRODUCT',
          'DEACTIVATE_PRODUCT',
          'ADJUST_STOCK',
          'MANAGE_SNACKS'
        ]
      },
      {
        id: 'role_accountant',
        name: 'Accountant',
        description: 'Chartered accountant / finance controller with access to P&L, cash/UPI ledgers, expenses, daily closing, and financial exports.',
        permissions: [
          'VIEW_DASHBOARD',
          'VIEW_BUSINESS_DASHBOARD',
          'VIEW_REVENUE',
          'VIEW_PNL',
          'VIEW_PAYMENTS',
          'RECORD_PAYMENT',
          'VIEW_EXPENSES',
          'CREATE_EXPENSE',
          'VOID_EXPENSE',
          'VIEW_DAILY_CLOSING',
          'CREATE_DAILY_CLOSING',
          'VIEW_REPORTS',
          'EXPORT_REPORTS'
        ]
      },
      {
        id: 'role_staff',
        name: 'Staff',
        description: 'Front-desk gaming lounge staff managing reservations, walk-ins, customer check-ins, and snack billing.',
        permissions: [
          'VIEW_DASHBOARD',
          'VIEW_BOOKINGS',
          'CREATE_BOOKING',
          'ACCEPT_BOOKING',
          'CREATE_WALKIN',
          'CHECKIN_CUSTOMER',
          'CHECK_IN',
          'VIEW_CUSTOMERS',
          'VIEW_OPERATIONS',
          'VIEW_INVENTORY'
        ]
      },
      {
        id: 'role_operator',
        name: 'Operator',
        description: 'Floor station operator managing live PS5/Sim/VR sessions, station status, check-ins, and equipment maintenance.',
        permissions: [
          'VIEW_DASHBOARD',
          'VIEW_OPERATIONS',
          'VIEW_BOOKINGS',
          'CHECKIN_CUSTOMER',
          'CHECK_IN',
          'START_SESSION',
          'END_SESSION',
          'EXTEND_SESSION',
          'ASSIGN_STATION',
          'MANAGE_MAINTENANCE',
          'VIEW_EQUIPMENT'
        ]
      },
      {
        id: 'role_viewer',
        name: 'Viewer',
        description: 'Read-only auditor with view access to dashboard, bookings, catalog, and customer history.',
        permissions: [
          'VIEW_DASHBOARD',
          'VIEW_BOOKINGS',
          'VIEW_CUSTOMERS',
          'VIEW_GAMES',
          'VIEW_EXPERIENCES',
          'VIEW_EQUIPMENT',
          'VIEW_PRICING',
          'VIEW_REPORTS'
        ]
      }
    ];

    if (!target.permissionRoles || target.permissionRoles.length === 0) {
      target.permissionRoles = initialRoles;
    } else {
      initialRoles.forEach((initRole) => {
        const found = target.permissionRoles.find((r) => r.id === initRole.id);
        if (!found) {
          target.permissionRoles.push(initRole);
        }
      });
    }

    target.users = target.users || [];
    target.securityEvents = target.securityEvents || [];
    let superAdmin = target.users.find((u) => u.username === 'admin' || u.id === 'usr_admin_01' || u.roleId === 'role_super_admin');

    if (!superAdmin) {
      const newAdmin: User = {
        id: 'usr_admin_01',
        username: 'admin',
        name: 'The Nitro Station Manager',
        fullName: 'The Nitro Station Manager',
        email: 'admin@thenitrostation.com',
        phone: '8088147099',
        roleId: 'role_super_admin',
        role: 'Super Admin',
        permissions: ['*'],
        status: 'active',
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      target.users.push(newAdmin);
      target.adminBootstrapClaimed = Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE);
    } else {
      superAdmin.roleId = 'role_super_admin';
      superAdmin.role = 'Super Admin';
      superAdmin.permissions = ['*'];
      superAdmin.status = 'active';
      superAdmin.isActive = true;
      // Detect whether an existing database still uses the legacy static bootstrap salt
      const isLegacyUnclaimed = !superAdmin.passwordHash || superAdmin.salt === 'nitro_salt_hubli_2026';
      if (target.adminBootstrapClaimed === undefined) {
        target.adminBootstrapClaimed = !isLegacyUnclaimed || Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE);
      }
    }

    if (!target.nitroRewards || target.nitroRewards.length === 0) {
      target.nitroRewards = [
        {
          id: 'rwd_drink_01',
          title: 'Free Chilled Cool Drink',
          description: 'Redeem for any 250ml chilled soft drink or mineral water at the store counter.',
          creditsCost: 500,
          icon: '🥤',
          category: 'drink',
          isActive: true
        },
        {
          id: 'rwd_snack_01',
          title: 'Peri-Peri Fries or Loaded Nachos',
          description: 'Enjoy a warm portion of peri-peri fries or cheese nachos during your session.',
          creditsCost: 800,
          icon: '🍟',
          category: 'snack',
          isActive: true
        },
        {
          id: 'rwd_gaming_01',
          title: 'Extra 30 Mins PS5 / Racing Session',
          description: 'Get an extra 30-minute extension on any active PS5 console or Pro Racing rig.',
          creditsCost: 1200,
          icon: '🎮',
          category: 'gaming',
          isActive: true
        },
        {
          id: 'rwd_gaming_02',
          title: 'Full 1-Hour Gaming Pass',
          description: '1 Free hour of high-FPS PS5 or VR gaming session at The Nitro Station.',
          creditsCost: 2000,
          icon: '👑',
          category: 'gaming',
          isActive: true
        }
      ];
    }

    if (!target.adminNotificationSettings) {
      target.adminNotificationSettings = {
        remindersEnabled: true,
        remind24h: true,
        remind2h: true,
        remind30m: true,
        lateArrivalReminderEnabled: true,
        retentionEnabled: true,
        retentionInactivityDays: 14,
        birthdayBonusEnabled: true,
        birthdayBonusCredits: 200,
        quietHoursStart: '22:00',
        quietHoursEnd: '08:00',
        maxDailyNotificationsPerCustomer: 3,
        soundEnabled: true,
        channels: {
          inApp: true,
          fcmPush: true,
          whatsapp: true,
          email: false
        },
        updatedAt: new Date().toISOString()
      };
    }

    // Step 12: Initialize Referral & Membership Collections
    target.referrals = target.referrals || [];
    if (!target.referralSettings) {
      target.referralSettings = {
        enabled: true,
        referrerCredits: 150,
        referredCredits: 100,
        monthlyLimitPerCustomer: 0,
        leaderboardEnabled: true,
        allowStackingWithMembership: false,
        updatedAt: new Date().toISOString()
      };
    }

    target.membershipPlans = target.membershipPlans || [];
    if (target.membershipPlans.length === 0) {
      target.membershipPlans = [
        {
          id: 'plan_bronze',
          name: 'Bronze Gaming Pass',
          tagline: 'Entry-level gamer perk pass',
          badgeColor: '#CD7F32',
          durationDays: 30,
          price: 299,
          gamingDiscountPercent: 5,
          snackDiscountPercent: 0,
          bonusCreditsMultiplier: 1.0,
          benefits: [
            '5% Flat Discount on all PS5, VR & Racing Sessions',
            'Priority Booking Assistance',
            'Welcome 50 Nitro Credits Bonus'
          ],
          isActive: true,
          sortOrder: 1,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        },
        {
          id: 'plan_silver',
          name: 'Silver Pro Lounge Pass',
          tagline: 'Our most popular value membership',
          badgeColor: '#C0C0C0',
          durationDays: 60,
          price: 599,
          gamingDiscountPercent: 10,
          snackDiscountPercent: 5,
          bonusCreditsMultiplier: 1.1,
          benefits: [
            '10% Flat Discount on all Gaming Sessions',
            '5% Discount on Snacks & Beverages',
            '1.1x Nitro Credits Multiplier on Completed Sessions',
            'Express Check-in at Store Counter'
          ],
          isActive: true,
          sortOrder: 2,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        },
        {
          id: 'plan_gold',
          name: 'Gold VIP Champion Pass',
          tagline: 'Ultimate VIP treatment & maximum savings',
          badgeColor: '#FFD700',
          durationDays: 90,
          price: 999,
          gamingDiscountPercent: 15,
          snackDiscountPercent: 10,
          bonusCreditsMultiplier: 1.25,
          benefits: [
            '15% Flat Discount on all Gaming Sessions',
            '10% Discount on all Snacks & Energy Drinks',
            '1.25x Nitro Credits Multiplier on Completed Sessions',
            'VIP Priority Station Reservation',
            'Free Birthday Gaming Pass (1 Hour)'
          ],
          isActive: true,
          sortOrder: 3,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }
      ];
    }

    target.customerMemberships = target.customerMemberships || [];
    target.membershipTransactions = target.membershipTransactions || [];

    // Site Images Initialization
    if (!target.siteImages || target.siteImages.length === 0) {
      target.siteImages = [
        {
          id: 'img_home_hero',
          category: 'HOME',
          itemType: 'hero',
          title: 'Home Hero Banner',
          imageUrl: 'https://images.unsplash.com/photo-1542751371-adc38448a05e?q=80&w=1200&auto=format&fit=crop',
          active: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        },
        {
          id: 'img_home_promo',
          category: 'HOME',
          itemType: 'banner',
          title: 'Home Promotional Banner',
          imageUrl: 'https://images.unsplash.com/photo-1511512578047-dfb367046420?q=80&w=1200&auto=format&fit=crop',
          active: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        },
        {
          id: 'img_exp_ps5',
          category: 'EXPERIENCE',
          itemType: 'experience',
          itemId: 'exp_ps5',
          title: 'PS5 Lounge Experience',
          imageUrl: 'https://images.unsplash.com/photo-1606813907291-d86efa9b94db?q=80&w=800&auto=format&fit=crop',
          active: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        },
        {
          id: 'img_exp_racing',
          category: 'EXPERIENCE',
          itemType: 'experience',
          itemId: 'exp_racing_sim',
          title: 'Pro Racing Simulator Experience',
          imageUrl: 'https://images.unsplash.com/photo-1547394765-185e1e68f34e?q=80&w=800&auto=format&fit=crop',
          active: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        },
        {
          id: 'img_exp_vr',
          category: 'EXPERIENCE',
          itemType: 'experience',
          itemId: 'exp_vr',
          title: 'VR Arena Experience',
          imageUrl: 'https://images.unsplash.com/photo-1622979135225-d2ba269bc1bd?q=80&w=800&auto=format&fit=crop',
          active: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }
      ];

      // Add Game Images
      (target.games || []).forEach((g) => {
        target.siteImages!.push({
          id: `img_game_${g.id}`,
          category: 'GAME',
          itemType: 'game',
          itemId: g.id,
          title: `${g.name} Artwork`,
          imageUrl: g.image || 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?q=80&w=800&auto=format&fit=crop',
          active: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
      });

      // Add Snack Images
      (target.snacksAndBeverages || []).forEach((s) => {
        target.siteImages!.push({
          id: `img_snack_${s.id}`,
          category: 'SNACK',
          itemType: 'snack',
          itemId: s.id,
          title: `${s.name} Image`,
          imageUrl: s.image || 'https://images.unsplash.com/photo-1563805042-7684c019e1cb?q=80&w=800&auto=format&fit=crop',
          active: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
      });
    }
  }

  private saveToDiskSync(data: DatabaseSchema): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmpFile = `${DB_FILE}.tmp.${Date.now()}`;
      fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf-8');
      fs.renameSync(tmpFile, DB_FILE);
    } catch (err) {
      console.error('Fatal: Failed to write database to disk:', err);
    }
  }

  private async persist(skipCloudSync = false): Promise<void> {
    if (this.isWriting) {
      return new Promise((resolve) => {
        this.writeQueue.push(resolve);
      });
    }

    this.isWriting = true;
    try {
      this.data.lastUpdated = new Date().toISOString();
      const tmpFile = `${DB_FILE}.tmp.${Date.now()}`;
      await fs.promises.writeFile(tmpFile, JSON.stringify(this.data, null, 2), 'utf-8');
      await fs.promises.rename(tmpFile, DB_FILE);
      if (!skipCloudSync) {
        scheduleSupabaseSync(this.data);
      }
    } catch (err) {
      console.error('Database persist error:', err);
    } finally {
      this.isWriting = false;
      if (this.writeQueue.length > 0) {
        const next = this.writeQueue.shift();
        if (next) {
          next();
          this.persist(skipCloudSync);
        }
      }
    }
  }

  public async syncToSupabaseNow(options?: SupabaseSyncOptions): Promise<SupabaseSyncSummary> {
    return syncDatabaseSnapshotToSupabase(this.data, {
      reconcileDeletions: isStartupCloudSyncReady(),
      ...options,
    });
  }

  public async restoreFromSupabaseNow(): Promise<SupabaseRestoreSummary> {
    return await this.mutex.run(async () => {
      const summary = await restoreDatabaseFromSupabase(this.data);
      if (Object.keys(summary.restoredCounts).length > 0) {
        await this.persist(true);
        const now = new Date().toISOString();
        realtimeHub.broadcast({ type: 'SETTINGS_UPDATED', timestamp: now });
        realtimeHub.broadcast({ type: 'SITE_IMAGE_UPDATED', timestamp: now });
      }
      return summary;
    });
  }

  public getSettings(): BusinessSettings {
    const s = { ...this.data.businessSettings };
    if (!s.websiteTitle || s.websiteTitle === 'The Nitro Station – Gaming Adda | Hubli' || s.websiteTitle === 'The Nitro Station - Gaming Adda | Hubli') {
      s.websiteTitle = 'The Nitro Station – Gaming Adda | Hubballi';
    }
    if (
      !s.metaDescription ||
      s.metaDescription === 'ENTER THE GAME. OWN THE VICTORY. Hubli’s top-tier gaming lounge with PS5s, Racing Simulator cockpit, VR Gaming, and Multiplayer stations.' ||
      s.metaDescription === "ENTER THE GAME. OWN THE VICTORY. Hubli's top-tier gaming lounge with PS5s, Racing Simulator cockpit, VR Gaming, and Multiplayer stations."
    ) {
      s.metaDescription =
        'PS5 lounges, direct-drive racing simulator, and room-scale VR arena at Channamma Arcade, Vidya Nagar, Hubballi. Sessions from ₹120 an hour. Open daily from 11:00 AM.';
    }
    if (!s.ogImageUrl) {
      s.ogImageUrl = '/og-preview.jpg';
    }
    const closureStatus = this.getStoreClosureStatus();
    s.storeClosures = closureStatus.activeClosures;
    s.storeClosureStatus = closureStatus;
    return s;
  }

  private normalizeClosureDate(dateStr: string): string | null {
    if (typeof dateStr !== 'string') return null;
    const trimmed = dateStr.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
    const [y, m, d] = trimmed.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (
      dt.getUTCFullYear() !== y ||
      dt.getUTCMonth() !== m - 1 ||
      dt.getUTCDate() !== d
    ) {
      return null;
    }
    return trimmed;
  }

  private normalizeClosureTime(timeStr: unknown): string | null {
    if (typeof timeStr !== 'string') return null;
    const trimmed = timeStr.trim();
    const match = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
    if (!match) return null;
    const h = Number(match[1]);
    const m = Number(match[2]);
    if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
      return null;
    }
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  public isPartialClosure(entry: StoreClosureEntry | null | undefined): boolean {
    return Boolean(entry && entry.startTime && entry.endTime);
  }

  private doesIntervalOverlapClosure(
    entry: StoreClosureEntry | null | undefined,
    startMin: number,
    endMin: number
  ): boolean {
    if (!entry) return false;
    if (!entry.startTime || !entry.endTime) return true; // Full-day closure overlaps all slots
    const cStart = this.timeToMinutes(entry.startTime);
    const cEnd = this.timeToMinutes(entry.endTime);
    return Math.max(startMin, cStart) < Math.min(endMin, cEnd);
  }

  private formatClosureTimeRange(entry: StoreClosureEntry): string {
    if (!entry.startTime || !entry.endTime) return '';
    return `${this.formatMinutesDisplay(this.timeToMinutes(entry.startTime))} – ${this.formatMinutesDisplay(this.timeToMinutes(entry.endTime))}`;
  }

  private formatClosureMessage(entry: StoreClosureEntry, todayDate?: string): string {
    const refToday = todayDate || this.getIndiaTime().todayDate;
    if (entry.date === refToday) {
      if (entry.startTime && entry.endTime) {
        const range = this.formatClosureTimeRange(entry);
        return `We're Closed Today from ${range}. Online bookings are unavailable during those hours. Please pick another time slot or date.`;
      }
      return "We're Closed Today! Our store is currently closed. Online bookings are temporarily unavailable for this date. Please check another available date.";
    }
    const pretty = this.formatIndiaDateDisplay(entry.date);
    return `Store Closed on ${pretty}. Online bookings are unavailable for this scheduled closure date. Please choose another available date.`;
  }

  public getActiveStoreClosures(): StoreClosureEntry[] {
    const { todayDate, currentMinutes } = this.getIndiaTime();
    const raw = Array.isArray(this.data.businessSettings?.storeClosures)
      ? this.data.businessSettings.storeClosures
      : [];
    const byDate = new Map<string, StoreClosureEntry>();
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const date = this.normalizeClosureDate(item.date);
      if (!date || date < todayDate) continue; // Auto-expire past dates (Asia/Kolkata)
      const normStart = date === todayDate ? this.normalizeClosureTime(item.startTime) : null;
      const normEnd = date === todayDate ? this.normalizeClosureTime(item.endTime) : null;
      const hasValidRange =
        Boolean(normStart && normEnd) &&
        this.timeToMinutes(normStart!) < this.timeToMinutes(normEnd!);
      // Auto-expire today's timed closure once endTime has passed (Asia/Kolkata)
      if (date === todayDate && hasValidRange && currentMinutes >= this.timeToMinutes(normEnd!)) {
        continue;
      }
      byDate.set(date, {
        date,
        type: date === todayDate ? item.type || 'today' : 'scheduled',
        ...(hasValidRange ? { startTime: normStart!, endTime: normEnd! } : {}),
        reason: typeof item.reason === 'string' && item.reason.trim() ? item.reason.trim().slice(0, 240) : undefined,
        closedAt: item.closedAt || new Date().toISOString(),
        closedBy: item.closedBy || 'Admin',
        closedByUserId: item.closedByUserId,
      });
    }
    return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
  }

  public getStoreClosureForDate(date: string): StoreClosureEntry | null {
    const norm = this.normalizeClosureDate(date);
    if (!norm) return null;
    return this.getActiveStoreClosures().find((c) => c.date === norm) || null;
  }

  private getMaxAdvanceBookingDays(): number {
    const raw = Number(this.data.businessSettings?.bookingRules?.maxAdvanceDays);
    if (!Number.isFinite(raw)) return 7;
    return Math.min(30, Math.max(1, Math.round(raw)));
  }

  private getMaxBookableDate(todayDate?: string): string {
    const refToday = todayDate || this.getIndiaTime().todayDate;
    const [y, m, d] = refToday.split('-').map(Number);
    const maxDays = this.getMaxAdvanceBookingDays();
    const last = new Date(Date.UTC(y, m - 1, d + (maxDays - 1)));
    const yy = last.getUTCFullYear();
    const mm = String(last.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(last.getUTCDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
  }

  public getAffectedBookingsForDates(
    dates: string[],
    startTime?: string,
    endTime?: string
  ): AffectedBookingSummary[] {
    const cleanDates = new Set(
      dates.map((d) => this.normalizeClosureDate(d)).filter((d): d is string => Boolean(d))
    );
    if (cleanDates.size === 0) return [];
    const normStart = this.normalizeClosureTime(startTime);
    const normEnd = this.normalizeClosureTime(endTime);
    const filterByTime =
      Boolean(normStart && normEnd) &&
      this.timeToMinutes(normStart!) < this.timeToMinutes(normEnd!);
    const cStart = filterByTime ? this.timeToMinutes(normStart!) : 0;
    const cEnd = filterByTime ? this.timeToMinutes(normEnd!) : 0;

    const protectedStatuses = new Set(['Pending', 'Confirmed', 'Customer Arrived', 'Playing']);
    return (this.data.bookings || [])
      .filter((b) => {
        if (!cleanDates.has(b.date) || !protectedStatuses.has(b.status)) return false;
        if (!filterByTime) return true;
        const bStart = this.timeToMinutes(b.startTime || '00:00');
        const bEnd = this.timeToMinutes(b.endTime || b.startTime || '00:00');
        return Math.max(bStart, cStart) < Math.min(bEnd, cEnd);
      })
      .sort((a, b) => a.date.localeCompare(b.date) || (a.startTime || '').localeCompare(b.startTime || ''))
      .map((b) => ({
        id: b.id,
        bookingCode: b.bookingCode || b.id,
        customerName: b.customerName,
        customerPhone: b.customerPhone,
        date: b.date,
        displayTimeRange: b.displayTimeRange || `${b.startTime} - ${b.endTime}`,
        experienceName: b.experienceName || 'Gaming Session',
        status: b.status,
        grandTotal: Number(b.pricing?.grandTotal ?? 0),
        paidAmount: Number(b.amountPaid ?? (b.paymentStatus === 'paid' ? b.pricing?.grandTotal ?? 0 : 0)),
      }));
  }

  public getStoreClosureStatus(): StoreClosureStatusPayload {
    const { todayDate } = this.getIndiaTime();
    const activeClosures = this.getActiveStoreClosures();
    const todayClosure = activeClosures.find((c) => c.date === todayDate) || null;
    const upcomingClosures = activeClosures.filter((c) => c.date > todayDate);
    const affectedBookingsToday = this.getAffectedBookingsForDates([todayDate]).length;
    const status = todayClosure
      ? 'closed_today'
      : upcomingClosures.length > 0
      ? 'scheduled_closure'
      : 'open';

    return {
      status,
      todayDate,
      isClosedToday: Boolean(todayClosure),
      todayClosure,
      activeClosures,
      upcomingClosures,
      nextClosedDate: upcomingClosures[0]?.date || null,
      affectedBookingsToday,
    };
  }

  public async adminCloseStore(
    payload: { mode: 'today' | 'dates'; dates?: string[]; reason?: string; startTime?: string; endTime?: string },
    staffUser: User
  ): Promise<{ status: StoreClosureStatusPayload; affectedBookings: AffectedBookingSummary[] }> {
    return await this.mutex.run(async () => {
      const { todayDate, nowIso, currentMinutes } = this.getIndiaTime();
      const targetDates =
        payload.mode === 'today'
          ? [todayDate]
          : Array.from(
              new Set(
                (payload.dates || [])
                  .map((d) => this.normalizeClosureDate(d))
                  .filter((d): d is string => d !== null && d >= todayDate)
              )
            ).sort();

      if (targetDates.length === 0) {
        throw new Error('Please select at least one valid date (today or future in Asia/Kolkata time).');
      }
      if (targetDates.length > 60) {
        throw new Error('You can close up to 60 dates at a time.');
      }

      let closureStartTime: string | undefined;
      let closureEndTime: string | undefined;
      if (payload.mode === 'today' && (payload.startTime || payload.endTime)) {
        const sNorm = this.normalizeClosureTime(payload.startTime);
        const eNorm = this.normalizeClosureTime(payload.endTime);
        if (!sNorm || !eNorm) {
          throw new Error('Please select both a valid start time and end time.');
        }
        const sMin = this.timeToMinutes(sNorm);
        const eMin = this.timeToMinutes(eNorm);
        if (sMin >= eMin) {
          throw new Error('End time must be after start time.');
        }
        if (eMin <= currentMinutes) {
          throw new Error('Selected closing end time has already passed today.');
        }
        closureStartTime = sNorm;
        closureEndTime = eNorm;
      }

      const cleanReason =
        typeof payload.reason === 'string' && payload.reason.trim()
          ? payload.reason.trim().slice(0, 240)
          : undefined;

      const existing = this.getActiveStoreClosures();
      const byDate = new Map<string, StoreClosureEntry>(existing.map((c) => [c.date, c]));
      const actorName = staffUser.fullName || staffUser.name || staffUser.username || 'Admin';

      for (const date of targetDates) {
        byDate.set(date, {
          date,
          type: payload.mode === 'today' && date === todayDate ? 'today' : date === todayDate ? 'today' : 'scheduled',
          ...(payload.mode === 'today' && closureStartTime && closureEndTime
            ? { startTime: closureStartTime, endTime: closureEndTime }
            : {}),
          reason: cleanReason,
          closedAt: nowIso,
          closedBy: actorName,
          closedByUserId: staffUser.id,
        });
      }

      const previousClosures = [...existing];
      const nextClosures = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
      const affectedBookings = this.getAffectedBookingsForDates(targetDates);

      this.data.businessSettings = {
        ...this.data.businessSettings,
        storeClosures: nextClosures,
        updatedAt: nowIso,
      };
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: actorName,
        action: payload.mode === 'today' ? 'STORE_CLOSED_TODAY' : 'STORE_CLOSURE_SCHEDULED',
        recordType: 'settings',
        recordId: this.data.businessSettings.id || 'biz_nitro_main',
        oldValue: { storeClosures: previousClosures },
        newValue: {
          closedDates: targetDates,
          reason: cleanReason || null,
          affectedBookingsCount: affectedBookings.length,
          storeClosures: nextClosures,
        },
      });

      const status = this.getStoreClosureStatus();
      realtimeHub.broadcast({ type: 'STORE_HOURS_CHANGED', timestamp: nowIso, meta: { action: 'closed', dates: targetDates } });
      realtimeHub.broadcast({ type: 'SETTINGS_UPDATED', timestamp: nowIso, meta: { action: 'store_closed' } });
      realtimeHub.broadcast({ type: 'AVAILABILITY_INVALIDATED', timestamp: nowIso, meta: { dates: targetDates } });

      return { status, affectedBookings };
    });
  }

  public async adminReopenStore(
    payload: { mode: 'today' | 'dates' | 'all'; dates?: string[]; reason?: string },
    staffUser: User
  ): Promise<StoreClosureStatusPayload> {
    return await this.mutex.run(async () => {
      const { todayDate, nowIso } = this.getIndiaTime();
      const existing = this.getActiveStoreClosures();
      const removeSet = new Set<string>();

      if (payload.mode === 'all') {
        existing.forEach((c) => removeSet.add(c.date));
      } else if (payload.mode === 'today') {
        removeSet.add(todayDate);
      } else {
        (payload.dates || []).forEach((d) => {
          const norm = this.normalizeClosureDate(d);
          if (norm) removeSet.add(norm);
        });
      }

      if (removeSet.size === 0 && payload.mode !== 'all') {
        throw new Error('Please specify at least one closed date to reopen.');
      }

      const nextClosures = existing.filter((c) => !removeSet.has(c.date));
      const actorName = staffUser.fullName || staffUser.name || staffUser.username || 'Admin';
      const cleanReason =
        typeof payload.reason === 'string' && payload.reason.trim()
          ? payload.reason.trim().slice(0, 240)
          : undefined;

      this.data.businessSettings = {
        ...this.data.businessSettings,
        storeClosures: nextClosures,
        updatedAt: nowIso,
      };
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: actorName,
        action: 'STORE_REOPENED',
        recordType: 'settings',
        recordId: this.data.businessSettings.id || 'biz_nitro_main',
        oldValue: { storeClosures: existing },
        newValue: {
          reopenedDates: Array.from(removeSet).sort(),
          reason: cleanReason || null,
          storeClosures: nextClosures,
        },
      });

      const status = this.getStoreClosureStatus();
      realtimeHub.broadcast({ type: 'STORE_HOURS_CHANGED', timestamp: nowIso, meta: { action: 'reopened', dates: Array.from(removeSet) } });
      realtimeHub.broadcast({ type: 'SETTINGS_UPDATED', timestamp: nowIso, meta: { action: 'store_reopened' } });
      realtimeHub.broadcast({ type: 'AVAILABILITY_INVALIDATED', timestamp: nowIso, meta: { dates: Array.from(removeSet) } });

      return status;
    });
  }

  private getSiteImagesMap(): Record<string, string> {
    const map: Record<string, string> = {};
    (this.data.siteImages || []).forEach((img) => {
      if (img.active && img.imageUrl) {
        if (img.id) map[img.id] = img.imageUrl;
        if (img.itemId) map[img.itemId] = img.imageUrl;
      }
    });
    return map;
  }

  /**
   * Only returns images explicitly uploaded by Admin via the lossless image pipeline
   * (so built-in curated artwork stays untouched until Admin actually uploads a replacement).
   */
  private getCustomSiteImagesMap(): Record<string, string> {
    const map: Record<string, string> = {};
    (this.data.siteImages || []).forEach((img) => {
      if (img.active && img.isCustomUploaded && img.imageUrl) {
        if (img.id) map[img.id] = img.imageUrl;
        if (img.itemId) map[img.itemId] = img.imageUrl;
      }
    });
    return map;
  }

  private ensureStorefrontImageSlots(): void {
    this.data.siteImages = this.data.siteImages || [];
    const now = new Date().toISOString();

    const ensureSlot = (slot: Omit<SiteImage, 'createdAt' | 'updatedAt'>) => {
      const existing = this.data.siteImages!.find(
        (img) =>
          img.id === slot.id ||
          (slot.itemId && img.itemId === slot.itemId && img.category === slot.category)
      );
      if (!existing) {
        this.data.siteImages!.push({
          ...slot,
          createdAt: now,
          updatedAt: now,
        });
      } else {
        if (slot.itemId && !existing.itemId) existing.itemId = slot.itemId;
        if (slot.itemType && !existing.itemType) existing.itemType = slot.itemType;
        if (!existing.defaultImageUrl && existing.imageUrl && !existing.isCustomUploaded) {
          existing.defaultImageUrl = existing.imageUrl;
        }
      }
    };

    // Home hero slots (desktop + mobile)
    ensureSlot({
      id: 'img_home_hero',
      category: 'HOME',
      itemType: 'hero',
      itemId: 'hero-desktop',
      title: 'Home Hero Background (Desktop)',
      imageUrl: 'https://images.unsplash.com/photo-1542751371-adc38448a05e?q=80&w=1200&auto=format&fit=crop',
      defaultImageUrl: 'https://images.unsplash.com/photo-1542751371-adc38448a05e?q=80&w=1200&auto=format&fit=crop',
      isCustomUploaded: false,
      active: true,
    });
    ensureSlot({
      id: 'img_home_hero_mobile',
      category: 'HOME',
      itemType: 'hero',
      itemId: 'hero-mobile',
      title: 'Home Hero Background (Mobile)',
      imageUrl: 'https://images.unsplash.com/photo-1511512578047-dfb367046420?q=80&w=1200&auto=format&fit=crop',
      defaultImageUrl: 'https://images.unsplash.com/photo-1511512578047-dfb367046420?q=80&w=1200&auto=format&fit=crop',
      isCustomUploaded: false,
      active: true,
    });

    // Real Store gallery slots
    const storeSlots = [
      { id: 'img_store_main_arena', itemId: 'main-arena', title: 'Store: Main Gaming Floor' },
      { id: 'img_store_ps5_bays', itemId: 'ps5-bays', title: 'Store: PlayStation 5 Bays' },
      { id: 'img_store_sim_bay', itemId: 'sim-bay', title: 'Store: Racing Simulator Cockpit' },
      { id: 'img_store_vr_zone', itemId: 'vr-zone', title: 'Store: Room-Scale VR Arena' },
    ];
    storeSlots.forEach((s) => {
      ensureSlot({
        id: s.id,
        category: 'STORE',
        itemType: 'store',
        itemId: s.itemId,
        title: s.title,
        imageUrl: '',
        defaultImageUrl: '',
        isCustomUploaded: false,
        active: true,
      });
    });

    // Dynamic Experience slots (includes newly added Admin experiences)
    (this.data.gamingExperiences || []).forEach((exp) => {
      const legacyId =
        exp.id === 'exp_ps5'
          ? 'img_exp_ps5'
          : exp.id === 'exp_racing_sim'
            ? 'img_exp_racing'
            : exp.id === 'exp_vr'
              ? 'img_exp_vr'
              : `img_exp_${exp.id}`;
      ensureSlot({
        id: legacyId,
        category: 'EXPERIENCE',
        itemType: 'experience',
        itemId: exp.id,
        title: `${exp.name} Artwork`,
        imageUrl: exp.image || '',
        defaultImageUrl: exp.image || '',
        isCustomUploaded: false,
        active: true,
      });
    });

    // Dynamic Game slots (includes newly added Admin games)
    (this.data.games || []).forEach((g) => {
      ensureSlot({
        id: `img_game_${g.id}`,
        category: 'GAME',
        itemType: 'game',
        itemId: g.id,
        title: `${g.name} Artwork`,
        imageUrl: g.image || '',
        defaultImageUrl: g.image || '',
        isCustomUploaded: false,
        active: true,
      });
    });
  }

  public getExperiences(): GamingExperience[] {
    const customMap = this.getCustomSiteImagesMap();
    return [...this.data.gamingExperiences]
      .filter((e) => e.isActive)
      .map((e) => {
        const customImg =
          customMap[e.id] ||
          customMap[`img_exp_${e.id}`] ||
          (e.id === 'exp_racing_sim' ? customMap['img_exp_racing'] : undefined);
        return customImg ? { ...e, image: customImg } : e;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }

  public getGames(experience?: string): GameItem[] {
    const customMap = this.getCustomSiteImagesMap();
    let list = [...this.data.games]
      .filter((g) => g.isActive && !g.isArchived)
      .map((g) => {
        const customImg = customMap[g.id] || customMap[`img_game_${g.id}`];
        return customImg ? { ...g, image: customImg } : g;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);

    if (experience && experience !== 'all') {
      if (experience === 'ps5' || experience === 'exp_ps5') {
        list = list.filter((g) => g.experience === 'ps5' || g.slug === 'forza-horizon-5');
      } else if (experience === 'racing' || experience === 'exp_racing_sim') {
        list = list.filter((g) => g.experience === 'racing' || g.slug === 'forza-horizon-5');
      } else {
        list = list.filter((g) => g.experience === experience || g.experienceId === experience);
      }
    }
    return list;
  }

  public getAllGamesAdmin(): GameItem[] {
    const customMap = this.getCustomSiteImagesMap();
    return [...this.data.games]
      .map((g) => {
        const customImg = customMap[g.id] || customMap[`img_game_${g.id}`];
        return customImg ? { ...g, image: customImg } : g;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }

  public getPricingTiers(): PricingTier[] {
    return [...this.data.pricingTiers].filter((p) => p.isActive).sort((a, b) => a.sortOrder - b.sortOrder);
  }

  public getSnacks(): SnackBeverageItem[] {
    const imagesMap = this.getSiteImagesMap();
    return [...this.data.snacksAndBeverages]
      .filter((s) => s.isAvailable && !s.isArchived)
      .map((s) => {
        const customImg =
          imagesMap[s.id] ||
          imagesMap[`s_${s.id}`] ||
          imagesMap[`img_snack_${s.id}`];
        return customImg ? { ...s, image: customImg } : s;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }

  public getEquipment(): EquipmentStation[] {
    return [...this.data.equipmentStations].filter((eq) => eq.isActive);
  }

  public getIndiaTime(): { nowIso: string; todayDate: string; currentHour: number; currentMinute: number; currentMinutes: number } {
    const now = new Date();
    // India Time (Asia/Kolkata)
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    const todayDate = formatter.format(now);

    const timeFormatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      minute: 'numeric',
      hour12: false
    });
    const parts = timeFormatter.formatToParts(now);
    const hour = parseInt(parts.find((p) => p.type === 'hour')?.value || '0', 10);
    const minute = parseInt(parts.find((p) => p.type === 'minute')?.value || '0', 10);
    const currentMinutes = hour * 60 + minute;

    return {
      nowIso: now.toISOString(),
      todayDate,
      currentHour: hour,
      currentMinute: minute,
      currentMinutes
    };
  }

  public getIndiaDateStr(): string {
    return this.getIndiaTime().todayDate;
  }

  public formatIndiaDateDisplay(dateOrIso?: string): string {
    if (!dateOrIso) return '—';
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateOrIso)) {
      const [y, m, d] = dateOrIso.split('-');
      return `${d}-${m}-${y}`;
    }
    const dt = new Date(dateOrIso);
    if (Number.isNaN(dt.getTime())) {
      return dateOrIso.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, '$3-$2-$1');
    }
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    }).formatToParts(dt);
    const day = parts.find((p) => p.type === 'day')?.value || '01';
    const month = parts.find((p) => p.type === 'month')?.value || '01';
    const year = parts.find((p) => p.type === 'year')?.value || '2026';
    return `${day}-${month}-${year}`;
  }

  public formatIndiaDateTimeDisplay(isoOrDate?: string | Date): string {
    const dt = isoOrDate ? new Date(isoOrDate) : new Date();
    if (Number.isNaN(dt.getTime())) return String(isoOrDate || '—');
    const datePart = this.formatIndiaDateDisplay(dt.toISOString());
    const timePart = dt
      .toLocaleTimeString('en-IN', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      })
      .toUpperCase();
    return `${datePart}, ${timePart}`;
  }

  public getIndiaTime24Str(): string {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).formatToParts(new Date());
    const hh = parts.find((p) => p.type === 'hour')?.value || '00';
    const mm = parts.find((p) => p.type === 'minute')?.value || '00';
    return `${hh}:${mm}`;
  }

  public toIndiaDateStr(isoOrDate?: string): string {
    if (!isoOrDate) return this.getIndiaDateStr();
    if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)) return isoOrDate;
    const d = new Date(isoOrDate);
    if (Number.isNaN(d.getTime())) return this.getIndiaDateStr();
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(d);
    const y = parts.find((p) => p.type === 'year')?.value || '2026';
    const m = parts.find((p) => p.type === 'month')?.value || '01';
    const day = parts.find((p) => p.type === 'day')?.value || '01';
    return `${y}-${m}-${day}`;
  }

  public toIndiaTime24Str(iso?: string): string {
    if (!iso) return '00:00';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '00:00';
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).formatToParts(d);
    const hh = parts.find((p) => p.type === 'hour')?.value || '00';
    const mm = parts.find((p) => p.type === 'minute')?.value || '00';
    return `${hh}:${mm}`;
  }

  private shiftYmd(ymd: string, deltaDays: number): string {
    const d = new Date(`${ymd}T12:00:00+05:30`);
    d.setUTCDate(d.getUTCDate() + deltaDays);
    return this.toIndiaDateStr(d.toISOString());
  }

  public resolveFinanceDateRange(
    preset?: string,
    customStart?: string,
    customEnd?: string
  ): { preset: FinanceDatePreset; startDate: string; endDate: string; label: string } {
    const today = this.getIndiaDateStr();
    const [yr, mo] = today.split('-').map(Number);

    const normalized = (preset || 'this_month').toLowerCase();
    if (normalized === 'today' || normalized === 'daily') {
      const target = customStart && /^\d{4}-\d{2}-\d{2}$/.test(customStart) && normalized === 'daily' ? customStart : today;
      return { preset: 'today', startDate: target, endDate: target, label: 'Today' };
    }
    if (normalized === 'yesterday') {
      const y = this.shiftYmd(today, -1);
      return { preset: 'yesterday', startDate: y, endDate: y, label: 'Yesterday' };
    }
    if (normalized === 'last_7_days' || normalized === 'weekly' || normalized === 'this_week') {
      return { preset: 'last_7_days', startDate: this.shiftYmd(today, -6), endDate: today, label: 'Last 7 Days' };
    }
    if (normalized === 'last_30_days') {
      return { preset: 'last_30_days', startDate: this.shiftYmd(today, -29), endDate: today, label: 'Last 30 Days' };
    }
    if (normalized === 'previous_month' || normalized === 'last_month') {
      const prevYear = mo === 1 ? yr - 1 : yr;
      const prevMo = mo === 1 ? 12 : mo - 1;
      const lastDay = new Date(Date.UTC(prevYear, prevMo, 0)).getUTCDate();
      const s = `${prevYear}-${String(prevMo).padStart(2, '0')}-01`;
      const e = `${prevYear}-${String(prevMo).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      return { preset: 'previous_month', startDate: s, endDate: e, label: 'Previous Month' };
    }
    if (normalized === 'this_quarter' || normalized === 'quarterly') {
      const qStartMonth = Math.floor((mo - 1) / 3) * 3 + 1;
      const s = `${yr}-${String(qStartMonth).padStart(2, '0')}-01`;
      return { preset: 'this_quarter', startDate: s, endDate: today, label: `This Quarter (Q${Math.floor((mo - 1) / 3) + 1})` };
    }
    if (normalized === 'this_year' || normalized === 'annual') {
      // Indian Financial Year (Apr 1 – Mar 31) for annual, calendar year for this_year
      if (normalized === 'annual') {
        const fyStartYear = mo >= 4 ? yr : yr - 1;
        return {
          preset: 'this_year',
          startDate: `${fyStartYear}-04-01`,
          endDate: today,
          label: `FY ${fyStartYear}-${String(fyStartYear + 1).slice(-2)}`
        };
      }
      return { preset: 'this_year', startDate: `${yr}-01-01`, endDate: today, label: `This Year (${yr})` };
    }
    if (normalized === 'custom' && customStart && customEnd) {
      const s = customStart <= customEnd ? customStart : customEnd;
      const e = customStart <= customEnd ? customEnd : customStart;
      return { preset: 'custom', startDate: s, endDate: e, label: 'Custom Range' };
    }
    return {
      preset: 'this_month',
      startDate: `${yr}-${String(mo).padStart(2, '0')}-01`,
      endDate: today,
      label: 'This Month'
    };
  }

  private getPreviousEquivalentRange(startDate: string, endDate: string): { startDate: string; endDate: string } {
    const startMs = new Date(`${startDate}T12:00:00+05:30`).getTime();
    const endMs = new Date(`${endDate}T12:00:00+05:30`).getTime();
    const spanDays = Math.max(1, Math.round((endMs - startMs) / 86400000) + 1);
    const prevEnd = this.shiftYmd(startDate, -1);
    const prevStart = this.shiftYmd(prevEnd, -(spanDays - 1));
    return { startDate: prevStart, endDate: prevEnd };
  }

  private getPreviousEquivalentRangeForPreset(
    preset: FinanceDatePreset | string,
    startDate: string,
    endDate: string
  ): { startDate: string; endDate: string; label: string } {
    const [sy, sm] = startDate.split('-').map(Number);
    const [ey, em, ed] = endDate.split('-').map(Number);
    const pad = (n: number) => String(n).padStart(2, '0');

    const presetStr = String(preset);
    if (presetStr === 'this_month' || presetStr === 'previous_month' || presetStr === 'last_month') {
      const prevYear = sm === 1 ? sy - 1 : sy;
      const prevMonth = sm === 1 ? 12 : sm - 1;
      const lastDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
      return {
        startDate: `${prevYear}-${pad(prevMonth)}-01`,
        endDate: `${prevYear}-${pad(prevMonth)}-${pad(lastDay)}`,
        label: presetStr === 'this_month' ? 'Previous Month' : 'Month Prior'
      };
    }

    if (preset === 'this_quarter') {
      const qStartMonth = Math.floor((sm - 1) / 3) * 3 + 1;
      const prevQStartMonth = qStartMonth === 1 ? 10 : qStartMonth - 3;
      const prevQYear = qStartMonth === 1 ? sy - 1 : sy;
      const prevQEndMonth = prevQStartMonth + 2;
      const lastDay = new Date(Date.UTC(prevQYear, prevQEndMonth, 0)).getUTCDate();
      return {
        startDate: `${prevQYear}-${pad(prevQStartMonth)}-01`,
        endDate: `${prevQYear}-${pad(prevQEndMonth)}-${pad(lastDay)}`,
        label: 'Previous Quarter'
      };
    }

    if (preset === 'this_year') {
      const prevYear = sy - 1;
      const maxEndDay = new Date(Date.UTC(prevYear, em, 0)).getUTCDate();
      const clampedDay = Math.min(ed, maxEndDay);
      return {
        startDate: `${prevYear}-01-01`,
        endDate: `${prevYear}-${pad(em)}-${pad(clampedDay)}`,
        label: `Previous Year (${prevYear} YTD)`
      };
    }

    const eq = this.getPreviousEquivalentRange(startDate, endDate);
    return {
      startDate: eq.startDate,
      endDate: eq.endDate,
      label: preset === 'today' ? 'Yesterday' : preset === 'yesterday' ? 'Day Before' : 'Previous Equivalent Period'
    };
  }

  public purgeExpiredHolds(): void {
    const now = new Date().getTime();
    let changed = false;
    const expiredTokens: string[] = [];

    for (const hold of this.data.temporaryHolds) {
      if (hold.status === 'active' && new Date(hold.expiresAt).getTime() <= now) {
        hold.status = 'expired';
        changed = true;
        expiredTokens.push(hold.holdToken);
      }
    }

    if (changed) {
      this.persist();
      realtimeHub.broadcast({
        type: 'HOLD_EXPIRED',
        timestamp: new Date().toISOString(),
        meta: { expiredTokens, count: expiredTokens.length }
      });
      realtimeHub.broadcast({
        type: 'SLOT_AVAILABLE',
        timestamp: new Date().toISOString(),
        meta: { reason: 'Hold expired' }
      });
    }
  }

  private readonly qrRuntimeFallbackSecret: string = crypto.randomBytes(32).toString('hex');

  private getQrSigningSecret(): string {
    return process.env.QR_SIGNING_SECRET || this.qrRuntimeFallbackSecret;
  }

  /**
   * Computes the exact booking expiry timestamp in IST (+05:30) matching the slot's scheduled endTime.
   * Example: date "2026-12-14", endTime "13:00" => "2026-12-14T13:00:00+05:30".
   */
  public computeBookingQrExpiresAt(dateStr: string, endTime: string): string {
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(dateStr || '') ? dateStr : this.getIndiaDateStr();
    const parts = (endTime || '23:59').split(':').map((n) => parseInt(n, 10));
    let hours = Number.isFinite(parts[0]) ? parts[0] : 23;
    let mins = Number.isFinite(parts[1]) ? parts[1] : 59;

    if (hours >= 24) {
      // Handle 24:00 as next day 00:00 IST
      const base = new Date(`${cleanDate}T00:00:00+05:30`);
      const nextMs = base.getTime() + 24 * 60 * 60 * 1000 + Math.max(0, mins) * 60 * 1000;
      return new Date(nextMs).toISOString();
    }

    hours = Math.max(0, Math.min(23, hours));
    mins = Math.max(0, Math.min(59, mins));
    const hh = String(hours).padStart(2, '0');
    const mm = String(mins).padStart(2, '0');
    return `${cleanDate}T${hh}:${mm}:00+05:30`;
  }

  private signOpaqueQrPass(passId: string, nonce: string, bookingId: string, expiresAt: string): string {
    const sig = crypto
      .createHmac('sha256', this.getQrSigningSecret())
      .update(`${passId}|${nonce}|${bookingId}|${expiresAt}`)
      .digest('base64url')
      .slice(0, 32);
    return `${passId}.${sig}`;
  }

  /**
   * Issues a cryptographically random, unforgeable server-only QR pass tied to the booking's exact slot end time.
   * Contains zero predictable patterns so customers or external AI cannot synthesize a valid QR without a real server booking.
   */
  public issueOpaqueBookingQrPass(booking: Booking): Booking {
    const passId = crypto.randomBytes(16).toString('base64url');
    const nonce = crypto.randomBytes(24).toString('base64url');
    const expiresAt = this.computeBookingQrExpiresAt(booking.date, booking.endTime);
    booking.qrPassId = passId;
    booking.qrNonce = nonce;
    booking.qrExpiresAt = expiresAt;
    booking.qrToken = this.signOpaqueQrPass(passId, nonce, booking.id, expiresAt);
    return booking;
  }

  public ensureBookingQrToken(booking: Booking): Booking {
    const expectedExpiresAt = this.computeBookingQrExpiresAt(booking.date, booking.endTime);
    const hasOpaquePass =
      Boolean(booking.qrPassId) &&
      Boolean(booking.qrNonce) &&
      Boolean(booking.qrToken) &&
      booking.qrToken!.includes('.') &&
      booking.qrExpiresAt === expectedExpiresAt;

    if (!hasOpaquePass && booking.id && booking.bookingCode) {
      this.issueOpaqueBookingQrPass(booking);
    }
    return booking;
  }

  /**
   * Strips the server-only qrNonce before sending booking data to any browser client.
   */
  public sanitizeBookingForClient(booking: Booking): Booking {
    this.ensureBookingQrToken(booking);
    const { qrNonce: _hiddenNonce, ...safeBooking } = booking;
    return safeBooking;
  }

  public isBookingQrExpired(booking: Booking): boolean {
    const expiresIso = booking.qrExpiresAt || this.computeBookingQrExpiresAt(booking.date, booking.endTime);
    const expiresMs = new Date(expiresIso).getTime();
    if (!Number.isFinite(expiresMs)) return false;
    return Date.now() > expiresMs;
  }

  public verifyBookingQrToken(booking: Booking, token?: string): boolean {
    if (!token || typeof token !== 'string') return false;
    this.ensureBookingQrToken(booking);
    const provided = token.trim();
    if (!booking.qrToken || !booking.qrPassId || !booking.qrNonce) return false;

    const dotIdx = provided.indexOf('.');
    if (dotIdx <= 0) return false;
    const providedPassId = provided.slice(0, dotIdx);
    if (providedPassId !== booking.qrPassId) return false;

    const storedBuf = Buffer.from(booking.qrToken, 'utf8');
    const providedBuf = Buffer.from(provided, 'utf8');
    if (storedBuf.length !== providedBuf.length) return false;

    try {
      const matchesStored = crypto.timingSafeEqual(storedBuf, providedBuf);
      if (!matchesStored) return false;

      // When a persistent QR_SIGNING_SECRET is configured, also strictly recompute HMAC
      if (process.env.QR_SIGNING_SECRET && booking.qrExpiresAt) {
        const recomputed = this.signOpaqueQrPass(
          booking.qrPassId,
          booking.qrNonce,
          booking.id,
          booking.qrExpiresAt
        );
        const recompBuf = Buffer.from(recomputed, 'utf8');
        if (recompBuf.length !== providedBuf.length) return false;
        return crypto.timingSafeEqual(recompBuf, providedBuf);
      }

      return true;
    } catch {
      return false;
    }
  }

  // Statuses that physically occupy a station and count toward Live Floor capacity
  private static readonly CAPACITY_OCCUPYING_BOOKING_STATUSES = new Set([
    'Pending',
    'Confirmed',
    'Customer Arrived',
    'Playing'
  ]);

  private isStationReadyForBooking(st: EquipmentStation): boolean {
    return Boolean(st && st.isActive && st.status !== 'maintenance' && st.status !== 'offline');
  }

  private isBookingOccupyingSlot(booking: Booking): boolean {
    return CentralDatabase.CAPACITY_OCCUPYING_BOOKING_STATUSES.has(booking.status);
  }

  private getReadyStationsForExperience(experienceId: string, playersCount: number = 1): EquipmentStation[] {
    const readyStations = this.data.equipmentStations.filter(
      (st) => st.experienceId === experienceId && this.isStationReadyForBooking(st)
    );
    if (playersCount > 2) {
      const capable = readyStations.filter((st) => (st.hardwareSpecs?.controllers ?? 0) >= playersCount);
      if (capable.length > 0) {
        return capable;
      }
    }
    return readyStations;
  }

  public getAvailableSlots(
    experienceId: string,
    date: string,
    durationMinutes: number,
    playersCount: number = 1
  ): AvailableTimeSlot[] {
    // Map experience ID or slug (no synchronous disk writes during reads; active holds filtered in memory)
    const exp = this.data.gamingExperiences.find((e) => e.id === experienceId || e.slug === experienceId);
    if (!exp) return [];
    const targetExpId = exp.id;

    // Configured stations (used to report maintenance status if all stations are paused)
    const configuredStations = this.data.equipmentStations.filter(
      (st) => st.experienceId === targetExpId
    );
    if (configuredStations.length === 0) return [];

    // Ready Live Floor pool (excludes inactive, offline, and maintenance across all dates)
    const allStations = this.getReadyStationsForExperience(targetExpId, playersCount);
    const allStationsMaintenance =
      allStations.length === 0 && configuredStations.some((st) => st.status === 'maintenance');
    const totalStationsCount = allStations.length;
    if (totalStationsCount === 0 && !allStationsMaintenance) return [];

    // Operating hours: 11:00 AM (660 mins) to 11:00 PM (1380 mins)
    const openingMinutes = 11 * 60; // 660
    const closingMinutes = 23 * 60; // 1380

    const { todayDate, currentMinutes } = this.getIndiaTime();
    if (date < todayDate) {
      return []; // Past dates are never bookable
    }
    if (date > this.getMaxBookableDate(todayDate)) {
      return []; // Beyond admin-configured max advance booking window
    }
    const dateClosure = this.getStoreClosureForDate(date);
    if (dateClosure && !this.isPartialClosure(dateClosure)) {
      return []; // Full-day store closure (Asia/Kolkata)
    }
    const isToday = date === todayDate;

    // Pre-parse intervals grouped by stationId once per call for sub-millisecond slot calculation
    const bookingIntervalsByStation = new Map<string, Array<{ start: number; end: number }>>();
    for (const b of this.data.bookings) {
      if (
        b.date === date &&
        b.stationId &&
        this.isBookingOccupyingSlot(b)
      ) {
        let list = bookingIntervalsByStation.get(b.stationId);
        if (!list) {
          list = [];
          bookingIntervalsByStation.set(b.stationId, list);
        }
        list.push({
          start: this.timeToMinutes(b.startTime),
          end: this.timeToMinutes(b.endTime)
        });
      }
    }

    const nowTime = Date.now();
    const holdIntervalsByStation = new Map<string, Array<{ start: number; end: number }>>();
    for (const h of this.data.temporaryHolds) {
      if (h.date === date && h.status === 'active' && new Date(h.expiresAt).getTime() > nowTime) {
        let list = holdIntervalsByStation.get(h.stationId);
        if (!list) {
          list = [];
          holdIntervalsByStation.set(h.stationId, list);
        }
        list.push({
          start: this.timeToMinutes(h.startTime),
          end: this.timeToMinutes(h.endTime)
        });
      }
    }

    const blockIntervalsByStation = new Map<string, Array<{ start: number; end: number }>>();
    const globalBlockIntervals: Array<{ start: number; end: number }> = [];
    for (const bl of this.data.blockedTimeSlots || []) {
      if (bl.date === date && (!bl.experienceId || bl.experienceId === targetExpId)) {
        const interval = {
          start: this.timeToMinutes(bl.startTime),
          end: this.timeToMinutes(bl.endTime)
        };
        if (bl.stationId) {
          let list = blockIntervalsByStation.get(bl.stationId);
          if (!list) {
            list = [];
            blockIntervalsByStation.set(bl.stationId, list);
          }
          list.push(interval);
        } else {
          globalBlockIntervals.push(interval);
        }
      }
    }

    const stepMinutes = 30; // 30-minute interval slots
    const slots: AvailableTimeSlot[] = [];

    for (let startMin = openingMinutes; startMin + durationMinutes <= closingMinutes; startMin += stepMinutes) {
      const isPastSlot = isToday && startMin <= currentMinutes;
      if (isPastSlot) continue; // Past slots for today are never returned

      const endMin = startMin + durationMinutes;
      if (dateClosure && this.doesIntervalOverlapClosure(dateClosure, startMin, endMin)) {
        continue; // Slot overlaps today's timed closure window
      }
      const startTimeStr = this.minutesToTime(startMin);
      const endTimeStr = this.minutesToTime(endMin);
      const startDisplay = this.formatMinutesDisplay(startMin);
      const endDisplay = this.formatMinutesDisplay(endMin);

      // Check global block first
      let hasGlobalBlock = false;
      for (const gb of globalBlockIntervals) {
        if (Math.max(startMin, gb.start) < Math.min(endMin, gb.end)) {
          hasGlobalBlock = true;
          break;
        }
      }

      // Check which ready stations are free continuously from startMin to endMin
      const freeStations: EquipmentStation[] = [];
      let isAnyHeld = false;
      let isAnyMaintenance = allStationsMaintenance;

      if (!hasGlobalBlock && allStations.length > 0) {
        for (const st of allStations) {
          if (!this.isStationReadyForBooking(st)) {
            isAnyMaintenance = isAnyMaintenance || st.status === 'maintenance';
            continue;
          }

          const stBookings = bookingIntervalsByStation.get(st.id);
          if (stBookings && stBookings.some((iv) => Math.max(startMin, iv.start) < Math.min(endMin, iv.end))) {
            continue;
          }

          const stHolds = holdIntervalsByStation.get(st.id);
          if (stHolds && stHolds.some((iv) => Math.max(startMin, iv.start) < Math.min(endMin, iv.end))) {
            isAnyHeld = true;
            continue;
          }

          const stBlocks = blockIntervalsByStation.get(st.id);
          if (stBlocks && stBlocks.some((iv) => Math.max(startMin, iv.start) < Math.min(endMin, iv.end))) {
            continue;
          }

          freeStations.push(st);
        }
      }

      const availableCount = freeStations.length;
      let slotStatus: SlotAvailabilityStatus;
      let isAvailable = false;
      let reason: string | undefined;

      if (isPastSlot) {
        slotStatus = 'PAST';
        reason = 'Past time slot';
      } else if (availableCount > 0) {
        isAvailable = true;
        slotStatus = availableCount === 1 && totalStationsCount > 1 ? 'LIMITED' : 'AVAILABLE';
      } else if (isAnyHeld) {
        slotStatus = 'HELD';
        reason = 'Temporarily held by another customer';
      } else if (isAnyMaintenance && freeStations.length === 0) {
        slotStatus = 'MAINTENANCE';
        reason = 'Station under maintenance';
      } else {
        slotStatus = 'FULLY_BOOKED';
        reason = 'Full';
      }

      // We only offer future slots for today
      if (!isPastSlot) {
        const assignedStation = freeStations[0] || allStations[0] || configuredStations[0];
        slots.push({
          startTime: startTimeStr,
          endTime: endTimeStr,
          displayLabel: `${startDisplay} – ${endDisplay}`,
          startDisplay,
          endDisplay,
          stationId: assignedStation.id,
          stationName: assignedStation.name,
          isAvailable,
          slotStatus,
          availableStationsCount: availableCount,
          totalStationsCount,
          reason
        });
      }
    }

    return slots;
  }

  public async createTemporaryHold(payload: CreateHoldPayload): Promise<TemporaryHold> {
    // Atomic execution with Mutex Lock to prevent simultaneous conflicting holds
    return this.mutex.run(async () => {
      this.purgeExpiredHolds();

      const { experienceId, date, startTime, durationMinutes, playersCount, clientIdentifier, customerPhone } = payload;
      if (customerPhone) {
        const blockedCust = this.isCustomerBookingBlocked(customerPhone);
        if (blockedCust) {
          throw new Error(
            'New bookings are paused for this number after 3 consecutive missed bookings. Please contact the counter desk to unblock your account.'
          );
        }
      }
      const exp = this.data.gamingExperiences.find((e) => e.id === experienceId || e.slug === experienceId);
      if (!exp) {
        throw new Error('Selected gaming experience not found.');
      }

      const startMin = this.timeToMinutes(startTime);
      const endMin = startMin + durationMinutes;
      const closingMinutes = 23 * 60;
      const openingMinutes = 11 * 60;

      // 1. Operating hours check
      if (startMin < openingMinutes || endMin > closingMinutes) {
        throw new Error('Requested duration must fall within store operating hours (11:00 AM to 11:00 PM).');
      }

      // 2. Server time, past date & store closure check (Asia/Kolkata)
      const { todayDate, currentMinutes } = this.getIndiaTime();
      if (date < todayDate) {
        throw new Error('Cannot book a past date.');
      }
      const maxBookableDate = this.getMaxBookableDate(todayDate);
      if (date > maxBookableDate) {
        const maxDays = this.getMaxAdvanceBookingDays();
        throw new Error(`Online bookings are open for the next ${maxDays} day${maxDays === 1 ? '' : 's'} only. Please select an earlier date.`);
      }
      const closureForDate = this.getStoreClosureForDate(date);
      if (closureForDate && this.doesIntervalOverlapClosure(closureForDate, startMin, endMin)) {
        throw new Error(this.formatClosureMessage(closureForDate, todayDate));
      }
      if (date === todayDate && startMin < currentMinutes) {
        throw new Error('Requested time slot has already passed today.');
      }

      // 3. Ready Live Floor station capacity check (matches getAvailableSlots exactly)
      const stations = this.getReadyStationsForExperience(exp.id, playersCount);

      if (stations.length === 0) {
        throw new Error('No equipment stations currently available for this experience.');
      }

      // 4. All active capacity-occupying bookings (Pending, Confirmed, Customer Arrived, Playing)
      const dayBookings = this.data.bookings.filter(
        (b) => b.date === date && this.isBookingOccupyingSlot(b)
      );

      // 5. Active holds on this date
      const nowTime = new Date().getTime();
      const dayHolds = this.data.temporaryHolds.filter(
        (h) => h.date === date && h.status === 'active' && new Date(h.expiresAt).getTime() > nowTime
      );

      // 6. Blocked/maintenance time slots
      const dayBlockedSlots = (this.data.blockedTimeSlots || []).filter(
        (bl) => bl.date === date && (!bl.experienceId || bl.experienceId === exp.id)
      );

      // Atomically find free station for requested full duration
      let selectedStation: EquipmentStation | null = null;
      for (const st of stations) {
        const hasBookingConflict = dayBookings.some((b) => {
          if (b.stationId !== st.id) return false;
          const bStart = this.timeToMinutes(b.startTime);
          const bEnd = this.timeToMinutes(b.endTime);
          return Math.max(startMin, bStart) < Math.min(endMin, bEnd);
        });
        if (hasBookingConflict) continue;

        const hasHoldConflict = dayHolds.some((h) => {
          if (h.stationId !== st.id) return false;
          const hStart = this.timeToMinutes(h.startTime);
          const hEnd = this.timeToMinutes(h.endTime);
          return Math.max(startMin, hStart) < Math.min(endMin, hEnd);
        });
        if (hasHoldConflict) continue;

        const hasBlockConflict = dayBlockedSlots.some((bl) => {
          if (bl.stationId && bl.stationId !== st.id) return false;
          const blStart = this.timeToMinutes(bl.startTime);
          const blEnd = this.timeToMinutes(bl.endTime);
          return Math.max(startMin, blStart) < Math.min(endMin, blEnd);
        });
        if (hasBlockConflict) continue;

        selectedStation = st;
        break;
      }

      if (!selectedStation) {
        throw new Error('All stations are booked or held for this time. Please select another slot.');
      }

      const now = new Date();
      const expiresAt = new Date(now.getTime() + 5 * 60 * 1000); // Strict 5-minute server hold
      const holdToken = `hold_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

      const holdRecord: TemporaryHold = {
        id: `th_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        holdToken,
        clientIdentifier,
        experienceId: exp.id,
        stationId: selectedStation.id,
        stationName: selectedStation.name,
        date,
        startTime,
        endTime: this.minutesToTime(endMin),
        durationMinutes,
        playersCount,
        status: 'active',
        createdAt: now.toISOString(),
        expiresAt: expiresAt.toISOString()
      };

      this.data.temporaryHolds.push(holdRecord);
      await this.persist();

      // Real-time broadcast to all connected devices immediately!
      realtimeHub.broadcast({
        type: 'HOLD_CREATED',
        experienceId: exp.id,
        stationId: selectedStation.id,
        date,
        startTime,
        endTime: holdRecord.endTime,
        holdToken,
        timestamp: now.toISOString(),
        meta: {
          stationName: selectedStation.name,
          expiresAt: holdRecord.expiresAt
        }
      });

      return holdRecord;
    });
  }

  public getHold(holdToken: string): { hold: TemporaryHold | null; remainingSeconds: number; isExpired: boolean } {
    this.purgeExpiredHolds();
    const hold = this.data.temporaryHolds.find((h) => h.holdToken === holdToken);
    if (!hold) {
      return { hold: null, remainingSeconds: 0, isExpired: true };
    }

    const now = new Date().getTime();
    const expTime = new Date(hold.expiresAt).getTime();
    const remainingSeconds = Math.max(0, Math.floor((expTime - now) / 1000));
    const isExpired = remainingSeconds <= 0 || hold.status !== 'active';

    if (isExpired && hold.status === 'active') {
      hold.status = 'expired';
      this.persist();
      realtimeHub.broadcast({
        type: 'HOLD_EXPIRED',
        experienceId: hold.experienceId,
        stationId: hold.stationId,
        date: hold.date,
        holdToken,
        timestamp: new Date().toISOString()
      });
      realtimeHub.broadcast({
        type: 'SLOT_AVAILABLE',
        experienceId: hold.experienceId,
        date: hold.date,
        startTime: hold.startTime,
        timestamp: new Date().toISOString()
      });
    }

    return { hold, remainingSeconds, isExpired };
  }

  public async releaseHold(holdToken: string): Promise<boolean> {
    return this.mutex.run(async () => {
      const hold = this.data.temporaryHolds.find((h) => h.holdToken === holdToken);
      if (hold && hold.status === 'active') {
        hold.status = 'released';
        await this.persist();

        // Broadcast release to all devices
        realtimeHub.broadcast({
          type: 'HOLD_RELEASED',
          experienceId: hold.experienceId,
          stationId: hold.stationId,
          date: hold.date,
          startTime: hold.startTime,
          holdToken,
          timestamp: new Date().toISOString()
        });
        realtimeHub.broadcast({
          type: 'SLOT_AVAILABLE',
          experienceId: hold.experienceId,
          date: hold.date,
          startTime: hold.startTime,
          timestamp: new Date().toISOString()
        });

        return true;
      }
      return false;
    });
  }

  public async createBooking(payload: CreateBookingPayload): Promise<Booking> {
    // Atomic execution with Mutex Lock to guarantee 100% conflict protection
    return this.mutex.run(async () => {
      this.purgeExpiredHolds();

      const {
        holdToken,
        clientRequestId,
        experienceId,
        gameId,
        date,
        startTime,
        durationMinutes,
        playersCount,
        customerName,
        customerPhone,
        customerEmail,
        customerNotes,
        snacks = [],
        bookingMethod
      } = payload;

      // 1. Idempotency Check (Duplicate Booking Protection)
      if (clientRequestId) {
        const existingBookingByRequest = this.data.bookings.find(
          (b) => b.clientRequestId === clientRequestId
        );
        if (existingBookingByRequest) {
          return existingBookingByRequest;
        }
      }

      const existingBookingByHold = this.data.bookings.find(
        (b) => b.holdToken === holdToken
      );
      if (existingBookingByHold) {
        return existingBookingByHold;
      }

      // 1b. Enforce automatic 3-strike no-show booking block (matched by normalized 10-digit phone)
      const blockedCustomer = this.isCustomerBookingBlocked(customerPhone);
      if (blockedCustomer) {
        throw new Error(
          'New bookings are paused for this number after 3 consecutive missed bookings. Please contact the counter desk to unblock your account.'
        );
      }

      // 1c. Reject direct booking attempts on closed dates or beyond booking window before hold lookup
      const bookingToday = this.getIndiaTime().todayDate;
      if (date && date > this.getMaxBookableDate(bookingToday)) {
        const maxDays = this.getMaxAdvanceBookingDays();
        throw new Error(`Online bookings are open for the next ${maxDays} day${maxDays === 1 ? '' : 's'} only. Please select an earlier date.`);
      }
      const requestedClosure = date ? this.getStoreClosureForDate(date) : null;
      if (requestedClosure && !this.isPartialClosure(requestedClosure)) {
        const err = new Error(this.formatClosureMessage(requestedClosure, bookingToday)) as any;
        err.code = 'STORE_CLOSED';
        throw err;
      }

      // 2. Validate holdToken & Customer's Temporary Hold
      const hold = this.data.temporaryHolds.find((h) => h.holdToken === holdToken);
      if (!hold) {
        throw new Error('Hold session not found. Please select an available slot.');
      }

      const nowTime = new Date().getTime();
      if (hold.status !== 'active' || new Date(hold.expiresAt).getTime() <= nowTime) {
        hold.status = 'expired';
        await this.persist();
        realtimeHub.broadcast({
          type: 'HOLD_EXPIRED',
          experienceId: hold.experienceId,
          date: hold.date,
          holdToken,
          timestamp: new Date().toISOString()
        });
        throw new Error('Your booking hold has expired. Please select another available time.');
      }

      // 2b. Authoritatively bind booking parameters to the server-issued hold & validate positive integer bounds
      const boundDuration = Number(durationMinutes);
      const boundPlayers = Number(playersCount);
      if (!Number.isInteger(boundDuration) || boundDuration < 15 || boundDuration > 480) {
        throw new Error('Booking duration must be a whole number between 15 and 480 minutes.');
      }
      if (!Number.isInteger(boundPlayers) || boundPlayers < 1 || boundPlayers > 20) {
        throw new Error('Players count must be a whole number between 1 and 20.');
      }
      if (hold.experienceId && hold.experienceId !== experienceId) {
        const holdExp = this.data.gamingExperiences.find((e) => e.id === hold.experienceId || e.slug === hold.experienceId);
        if (!holdExp || (holdExp.id !== experienceId && holdExp.slug !== experienceId)) {
          throw new Error('Booking experience does not match your reserved hold slot.');
        }
      }
      if (hold.date && hold.date !== date) {
        throw new Error('Booking date does not match your reserved hold slot.');
      }
      if (hold.startTime && hold.startTime !== startTime) {
        throw new Error('Booking start time does not match your reserved hold slot.');
      }
      if (typeof hold.durationMinutes === 'number' && hold.durationMinutes !== boundDuration) {
        throw new Error('Booking duration does not match your reserved hold slot.');
      }
      if (typeof hold.playersCount === 'number' && hold.playersCount !== boundPlayers) {
        throw new Error('Players count does not match your reserved hold slot.');
      }

      // 3. Selected experience check
      const exp = this.data.gamingExperiences.find((e) => e.id === experienceId || e.slug === experienceId);
      if (!exp || !exp.isActive) {
        throw new Error('Gaming experience not found or inactive.');
      }

      // 4. Selected game check
      let gameItem: GameItem | undefined;
      if (gameId && gameId !== ANY_GAME_SENTINEL) {
        gameItem = this.data.games.find((g) => g.id === gameId || g.slug === gameId);
      }

      // 5. Operating hours check
      const startMin = this.timeToMinutes(startTime);
      const endMin = startMin + boundDuration;
      const openingMinutes = 11 * 60;
      const closingMinutes = 23 * 60;
      if (startMin < openingMinutes || endMin > closingMinutes) {
        throw new Error('Booking extends outside operating hours (11:00 AM to 11:00 PM).');
      }

      // 6. Current server time & store closure check (Asia/Kolkata)
      const { todayDate, currentMinutes } = this.getIndiaTime();
      if (date < todayDate) {
        throw new Error('Cannot book for a past date.');
      }
      const closureForDate = this.getStoreClosureForDate(date);
      if (closureForDate && this.doesIntervalOverlapClosure(closureForDate, startMin, endMin)) {
        throw new Error(this.formatClosureMessage(closureForDate, todayDate));
      }
      if (date === todayDate && startMin < currentMinutes - 5) {
        throw new Error('Selected time slot has already passed today.');
      }

      // 7. Verify station is not double-booked by any active capacity-occupying booking
      const conflictingBooking = this.data.bookings.find((b) => {
        if (b.stationId !== hold.stationId || b.date !== date) return false;
        if (!this.isBookingOccupyingSlot(b)) return false;
        const bStart = this.timeToMinutes(b.startTime);
        const bEnd = this.timeToMinutes(b.endTime);
        return Math.max(startMin, bStart) < Math.min(endMin, bEnd);
      });

      if (conflictingBooking) {
        throw new Error('All stations are booked for this time. Please select another slot.');
      }

      // 8. Station Live Floor readiness, blocked window & zone capacity ceiling check
      const station = this.data.equipmentStations.find((st) => st.id === hold.stationId);
      if (!station || !this.isStationReadyForBooking(station)) {
        throw new Error('The selected station is currently offline or undergoing maintenance. Please select another slot.');
      }

      const conflictingBlock = (this.data.blockedTimeSlots || []).some((bl) => {
        if (bl.date !== date) return false;
        if (bl.experienceId && bl.experienceId !== exp.id) return false;
        if (bl.stationId && bl.stationId !== hold.stationId) return false;
        const blStart = this.timeToMinutes(bl.startTime);
        const blEnd = this.timeToMinutes(bl.endTime);
        return Math.max(startMin, blStart) < Math.min(endMin, blEnd);
      });
      if (conflictingBlock) {
        throw new Error('This time slot is currently blocked. Please select another slot.');
      }

      const readyZonePool = this.getReadyStationsForExperience(exp.id, boundPlayers);
      const overlappingZoneBookings = this.data.bookings.filter((b) => {
        if (b.date !== date || b.experienceId !== exp.id || !this.isBookingOccupyingSlot(b)) return false;
        const bStart = this.timeToMinutes(b.startTime);
        const bEnd = this.timeToMinutes(b.endTime);
        return Math.max(startMin, bStart) < Math.min(endMin, bEnd);
      }).length;
      if (overlappingZoneBookings >= readyZonePool.length) {
        throw new Error('All ready stations for this experience are already booked for this time. Please select another slot.');
      }

      // 9. Calculate authoritative pricing strictly from database
      const pricingTier = this.data.pricingTiers.find((p) => p.experienceId === exp.id);
      const ratePerUnit = pricingTier?.ratePerUnit || exp.pricingReference.amount;
      const unitDurationMinutes = pricingTier?.durationMinutes || (exp.slug.includes('vr') ? 30 : 60);
      const unitsBilled = boundDuration / unitDurationMinutes;
      const baseGamingSubtotal = Math.round(ratePerUnit * unitsBilled * boundPlayers);
      const rawGameAdjPerHour = Number(gameItem?.hourlyPriceAdjustment);
      const gameHourlyAdj = Number.isFinite(rawGameAdjPerHour)
        ? Math.max(-5000, Math.min(5000, Math.round(rawGameAdjPerHour)))
        : 0;
      const rawGameAdjTotal = Math.round(gameHourlyAdj * (boundDuration / 60) * boundPlayers);
      const gamingTotal = Math.max(0, baseGamingSubtotal + rawGameAdjTotal);
      const gamePriceAdjustmentTotal = gamingTotal - baseGamingSubtotal;

      // 10. Calculate snacks total strictly from database items with positive integer bounds
      const bookedSnacks: BookingSnackItem[] = [];
      let snacksTotal = 0;

      for (const item of Array.isArray(snacks) ? snacks : []) {
        const qty = Number(item?.quantity);
        if (!Number.isFinite(qty) || qty === 0) continue;
        if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
          throw new Error('Snack quantity must be a whole number between 1 and 50.');
        }
        const dbSnack = this.data.snacksAndBeverages.find((s) => s.id === item.id);
        if (dbSnack) {
          if (qty > (dbSnack.currentStock ?? 999)) {
            throw new Error(`Only ${dbSnack.currentStock ?? 0} ${dbSnack.unit || 'unit'}(s) of ${dbSnack.name} are currently available in stock.`);
          }
          const itemTotal = dbSnack.price * qty;
          bookedSnacks.push({
            id: dbSnack.id,
            name: dbSnack.name,
            price: dbSnack.price,
            quantity: qty,
            total: itemTotal
          });
          snacksTotal += itemTotal;
        }
      }

      const basePrice = Math.round(ratePerUnit * unitsBilled);
      const additionalPlayerCharges = Math.max(0, baseGamingSubtotal - basePrice);
      const preDiscountTotal = gamingTotal + snacksTotal;
      let discountAmount = 0;
      let appliedOfferCode: string | undefined;

      if (payload.offerCode && payload.offerCode.trim()) {
        const check = this.validateOfferCodeInternal(payload.offerCode.trim(), preDiscountTotal, exp.id);
        if (!check.valid || !check.offer) {
          throw new Error(check.message || 'Invalid or expired offer code.');
        }
        discountAmount = check.discountAmount;
        appliedOfferCode = check.offer.code;
        check.offer.usedCount = (check.offer.usedCount || 0) + 1;
        check.offer.updatedAt = new Date().toISOString();
      }

      const grandTotal = Math.max(0, preDiscountTotal - discountAmount);

      // 11. Generate unique sequential Booking ID
      const bookingCode = this.generateBookingCode(date);

      // Decrement snack stock and record movements
      for (const item of bookedSnacks) {
        const dbSnack = this.data.snacksAndBeverages.find((s) => s.id === item.id);
        if (dbSnack && dbSnack.currentStock !== undefined) {
          const prevStock = dbSnack.currentStock;
          dbSnack.currentStock = Math.max(0, dbSnack.currentStock - item.quantity);
          dbSnack.updatedAt = new Date().toISOString();

          this.data.stockMovements = this.data.stockMovements || [];
          this.data.stockMovements.push({
            id: `move_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            productId: dbSnack.id,
            productName: dbSnack.name,
            movementType: 'Customer Sale',
            quantity: -item.quantity,
            previousStock: prevStock,
            newStock: dbSnack.currentStock,
            reason: 'Booking Snack Purchase',
            recordedBy: 'Customer',
            bookingCode,
            timestamp: new Date().toISOString()
          });
        }
      }

      const bookingId = `bk_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

      const booking: Booking = {
        id: bookingId,
        bookingCode,
        snacksStockDeducted: true,
        clientRequestId,
        customerId: `cust_${Date.now()}`,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: customerEmail?.trim() || undefined,
        customerNotes: customerNotes?.trim() || undefined,
        experienceId: exp.id,
        experienceName: exp.name,
        experienceSlug: exp.slug,
        gameId: gameItem?.id,
        gameName: gameItem?.name,
        stationId: hold.stationId,
        stationName: hold.stationName,
        date,
        startTime,
        endTime: this.minutesToTime(endMin),
        displayTimeRange: `${this.formatMinutesDisplay(startMin)} – ${this.formatMinutesDisplay(endMin)}`,
        durationMinutes,
        durationLabel: durationMinutes >= 60 ? `${durationMinutes / 60} Hour${durationMinutes / 60 > 1 ? 's' : ''}` : `${durationMinutes} Mins`,
        playersCount,
        snacks: bookedSnacks,
        pricing: {
          ratePerUnit,
          baseRatePerUnit: ratePerUnit,
          unitLabel: pricingTier?.unitLabel || exp.pricingReference.unit,
          unitsBilled,
          basePrice,
          additionalPlayerCharges,
          ...(gamePriceAdjustmentTotal !== 0 ? { gamePriceAdjustmentTotal } : {}),
          gamingTotal,
          snacksTotal,
          discountAmount,
          offerCode: appliedOfferCode,
          grandTotal
        },
        bookingMethod,
        bookingSource: bookingMethod === 'whatsapp' ? 'whatsapp' : 'website',
        holdToken,
        status: 'Pending', // Strictly "Pending" as required
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      // Issue cryptographically random, unforgeable expiring QR pass
      this.issueOpaqueBookingQrPass(booking);

      // Transition hold to converted
      hold.status = 'converted';

      // Add booking to database
      this.data.bookings.push(booking);
      await this.persist();

      // Trigger admin booking notification (Requirement 3)
      await this.createNotification({
        type: 'new_booking',
        title: 'New booking request',
        message: `Booking ID: ${booking.bookingCode}\nExperience: ${booking.experienceName}\nDate: ${this.formatIndiaDateDisplay(booking.date)}\nTime: ${booking.displayTimeRange}\nStatus: Pending`,
        priority: 'important',
        channel: 'all',
        relatedRecordId: booking.id,
        relatedRecordType: 'booking',
        recipientPhone: booking.customerPhone,
        meta: {
          bookingCode: booking.bookingCode,
          experienceName: booking.experienceName,
          date: booking.date,
          time: booking.displayTimeRange,
          customerName: booking.customerName,
          customerPhone: booking.customerPhone,
          total: booking.pricing.grandTotal
        }
      });

      // Real-time broadcast to all devices across the web
      realtimeHub.broadcast({
        type: 'BOOKING_CREATED',
        experienceId: exp.id,
        stationId: hold.stationId,
        date,
        startTime,
        endTime: booking.endTime,
        bookingCode: booking.bookingCode,
        timestamp: new Date().toISOString(),
        meta: {
          experienceName: exp.name,
          stationName: hold.stationName,
          status: booking.status
        }
      });

      return this.sanitizeBookingForClient(booking);
    });
  }

  // Admin Methods for Real-Time Synchronization & Conflict Management
  public async blockTimeSlot(payload: {
    experienceId?: string;
    stationId?: string;
    date: string;
    startTime: string;
    endTime: string;
    reason: 'maintenance' | 'store_closed' | 'admin_block' | 'event';
    note?: string;
  }): Promise<BlockedTimeSlot> {
    return this.mutex.run(async () => {
      const blockRecord: BlockedTimeSlot = {
        id: `blk_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        ...payload,
        createdAt: new Date().toISOString()
      };

      if (!this.data.blockedTimeSlots) {
        this.data.blockedTimeSlots = [];
      }
      this.data.blockedTimeSlots.push(blockRecord);
      await this.persist();

      realtimeHub.broadcast({
        type: 'MAINTENANCE_BLOCK',
        experienceId: payload.experienceId,
        stationId: payload.stationId,
        date: payload.date,
        startTime: payload.startTime,
        endTime: payload.endTime,
        timestamp: new Date().toISOString(),
        meta: { reason: payload.reason, note: payload.note }
      });

      return blockRecord;
    });
  }

  public async unblockTimeSlot(blockId: string): Promise<boolean> {
    return this.mutex.run(async () => {
      if (!this.data.blockedTimeSlots) return false;
      const index = this.data.blockedTimeSlots.findIndex((b) => b.id === blockId);
      if (index === -1) return false;

      const [removed] = this.data.blockedTimeSlots.splice(index, 1);
      await this.persist();

      realtimeHub.broadcast({
        type: 'SLOT_AVAILABLE',
        experienceId: removed.experienceId,
        stationId: removed.stationId,
        date: removed.date,
        startTime: removed.startTime,
        timestamp: new Date().toISOString(),
        meta: { reason: 'Time unblocked by staff' }
      });

      return true;
    });
  }

  public getBlockedTimeSlots(date?: string): BlockedTimeSlot[] {
    const list = this.data.blockedTimeSlots || [];
    return date ? list.filter((b) => b.date === date) : list;
  }

  public async updateStationStatus(
    stationId: string,
    status: 'available' | 'in_session' | 'reserved' | 'maintenance'
  ): Promise<EquipmentStation | null> {
    return this.mutex.run(async () => {
      const station = this.data.equipmentStations.find((st) => st.id === stationId);
      if (!station) return null;

      station.status = status;
      station.updatedAt = new Date().toISOString();
      await this.persist();

      realtimeHub.broadcast({
        type: 'STATION_STATUS_CHANGED',
        stationId: station.id,
        experienceId: station.experienceId,
        timestamp: new Date().toISOString(),
        meta: { stationName: station.name, newStatus: status }
      });

      realtimeHub.broadcast({
        type: 'AVAILABILITY_INVALIDATED',
        timestamp: new Date().toISOString()
      });

      return station;
    });
  }

  public async cancelBooking(bookingId: string, reason?: string): Promise<Booking | null> {
    return this.mutex.run(async () => {
      const booking = this.data.bookings.find((b) => b.id === bookingId || b.bookingCode === bookingId);
      if (!booking) return null;

      booking.status = 'Cancelled';
      booking.updatedAt = new Date().toISOString();
      await this.persist();

      realtimeHub.broadcast({
        type: 'BOOKING_CANCELLED',
        experienceId: booking.experienceId,
        stationId: booking.stationId,
        date: booking.date,
        startTime: booking.startTime,
        endTime: booking.endTime,
        bookingCode: booking.bookingCode,
        timestamp: new Date().toISOString(),
        meta: { reason: reason || 'Booking cancelled' }
      });

      realtimeHub.broadcast({
        type: 'SLOT_AVAILABLE',
        experienceId: booking.experienceId,
        stationId: booking.stationId,
        date: booking.date,
        startTime: booking.startTime,
        timestamp: new Date().toISOString(),
        meta: { reason: 'Booking cancelled' }
      });

      return booking;
    });
  }

  public async rescheduleBooking(
    bookingId: string,
    newDate: string,
    newStartTime: string,
    holdToken?: string
  ): Promise<Booking | null> {
    return this.mutex.run(async () => {
      const booking = this.data.bookings.find((b) => b.id === bookingId || b.bookingCode === bookingId);
      if (!booking) return null;

      const oldDate = booking.date;
      const oldStartTime = booking.startTime;
      const oldEndTime = booking.endTime;
      const oldStationId = booking.stationId;

      const startMin = this.timeToMinutes(newStartTime);
      const endMin = startMin + booking.durationMinutes;

      // If holdToken provided, verify hold
      if (holdToken) {
        const hold = this.data.temporaryHolds.find((h) => h.holdToken === holdToken);
        if (hold) {
          booking.stationId = hold.stationId;
          booking.stationName = hold.stationName;
          hold.status = 'converted';
        }
      }

      booking.date = newDate;
      booking.startTime = newStartTime;
      booking.endTime = this.minutesToTime(endMin);
      booking.displayTimeRange = `${this.formatMinutesDisplay(startMin)} – ${this.formatMinutesDisplay(endMin)}`;
      booking.status = 'Rescheduled';
      booking.updatedAt = new Date().toISOString();
      // Rotate opaque QR pass and update expiry to the rescheduled end time
      this.issueOpaqueBookingQrPass(booking);

      await this.persist();

      // Broadcast old slot available
      realtimeHub.broadcast({
        type: 'SLOT_AVAILABLE',
        experienceId: booking.experienceId,
        stationId: oldStationId,
        date: oldDate,
        startTime: oldStartTime,
        endTime: oldEndTime,
        timestamp: new Date().toISOString(),
        meta: { reason: 'Booking rescheduled' }
      });

      // Broadcast reschedule
      realtimeHub.broadcast({
        type: 'BOOKING_RESCHEDULED',
        experienceId: booking.experienceId,
        stationId: booking.stationId,
        date: newDate,
        startTime: newStartTime,
        endTime: booking.endTime,
        bookingCode: booking.bookingCode,
        timestamp: new Date().toISOString()
      });

      return booking;
    });
  }

  private generateBookingCode(dateStr: string): string {
    const cleanDate = dateStr.replace(/-/g, '');
    const prefix = `TNS-${cleanDate}-`;
    const count = this.data.bookings.filter((b) => b.bookingCode && b.bookingCode.startsWith(prefix)).length;
    const nextSeq = String(count + 1).padStart(4, '0');
    return `${prefix}${nextSeq}`;
  }

  private timeToMinutes(timeStr: string): number {
    const [h, m] = timeStr.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  }

  private minutesToTime(minutes: number): string {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  private formatMinutesDisplay(minutes: number): string {
    const h24 = Math.floor(minutes / 60);
    const m = minutes % 60;
    const period = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    const mStr = m === 0 ? ':00' : `:${String(m).padStart(2, '0')}`;
    return `${h12}${mStr} ${period}`;
  }

  public async recordInquiry(inquiry: { customerName: string; phone: string; experienceId?: string; message?: string }): Promise<SlotInquiry> {
    const item: SlotInquiry = {
      id: `inq_${Date.now()}`,
      ...inquiry,
      createdAt: new Date().toISOString()
    };
    this.data.slotInquiries.push(item);
    await this.persist();
    return item;
  }

  // ==========================================
  // STEP 4: ADMIN DASHBOARD & MANAGEMENT API
  // ==========================================

  public async recordAudit(entry: {
    userId: string;
    userName: string;
    action: string;
    recordType?: 'booking' | 'payment' | 'expense' | 'recurring_expense' | 'daily_closing' | 'equipment' | 'game' | 'snack' | 'pricing' | 'user' | 'settings' | 'block' | 'session' | 'waitlist' | 'maintenance' | string;
    recordId?: string;
    oldValue?: any;
    newValue?: any;
    reason?: string;
    deviceInfo?: string;
    ipAddress?: string;
  }): Promise<AuditLog> {
    const log: AuditLog = {
      id: `audit_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      userId: entry.userId,
      userName: entry.userName,
      action: entry.action,
      recordType: entry.recordType,
      recordId: entry.recordId,
      oldValue: entry.oldValue,
      newValue: entry.newValue,
      reason: entry.reason,
      deviceInfo: entry.deviceInfo,
      timestamp: new Date().toISOString(),
      ipAddress: entry.ipAddress
    };
    this.data.auditLogs = this.data.auditLogs || [];
    this.data.auditLogs.unshift(log);
    if (this.data.auditLogs.length > 2000) {
      this.data.auditLogs = this.data.auditLogs.slice(0, 2000);
    }
    await this.persist();
    return log;
  }

  public getAdminBootstrapStatus(): { needsSetup: boolean; hasEnvOverride: boolean; username: string } {
    const hasEnvOverride = Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE && process.env.ADMIN_BOOTSTRAP_PASSCODE.trim().length > 0);
    const superAdmin = (this.data.users || []).find(
      (u) => u.username === 'admin' || u.id === 'usr_admin_01' || u.roleId === 'role_super_admin'
    );
    const hasCustomHash = Boolean(
      superAdmin &&
        superAdmin.passwordHash &&
        superAdmin.salt &&
        superAdmin.salt !== 'nitro_salt_hubli_2026' &&
        this.data.adminBootstrapClaimed
    );
    return {
      needsSetup: !hasEnvOverride && !hasCustomHash,
      hasEnvOverride,
      username: superAdmin?.username || 'admin'
    };
  }

  public async claimInitialAdminPassword(
    newPasswordPlain: string,
    meta: { ipAddress?: string; userAgent?: string } = {}
  ): Promise<{ token: string; user: Omit<User, 'passwordHash' | 'salt' | 'mfaSecret' | 'mfaPendingSecret' | 'mfaRecoveryCodeHashes'> }> {
    return await this.mutex.run(async () => {
      const status = this.getAdminBootstrapStatus();
      if (!status.needsSetup) {
        throw new Error('Administrator account has already been configured. Please sign in normally.');
      }
      const minLen = this.data.securitySettings?.passwordMinLength || 8;
      const superAdmin = (this.data.users || []).find(
        (u) => u.username === 'admin' || u.id === 'usr_admin_01' || u.roleId === 'role_super_admin'
      );
      if (!superAdmin) throw new Error('Super Admin record not found.');

      const check = validateAdminPasswordPolicy(newPasswordPlain, minLen, [
        superAdmin.username,
        superAdmin.email?.split('@')[0],
        superAdmin.phone
      ]);
      if (!check.valid) {
        throw new Error(check.reason || 'Password does not meet complexity requirements.');
      }

      superAdmin.salt = '';
      superAdmin.passwordHash = await hashPasswordArgon2id(newPasswordPlain);
      superAdmin.updatedAt = new Date().toISOString();
      superAdmin.lastLoginAt = superAdmin.updatedAt;
      superAdmin.lastActivityAt = superAdmin.updatedAt;
      superAdmin.lastLoginIp = meta.ipAddress || 'unknown';
      superAdmin.lastLoginDevice = this.parseDeviceLabel(meta.userAgent);
      superAdmin.permissions = this.resolveUserPermissions(superAdmin);
      this.data.adminBootstrapClaimed = true;
      await this.persist();

      this.recordSecurityEvent({
        severity: 'info',
        category: 'auth',
        action: 'ADMIN_BOOTSTRAP_CLAIMED',
        actorId: superAdmin.id,
        actorName: superAdmin.name,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        summary: 'Super Admin password configured via first-run setup.'
      });

      const token = this.issueAdminSession(superAdmin, meta);
      return { token, user: this.sanitizeAdminUser(superAdmin) };
    });
  }

  private issueAdminSession(
    user: User,
    meta: { ipAddress?: string; userAgent?: string } = {}
  ): string {
    const token = crypto.randomBytes(32).toString('hex');
    const sessionId = `sess_${crypto.randomBytes(6).toString('hex')}`;
    const nowMs = Date.now();
    const sessionTimeoutHours = 8;
    const expiresAt = nowMs + sessionTimeoutHours * 60 * 60 * 1000;
    const deviceLabel = this.parseDeviceLabel(meta.userAgent);

    this.activeSessions.set(token, {
      sessionId,
      user,
      ipAddress: meta.ipAddress || 'unknown',
      userAgent: String(meta.userAgent || '').slice(0, 200),
      deviceLabel,
      createdAt: nowMs,
      lastActivityAt: nowMs,
      expiresAt
    });

    return token;
  }

  public revokeAllSessionsForUser(userId: string, exceptToken?: string): number {
    let count = 0;
    for (const [token, sess] of this.activeSessions.entries()) {
      if (sess.user.id === userId && token !== exceptToken) {
        this.activeSessions.delete(token);
        count++;
      }
    }
    return count;
  }

  public async adminLogin(
    identifier: string,
    passwordPlain: string,
    meta: { ipAddress?: string; userAgent?: string; requestId?: string } = {}
  ): Promise<
    | { mfaRequired: true; mfaToken: string; user: { name: string; username: string; role?: string } }
    | { mfaRequired: false; token: string; isFirstLogin: boolean; user: Omit<User, 'passwordHash' | 'salt' | 'mfaSecret' | 'mfaPendingSecret' | 'mfaRecoveryCodeHashes'> }
  > {
    const cleanId = String(identifier || '').trim().toLowerCase();
    const cleanPhone = String(identifier || '').replace(/\D/g, '');
    const ip = meta.ipAddress || 'unknown';
    const lockoutKey = `${cleanId}|${ip}`;

    const attemptInfo = this.failedLoginAttempts.get(lockoutKey) || this.failedLoginAttempts.get(cleanId);
    if (attemptInfo && attemptInfo.lockedUntil > Date.now()) {
      const remainingMins = Math.ceil((attemptInfo.lockedUntil - Date.now()) / (60 * 1000));
      this.recordSecurityEvent({
        severity: 'warning',
        category: 'auth',
        action: 'LOCKED_LOGIN_BLOCKED',
        actorName: cleanId,
        ipAddress: ip,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
        summary: `Blocked login attempt on locked identifier (${cleanId}).`
      });
      throw new Error(`Account temporarily locked due to repeated failed login attempts. Please try again in ${remainingMins} minute(s).`);
    }

    const user = this.data.users.find((u) => {
      if (!u.isActive || u.status === 'inactive' || u.status === 'suspended') return false;
      const matchUsername = u.username && u.username.toLowerCase() === cleanId;
      const matchEmail = u.email && u.email.toLowerCase() === cleanId;
      const matchPhone = cleanPhone.length >= 10 && u.phone && u.phone.includes(cleanPhone);
      return matchUsername || matchEmail || matchPhone;
    });

    const envOverride = process.env.ADMIN_BOOTSTRAP_PASSCODE;
    let passwordMatches = false;
    let needsArgon2Upgrade = false;

    if (user) {
      // Configured environment passcode always overrides for Super Admin
      if (user.roleId === 'role_super_admin' && envOverride && envOverride.trim().length > 0) {
        const envBuf = Buffer.from(envOverride, 'utf8');
        const providedBuf = Buffer.from(passwordPlain, 'utf8');
        if (envBuf.length === providedBuf.length && crypto.timingSafeEqual(envBuf, providedBuf)) {
          passwordMatches = true;
        }
      }

      if (!passwordMatches && user.passwordHash) {
        // Disallow legacy static salt login once setup is enforced unless explicitly claimed
        const isLegacyStatic = user.salt === 'nitro_salt_hubli_2026' && !this.data.adminBootstrapClaimed;
        if (!isLegacyStatic) {
          const check = await verifyPasswordWithUpgrade(passwordPlain, user.passwordHash, user.salt);
          passwordMatches = check.matches;
          needsArgon2Upgrade = check.needsRehash;
        } else {
          await performDummyPasswordVerify(passwordPlain);
        }
      }
    } else {
      // Constant-cost dummy Argon2id check prevents timing-based username enumeration
      await performDummyPasswordVerify(passwordPlain);
    }

    if (!user || !passwordMatches) {
      const maxAttempts = this.data.securitySettings?.maxFailedLoginAttempts || 5;
      const lockoutMins = this.data.securitySettings?.lockoutDurationMinutes || 15;
      const newCount = (attemptInfo?.count || 0) + 1;
      const lockedUntil = newCount >= maxAttempts ? Date.now() + lockoutMins * 60 * 1000 : 0;

      this.failedLoginAttempts.set(lockoutKey, { count: newCount, lockedUntil });
      this.failedLoginAttempts.set(cleanId, { count: newCount, lockedUntil });

      this.recordAudit({
        userId: user?.id || 'anonymous',
        userName: user?.name || cleanId,
        action: 'FAILED_LOGIN_ATTEMPT',
        recordType: 'user',
        recordId: user?.id || cleanId,
        ipAddress: ip,
        newValue: { attemptCount: newCount, locked: lockedUntil > 0 }
      });

      this.recordSecurityEvent({
        severity: lockedUntil > 0 ? 'high' : 'warning',
        category: 'auth',
        action: lockedUntil > 0 ? 'ACCOUNT_LOCKOUT' : 'FAILED_LOGIN_ATTEMPT',
        actorId: user?.id,
        actorName: user?.name || cleanId,
        ipAddress: ip,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
        summary:
          lockedUntil > 0
            ? `Account temporarily locked after ${newCount} failed login attempts (${cleanId}).`
            : `Failed administrator login attempt #${newCount} for ${cleanId}.`
      });

      if (lockedUntil > 0) {
        this.createNotification({
          type: 'security_alert',
          title: 'Security Alert: Admin Account Locked',
          message: `${newCount} failed sign-in attempts for "${cleanId}" from ${ip}. Account locked for ${lockoutMins} minutes.`,
          priority: 'critical',
          channel: 'in_app'
        }).catch(() => {});
      }

      const delayMs = getProgressiveDelayMs(newCount);
      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }

      throw new Error('Invalid username or password.');
    }

    // Transparently migrate legacy scrypt password hash to Argon2id on successful verification
    if (needsArgon2Upgrade && passwordPlain) {
      user.passwordHash = await hashPasswordArgon2id(passwordPlain);
      if (!user.mfaRecoveryCodeHashes || user.mfaRecoveryCodeHashes.length === 0) {
        user.salt = '';
      }
      user.updatedAt = new Date().toISOString();
      await this.persist();
    }

    // Clear failed attempts on successful primary auth
    this.failedLoginAttempts.delete(lockoutKey);
    this.failedLoginAttempts.delete(cleanId);

    // If MFA is enabled, issue a short-lived single-use challenge instead of a full session
    if (user.mfaEnabled && user.mfaSecret) {
      const mfaToken = `mfa_${crypto.randomBytes(24).toString('hex')}`;
      this.pendingMfaChallenges.set(mfaToken, {
        userId: user.id,
        ipAddress: ip,
        userAgent: String(meta.userAgent || '').slice(0, 200),
        expiresAt: Date.now() + 5 * 60 * 1000
      });
      this.recordSecurityEvent({
        severity: 'info',
        category: 'mfa',
        action: 'MFA_CHALLENGE_ISSUED',
        actorId: user.id,
        actorName: user.name,
        ipAddress: ip,
        userAgent: meta.userAgent,
        summary: `MFA verification code required for ${user.name}.`
      });
      return {
        mfaRequired: true,
        mfaToken,
        user: { name: user.name, username: user.username, role: user.role }
      };
    }

    return this.completeAdminLogin(user, meta);
  }

  private completeAdminLogin(
    user: User,
    meta: { ipAddress?: string; userAgent?: string } = {}
  ): {
    mfaRequired: false;
    token: string;
    isFirstLogin: boolean;
    user: Omit<User, 'passwordHash' | 'salt' | 'mfaSecret' | 'mfaPendingSecret' | 'mfaRecoveryCodeHashes'>;
  } {
    const now = new Date().toISOString();
    const ip = meta.ipAddress || 'unknown';
    const deviceLabel = this.parseDeviceLabel(meta.userAgent);

    // Suspicious new device/IP check
    if (
      (user.lastLoginIp && user.lastLoginIp !== 'unknown' && ip !== 'unknown' && user.lastLoginIp !== ip) ||
      (user.lastLoginDevice && user.lastLoginDevice !== deviceLabel)
    ) {
      this.recordSecurityEvent({
        severity: 'warning',
        category: 'auth',
        action: 'SUSPICIOUS_NEW_DEVICE_LOGIN',
        actorId: user.id,
        actorName: user.name,
        ipAddress: ip,
        userAgent: meta.userAgent,
        summary: `Sign-in from new device or IP detected for ${user.name} (${deviceLabel}, ${ip}).`
      });
      this.createNotification({
        type: 'security_alert',
        title: 'New Device Sign-In Detected',
        message: `${user.name} signed in from ${deviceLabel} (IP: ${ip}). Review active sessions in Security Monitor if unrecognized.`,
        priority: 'important',
        channel: 'in_app'
      }).catch(() => {});
    }

    // Persist first-login celebration flag strictly once on the backend (never resets on logout/refresh)
    const isFirstLogin = !user.firstLoginCelebrationShown && !user.lastLoginAt;
    if (!user.firstLoginCelebrationShown) {
      user.firstLoginCelebrationShown = true;
    }

    user.lastLoginAt = now;
    user.lastActivityAt = now;
    user.lastLoginIp = ip;
    user.lastLoginDevice = deviceLabel;
    user.permissions = this.resolveUserPermissions(user);
    this.persist();

    const token = this.issueAdminSession(user, meta);

    this.recordAudit({
      userId: user.id,
      userName: user.name,
      action: 'ADMIN_LOGIN',
      recordType: 'user',
      recordId: user.id,
      ipAddress: ip
    });

    this.recordSecurityEvent({
      severity: 'info',
      category: 'auth',
      action: 'ADMIN_LOGIN_SUCCESS',
      actorId: user.id,
      actorName: user.name,
      ipAddress: ip,
      userAgent: meta.userAgent,
      summary: `${user.name} (${user.role || user.roleId}) signed in via ${deviceLabel}.`
    });

    return { mfaRequired: false, token, isFirstLogin, user: this.sanitizeAdminUser(user) };
  }

  public async adminVerifyMfaLogin(
    mfaToken: string,
    code: string,
    meta: { ipAddress?: string; userAgent?: string } = {}
  ): Promise<{
    mfaRequired: false;
    token: string;
    isFirstLogin: boolean;
    user: Omit<User, 'passwordHash' | 'salt' | 'mfaSecret' | 'mfaPendingSecret' | 'mfaRecoveryCodeHashes'>;
    usedRecoveryCode?: boolean;
  }> {
    const challenge = this.pendingMfaChallenges.get(mfaToken);
    if (!challenge || challenge.expiresAt < Date.now()) {
      this.pendingMfaChallenges.delete(mfaToken);
      throw new Error('MFA verification session expired. Please sign in again.');
    }

    const user = this.data.users.find((u) => u.id === challenge.userId);
    if (!user || !user.isActive || !user.mfaEnabled || !user.mfaSecret) {
      this.pendingMfaChallenges.delete(mfaToken);
      throw new Error('Account unavailable for MFA verification.');
    }

    const plainMfaSecret = decryptSecret(user.mfaSecret);
    let verified = plainMfaSecret ? verifyTotpCode(plainMfaSecret, code, 1) : false;
    let usedRecoveryCode = false;

    if (!verified && Array.isArray(user.mfaRecoveryCodeHashes) && user.mfaRecoveryCodeHashes.length > 0 && user.salt) {
      const candidateHash = hashSecretCode(code, user.salt);
      const matchIdx = user.mfaRecoveryCodeHashes.findIndex((h) => timingSafeHashEquals(h, candidateHash));
      if (matchIdx !== -1) {
        verified = true;
        usedRecoveryCode = true;
        user.mfaRecoveryCodeHashes.splice(matchIdx, 1);
        await this.persist();
      }
    }

    if (!verified) {
      this.recordSecurityEvent({
        severity: 'high',
        category: 'mfa',
        action: 'MFA_VERIFICATION_FAILED',
        actorId: user.id,
        actorName: user.name,
        ipAddress: meta.ipAddress || challenge.ipAddress,
        userAgent: meta.userAgent || challenge.userAgent,
        summary: `Invalid MFA code submitted for ${user.name}.`
      });
      throw new Error('Invalid 6-digit authenticator code or recovery code.');
    }

    this.pendingMfaChallenges.delete(mfaToken);
    this.recordSecurityEvent({
      severity: 'info',
      category: 'mfa',
      action: usedRecoveryCode ? 'MFA_RECOVERY_CODE_USED' : 'MFA_VERIFIED',
      actorId: user.id,
      actorName: user.name,
      ipAddress: meta.ipAddress || challenge.ipAddress,
      userAgent: meta.userAgent || challenge.userAgent,
      summary: usedRecoveryCode
        ? `${user.name} signed in using a one-time MFA recovery code (${user.mfaRecoveryCodeHashes?.length || 0} remaining).`
        : `${user.name} verified TOTP MFA successfully.`
    });

    const loginRes = this.completeAdminLogin(user, {
      ipAddress: meta.ipAddress || challenge.ipAddress,
      userAgent: meta.userAgent || challenge.userAgent
    });
    return { ...loginRes, usedRecoveryCode };
  }

  public adminLogout(token: string): boolean {
    const session = this.activeSessions.get(token);
    if (session) {
      this.recordAudit({
        userId: session.user.id,
        userName: session.user.name,
        action: 'ADMIN_LOGOUT',
        recordType: 'user',
        recordId: session.user.id,
        ipAddress: session.ipAddress
      });
      this.recordSecurityEvent({
        severity: 'info',
        category: 'session',
        action: 'ADMIN_LOGOUT',
        actorId: session.user.id,
        actorName: session.user.name,
        ipAddress: session.ipAddress,
        summary: `${session.user.name} signed out cleanly.`
      });
      this.activeSessions.delete(token);
      return true;
    }
    return false;
  }

  public verifyAdminToken(token: string): User | null {
    if (!token) return null;
    const session = this.activeSessions.get(token);
    if (!session) return null;

    const nowMs = Date.now();
    const inactivityMins = Math.max(5, this.data.securitySettings?.inactivityTimeoutMinutes || 5);
    const isAbsoluteExpired = nowMs > session.expiresAt;
    const isIdleExpired = nowMs - session.lastActivityAt > inactivityMins * 60 * 1000;
    if (isAbsoluteExpired || isIdleExpired) {
      this.activeSessions.delete(token);
      this.recordSecurityEvent({
        severity: 'info',
        category: 'session',
        action: isIdleExpired ? 'SESSION_IDLE_EXPIRED' : 'SESSION_EXPIRED',
        actorId: session.user.id,
        actorName: session.user.name,
        ipAddress: session.ipAddress,
        summary: isIdleExpired
          ? `Admin session auto-expired after ${inactivityMins} minutes of inactivity (${session.user.name}).`
          : `Admin session reached maximum lifetime and expired (${session.user.name}).`
      });
      return null;
    }

    const freshUser = this.data.users.find((u) => u.id === session.user.id);
    if (!freshUser || !freshUser.isActive || freshUser.status === 'inactive' || freshUser.status === 'suspended') {
      this.activeSessions.delete(token);
      return null;
    }
    session.lastActivityAt = nowMs;
    freshUser.lastActivityAt = new Date(nowMs).toISOString();
    freshUser.permissions = this.resolveUserPermissions(freshUser);
    return freshUser;
  }

  public adminGetDashboardStats(): any {
    const today = this.getIndiaDateStr();
    const allBookings = this.data.bookings || [];
    const todayBookings = allBookings.filter((b) => b.date === today);

    const totalBookings = todayBookings.length;
    const pendingBookings = allBookings.filter((b) => b.status === 'Pending').length;
    const confirmedBookings = todayBookings.filter((b) => b.status === 'Confirmed' || b.status === 'Customer Arrived').length;
    const allLivePlaying = allBookings.filter((b) => b.status === 'Playing' || b.sessionStatus === 'active');
    const activeSessions = allLivePlaying.length;
    const completedSessions = todayBookings.filter((b) => b.status === 'Completed').length;
    const cancelledBookings = todayBookings.filter((b) => b.status === 'Cancelled' || b.status === 'Rejected').length;
    const noShows = todayBookings.filter((b) => b.status === 'No-show').length;

    const validBookings = todayBookings.filter((b) => b.status !== 'Cancelled' && b.status !== 'Rejected');
    const todayGamingRevenue = validBookings.reduce((sum, b) => sum + (b.pricing?.gamingTotal || 0), 0);
    const todaySnacksRevenue = validBookings.reduce((sum, b) => sum + (b.pricing?.snacksTotal || 0), 0);
    const todayOfflineEntries = (this.data.offlineDailyRevenues || [])
      .filter((e) => e.date === today)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const todayOfflineRevenue = todayOfflineEntries.reduce((sum, e) => sum + (e.amount || 0), 0);

    const todayPayments = (this.data.paymentRecords || []).filter(
      (p) => p.paymentStatus !== 'refunded' && p.recordedAt && this.toIndiaDateStr(p.recordedAt) === today
    );
    const todayOtherIncome = todayPayments
      .filter((p) => p.entryType === 'other_income')
      .reduce((sum, p) => sum + (p.amount || 0), 0);
    const todayOnlineRevenue = todayGamingRevenue + todaySnacksRevenue;
    const todayTotalRevenue = todayOnlineRevenue + todayOfflineRevenue + todayOtherIncome;

    const todayCollectedRevenue =
      todayPayments.reduce((sum, p) => sum + (p.amount || 0), 0) + todayOfflineRevenue;

    // Live Snacks Revenue & Order Breakdown for the Admin Snacks & Drinks panel
    const allValidBookings = allBookings.filter(
      (b) => b.status !== 'Cancelled' && b.status !== 'Rejected'
    );
    let todaySnacksUnitsSold = 0;
    let totalSnacksRevenue = 0;
    let totalSnacksUnitsSold = 0;
    const snackAggMap: Record<string, { id: string; name: string; quantity: number; revenue: number }> = {};

    validBookings.forEach((b) => {
      (b.snacks || []).forEach((item) => {
        todaySnacksUnitsSold += item.quantity || 0;
      });
    });

    allValidBookings.forEach((b) => {
      totalSnacksRevenue += b.pricing?.snacksTotal || 0;
      (b.snacks || []).forEach((item) => {
        const qty = item.quantity || 0;
        const rev = item.total ?? item.price * qty;
        totalSnacksUnitsSold += qty;
        if (!snackAggMap[item.id]) {
          snackAggMap[item.id] = { id: item.id, name: item.name, quantity: 0, revenue: 0 };
        }
        snackAggMap[item.id].quantity += qty;
        snackAggMap[item.id].revenue += rev;
      });
    });

    const topSnacks = Object.values(snackAggMap)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    const stations = this.data.equipmentStations;
    let availableCount = 0;
    let playingCount = 0;
    let reservedCount = 0;
    let maintenanceCount = 0;
    let offlineCount = 0;

    stations.forEach((st) => {
      if (st.status === 'maintenance') {
        maintenanceCount++;
      } else if (st.status === 'offline' || !st.isActive) {
        offlineCount++;
      } else {
        const isOccupied = allLivePlaying.some((b) => b.stationId === st.id);
        if (isOccupied) {
          playingCount++;
        } else {
          const isReserved = todayBookings.some((b) => b.stationId === st.id && (b.status === 'Confirmed' || b.status === 'Customer Arrived'));
          if (isReserved) {
            reservedCount++;
          } else {
            availableCount++;
          }
        }
      }
    });

    const todayExpenses = (this.data.expenseRecords || [])
      .filter((e) => e.status !== 'voided' && e.date === today)
      .reduce((sum, e) => sum + (e.amount || 0), 0);
    const todayNetOperatingResult = todayTotalRevenue - todayExpenses;
    const operationalStations = Math.max(stations.length - maintenanceCount - offlineCount, 1);
    const occupancyPercent = Math.min(100, Math.round(((playingCount + reservedCount) / operationalStations) * 100));
    const pendingCancellationRequests = allBookings.filter(
      (b) => b.status === 'Cancellation Requested'
    ).length;

    return {
      today,
      totalBookings,
      pendingBookings,
      confirmedBookings,
      activeSessions,
      completedSessions,
      cancelledBookings,
      noShows,
      pendingCancellationRequests,
      todayGamingRevenue,
      todaySnacksRevenue,
      todayOnlineRevenue,
      todayOfflineRevenue,
      todayOfflineEntries,
      todayTotalRevenue,
      todayCollectedRevenue,
      todayExpenses,
      todayNetOperatingResult,
      occupancyPercent,
      snacksSummary: {
        todaySnacksRevenue,
        todaySnacksUnitsSold,
        totalSnacksRevenue,
        totalSnacksUnitsSold,
        topSnacks
      },
      stations: {
        available: availableCount,
        currentlyPlaying: playingCount,
        reserved: reservedCount,
        maintenance: maintenanceCount,
        offline: offlineCount,
        total: stations.length
      }
    };
  }

  // ==========================================
  // DAILY OFFLINE / WALK-IN TOTAL REVENUE LEDGER
  // ==========================================

  public adminGetOfflineRevenues(startDate?: string, endDate?: string): OfflineDailyRevenueEntry[] {
    const entries = [...(this.data.offlineDailyRevenues || [])];
    return entries
      .filter((e) => {
        if (startDate && e.date < startDate) return false;
        if (endDate && e.date > endDate) return false;
        return true;
      })
      .sort((a, b) => {
        if (b.date !== a.date) return b.date.localeCompare(a.date);
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }

  public async adminAddOfflineRevenue(
    payload: {
      date?: string;
      amount: number;
      paymentMethod?: 'cash' | 'upi' | 'mixed';
      note?: string;
    },
    staffUser: User
  ): Promise<{ entry: OfflineDailyRevenueEntry; dashboardStats: any }> {
    return await this.mutex.run(async () => {
      const amount = Math.round(Number(payload.amount || 0));
      if (!Number.isFinite(amount) || amount <= 0 || amount > 10000000) {
        throw new Error('Please enter a valid positive offline revenue amount.');
      }

      const date =
        payload.date && /^\d{4}-\d{2}-\d{2}$/.test(payload.date.trim())
          ? payload.date.trim()
          : this.getIndiaDateStr();

      const allowedMethods = new Set(['cash', 'upi', 'mixed']);
      const paymentMethod =
        payload.paymentMethod && allowedMethods.has(payload.paymentMethod)
          ? payload.paymentMethod
          : 'mixed';

      const now = new Date().toISOString();
      const entry: OfflineDailyRevenueEntry = {
        id: `offrev_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        date,
        amount,
        paymentMethod,
        note: payload.note ? String(payload.note).trim().slice(0, 200) : undefined,
        recordedBy: staffUser.fullName || staffUser.name || staffUser.username,
        createdAt: now,
        updatedAt: now
      };

      this.data.offlineDailyRevenues = this.data.offlineDailyRevenues || [];
      this.data.offlineDailyRevenues.push(entry);
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.fullName || staffUser.name || staffUser.username,
        action: 'ADD_OFFLINE_REVENUE',
        recordType: 'payment',
        recordId: entry.id,
        newValue: { date: entry.date, amount: entry.amount, paymentMethod: entry.paymentMethod, note: entry.note }
      });

      realtimeHub.broadcast({
        type: 'OFFLINE_REVENUE_UPDATED',
        date: entry.date,
        timestamp: now,
        meta: { entryId: entry.id, amount: entry.amount, paymentMethod: entry.paymentMethod }
      });

      return {
        entry,
        dashboardStats: this.adminGetDashboardStats()
      };
    });
  }

  public async adminDeleteOfflineRevenue(
    id: string,
    staffUser: User
  ): Promise<{ deletedId: string; dashboardStats: any }> {
    return await this.mutex.run(async () => {
      this.data.offlineDailyRevenues = this.data.offlineDailyRevenues || [];
      const idx = this.data.offlineDailyRevenues.findIndex((e) => e.id === id);
      if (idx === -1) {
        throw new Error('Offline revenue entry not found.');
      }
      const [removed] = this.data.offlineDailyRevenues.splice(idx, 1);
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.fullName || staffUser.name || staffUser.username,
        action: 'DELETE_OFFLINE_REVENUE',
        recordType: 'payment',
        recordId: removed.id,
        oldValue: { date: removed.date, amount: removed.amount, paymentMethod: removed.paymentMethod }
      });

      realtimeHub.broadcast({
        type: 'OFFLINE_REVENUE_UPDATED',
        date: removed.date,
        timestamp: new Date().toISOString(),
        meta: { deletedId: removed.id }
      });

      return {
        deletedId: removed.id,
        dashboardStats: this.adminGetDashboardStats()
      };
    });
  }

  public adminGetBookings(filters: {
    dateFilter?: 'today' | 'tomorrow' | 'custom' | 'all';
    customDate?: string;
    fromDate?: string;
    toDate?: string;
    status?: string;
    paymentStatus?: string;
    experienceId?: string;
    gameId?: string;
    bookingSource?: string;
    search?: string;
  }): Booking[] {
    const today = this.getIndiaDateStr();
    let result = [...this.data.bookings];

    if (filters.dateFilter === 'today') {
      result = result.filter((b) => b.date === today);
    } else if (filters.dateFilter === 'tomorrow') {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tomStr = tomorrow.toISOString().split('T')[0];
      result = result.filter((b) => b.date === tomStr);
    } else if (filters.dateFilter === 'custom' && filters.customDate) {
      result = result.filter((b) => b.date === filters.customDate);
    } else if (filters.fromDate && filters.toDate) {
      result = result.filter((b) => b.date >= filters.fromDate! && b.date <= filters.toDate!);
    }

    if (filters.status && filters.status !== 'all') {
      result = result.filter((b) => b.status.toLowerCase() === filters.status!.toLowerCase());
    }

    if (filters.paymentStatus && filters.paymentStatus !== 'all') {
      result = result.filter((b) => (b.paymentStatus || 'unpaid').toLowerCase() === filters.paymentStatus!.toLowerCase());
    }

    if (filters.experienceId && filters.experienceId !== 'all') {
      result = result.filter((b) => b.experienceId === filters.experienceId);
    }

    if (filters.gameId && filters.gameId !== 'all') {
      if (filters.gameId === ANY_GAME_SENTINEL) {
        result = result.filter((b) => !b.gameId);
      } else {
        result = result.filter((b) => b.gameId === filters.gameId);
      }
    }

    if (filters.bookingSource && filters.bookingSource !== 'all') {
      result = result.filter((b) => (b.bookingSource || b.bookingMethod || 'website').toLowerCase() === filters.bookingSource!.toLowerCase());
    }

    if (filters.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      result = result.filter(
        (b) =>
          b.bookingCode.toLowerCase().includes(q) ||
          b.customerName.toLowerCase().includes(q) ||
          b.customerPhone.includes(q)
      );
    }

    return result
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((b) => this.sanitizeBookingForClient(b));
  }

  public adminGetBookingById(id: string): Booking | null {
    const found = this.data.bookings.find((b) => b.id === id || b.bookingCode === id);
    return found ? this.sanitizeBookingForClient(found) : null;
  }

  public async adminAcceptBooking(id: string, staffUser: User): Promise<Booking> {
    return await this.mutex.run(async () => {
      const booking = this.data.bookings.find((b) => b.id === id || b.bookingCode === id);
      if (!booking) throw new Error('Booking not found');

      const oldStatus = booking.status;
      booking.status = 'Confirmed';
      booking.updatedAt = new Date().toISOString();
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'ACCEPT_BOOKING',
        recordType: 'booking',
        recordId: booking.id,
        oldValue: { status: oldStatus },
        newValue: { status: 'Confirmed' }
      });

      realtimeHub.broadcast({
        type: 'BOOKING_STATUS_CHANGED',
        bookingCode: booking.bookingCode,
        stationId: booking.stationId,
        date: booking.date,
        startTime: booking.startTime,
        endTime: booking.endTime,
        timestamp: new Date().toISOString(),
        meta: { status: 'Confirmed', acceptedBy: staffUser.name }
      });

      // Customer Confirmation Notification (Requirement 5)
      const snackDetails = (booking.snacks || []).map((s) => `${s.quantity}x ${s.name}`).join(', ');
      const confirmMsg = `The Nitro Station – Gaming Adda\nBooking ID: ${booking.bookingCode}\nExperience: ${booking.experienceName}\nGame: ${getDisplayGameWithNote(booking.gameName)}\nDate: ${this.formatIndiaDateDisplay(booking.date)}\nTime: ${booking.displayTimeRange}\nDuration: ${booking.durationLabel}\nPlayers: ${booking.playersCount}${snackDetails ? `\nSnacks: ${snackDetails}` : ''}\nTotal: ₹${booking.pricing.grandTotal}\nPayment: Pay at Store (Cash/UPI)\nLocation: Shop No. 6, Channamma Arcade, Prashant Layout, Vidyanagar, Hubli – 580031\nStatus: Confirmed\nGet Directions: https://maps.app.goo.gl/oNoAPxpcmVDkoER57`;

      await this.createNotification({
        recipientPhone: booking.customerPhone,
        type: 'booking_accepted',
        title: 'Booking Confirmed!',
        message: confirmMsg,
        priority: 'normal',
        channel: 'all',
        relatedRecordId: booking.id,
        relatedRecordType: 'booking',
        meta: { bookingCode: booking.bookingCode, customerName: booking.customerName }
      });

      return booking;
    });
  }

  public async adminRejectBooking(id: string, reason: string, staffUser: User): Promise<Booking> {
    return await this.mutex.run(async () => {
      const booking = this.data.bookings.find((b) => b.id === id || b.bookingCode === id);
      if (!booking) throw new Error('Booking not found');

      const oldStatus = booking.status;
      booking.status = 'Rejected';
      booking.rejectionReason = reason || 'Admin rejected booking';
      booking.updatedAt = new Date().toISOString();
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'REJECT_BOOKING',
        recordType: 'booking',
        recordId: booking.id,
        oldValue: { status: oldStatus },
        newValue: { status: 'Rejected', reason: booking.rejectionReason }
      });

      realtimeHub.broadcast({
        type: 'SLOT_AVAILABLE',
        experienceId: booking.experienceId,
        stationId: booking.stationId,
        date: booking.date,
        startTime: booking.startTime,
        endTime: booking.endTime,
        timestamp: new Date().toISOString(),
        meta: { reason: 'Booking rejected' }
      });

      // Customer Rejection Notification (Requirement 6)
      const rejectMsg = `The Nitro Station – Gaming Adda\nBooking ID: ${booking.bookingCode}\nStatus: Rejected\n${reason ? `Reason: ${reason}\n` : ''}For inquiries or custom reservations, contact us at +91 8088147099 / info@thenitrostation.com.`;

      await this.createNotification({
        recipientPhone: booking.customerPhone,
        type: 'booking_rejected',
        title: 'Booking Request Update',
        message: rejectMsg,
        priority: 'normal',
        channel: 'all',
        relatedRecordId: booking.id,
        relatedRecordType: 'booking',
        meta: { bookingCode: booking.bookingCode, reason: booking.rejectionReason }
      });

      return booking;
    });
  }

  public async adminCheckInBooking(id: string, staffUser: User): Promise<Booking> {
    return await this.mutex.run(async () => {
      const booking = this.data.bookings.find((b) => b.id === id || b.bookingCode === id);
      if (!booking) throw new Error('Booking not found');

      const oldStatus = booking.status;
      const now = new Date().toISOString();
      booking.status = 'Customer Arrived';
      booking.checkInTime = now;
      booking.checkedInBy = staffUser.name;
      booking.updatedAt = now;
      this.resetNoShowStreak(booking.customerPhone);

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'CHECK_IN',
        recordType: 'booking',
        recordId: booking.id,
        oldValue: { status: oldStatus },
        newValue: { status: 'Customer Arrived', checkInTime: now }
      });

      realtimeHub.broadcast({
        type: 'BOOKING_STATUS_CHANGED',
        bookingCode: booking.bookingCode,
        stationId: booking.stationId,
        date: booking.date,
        startTime: booking.startTime,
        endTime: booking.endTime,
        timestamp: now,
        meta: { status: 'Customer Arrived', checkedInBy: staffUser.name }
      });

      // Operational Notification for staff
      await this.createNotification({
        type: 'check_in',
        title: 'Customer Arrived',
        message: `Customer ${booking.customerName} checked in for ${booking.bookingCode} (${booking.stationName || booking.experienceName}).`,
        priority: 'normal',
        channel: 'in_app',
        relatedRecordId: booking.id,
        relatedRecordType: 'booking'
      });

      return booking;
    });
  }

  public adminLookupBookingForCheckIn(params: {
    pass?: string;
    code?: string;
    qrToken?: string;
    query?: string;
  }): AdminQrLookupResult {
    let parsedPass = (params.pass || '').trim();
    let parsedCode = (params.code || '').trim();
    let parsedToken = (params.qrToken || '').trim();
    const rawQuery = (params.query || '').trim();

    // Parse full QR check-in URL, raw opaque pass token, or JSON payload
    const candidate = parsedPass || rawQuery || parsedCode;
    if (candidate) {
      if (candidate.startsWith('{') && candidate.endsWith('}')) {
        try {
          const obj = JSON.parse(candidate);
          if (obj.pass) parsedPass = String(obj.pass).trim();
          if (obj.code || obj.bookingCode) parsedCode = String(obj.code || obj.bookingCode).trim();
          if (obj.token || obj.qrToken) parsedToken = String(obj.token || obj.qrToken).trim();
        } catch {
          // treat as plain query
        }
      } else if (candidate.includes('pass=') || candidate.includes('code=') || candidate.includes('#admin/checkin')) {
        try {
          const queryPart = candidate.includes('?') ? candidate.split('?')[1] : '';
          const sp = new URLSearchParams(queryPart);
          const p = sp.get('pass');
          const c = sp.get('code');
          const t = sp.get('token');
          if (p) parsedPass = p.trim();
          if (c) parsedCode = c.trim();
          if (t) parsedToken = t.trim();
        } catch {
          // treat as plain query
        }
      } else if (!parsedPass && /^[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{20,}$/.test(candidate)) {
        parsedPass = candidate;
      }
    }

    const effectiveQrToken = parsedPass || parsedToken;
    let booking: Booking | undefined;

    // 1. Primary path: Opaque server-issued QR Pass (<passId>.<hmac>)
    if (parsedPass) {
      const dotIdx = parsedPass.indexOf('.');
      const passId = dotIdx > 0 ? parsedPass.slice(0, dotIdx) : '';
      if (!passId) {
        throw new Error('Invalid or unrecognized QR pass. Only official server-issued booking QR codes are accepted.');
      }
      booking = this.data.bookings.find((b) => {
        this.ensureBookingQrToken(b);
        return b.qrPassId === passId;
      });
      if (!booking || !this.verifyBookingQrToken(booking, parsedPass)) {
        throw new Error('Invalid or forged QR pass. No verified server booking matches this QR code.');
      }
    } else {
      // 2. Manual lookup path (Booking ID or 10-digit Mobile Number)
      const searchTarget = parsedCode || rawQuery;
      if (!searchTarget) {
        throw new Error('Please scan a booking QR code or enter a Booking ID / Mobile Number.');
      }

      booking = this.data.bookings.find(
        (b) =>
          b.bookingCode.toUpperCase() === searchTarget.toUpperCase() ||
          b.id === searchTarget
      );

      if (!booking) {
        const digits = searchTarget.replace(/\D/g, '');
        if (digits.length >= 6) {
          const today = this.getIndiaDateStr();
          const phoneMatches = this.data.bookings.filter((b) => {
            const bDigits = (b.customerPhone || '').replace(/\D/g, '');
            return bDigits.endsWith(digits) || digits.endsWith(bDigits);
          });
          if (phoneMatches.length > 0) {
            const activeStatuses = new Set(['Pending', 'Confirmed', 'Customer Arrived', 'Playing']);
            phoneMatches.sort((a, b) => {
              const aTodayActive = a.date === today && activeStatuses.has(a.status) ? 2 : activeStatuses.has(a.status) ? 1 : 0;
              const bTodayActive = b.date === today && activeStatuses.has(b.status) ? 2 : activeStatuses.has(b.status) ? 1 : 0;
              if (bTodayActive !== aTodayActive) return bTodayActive - aTodayActive;
              return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
            });
            booking = phoneMatches[0];
          }
        }
      }

      if (!booking) {
        throw new Error(`No booking found matching "${searchTarget}".`);
      }

      this.ensureBookingQrToken(booking);
      if (parsedToken && !this.verifyBookingQrToken(booking, parsedToken)) {
        throw new Error('QR verification failed: invalid or tampered booking QR pass.');
      }
    }

    const qrExpiresAt = booking.qrExpiresAt || this.computeBookingQrExpiresAt(booking.date, booking.endTime);
    const qrExpired = this.isBookingQrExpired(booking);
    const isCancelledOrRejected = booking.status === 'Cancelled' || booking.status === 'Rejected';
    const hasVerifiedQr = Boolean(effectiveQrToken) && this.verifyBookingQrToken(booking, effectiveQrToken);

    let qrRejectionReason: string | undefined;
    if (qrExpired) {
      qrRejectionReason = `This booking QR pass expired at ${booking.displayTimeRange.split('–')[1]?.trim() || booking.endTime} on ${this.formatIndiaDateDisplay(booking.date)}. Expired QR passes are strictly rejected with no override.`;
    } else if (isCancelledOrRejected) {
      qrRejectionReason = `Booking ${booking.bookingCode} is ${booking.status} and cannot be checked in.`;
    }

    const existingPayments = (this.data.paymentRecords || []).filter(
      (p) => p.bookingId === booking!.id && p.paymentStatus !== 'refunded'
    );
    const amountPaid = Math.max(
      booking.amountPaid || 0,
      existingPayments.reduce((sum, p) => sum + (p.amount || 0), 0)
    );

    const gamingTotal = booking.pricing?.gamingTotal || 0;
    const snacksTotal = booking.pricing?.snacksTotal || 0;
    const grandTotal = booking.pricing?.grandTotal ?? (gamingTotal + snacksTotal);
    const remainingBalance = Math.max(0, grandTotal - amountPaid);

    const cleanPhone = (booking.customerPhone || '').replace(/\D/g, '');
    const customerRecord = (this.data.customers || []).find(
      (c) => (c.phone || '').replace(/\D/g, '') === cleanPhone
    );

    const availableSnacks = (this.data.snacksAndBeverages || []).filter(
      (s) => s.isAvailable && (s.currentStock === undefined || s.currentStock > 0)
    );

    return {
      booking: this.sanitizeBookingForClient(booking),
      qrVerified: hasVerifiedQr && !qrExpired && !isCancelledOrRejected,
      qrExpired,
      qrExpiresAt,
      qrRejectionReason,
      alreadyCheckedIn:
        booking.status === 'Customer Arrived' ||
        booking.status === 'Playing' ||
        booking.status === 'Completed',
      alreadyPaid: remainingBalance <= 0 && grandTotal > 0,
      gamingTotal,
      snacksTotal,
      grandTotal,
      amountPaid,
      remainingBalance,
      customerCredits: customerRecord?.nitroCredits || 0,
      availableSnacks
    };
  }

  public async adminCompleteQrCheckIn(
    payload: AdminQrCheckInPayload,
    staffUser: User
  ): Promise<AdminQrCheckInResult> {
    return await this.mutex.run(async () => {
      const target = (payload.bookingIdOrCode || '').trim();
      const booking = this.data.bookings.find(
        (b) => b.id === target || b.bookingCode.toUpperCase() === target.toUpperCase()
      );
      if (!booking) {
        throw new Error('Booking not found.');
      }

      if (booking.status === 'Cancelled' || booking.status === 'Rejected') {
        throw new Error(`Cannot check in a ${booking.status} booking.`);
      }

      this.ensureBookingQrToken(booking);

      // Strict expiry enforcement — ZERO override for expired QR passes
      if (this.isBookingQrExpired(booking)) {
        const endLabel = booking.displayTimeRange.split('–')[1]?.trim() || booking.endTime;
        throw new Error(
          `QR pass expired at ${endLabel} on ${this.formatIndiaDateDisplay(booking.date)}. Strictly rejected with no override.`
        );
      }

      let qrVerified = false;
      if (payload.checkInMethod === 'qr' || payload.qrToken) {
        if (!payload.qrToken || !this.verifyBookingQrToken(booking, payload.qrToken)) {
          throw new Error('QR verification failed: invalid or forged QR pass.');
        }
        qrVerified = true;
      }

      const now = new Date().toISOString();
      const oldStatus = booking.status;
      let snacksAddedCount = 0;

      // 1. Apply any extra counter snacks added at check-in desk (idempotent stock deduction)
      const extraSnacks = Array.isArray(payload.extraSnacks) ? payload.extraSnacks : [];
      if (!booking.snacks) booking.snacks = [];

      // If legacy booking somehow hadn't deducted stock yet for its original snacks, do so once
      if (!booking.snacksStockDeducted && booking.snacks.length > 0) {
        for (const existingItem of booking.snacks) {
          const dbSnack = this.data.snacksAndBeverages.find((s) => s.id === existingItem.id);
          if (dbSnack && dbSnack.currentStock !== undefined) {
            const prevStock = dbSnack.currentStock;
            dbSnack.currentStock = Math.max(0, dbSnack.currentStock - existingItem.quantity);
            dbSnack.updatedAt = now;
            this.data.stockMovements = this.data.stockMovements || [];
            this.data.stockMovements.push({
              id: `move_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
              productId: dbSnack.id,
              productName: dbSnack.name,
              movementType: 'Customer Sale',
              quantity: -existingItem.quantity,
              previousStock: prevStock,
              newStock: dbSnack.currentStock,
              reason: 'Check-In Booking Snack Sale',
              recordedBy: staffUser.name,
              bookingCode: booking.bookingCode,
              timestamp: now
            });
          }
        }
        booking.snacksStockDeducted = true;
      }

      for (const extra of extraSnacks) {
        const qty = Math.floor(Number(extra.quantity || 0));
        if (qty <= 0) continue;
        const dbSnack = this.data.snacksAndBeverages.find((s) => s.id === extra.id);
        if (!dbSnack) continue;

        const existingLine = booking.snacks.find((s) => s.id === dbSnack.id);
        if (existingLine) {
          existingLine.quantity += qty;
          existingLine.total = existingLine.quantity * existingLine.price;
        } else {
          booking.snacks.push({
            id: dbSnack.id,
            name: dbSnack.name,
            price: dbSnack.price,
            quantity: qty,
            total: dbSnack.price * qty
          });
        }

        snacksAddedCount += qty;

        if (dbSnack.currentStock !== undefined) {
          const prevStock = dbSnack.currentStock;
          dbSnack.currentStock = Math.max(0, dbSnack.currentStock - qty);
          dbSnack.updatedAt = now;
          this.data.stockMovements = this.data.stockMovements || [];
          this.data.stockMovements.push({
            id: `move_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            productId: dbSnack.id,
            productName: dbSnack.name,
            movementType: 'Customer Sale',
            quantity: -qty,
            previousStock: prevStock,
            newStock: dbSnack.currentStock,
            reason: 'Counter Check-In Snack Add-On',
            recordedBy: staffUser.name,
            bookingCode: booking.bookingCode,
            timestamp: now
          });
        }
      }

      // Recalculate pricing totals accurately so gaming and snacks sections always match
      const recalculatedSnacksTotal = booking.snacks.reduce(
        (sum, s) => sum + s.price * s.quantity,
        0
      );
      booking.pricing.snacksTotal = recalculatedSnacksTotal;
      booking.pricing.grandTotal = (booking.pricing.gamingTotal || 0) + recalculatedSnacksTotal;
      booking.snacksStockDeducted = true;

      // 2. Update check-in / session status
      if (booking.status !== 'Completed') {
        if (payload.startSessionNow) {
          booking.status = 'Playing';
          booking.sessionStatus = 'active';
          if (!booking.sessionStartTime) booking.sessionStartTime = now;
          const st = this.data.equipmentStations.find((s) => s.id === booking.stationId);
          if (st && st.status !== 'maintenance' && st.status !== 'offline') {
            st.status = 'in_session';
          }
        } else if (booking.status !== 'Playing') {
          booking.status = 'Customer Arrived';
        }
      }

      if (!booking.checkInTime) booking.checkInTime = now;
      booking.checkedInBy = staffUser.name;
      booking.checkInMethod = payload.checkInMethod || (qrVerified ? 'qr' : 'manual');
      if (payload.notes && payload.notes.trim()) {
        booking.staffNotes = booking.staffNotes
          ? `${booking.staffNotes}\n[Check-In] ${payload.notes.trim()}`
          : `[Check-In] ${payload.notes.trim()}`;
      }

      // 3. Record split payment (Gaming + Snacks) if collecting payment at check-in
      this.data.paymentRecords = this.data.paymentRecords || [];
      const priorPayments = this.data.paymentRecords.filter(
        (p) => p.bookingId === booking.id && p.paymentStatus !== 'refunded'
      );
      const previouslyPaid = priorPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
      const remainingBefore = Math.max(0, booking.pricing.grandTotal - previouslyPaid);

      let paymentRecord: PaymentRecord | undefined;

      if (payload.collectPayment) {
        const payAmt =
          payload.paymentAmount !== undefined && payload.paymentAmount !== null
            ? Math.max(0, Number(payload.paymentAmount))
            : remainingBefore;

        if (payAmt > 0) {
          const method: 'cash' | 'upi' = payload.paymentMethod === 'cash' ? 'cash' : 'upi';
          const newTotalPaid = previouslyPaid + payAmt;
          const paymentStatus: 'paid' | 'partially_paid' =
            newTotalPaid >= booking.pricing.grandTotal ? 'paid' : 'partially_paid';

          // Compute accurate gaming vs snacks allocation for this payment
          const prevGamingPaid = priorPayments.reduce(
            (sum, p) => sum + (p.gamingAmount ?? Math.min(p.amount, booking.pricing.gamingTotal)),
            0
          );
          const remainingGaming = Math.max(0, booking.pricing.gamingTotal - prevGamingPaid);
          const gamingPortion = Math.min(payAmt, remainingGaming);
          const snacksPortion = Math.max(0, payAmt - gamingPortion);

          paymentRecord = {
            id: `pay_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            bookingId: booking.id,
            bookingCode: booking.bookingCode,
            amount: payAmt,
            gamingAmount: gamingPortion,
            snacksAmount: snacksPortion,
            paymentMethod: method,
            paymentStatus,
            referenceNumber: payload.referenceNumber?.trim() || undefined,
            recordedBy: staffUser.name,
            recordedAt: now,
            notes:
              payload.notes?.trim() ||
              `${qrVerified ? 'QR' : 'Manual'} Check-In Settlement (Gaming ₹${gamingPortion} + Snacks ₹${snacksPortion})`
          };

          this.data.paymentRecords.push(paymentRecord);
          booking.amountPaid = newTotalPaid;
          booking.paymentStatus = paymentStatus;
          booking.paymentMethod = method;
          if (payload.referenceNumber?.trim()) {
            booking.paymentRefNumber = payload.referenceNumber.trim();
          }
        }
      } else {
        // Recalculate paymentStatus if extra counter snacks increased grandTotal
        if (previouslyPaid >= booking.pricing.grandTotal && booking.pricing.grandTotal > 0) {
          booking.paymentStatus = 'paid';
        } else if (previouslyPaid > 0) {
          booking.paymentStatus = 'partially_paid';
        } else {
          booking.paymentStatus = 'unpaid';
        }
        booking.amountPaid = previouslyPaid;
      }

      booking.updatedAt = now;

      // 4. Auto-award Nitro Credit rewards ONLY after verified QR check-in approval (idempotent per booking)
      let creditsEarned = 0;
      let newCreditBalance: number | undefined;
      let rewardsAutoAwarded = false;

      if (qrVerified) {
        const creditKey = `credits_earned_${booking.id}`;
        this.data.creditTransactions = this.data.creditTransactions || [];
        const existingTx = this.data.creditTransactions.find(
          (tx) => tx.relatedBookingId === booking.id || tx.id === creditKey
        );

        const normPhone = this.normalizeCustomerPhone(booking.customerPhone);
        this.data.customers = this.data.customers || [];
        let cust = this.findCustomerByPhone(normPhone);

        if (!existingTx && normPhone) {
          const grandTotal = booking.pricing?.grandTotal || 300;
          const todayForBonus = now.slice(0, 10);
          const activeMembership = (this.data.customerMemberships || []).find(
            (m) =>
              this.normalizeCustomerPhone(m.customerPhone) === normPhone &&
              m.status === 'Active' &&
              Boolean(m.startDate) &&
              m.expiryDate >= todayForBonus &&
              this.isMembershipPlanVisible(m.planId)
          );
          const plan = activeMembership
            ? (this.data.membershipPlans || []).find((p) => p.id === activeMembership.planId)
            : undefined;
          const multiplier = plan?.bonusCreditsMultiplier && plan.bonusCreditsMultiplier > 1
            ? plan.bonusCreditsMultiplier
            : 1;

          creditsEarned = Math.max(100, Math.round((grandTotal / 10) * multiplier));

          if (!cust) {
            cust = {
              id: `cust_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
              name: booking.customerName,
              phone: normPhone,
              email: booking.customerEmail,
              nitroCredits: 0,
              lifetimeCredits: 0,
              totalBookings: 1,
              totalSpent: grandTotal,
              createdAt: now,
              lastVisit: now
            };
            this.data.customers.push(cust);
          }

          const previousBalance = cust.nitroCredits || 0;
          newCreditBalance = previousBalance + creditsEarned;
          cust.nitroCredits = newCreditBalance;
          cust.lifetimeCredits = (cust.lifetimeCredits || previousBalance) + creditsEarned;
          cust.lastVisit = now;
          cust.updatedAt = now;

          const tx: NitroCreditTransaction = {
            id: creditKey,
            customerPhone: normPhone,
            amount: creditsEarned,
            type: 'session_completed',
            reason: `QR Check-In reward for ${booking.bookingCode} (${booking.experienceName})`,
            previousBalance,
            newBalance: newCreditBalance,
            relatedBookingId: booking.id,
            createdAt: now
          };
          this.data.creditTransactions.push(tx);
          rewardsAutoAwarded = true;

          await this.createNotification({
            recipientPhone: normPhone,
            type: 'credit_earned',
            title: `+${creditsEarned} Nitro Credits Earned`,
            message: `QR check-in approved for ${booking.bookingCode} (${booking.experienceName}). Your Nitro Credits balance is now ${newCreditBalance} pts.`,
            priority: 'important',
            channel: 'all',
            relatedRecordId: booking.id,
            relatedRecordType: 'booking',
            idempotencyKey: `notif_${creditKey}`
          });

          const rewards = this.data.nitroRewards || [];
          const unlockedReward = rewards.find(
            (r) => r.isActive && r.creditsCost <= (newCreditBalance || 0) && r.creditsCost > previousBalance
          );
          if (unlockedReward) {
            await this.createNotification({
              recipientPhone: normPhone,
              type: 'reward_available',
              title: 'New Reward Unlocked',
              message: `You now have ${newCreditBalance} Nitro Credits and can redeem ${unlockedReward.title}.`,
              priority: 'important',
              channel: 'all',
              relatedRecordId: unlockedReward.id,
              relatedRecordType: 'reward',
              idempotencyKey: `reward_unlocked_${cust.id}_${unlockedReward.id}`
            });
          }
        } else if (cust) {
          newCreditBalance = cust.nitroCredits || 0;
        }
      }

      this.resetNoShowStreak(booking.customerPhone);
      await this.persist();

      // Trigger referral bonus once upon verified QR check-in if applicable
      if (qrVerified && rewardsAutoAwarded) {
        try {
          await this.processReferralOnSessionCompletion(booking);
        } catch {
          // Referral reward is non-blocking
        }
      }

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: qrVerified ? 'QR_CHECK_IN' : 'MANUAL_CHECK_IN',
        recordType: 'booking',
        recordId: booking.id,
        oldValue: { status: oldStatus },
        newValue: {
          status: booking.status,
          checkInMethod: booking.checkInMethod,
          qrVerified,
          gamingTotal: booking.pricing.gamingTotal,
          snacksTotal: booking.pricing.snacksTotal,
          grandTotal: booking.pricing.grandTotal,
          paymentCollected: paymentRecord?.amount || 0,
          paymentMethod: paymentRecord?.paymentMethod,
          creditsEarned,
          newCreditBalance
        }
      });

      realtimeHub.broadcast({
        type: 'BOOKING_STATUS_CHANGED',
        bookingCode: booking.bookingCode,
        stationId: booking.stationId,
        date: booking.date,
        startTime: booking.startTime,
        endTime: booking.endTime,
        timestamp: now,
        meta: {
          status: booking.status,
          checkedInBy: staffUser.name,
          checkInMethod: booking.checkInMethod,
          paymentStatus: booking.paymentStatus,
          amountPaid: booking.amountPaid,
          gamingTotal: booking.pricing.gamingTotal,
          snacksTotal: booking.pricing.snacksTotal,
          customerPhone: this.normalizeCustomerPhone(booking.customerPhone),
          creditsEarned,
          newCreditBalance
        }
      });

      if (rewardsAutoAwarded) {
        const rewardMeta = {
          customerPhone: this.normalizeCustomerPhone(booking.customerPhone),
          bookingCode: booking.bookingCode,
          creditsEarned,
          newCreditBalance
        };
        realtimeHub.broadcast({
          type: 'CREDIT_EARNED',
          bookingCode: booking.bookingCode,
          timestamp: now,
          meta: rewardMeta
        });
        realtimeHub.broadcast({
          type: 'REWARDS_UPDATED',
          bookingCode: booking.bookingCode,
          timestamp: now,
          meta: rewardMeta
        });
      }

      await this.createNotification({
        type: 'check_in',
        title: qrVerified ? 'QR Check-In Completed' : 'Customer Checked In',
        message: `${booking.customerName} (${booking.bookingCode}) checked in via ${qrVerified ? 'QR Scan' : 'Manual Desk'}. Gaming ₹${booking.pricing.gamingTotal}, Snacks ₹${booking.pricing.snacksTotal}${paymentRecord ? ` — Paid ₹${paymentRecord.amount} (${paymentRecord.paymentMethod.toUpperCase()})` : ''}${rewardsAutoAwarded ? ` · +${creditsEarned} Nitro Credits awarded` : ''}.`,
        priority: 'normal',
        channel: 'in_app',
        relatedRecordId: booking.id,
        relatedRecordType: 'booking'
      });

      return {
        booking: this.sanitizeBookingForClient(booking),
        payment: paymentRecord,
        qrVerified,
        snacksAddedCount,
        creditsEarned,
        newCreditBalance,
        rewardsAutoAwarded,
        dashboardStats: this.adminGetDashboardStats()
      };
    });
  }

  public async adminStartSession(id: string, staffUser: User): Promise<Booking> {
    return await this.mutex.run(async () => {
      const booking = this.data.bookings.find((b) => b.id === id || b.bookingCode === id);
      if (!booking) throw new Error('Booking not found');

      const now = new Date();
      const endTimeDate = new Date(now.getTime() + booking.durationMinutes * 60 * 1000);

      booking.status = 'Playing';
      booking.sessionStatus = 'active';
      booking.sessionStartTime = now.toISOString();
      booking.sessionEndTime = endTimeDate.toISOString();
      booking.updatedAt = now.toISOString();

      const station = this.data.equipmentStations.find((s) => s.id === booking.stationId);
      if (station) {
        station.status = 'in_session';
      }

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'START_SESSION',
        recordType: 'session',
        recordId: booking.id,
        newValue: {
          sessionStartTime: booking.sessionStartTime,
          sessionEndTime: booking.sessionEndTime,
          stationId: booking.stationId
        }
      });

      realtimeHub.broadcast({
        type: 'STATION_STATUS_CHANGED',
        stationId: booking.stationId,
        bookingCode: booking.bookingCode,
        timestamp: now.toISOString(),
        meta: { status: 'in_session', bookingId: booking.id }
      });

      // Operational Notification: Session started
      await this.createNotification({
        type: 'session_started',
        title: 'Gaming Session Started',
        message: `Session started for ${booking.customerName} on ${booking.stationName || 'Station'} (${booking.bookingCode}). Duration: ${booking.durationLabel}.`,
        priority: 'normal',
        channel: 'in_app',
        relatedRecordId: booking.id,
        relatedRecordType: 'booking'
      });

      return booking;
    });
  }

  public async adminExtendSession(id: string, extensionMinutes: number, staffUser: User): Promise<Booking> {
    return await this.mutex.run(async () => {
      const booking = this.data.bookings.find((b) => b.id === id || b.bookingCode === id);
      if (!booking) throw new Error('Booking not found');

      const currentEndMin = this.timeToMinutes(booking.endTime);
      const newEndMin = currentEndMin + extensionMinutes;
      const newEndTimeStr = this.minutesToTime(newEndMin);

      // Check conflict on this station for [currentEndMin, newEndMin] on booking.date
      const conflict = this.data.bookings.find((b) => {
        if (b.id === booking.id || b.date !== booking.date || b.stationId !== booking.stationId) return false;
        if (b.status === 'Cancelled' || b.status === 'Rejected') return false;
        const bStart = this.timeToMinutes(b.startTime);
        const bEnd = this.timeToMinutes(b.endTime);
        return currentEndMin < bEnd && newEndMin > bStart;
      });

      if (conflict) {
        throw new Error('Extension unavailable because the station is booked for another customer.');
      }

      const oldEndTime = booking.endTime;
      const oldGrandTotal = booking.pricing.grandTotal;

      booking.endTime = newEndTimeStr;
      booking.durationMinutes += extensionMinutes;
      booking.durationLabel = `${Math.round(booking.durationMinutes / 60)} Hours`;
      booking.displayTimeRange = `${this.formatMinutesDisplay(this.timeToMinutes(booking.startTime))} – ${this.formatMinutesDisplay(newEndMin)}`;

      if (booking.sessionEndTime) {
        const extMs = extensionMinutes * 60 * 1000;
        booking.sessionEndTime = new Date(new Date(booking.sessionEndTime).getTime() + extMs).toISOString();
      }

      const unitMinutes = booking.experienceId === 'exp_vr' ? 30 : 60;
      const additionalUnits = Math.ceil(extensionMinutes / unitMinutes);
      const additionalGamingCharge = additionalUnits * booking.pricing.ratePerUnit * booking.playersCount;

      booking.pricing.unitsBilled += additionalUnits;
      booking.pricing.gamingTotal += additionalGamingCharge;
      booking.pricing.grandTotal += additionalGamingCharge;
      booking.updatedAt = new Date().toISOString();

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'EXTEND_SESSION',
        recordType: 'session',
        recordId: booking.id,
        oldValue: { endTime: oldEndTime, grandTotal: oldGrandTotal },
        newValue: {
          extensionMinutes,
          newEndTime: newEndTimeStr,
          newGrandTotal: booking.pricing.grandTotal
        }
      });

      realtimeHub.broadcast({
        type: 'BOOKING_STATUS_CHANGED',
        bookingCode: booking.bookingCode,
        stationId: booking.stationId,
        date: booking.date,
        startTime: booking.startTime,
        endTime: booking.endTime,
        timestamp: new Date().toISOString(),
        meta: { extensionMinutes, newEndTime: newEndTimeStr }
      });

      // Operational Notification: Session extended
      await this.createNotification({
        type: 'system',
        title: 'Session Extended',
        message: `Session for ${booking.customerName} (${booking.bookingCode}) extended by ${extensionMinutes} mins. New End: ${newEndTimeStr}.`,
        priority: 'normal',
        channel: 'in_app',
        relatedRecordId: booking.id,
        relatedRecordType: 'booking'
      });

      return booking;
    });
  }

  public async adminCompleteSession(id: string, staffUser: User): Promise<Booking> {
    return await this.mutex.run(async () => {
      const booking = this.data.bookings.find((b) => b.id === id || b.bookingCode === id);
      if (!booking) throw new Error('Booking not found');

      const oldStatus = booking.status;
      booking.status = 'Completed';
      booking.sessionStatus = 'ended';
      booking.updatedAt = new Date().toISOString();
      this.resetNoShowStreak(booking.customerPhone);

      const station = this.data.equipmentStations.find((s) => s.id === booking.stationId);
      if (station && station.status === 'in_session') {
        station.status = 'available';
      }

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'COMPLETE_SESSION',
        recordType: 'session',
        recordId: booking.id,
        oldValue: { status: oldStatus },
        newValue: { status: 'Completed' }
      });

      realtimeHub.broadcast({
        type: 'STATION_STATUS_CHANGED',
        stationId: booking.stationId,
        bookingCode: booking.bookingCode,
        timestamp: new Date().toISOString(),
        meta: { status: 'available' }
      });

      // Operational Notification: Session completed
      await this.createNotification({
        type: 'session_ended',
        title: 'Session Completed',
        message: `Gaming session completed for ${booking.customerName} on ${booking.stationName || 'Station'} (${booking.bookingCode}). Station is now available.`,
        priority: 'normal',
        channel: 'in_app',
        relatedRecordId: booking.id,
        relatedRecordType: 'booking'
      });

      // Step 11B: Credits are auto-awarded strictly on verified QR check-in approval (never duplicated here)
      const creditKey = `credits_earned_${booking.id}`;
      this.data.creditTransactions = this.data.creditTransactions || [];
      const existingTx = this.data.creditTransactions.find(
        (tx) => tx.relatedBookingId === booking.id || tx.id === creditKey
      );

      if (booking.checkInMethod === 'qr' && !existingTx) {
        const grandTotal = booking.pricing?.grandTotal || 300;
        const creditsEarned = Math.max(100, Math.round(grandTotal / 10));
        const cleanPhone = booking.customerPhone.replace(/\D/g, '');

        this.data.customers = this.data.customers || [];
        let cust = this.data.customers.find((c) => c.phone.replace(/\D/g, '').includes(cleanPhone));

        if (!cust) {
          cust = {
            id: `cust_${Date.now()}`,
            name: booking.customerName,
            phone: cleanPhone,
            email: booking.customerEmail,
            nitroCredits: 0,
            lifetimeCredits: 0,
            totalBookings: 1,
            totalSpent: grandTotal,
            createdAt: new Date().toISOString(),
            lastVisit: new Date().toISOString()
          };
          this.data.customers.push(cust);
        }

        const previousBalance = cust.nitroCredits || 0;
        const newBalance = previousBalance + creditsEarned;
        cust.nitroCredits = newBalance;
        cust.lifetimeCredits = (cust.lifetimeCredits || previousBalance) + creditsEarned;
        cust.lastVisit = new Date().toISOString();

        const tx: NitroCreditTransaction = {
          id: creditKey,
          customerPhone: booking.customerPhone,
          amount: creditsEarned,
          type: 'session_completed',
          reason: `Session completed for ${booking.bookingCode} (${booking.experienceName})`,
          previousBalance,
          newBalance,
          relatedBookingId: booking.id,
          createdAt: new Date().toISOString()
        };
        this.data.creditTransactions.push(tx);

        await this.persist();

        // Step 12: Check and process referral reward if eligible
        await this.processReferralOnSessionCompletion(booking);

        // Customer SESSION COMPLETE Notification
        await this.createNotification({
          recipientPhone: booking.customerPhone,
          type: 'session_completed',
          title: 'SESSION COMPLETE ✓',
          message: `+${creditsEarned} NITRO CREDITS EARNED!\n\nBooking ID: ${booking.bookingCode}\nExperience: ${booking.experienceName}\nDuration: ${booking.durationLabel}\nPrevious Balance: ${previousBalance}\nNew Balance: ${newBalance} Nitro Credits`,
          priority: 'important',
          channel: 'all',
          relatedRecordId: booking.id,
          relatedRecordType: 'booking',
          idempotencyKey: `notif_${creditKey}`
        });

        // Check if unlocked a reward
        const rewards = this.data.nitroRewards || [];
        const unlockedReward = rewards.find(
          (r) => r.isActive && r.creditsCost <= newBalance && r.creditsCost > previousBalance
        );
        if (unlockedReward) {
          await this.createNotification({
            recipientPhone: booking.customerPhone,
            type: 'reward_available',
            title: 'Reward Available 🎁',
            message: `Congratulations! You have ${newBalance} Nitro Credits and can now redeem: ${unlockedReward.icon} ${unlockedReward.title}.`,
            priority: 'important',
            channel: 'all',
            relatedRecordId: unlockedReward.id,
            relatedRecordType: 'reward',
            idempotencyKey: `reward_unlocked_${cust.id}_${unlockedReward.id}`
          });
        }
      }

      return booking;
    });
  }

  public async adminNoShowBooking(id: string, reason: string | undefined, staffUser: User): Promise<Booking> {
    return await this.mutex.run(async () => {
      const booking = this.data.bookings.find((b) => b.id === id || b.bookingCode === id);
      if (!booking) throw new Error('Booking not found');

      const oldStatus = booking.status;
      booking.status = 'No-show';
      if (reason) booking.cancellationReason = reason;
      booking.updatedAt = new Date().toISOString();

      const blockTriggered =
        oldStatus !== 'No-show'
          ? await this.recordNoShowStrike(booking, 'manual', staffUser.name)
          : false;

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'MARK_NO_SHOW',
        recordType: 'booking',
        recordId: booking.id,
        oldValue: { status: oldStatus },
        newValue: { status: 'No-show', reason, autoBlockedCustomer: blockTriggered }
      });

      realtimeHub.broadcast({
        type: 'BOOKING_STATUS_CHANGED',
        bookingCode: booking.bookingCode,
        stationId: booking.stationId,
        date: booking.date,
        startTime: booking.startTime,
        endTime: booking.endTime,
        timestamp: new Date().toISOString(),
        meta: { status: 'No-show', autoBlockedCustomer: blockTriggered }
      });

      return booking;
    });
  }

  public async adminReassignStation(id: string, newStationId: string, staffUser: User): Promise<Booking> {
    return await this.mutex.run(async () => {
      const booking = this.data.bookings.find((b) => b.id === id || b.bookingCode === id);
      if (!booking) throw new Error('Booking not found');

      const targetStation = this.data.equipmentStations.find((s) => s.id === newStationId);
      if (!targetStation) throw new Error('Target station not found');

      if (targetStation.status === 'maintenance' || targetStation.status === 'offline' || !targetStation.isActive) {
        throw new Error('Target station is under maintenance or offline.');
      }

      // Check conflict on targetStation for booking.date & time range
      const bStartMin = this.timeToMinutes(booking.startTime);
      const bEndMin = this.timeToMinutes(booking.endTime);

      const conflict = this.data.bookings.find((b) => {
        if (b.id === booking.id || b.date !== booking.date || b.stationId !== newStationId) return false;
        if (b.status === 'Cancelled' || b.status === 'Rejected') return false;
        const sStart = this.timeToMinutes(b.startTime);
        const sEnd = this.timeToMinutes(b.endTime);
        return bStartMin < sEnd && bEndMin > sStart;
      });

      if (conflict) {
        throw new Error(`Station ${targetStation.name} is already booked for this time period.`);
      }

      const oldStationId = booking.stationId;
      const oldStationName = booking.stationName;

      booking.stationId = targetStation.id;
      booking.stationName = targetStation.name;
      booking.updatedAt = new Date().toISOString();

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'REASSIGN_STATION',
        recordType: 'booking',
        recordId: booking.id,
        oldValue: { stationId: oldStationId, stationName: oldStationName },
        newValue: { stationId: targetStation.id, stationName: targetStation.name }
      });

      realtimeHub.broadcast({
        type: 'STATION_STATUS_CHANGED',
        stationId: targetStation.id,
        bookingCode: booking.bookingCode,
        timestamp: new Date().toISOString(),
        meta: { reassignedFrom: oldStationId }
      });

      return booking;
    });
  }

  public async adminAddBookingNotes(id: string, noteText: string, staffUser: User): Promise<Booking> {
    return await this.mutex.run(async () => {
      const booking = this.data.bookings.find((b) => b.id === id || b.bookingCode === id);
      if (!booking) throw new Error('Booking not found');

      const timeStr = this.formatIndiaDateTimeDisplay();
      const entry = `[${timeStr} - ${staffUser.name}]: ${noteText.trim()}`;
      booking.staffNotes = booking.staffNotes ? `${booking.staffNotes}\n${entry}` : entry;
      booking.updatedAt = new Date().toISOString();

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'ADD_OPERATIONAL_NOTE',
        recordType: 'booking',
        recordId: booking.id,
        newValue: { note: noteText }
      });

      return booking;
    });
  }

  // Maintenance Ticket Management
  public adminGetMaintenanceTickets(): MaintenanceTicket[] {
    return (this.data.maintenanceTickets || []).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  public async adminCreateMaintenanceTicket(payload: {
    stationId: string;
    problem: string;
    description: string;
    priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  }, staffUser: User): Promise<MaintenanceTicket> {
    return await this.mutex.run(async () => {
      const station = this.data.equipmentStations.find((s) => s.id === payload.stationId);
      if (!station) throw new Error('Station not found');

      const exp = this.data.gamingExperiences.find((e) => e.id === station.experienceId);
      const now = new Date().toISOString();

      const ticket: MaintenanceTicket = {
        id: `maint_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        stationId: station.id,
        stationName: station.name,
        experienceId: station.experienceId,
        experienceName: exp?.name,
        problem: payload.problem.trim(),
        description: payload.description.trim(),
        priority: payload.priority,
        status: 'OPEN',
        reportedBy: staffUser.name,
        reportedAt: now,
        createdAt: now,
        updatedAt: now
      };

      this.data.maintenanceTickets = this.data.maintenanceTickets || [];
      this.data.maintenanceTickets.push(ticket);

      // Automatically set station status to maintenance
      station.status = 'maintenance';
      station.updatedAt = now;

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'REPORT_MAINTENANCE',
        recordType: 'equipment',
        recordId: station.id,
        newValue: { problem: ticket.problem, priority: ticket.priority }
      });

      realtimeHub.broadcast({
        type: 'MAINTENANCE_BLOCK',
        stationId: station.id,
        timestamp: now,
        meta: { priority: ticket.priority, problem: ticket.problem }
      });

      return ticket;
    });
  }

  public async adminResolveMaintenanceTicket(id: string, resolutionNotes: string, staffUser: User): Promise<MaintenanceTicket> {
    return await this.mutex.run(async () => {
      this.data.maintenanceTickets = this.data.maintenanceTickets || [];
      const ticket = this.data.maintenanceTickets.find((t) => t.id === id);
      if (!ticket) throw new Error('Maintenance ticket not found');

      const now = new Date().toISOString();
      ticket.status = 'RESOLVED';
      ticket.resolvedAt = now;
      ticket.resolvedBy = staffUser.name;
      ticket.resolutionNotes = resolutionNotes ? resolutionNotes.trim() : 'Equipment tested and confirmed working.';
      ticket.updatedAt = now;

      // Restore station to available if no other open tickets exist
      const openTickets = this.data.maintenanceTickets.filter(
        (t) => t.stationId === ticket.stationId && t.id !== ticket.id && (t.status === 'OPEN' || t.status === 'IN_PROGRESS')
      );

      if (openTickets.length === 0) {
        const station = this.data.equipmentStations.find((s) => s.id === ticket.stationId);
        if (station) {
          station.status = 'available';
          station.isActive = true;
          station.updatedAt = now;
        }
      }

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'RESOLVE_MAINTENANCE',
        recordType: 'equipment',
        recordId: ticket.stationId,
        newValue: { ticketId: ticket.id, resolutionNotes }
      });

      realtimeHub.broadcast({
        type: 'STATION_STATUS_CHANGED',
        stationId: ticket.stationId,
        timestamp: now,
        meta: { status: 'available' }
      });

      return ticket;
    });
  }

  // Waitlist Management
  public getWaitlistEntries(date?: string): WaitlistEntry[] {
    let list = this.data.waitlistEntries || [];
    if (date) {
      list = list.filter((w) => w.date === date);
    }
    return list.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }

  public async createWaitlistEntry(payload: {
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    experienceId: string;
    gameId?: string;
    date: string;
    preferredTime: string;
    durationMinutes: number;
    playersCount: number;
    notes?: string;
  }): Promise<WaitlistEntry> {
    return await this.mutex.run(async () => {
      const exp = this.data.gamingExperiences.find((e) => e.id === payload.experienceId);
      if (!exp) throw new Error('Gaming experience not found.');

      const game = payload.gameId && payload.gameId !== ANY_GAME_SENTINEL ? this.data.games.find((g) => g.id === payload.gameId) : undefined;
      const now = new Date().toISOString();

      const entry: WaitlistEntry = {
        id: `wait_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        customerName: payload.customerName.trim(),
        customerPhone: payload.customerPhone.replace(/\D/g, ''),
        customerEmail: payload.customerEmail ? payload.customerEmail.trim() : undefined,
        experienceId: exp.id,
        experienceName: exp.name,
        gameId: game?.id,
        gameName: game?.name,
        date: payload.date,
        preferredTime: payload.preferredTime,
        durationMinutes: payload.durationMinutes,
        playersCount: payload.playersCount,
        status: 'WAITING',
        notes: payload.notes ? payload.notes.trim() : undefined,
        createdAt: now,
        updatedAt: now
      };

      this.data.waitlistEntries = this.data.waitlistEntries || [];
      this.data.waitlistEntries.push(entry);

      await this.persist();

      return entry;
    });
  }

  public async adminNotifyWaitlistEntry(id: string, staffUser: User): Promise<WaitlistEntry> {
    return await this.mutex.run(async () => {
      this.data.waitlistEntries = this.data.waitlistEntries || [];
      const entry = this.data.waitlistEntries.find((w) => w.id === id);
      if (!entry) throw new Error('Waitlist entry not found');

      const now = new Date().toISOString();
      entry.status = 'NOTIFIED';
      entry.notifiedAt = now;
      entry.updatedAt = now;

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'NOTIFY_WAITLIST_CUSTOMER',
        recordType: 'waitlist',
        recordId: entry.id,
        newValue: { customerName: entry.customerName, phone: entry.customerPhone }
      });

      return entry;
    });
  }

  public async adminCreateWalkInBooking(payload: {
    customerName: string;
    customerPhone: string;
    experienceId: string;
    gameId?: string;
    stationId?: string;
    date: string;
    startTime: string;
    durationMinutes: number;
    playersCount: number;
    snacks?: Array<{ id: string; quantity: number }>;
    paymentMethod?: 'cash' | 'upi';
    paymentStatus?: 'paid' | 'unpaid';
    notes?: string;
  }, staffUser: User): Promise<Booking> {
    return await this.mutex.run(async () => {
      const experience = this.data.gamingExperiences.find((e) => e.id === payload.experienceId);
      if (!experience) throw new Error('Gaming experience not found.');

      const availableSlots = this.getAvailableSlots(
        payload.experienceId,
        payload.date,
        payload.durationMinutes,
        payload.playersCount
      );

      const requestedSlot = availableSlots.find((s) => s.startTime === payload.startTime);
      if (!requestedSlot || !requestedSlot.isAvailable) {
        throw new Error(requestedSlot?.reason || 'Selected slot is not available due to conflicts or closed hours.');
      }

      const selectedStationId = payload.stationId || requestedSlot.stationId;
      const station = this.data.equipmentStations.find((s) => s.id === selectedStationId);
      if (!station) throw new Error('Station not found or unavailable.');

      const game = payload.gameId && payload.gameId !== ANY_GAME_SENTINEL ? this.data.games.find((g) => g.id === payload.gameId) : undefined;
      const bookingCode = this.generateBookingCode(payload.date);
      const startMin = this.timeToMinutes(payload.startTime);
      const endMin = startMin + payload.durationMinutes;
      const endTimeStr = this.minutesToTime(endMin);

      const pricingTier = this.data.pricingTiers.find((p) => p.experienceId === payload.experienceId);
      const ratePerUnit = pricingTier ? pricingTier.ratePerUnit : experience.pricingReference.amount;
      const unitMinutes = pricingTier ? pricingTier.durationMinutes : (payload.experienceId === 'exp_vr' ? 30 : 60);
      const unitsBilled = Math.ceil(payload.durationMinutes / unitMinutes);
      const baseGamingSubtotal = ratePerUnit * unitsBilled * payload.playersCount;
      const rawGameAdjPerHour = Number(game?.hourlyPriceAdjustment);
      const gameHourlyAdj = Number.isFinite(rawGameAdjPerHour)
        ? Math.max(-5000, Math.min(5000, Math.round(rawGameAdjPerHour)))
        : 0;
      const rawGameAdjTotal = Math.round(gameHourlyAdj * (payload.durationMinutes / 60) * payload.playersCount);
      const gamingTotal = Math.max(0, baseGamingSubtotal + rawGameAdjTotal);
      const gamePriceAdjustmentTotal = gamingTotal - baseGamingSubtotal;

      const bookedSnacks: BookingSnackItem[] = [];
      let snacksTotal = 0;
      if (Array.isArray(payload.snacks)) {
        payload.snacks.forEach((sn) => {
          const item = this.data.snacksAndBeverages.find((s) => s.id === sn.id);
          if (item && sn.quantity > 0) {
            const tot = item.price * sn.quantity;
            bookedSnacks.push({
              id: item.id,
              name: item.name,
              price: item.price,
              quantity: sn.quantity,
              total: tot
            });
            snacksTotal += tot;
          }
        });
      }

      const grandTotal = gamingTotal + snacksTotal;
      const now = new Date().toISOString();

      const booking: Booking = {
        id: `bk_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        bookingCode,
        customerId: `cust_${Date.now()}`,
        customerName: payload.customerName.trim(),
        customerPhone: payload.customerPhone.replace(/\D/g, ''),
        customerNotes: payload.notes,
        experienceId: payload.experienceId,
        experienceName: experience.name,
        experienceSlug: experience.slug,
        gameId: game ? game.id : undefined,
        gameName: game ? game.name : undefined,
        stationId: station.id,
        stationName: station.name,
        date: payload.date,
        startTime: payload.startTime,
        endTime: endTimeStr,
        displayTimeRange: `${this.formatMinutesDisplay(startMin)} – ${this.formatMinutesDisplay(endMin)}`,
        durationMinutes: payload.durationMinutes,
        durationLabel: `${payload.durationMinutes >= 60 ? `${payload.durationMinutes / 60} Hour${payload.durationMinutes > 60 ? 's' : ''}` : `${payload.durationMinutes} Minutes`}`,
        playersCount: payload.playersCount,
        snacks: bookedSnacks,
        pricing: {
          ratePerUnit,
          baseRatePerUnit: ratePerUnit,
          unitLabel: pricingTier ? pricingTier.unitLabel : 'player / hour',
          unitsBilled,
          ...(gamePriceAdjustmentTotal !== 0 ? { gamePriceAdjustmentTotal } : {}),
          gamingTotal,
          snacksTotal,
          grandTotal
        },
        bookingMethod: 'website',
        bookingSource: 'walk_in',
        paymentStatus: payload.paymentStatus || 'unpaid',
        paymentMethod: payload.paymentMethod,
        status: 'Confirmed',
        createdAt: now,
        updatedAt: now
      };

      this.data.bookings.push(booking);
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'CREATE_WALK_IN_BOOKING',
        recordType: 'booking',
        recordId: booking.id,
        newValue: {
          bookingCode: booking.bookingCode,
          customerName: booking.customerName,
          grandTotal: booking.pricing.grandTotal
        }
      });

      realtimeHub.broadcast({
        type: 'BOOKING_CREATED',
        bookingCode: booking.bookingCode,
        experienceId: booking.experienceId,
        stationId: booking.stationId,
        date: booking.date,
        startTime: booking.startTime,
        endTime: booking.endTime,
        timestamp: now
      });

      return booking;
    });
  }

  public adminGetPayments(filters: {
    dateFilter?: string;
    customDate?: string;
    fromDate?: string;
    toDate?: string;
    paymentMethod?: string;
    paymentStatus?: string;
    search?: string;
  }): PaymentRecord[] {
    const seenIds = new Set<string>();
    let list = (this.data.paymentRecords || []).filter((p) => {
      if (!p || !p.id || seenIds.has(p.id)) return false;
      seenIds.add(p.id);
      return true;
    });
    const today = this.getIndiaDateStr();
    const toIstDate = (iso: string): string => {
      try {
        return new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Kolkata',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit'
        }).format(new Date(iso));
      } catch {
        return iso.split('T')[0];
      }
    };

    if (filters.dateFilter === 'today') {
      list = list.filter((p) => toIstDate(p.recordedAt) === today);
    } else if (filters.dateFilter === 'yesterday') {
      const y = new Date(Date.now() - 86400000);
      const yStr = toIstDate(y.toISOString());
      list = list.filter((p) => toIstDate(p.recordedAt) === yStr);
    } else if (filters.dateFilter === 'this_month') {
      const monthPrefix = today.slice(0, 7);
      list = list.filter((p) => toIstDate(p.recordedAt).startsWith(monthPrefix));
    } else if (filters.fromDate && filters.toDate) {
      list = list.filter((p) => {
        const pDate = toIstDate(p.recordedAt);
        return pDate >= filters.fromDate! && pDate <= filters.toDate!;
      });
    }

    if (filters.paymentMethod && filters.paymentMethod !== 'all') {
      list = list.filter((p) => p.paymentMethod.toLowerCase() === filters.paymentMethod!.toLowerCase());
    }

    if (filters.paymentStatus && filters.paymentStatus !== 'all') {
      list = list.filter((p) => (p.paymentStatus || 'unpaid').toLowerCase() === filters.paymentStatus!.toLowerCase());
    }

    if (filters.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      list = list.filter((p) => {
        const booking = this.data.bookings.find((b) => b.id === p.bookingId);
        return (
          p.id.toLowerCase().includes(q) ||
          p.bookingCode.toLowerCase().includes(q) ||
          (p.referenceNumber && p.referenceNumber.toLowerCase().includes(q)) ||
          (booking && booking.customerName.toLowerCase().includes(q)) ||
          (booking && booking.customerPhone.includes(q))
        );
      });
    }

    return list.sort((a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime());
  }

  public async adminRecordPayment(payload: {
    bookingId: string;
    amount: number;
    paymentMethod: 'cash' | 'upi' | 'bank';
    paymentStatus?: 'unpaid' | 'partially_paid' | 'paid' | 'refunded' | string;
    referenceNumber?: string;
    notes?: string;
  }, staffUser: User): Promise<PaymentRecord> {
    return await this.mutex.run(async () => {
      const booking = this.data.bookings.find((b) => b.id === payload.bookingId || b.bookingCode === payload.bookingId);
      if (!booking) throw new Error('Booking not found');

      if (payload.amount <= 0) {
        throw new Error('Payment amount must be greater than zero.');
      }

      this.data.paymentRecords = this.data.paymentRecords || [];
      const cleanRef = payload.referenceNumber?.trim();
      if (cleanRef) {
        const duplicateRef = this.data.paymentRecords.find(
          (p) => p.referenceNumber && p.referenceNumber.toLowerCase() === cleanRef.toLowerCase()
        );
        if (duplicateRef) {
          throw new Error(`Duplicate transaction reference "${cleanRef}" already exists (${duplicateRef.bookingCode}).`);
        }
      }

      const existingPayments = this.data.paymentRecords.filter((p) => p.bookingId === booking.id);
      const previousPaidSum = existingPayments.reduce((sum, p) => p.paymentStatus !== 'refunded' ? sum + p.amount : sum, 0);
      const grandTotal = booking.pricing.grandTotal;

      const newTotalPaid = previousPaidSum + payload.amount;

      let calculatedStatus: 'paid' | 'partially_paid' = 'partially_paid';
      if (newTotalPaid >= grandTotal) {
        calculatedStatus = 'paid';
      }

      const payment: PaymentRecord = {
        id: `pay_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        bookingId: booking.id,
        bookingCode: booking.bookingCode,
        entryType: 'booking_payment',
        category: (booking.bookingSource || booking.bookingMethod) === 'walk_in' ? 'Walk-In Revenue' : 'Booking Revenue',
        customerName: booking.customerName,
        customerPhone: booking.customerPhone,
        bookingSource: booking.bookingSource || booking.bookingMethod,
        amount: payload.amount,
        paymentMethod: payload.paymentMethod,
        paymentStatus: calculatedStatus,
        referenceNumber: cleanRef,
        recordedBy: staffUser.name,
        recordedAt: new Date().toISOString(),
        notes: payload.notes
      };

      this.data.paymentRecords.push(payment);

      booking.amountPaid = newTotalPaid;
      booking.paymentStatus = calculatedStatus;
      booking.paymentMethod = payload.paymentMethod;
      if (cleanRef) booking.paymentRefNumber = cleanRef;
      booking.updatedAt = new Date().toISOString();

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'RECORD_PAYMENT',
        recordType: 'payment',
        recordId: payment.id,
        newValue: {
          bookingCode: booking.bookingCode,
          amount: payload.amount,
          method: payload.paymentMethod,
          referenceNumber: cleanRef,
          status: calculatedStatus,
          totalPaid: newTotalPaid
        }
      });

      realtimeHub.broadcast({
        type: 'BOOKING_STATUS_CHANGED',
        bookingCode: booking.bookingCode,
        timestamp: new Date().toISOString(),
        meta: { paymentStatus: calculatedStatus, amountPaid: newTotalPaid }
      });

      realtimeHub.broadcast({
        type: 'PAYMENT_UPDATED',
        bookingCode: booking.bookingCode,
        timestamp: new Date().toISOString(),
        meta: { paymentId: payment.id, amount: payment.amount, method: payment.paymentMethod }
      });

      // Payment Notification (Requirement 13)
      await this.createNotification({
        type: 'payment_received',
        title: 'Payment Recorded',
        message: `Payment of ₹${payment.amount} recorded for ${booking.bookingCode} via ${payment.paymentMethod.toUpperCase()} by ${staffUser.name}.`,
        priority: 'normal',
        channel: 'all',
        relatedRecordId: payment.id,
        relatedRecordType: 'payment',
        recipientPhone: booking.customerPhone,
        meta: {
          bookingCode: booking.bookingCode,
          amount: payment.amount,
          paymentMethod: payment.paymentMethod,
          paymentStatus: calculatedStatus
        }
      });

      return payment;
    });
  }

  public async adminRecordRefund(payload: {
    bookingId: string;
    refundAmount: number;
    paymentMethod: 'cash' | 'upi' | 'bank';
    referenceNumber?: string;
    reason: string;
  }, staffUser: User): Promise<PaymentRecord> {
    return await this.mutex.run(async () => {
      const booking = this.data.bookings.find((b) => b.id === payload.bookingId || b.bookingCode === payload.bookingId);
      if (!booking) throw new Error('Booking not found');

      if (payload.refundAmount <= 0) {
        throw new Error('Refund amount must be greater than zero.');
      }

      const currentPaid = booking.amountPaid || 0;
      if (payload.refundAmount > currentPaid) {
        throw new Error(`Refund amount (₹${payload.refundAmount}) cannot exceed total paid amount (₹${currentPaid}).`);
      }

      this.data.paymentRecords = this.data.paymentRecords || [];
      const cleanRef = payload.referenceNumber?.trim();
      if (cleanRef) {
        const duplicateRef = this.data.paymentRecords.find(
          (p) => p.referenceNumber && p.referenceNumber.toLowerCase() === cleanRef.toLowerCase()
        );
        if (duplicateRef) {
          throw new Error(`Duplicate refund reference "${cleanRef}" already exists.`);
        }
      }

      const refundRecord: PaymentRecord = {
        id: `ref_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        bookingId: booking.id,
        bookingCode: booking.bookingCode,
        entryType: 'refund',
        category: 'Refund',
        customerName: booking.customerName,
        customerPhone: booking.customerPhone,
        amount: payload.refundAmount,
        paymentMethod: payload.paymentMethod,
        paymentStatus: 'refunded',
        referenceNumber: cleanRef,
        recordedBy: staffUser.name,
        recordedAt: new Date().toISOString(),
        notes: `Refund Reason: ${payload.reason}`
      };

      this.data.paymentRecords.push(refundRecord);

      booking.amountPaid = Math.max(0, currentPaid - payload.refundAmount);
      if (booking.amountPaid === 0) {
        booking.paymentStatus = 'refunded';
      } else {
        booking.paymentStatus = 'partially_paid';
      }
      booking.updatedAt = new Date().toISOString();

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'RECORD_REFUND',
        recordType: 'payment',
        recordId: refundRecord.id,
        newValue: {
          bookingCode: booking.bookingCode,
          refundAmount: payload.refundAmount,
          paymentMethod: payload.paymentMethod,
          referenceNumber: cleanRef,
          reason: payload.reason,
          newAmountPaid: booking.amountPaid
        }
      });

      realtimeHub.broadcast({
        type: 'BOOKING_STATUS_CHANGED',
        bookingCode: booking.bookingCode,
        timestamp: new Date().toISOString(),
        meta: { paymentStatus: booking.paymentStatus, amountPaid: booking.amountPaid }
      });

      realtimeHub.broadcast({
        type: 'PAYMENT_UPDATED',
        bookingCode: booking.bookingCode,
        timestamp: new Date().toISOString(),
        meta: { refundId: refundRecord.id, refundAmount: payload.refundAmount }
      });

      // Refund Notification (Requirement 13)
      await this.createNotification({
        type: 'refund_recorded',
        title: 'Refund Processed',
        message: `Refund of ₹${refundRecord.amount} processed for ${booking.bookingCode} by ${staffUser.name}.\nReason: ${payload.reason}`,
        priority: 'important',
        channel: 'all',
        relatedRecordId: refundRecord.id,
        relatedRecordType: 'payment',
        recipientPhone: booking.customerPhone,
        meta: {
          bookingCode: booking.bookingCode,
          amount: refundRecord.amount,
          reason: payload.reason
        }
      });

      return refundRecord;
    });
  }

  // Stock & Inventory Dashboard
  public adminGetInventoryDashboard(): any {
    const products = this.data.snacksAndBeverages || [];
    const totalProducts = products.length;
    let inStockCount = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    let totalInventoryValue = 0;

    products.forEach((p) => {
      const stock = p.currentStock ?? 0;
      const minStock = p.minimumStock ?? 5;
      const cost = p.costPrice || p.price;

      totalInventoryValue += stock * cost;

      if (stock === 0) {
        outOfStockCount++;
      } else if (stock <= minStock) {
        lowStockCount++;
      } else {
        inStockCount++;
      }
    });

    return {
      totalProducts,
      inStockCount,
      lowStockCount,
      outOfStockCount,
      totalInventoryValue,
      products
    };
  }

  public adminGetStockMovements(productId?: string): StockMovement[] {
    let list = this.data.stockMovements || [];
    if (productId) {
      list = list.filter((m) => m.productId === productId);
    }
    return list.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }

  public async adminAdjustStock(payload: {
    productId: string;
    movementType: 'Stock Added' | 'Stock Removed' | 'Manual Adjustment' | 'Damaged' | 'Expired' | 'Correction';
    quantity: number;
    reason: string;
  }, staffUser: User): Promise<StockMovement> {
    return await this.mutex.run(async () => {
      const product = this.data.snacksAndBeverages.find((s) => s.id === payload.productId);
      if (!product) throw new Error('Product not found');

      const prevStock = product.currentStock ?? 0;
      let newStock = prevStock;

      if (payload.movementType === 'Stock Added' || payload.movementType === 'Correction') {
        newStock += payload.quantity;
      } else {
        newStock -= payload.quantity;
      }

      if (newStock < 0) {
        throw new Error(`Stock adjustment cannot result in negative quantity (Current: ${prevStock}).`);
      }

      product.currentStock = newStock;
      product.updatedAt = new Date().toISOString();

      const movement: StockMovement = {
        id: `move_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        productId: product.id,
        productName: product.name,
        movementType: payload.movementType,
        quantity: payload.quantity,
        previousStock: prevStock,
        newStock,
        reason: payload.reason.trim(),
        recordedBy: staffUser.name,
        timestamp: new Date().toISOString()
      };

      this.data.stockMovements = this.data.stockMovements || [];
      this.data.stockMovements.push(movement);

      await this.persist();

      // Trigger Inventory Alerts (Requirement 14)
      if (newStock === 0) {
        await this.createNotification({
          type: 'out_of_stock',
          title: 'Out of stock alert',
          message: `Product: ${product.name}\nCurrent stock: 0\nImmediate restock recommended.`,
          priority: 'critical',
          channel: 'in_app',
          relatedRecordId: product.id,
          relatedRecordType: 'snack',
          idempotencyKey: `oos_${product.id}_${new Date().toISOString().split('T')[0]}`
        });
      } else if (newStock <= (product.minimumStock ?? 5)) {
        await this.createNotification({
          type: 'low_stock',
          title: 'Low stock alert',
          message: `Product: ${product.name}\nCurrent stock: ${newStock}\nMinimum stock: ${product.minimumStock ?? 5}`,
          priority: 'important',
          channel: 'in_app',
          relatedRecordId: product.id,
          relatedRecordType: 'snack',
          idempotencyKey: `low_${product.id}_${new Date().toISOString().split('T')[0]}`
        });
      }

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'ADJUST_STOCK',
        recordType: 'snack',
        recordId: product.id,
        oldValue: { stock: prevStock },
        newValue: { stock: newStock, type: payload.movementType, reason: payload.reason }
      });

      realtimeHub.broadcast({
        type: 'AVAILABILITY_INVALIDATED',
        timestamp: new Date().toISOString()
      });

      return movement;
    });
  }

  // ==========================================
  // DAILY & RECURRING EXPENSE MANAGEMENT (CA GRADE)
  // ==========================================

  public static readonly DEFAULT_EXPENSE_CATEGORIES: string[] = [
    'Electricity Bill',
    'Internet Bill',
    'Shop Rent',
    'Snacks Purchase',
    'Beverages Purchase',
    'Food & Inventory',
    'Gaming Equipment Repair',
    'Controller Repair',
    'VR Equipment Maintenance',
    'Racing Simulator Maintenance',
    'Cleaning Expenses',
    'Staff Salary',
    'Marketing & Advertising',
    'Transportation',
    'Stationery',
    'Software & Subscription',
    'Miscellaneous Expenses'
  ];

  public adminGetExpenseCategories(): ExpenseCategoriesResponse {
    const custom = Array.isArray(this.data.customExpenseCategories) ? this.data.customExpenseCategories : [];
    const hiddenDefaults = new Set(
      (Array.isArray(this.data.hiddenDefaultExpenseCategories) ? this.data.hiddenDefaultExpenseCategories : [])
        .map((c) => c.trim().toLowerCase())
    );
    const disabledSet = new Set(
      (Array.isArray(this.data.disabledExpenseCategories) ? this.data.disabledExpenseCategories : [])
        .map((c) => c.trim().toLowerCase())
    );

    const visibleDefaults = CentralDatabase.DEFAULT_EXPENSE_CATEGORIES.filter(
      (c) => !hiddenDefaults.has(c.trim().toLowerCase())
    );

    // Count active expenses & recurring schedules per category (case-insensitive)
    const usageMap = new Map<string, number>();
    for (const exp of this.data.expenseRecords || []) {
      if (exp.status === 'active' && exp.category) {
        const k = exp.category.trim().toLowerCase();
        usageMap.set(k, (usageMap.get(k) || 0) + 1);
      }
    }
    for (const rec of this.data.recurringExpenses || []) {
      if (rec.category) {
        const k = rec.category.trim().toLowerCase();
        usageMap.set(k, (usageMap.get(k) || 0) + 1);
      }
    }

    const seen = new Set<string>();
    const all: string[] = [];
    const items: ExpenseCategoryItem[] = [];

    for (const c of visibleDefaults) {
      const clean = c.trim();
      const key = clean.toLowerCase();
      if (key && !seen.has(key)) {
        seen.add(key);
        all.push(clean);
        items.push({
          name: clean,
          isDefault: true,
          isDisabled: disabledSet.has(key),
          usageCount: usageMap.get(key) || 0
        });
      }
    }

    const cleanCustom: string[] = [];
    for (const c of custom) {
      const clean = String(c || '').trim();
      const key = clean.toLowerCase();
      if (key && !seen.has(key)) {
        seen.add(key);
        cleanCustom.push(clean);
        all.push(clean);
        items.push({
          name: clean,
          isDefault: false,
          isDisabled: disabledSet.has(key),
          usageCount: usageMap.get(key) || 0
        });
      }
    }

    const disabledCategories = items.filter((i) => i.isDisabled).map((i) => i.name);
    const activeCategories = items.filter((i) => !i.isDisabled).map((i) => i.name);

    return {
      defaultCategories: visibleDefaults,
      customCategories: cleanCustom,
      disabledCategories,
      activeCategories,
      allCategories: all,
      items
    };
  }

  public async adminAddExpenseCategory(
    name: string,
    staffUser: User,
    meta?: { ipAddress?: string; deviceInfo?: string }
  ): Promise<ExpenseCategoriesResponse> {
    return await this.mutex.run(async () => {
      const clean = (name || '').trim();
      if (!clean || clean.length < 2 || clean.length > 60) {
        throw new Error('Category name must be between 2 and 60 characters.');
      }
      this.data.customExpenseCategories = this.data.customExpenseCategories || [];
      this.data.hiddenDefaultExpenseCategories = this.data.hiddenDefaultExpenseCategories || [];
      this.data.disabledExpenseCategories = this.data.disabledExpenseCategories || [];

      const key = clean.toLowerCase();
      const existing = this.adminGetExpenseCategories().allCategories.find(
        (c) => c.toLowerCase() === key
      );
      if (existing) {
        throw new Error(`Expense category "${existing}" already exists.`);
      }

      // If it was a previously hidden default category, restore it cleanly
      const hiddenIdx = this.data.hiddenDefaultExpenseCategories.findIndex(
        (c) => c.trim().toLowerCase() === key
      );
      if (hiddenIdx !== -1) {
        this.data.hiddenDefaultExpenseCategories.splice(hiddenIdx, 1);
      } else {
        this.data.customExpenseCategories.push(clean);
      }

      // Ensure newly added category is active
      this.data.disabledExpenseCategories = this.data.disabledExpenseCategories.filter(
        (c) => c.trim().toLowerCase() !== key
      );

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'CREATE_EXPENSE_CATEGORY',
        recordType: 'expense',
        recordId: clean,
        newValue: { category: clean },
        ipAddress: meta?.ipAddress,
        deviceInfo: meta?.deviceInfo
      });

      realtimeHub.broadcast({
        type: 'EXPENSE_UPDATED',
        timestamp: new Date().toISOString(),
        meta: { category: clean, action: 'category_created' }
      });

      return this.adminGetExpenseCategories();
    });
  }

  public async adminUpdateExpenseCategory(
    oldName: string,
    newName: string,
    staffUser: User,
    meta?: { ipAddress?: string; deviceInfo?: string }
  ): Promise<ExpenseCategoriesResponse> {
    return await this.mutex.run(async () => {
      const cleanOld = (oldName || '').trim();
      const cleanNew = (newName || '').trim();
      if (!cleanOld) throw new Error('Original category name is required.');
      if (!cleanNew || cleanNew.length < 2 || cleanNew.length > 60) {
        throw new Error('New category name must be between 2 and 60 characters.');
      }

      const oldKey = cleanOld.toLowerCase();
      const newKey = cleanNew.toLowerCase();
      const snapshot = this.adminGetExpenseCategories();
      const existingItem = snapshot.items.find((i) => i.name.toLowerCase() === oldKey);
      if (!existingItem) {
        throw new Error(`Expense category "${cleanOld}" was not found.`);
      }

      if (oldKey !== newKey) {
        const collision = snapshot.items.find((i) => i.name.toLowerCase() === newKey);
        if (collision) {
          throw new Error(`Expense category "${collision.name}" already exists.`);
        }
      }

      this.data.customExpenseCategories = this.data.customExpenseCategories || [];
      this.data.hiddenDefaultExpenseCategories = this.data.hiddenDefaultExpenseCategories || [];
      this.data.disabledExpenseCategories = this.data.disabledExpenseCategories || [];

      if (existingItem.isDefault) {
        if (oldKey !== newKey) {
          if (!this.data.hiddenDefaultExpenseCategories.some((c) => c.toLowerCase() === oldKey)) {
            this.data.hiddenDefaultExpenseCategories.push(existingItem.name);
          }
          // If new name happens to be another hidden default, unhide it; otherwise add to custom
          const hiddenNewIdx = this.data.hiddenDefaultExpenseCategories.findIndex(
            (c) => c.toLowerCase() === newKey
          );
          if (hiddenNewIdx !== -1) {
            this.data.hiddenDefaultExpenseCategories.splice(hiddenNewIdx, 1);
          } else if (!this.data.customExpenseCategories.some((c) => c.toLowerCase() === newKey)) {
            this.data.customExpenseCategories.push(cleanNew);
          }
        }
      } else {
        const idx = this.data.customExpenseCategories.findIndex((c) => c.trim().toLowerCase() === oldKey);
        if (idx !== -1) {
          this.data.customExpenseCategories[idx] = cleanNew;
        }
      }

      // Preserve disabled status under the renamed label
      this.data.disabledExpenseCategories = this.data.disabledExpenseCategories.map((c) =>
        c.trim().toLowerCase() === oldKey ? cleanNew : c
      );

      // Keep existing expense records and recurring bills aligned with the renamed category
      let updatedExpenses = 0;
      for (const exp of this.data.expenseRecords || []) {
        if (exp.category && exp.category.trim().toLowerCase() === oldKey) {
          exp.category = cleanNew;
          updatedExpenses += 1;
        }
      }
      let updatedRecurring = 0;
      for (const rec of this.data.recurringExpenses || []) {
        if (rec.category && rec.category.trim().toLowerCase() === oldKey) {
          rec.category = cleanNew;
          updatedRecurring += 1;
        }
      }

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'UPDATE_EXPENSE_CATEGORY',
        recordType: 'expense',
        recordId: cleanNew,
        oldValue: { category: existingItem.name },
        newValue: { category: cleanNew, updatedExpenses, updatedRecurring },
        ipAddress: meta?.ipAddress,
        deviceInfo: meta?.deviceInfo
      });

      realtimeHub.broadcast({
        type: 'EXPENSE_UPDATED',
        timestamp: new Date().toISOString(),
        meta: { oldCategory: existingItem.name, category: cleanNew, action: 'category_updated' }
      });

      return this.adminGetExpenseCategories();
    });
  }

  public async adminToggleExpenseCategory(
    name: string,
    isDisabled: boolean,
    staffUser: User,
    meta?: { ipAddress?: string; deviceInfo?: string }
  ): Promise<ExpenseCategoriesResponse> {
    return await this.mutex.run(async () => {
      const clean = (name || '').trim();
      const key = clean.toLowerCase();
      const snapshot = this.adminGetExpenseCategories();
      const target = snapshot.items.find((i) => i.name.toLowerCase() === key);
      if (!target) {
        throw new Error(`Expense category "${clean}" was not found.`);
      }

      if (isDisabled && !target.isDisabled && snapshot.activeCategories.length <= 1) {
        throw new Error('At least one expense category must remain active.');
      }

      this.data.disabledExpenseCategories = this.data.disabledExpenseCategories || [];
      if (isDisabled) {
        if (!this.data.disabledExpenseCategories.some((c) => c.trim().toLowerCase() === key)) {
          this.data.disabledExpenseCategories.push(target.name);
        }
      } else {
        this.data.disabledExpenseCategories = this.data.disabledExpenseCategories.filter(
          (c) => c.trim().toLowerCase() !== key
        );
      }

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: isDisabled ? 'DISABLE_EXPENSE_CATEGORY' : 'ENABLE_EXPENSE_CATEGORY',
        recordType: 'expense',
        recordId: target.name,
        oldValue: { isDisabled: target.isDisabled },
        newValue: { isDisabled },
        ipAddress: meta?.ipAddress,
        deviceInfo: meta?.deviceInfo
      });

      realtimeHub.broadcast({
        type: 'EXPENSE_UPDATED',
        timestamp: new Date().toISOString(),
        meta: { category: target.name, isDisabled, action: 'category_toggled' }
      });

      return this.adminGetExpenseCategories();
    });
  }

  public async adminDeleteExpenseCategory(
    name: string,
    options: { reassignTo?: string } | undefined,
    staffUser: User,
    meta?: { ipAddress?: string; deviceInfo?: string }
  ): Promise<ExpenseCategoriesResponse> {
    return await this.mutex.run(async () => {
      const clean = (name || '').trim();
      const key = clean.toLowerCase();
      const snapshot = this.adminGetExpenseCategories();
      const target = snapshot.items.find((i) => i.name.toLowerCase() === key);
      if (!target) {
        throw new Error(`Expense category "${clean}" was not found.`);
      }
      if (snapshot.items.length <= 1) {
        throw new Error('Cannot delete the only remaining expense category.');
      }
      if (!target.isDisabled && snapshot.activeCategories.length <= 1) {
        throw new Error('Cannot delete the last active expense category. Enable another category first.');
      }

      const reassignToClean = options?.reassignTo?.trim();
      if (target.usageCount > 0) {
        if (!reassignToClean) {
          throw new Error(
            `"${target.name}" is used by ${target.usageCount} expense/recurring record(s). Choose a replacement category to reassign them, or disable this category instead.`
          );
        }
        if (reassignToClean.toLowerCase() === key) {
          throw new Error('Replacement category must be different from the category being deleted.');
        }
        const replacement = snapshot.items.find(
          (i) => i.name.toLowerCase() === reassignToClean.toLowerCase()
        );
        if (!replacement) {
          throw new Error(`Replacement category "${reassignToClean}" does not exist.`);
        }

        for (const exp of this.data.expenseRecords || []) {
          if (exp.category && exp.category.trim().toLowerCase() === key) {
            exp.category = replacement.name;
          }
        }
        for (const rec of this.data.recurringExpenses || []) {
          if (rec.category && rec.category.trim().toLowerCase() === key) {
            rec.category = replacement.name;
          }
        }
      }

      this.data.customExpenseCategories = (this.data.customExpenseCategories || []).filter(
        (c) => c.trim().toLowerCase() !== key
      );
      this.data.disabledExpenseCategories = (this.data.disabledExpenseCategories || []).filter(
        (c) => c.trim().toLowerCase() !== key
      );
      if (target.isDefault) {
        this.data.hiddenDefaultExpenseCategories = this.data.hiddenDefaultExpenseCategories || [];
        if (!this.data.hiddenDefaultExpenseCategories.some((c) => c.trim().toLowerCase() === key)) {
          this.data.hiddenDefaultExpenseCategories.push(target.name);
        }
      }

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'DELETE_EXPENSE_CATEGORY',
        recordType: 'expense',
        recordId: target.name,
        oldValue: { category: target.name, usageCount: target.usageCount },
        newValue: { deleted: true, reassignedTo: reassignToClean || null },
        ipAddress: meta?.ipAddress,
        deviceInfo: meta?.deviceInfo
      });

      realtimeHub.broadcast({
        type: 'EXPENSE_UPDATED',
        timestamp: new Date().toISOString(),
        meta: { category: target.name, action: 'category_deleted' }
      });

      return this.adminGetExpenseCategories();
    });
  }

  private normalizeExpensePaymentStatus(e: ExpenseRecord): 'paid' | 'pending' | 'unpaid' {
    if (e.paymentStatus === 'pending' || e.paymentStatus === 'unpaid' || e.paymentStatus === 'paid') {
      return e.paymentStatus;
    }
    return 'paid';
  }

  private isDayClosed(dateStr: string): boolean {
    return (this.data.dailyClosingRecords || []).some(
      (r) => r.closingDate === dateStr && r.status === 'CLOSED'
    );
  }

  public adminGetExpenses(filters: {
    dateFilter?: string;
    preset?: string;
    customDate?: string;
    fromDate?: string;
    toDate?: string;
    category?: string;
    paymentMethod?: string;
    paymentStatus?: string;
    vendor?: string;
    staff?: string;
    search?: string;
    includeVoided?: boolean;
  }): ExpenseRecord[] {
    let list = [...(this.data.expenseRecords || [])];
    const activePreset = filters.preset || filters.dateFilter;

    if (activePreset && activePreset !== 'all') {
      const range = this.resolveFinanceDateRange(activePreset, filters.fromDate || filters.customDate, filters.toDate || filters.customDate);
      list = list.filter((e) => e.date >= range.startDate && e.date <= range.endDate);
    } else if (filters.fromDate && filters.toDate) {
      list = list.filter((e) => e.date >= filters.fromDate! && e.date <= filters.toDate!);
    }

    if (filters.includeVoided === false) {
      list = list.filter((e) => e.status === 'active');
    }

    if (filters.category && filters.category !== 'all') {
      list = list.filter((e) => e.category.toLowerCase() === filters.category!.toLowerCase());
    }

    if (filters.paymentMethod && filters.paymentMethod !== 'all') {
      list = list.filter((e) => e.paymentMethod.toLowerCase() === filters.paymentMethod!.toLowerCase());
    }

    if (filters.paymentStatus && filters.paymentStatus !== 'all') {
      list = list.filter((e) => this.normalizeExpensePaymentStatus(e) === filters.paymentStatus!.toLowerCase());
    }

    if (filters.vendor && filters.vendor !== 'all') {
      const vq = filters.vendor.trim().toLowerCase();
      list = list.filter((e) => (e.vendorName || '').toLowerCase().includes(vq));
    }

    if (filters.staff && filters.staff !== 'all') {
      const sq = filters.staff.trim().toLowerCase();
      list = list.filter((e) => (e.addedBy || '').toLowerCase() === sq);
    }

    if (filters.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      list = list.filter(
        (e) =>
          (e.title && e.title.toLowerCase().includes(q)) ||
          (e.expenseCode && e.expenseCode.toLowerCase().includes(q)) ||
          e.description.toLowerCase().includes(q) ||
          (e.vendorName && e.vendorName.toLowerCase().includes(q)) ||
          (e.invoiceNumber && e.invoiceNumber.toLowerCase().includes(q)) ||
          (e.referenceNumber && e.referenceNumber.toLowerCase().includes(q)) ||
          (e.notes && e.notes.toLowerCase().includes(q)) ||
          e.category.toLowerCase().includes(q)
      );
    }

    return list.sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }

  public adminGetExpenseDashboard(
    preset: FinanceDatePreset | string = 'this_month',
    fromDate?: string,
    toDate?: string
  ): ExpenseDashboardSummary {
    const today = this.getIndiaDateStr();
    const weekStart = this.shiftYmd(today, -6);
    const monthStart = `${today.slice(0, 7)}-01`;
    const yearStart = `${today.slice(0, 4)}-01-01`;
    const range = this.resolveFinanceDateRange(preset, fromDate, toDate);

    const activeAll = (this.data.expenseRecords || []).filter((e) => e.status === 'active');

    const todayTotal = activeAll.filter((e) => e.date === today).reduce((s, e) => s + e.amount, 0);
    const thisWeekTotal = activeAll.filter((e) => e.date >= weekStart && e.date <= today).reduce((s, e) => s + e.amount, 0);
    const thisMonthTotal = activeAll.filter((e) => e.date >= monthStart && e.date <= today).reduce((s, e) => s + e.amount, 0);
    const thisYearTotal = activeAll.filter((e) => e.date >= yearStart && e.date <= today).reduce((s, e) => s + e.amount, 0);

    const inRange = activeAll.filter((e) => e.date >= range.startDate && e.date <= range.endDate);
    const filteredTotal = inRange.reduce((s, e) => s + e.amount, 0);

    let paidBillsTotal = 0;
    let paidBillsCount = 0;
    let pendingBillsTotal = 0;
    let pendingBillsCount = 0;
    let unpaidBillsTotal = 0;
    let unpaidBillsCount = 0;
    let cashTotal = 0;
    let upiTotal = 0;
    let bankTotal = 0;
    let otherTotal = 0;

    const catMap = new Map<string, { amount: number; count: number }>();
    const vendorMap = new Map<string, { amount: number; count: number }>();

    inRange.forEach((e) => {
      const ps = this.normalizeExpensePaymentStatus(e);
      if (ps === 'paid') {
        paidBillsTotal += e.amount;
        paidBillsCount += 1;
      } else if (ps === 'pending') {
        pendingBillsTotal += e.amount;
        pendingBillsCount += 1;
      } else {
        unpaidBillsTotal += e.amount;
        unpaidBillsCount += 1;
      }

      if (e.paymentMethod === 'Cash') cashTotal += e.amount;
      else if (e.paymentMethod === 'UPI') upiTotal += e.amount;
      else if (e.paymentMethod === 'Bank Transfer') bankTotal += e.amount;
      else otherTotal += e.amount;

      const catEntry = catMap.get(e.category) || { amount: 0, count: 0 };
      catEntry.amount += e.amount;
      catEntry.count += 1;
      catMap.set(e.category, catEntry);

      const vendorKey = (e.vendorName || 'Direct / Unspecified').trim();
      const vEntry = vendorMap.get(vendorKey) || { amount: 0, count: 0 };
      vEntry.amount += e.amount;
      vEntry.count += 1;
      vendorMap.set(vendorKey, vEntry);
    });

    const categoryBreakdown = Array.from(catMap.entries())
      .map(([category, info]) => ({
        category,
        amount: Math.round(info.amount * 100) / 100,
        count: info.count,
        sharePercent: filteredTotal > 0 ? Math.round((info.amount / filteredTotal) * 1000) / 10 : 0
      }))
      .sort((a, b) => b.amount - a.amount);

    const vendorBreakdown = Array.from(vendorMap.entries())
      .map(([vendor, info]) => ({
        vendor,
        amount: Math.round(info.amount * 100) / 100,
        count: info.count
      }))
      .sort((a, b) => b.amount - a.amount);

    return {
      startDate: range.startDate,
      endDate: range.endDate,
      todayTotal: Math.round(todayTotal * 100) / 100,
      thisWeekTotal: Math.round(thisWeekTotal * 100) / 100,
      thisMonthTotal: Math.round(thisMonthTotal * 100) / 100,
      thisYearTotal: Math.round(thisYearTotal * 100) / 100,
      filteredTotal: Math.round(filteredTotal * 100) / 100,
      paidBillsTotal: Math.round(paidBillsTotal * 100) / 100,
      paidBillsCount,
      pendingBillsTotal: Math.round(pendingBillsTotal * 100) / 100,
      pendingBillsCount,
      unpaidBillsTotal: Math.round(unpaidBillsTotal * 100) / 100,
      unpaidBillsCount,
      cashTotal: Math.round(cashTotal * 100) / 100,
      upiTotal: Math.round(upiTotal * 100) / 100,
      bankTotal: Math.round(bankTotal * 100) / 100,
      otherTotal: Math.round(otherTotal * 100) / 100,
      categoryBreakdown,
      vendorBreakdown
    };
  }

  public async adminCreateExpense(payload: {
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
    recurringExpenseId?: string;
    billingMonth?: string;
    notes?: string;
  }, staffUser: User, meta?: { ipAddress?: string; deviceInfo?: string }): Promise<ExpenseRecord> {
    return await this.mutex.run(async () => {
      if (!Number.isFinite(payload.amount) || payload.amount <= 0) {
        throw new Error('Expense amount must be greater than zero.');
      }
      const cleanTitle = (payload.title || payload.description || '').trim();
      const cleanDescription = (payload.description || payload.title || '').trim();
      if (!cleanTitle) {
        throw new Error('Expense title or description is required.');
      }

      const targetDate = payload.date && /^\d{4}-\d{2}-\d{2}$/.test(payload.date) ? payload.date : this.getIndiaDateStr();
      if (this.isDayClosed(targetDate)) {
        throw new Error(`Business day ${this.formatIndiaDateDisplay(targetDate)} is CLOSED. Reopen the daily closing first to record an expense for this date.`);
      }

      this.data.expenseRecords = this.data.expenseRecords || [];
      const cleanRef = payload.referenceNumber ? payload.referenceNumber.trim() : undefined;
      const cleanInvoice = payload.invoiceNumber ? payload.invoiceNumber.trim() : undefined;
      const cleanVendor = payload.vendorName ? payload.vendorName.trim() : undefined;
      const roundedAmount = Math.round(payload.amount * 100) / 100;

      if (cleanRef) {
        const dup = this.data.expenseRecords.find(
          (e) => e.status === 'active' && e.referenceNumber && e.referenceNumber.toLowerCase() === cleanRef.toLowerCase()
        );
        if (dup) {
          throw new Error(`Duplicate transaction reference "${cleanRef}" already recorded on ${this.formatIndiaDateDisplay(dup.date)}.`);
        }
      }

      if (cleanInvoice) {
        const dupInv = this.data.expenseRecords.find(
          (e) =>
            e.status === 'active' &&
            e.invoiceNumber &&
            e.invoiceNumber.toLowerCase() === cleanInvoice.toLowerCase() &&
            (!cleanVendor || (e.vendorName || '').toLowerCase() === cleanVendor.toLowerCase())
        );
        if (dupInv) {
          throw new Error(`Duplicate invoice number "${cleanInvoice}" already recorded on ${this.formatIndiaDateDisplay(dupInv.date)}.`);
        }
      }

      // Duplicate entry guard: same date + title + amount + vendor within active records
      const exactDup = this.data.expenseRecords.find(
        (e) =>
          e.status === 'active' &&
          e.date === targetDate &&
          Math.abs(e.amount - roundedAmount) < 0.01 &&
          (e.title || e.description).trim().toLowerCase() === cleanTitle.toLowerCase() &&
          (e.vendorName || '').trim().toLowerCase() === (cleanVendor || '').toLowerCase()
      );
      if (exactDup) {
        throw new Error(`Potential duplicate expense detected ("${cleanTitle}" for ₹${roundedAmount} on ${this.formatIndiaDateDisplay(targetDate)}). Add a unique invoice/reference or edit the existing entry.`);
      }

      const now = new Date().toISOString();
      const seqNum = String(this.data.expenseRecords.length + 1).padStart(4, '0');
      const expenseCode = `EXP-${targetDate.replace(/-/g, '')}-${seqNum}`;
      const expenseTime = payload.time && /^\d{2}:\d{2}$/.test(payload.time) ? payload.time : this.getIndiaTime24Str();

      const expense: ExpenseRecord = {
        id: `exp_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        expenseCode,
        title: cleanTitle,
        date: targetDate,
        time: expenseTime,
        category: (payload.category || 'Miscellaneous Expenses').trim(),
        description: cleanDescription,
        amount: roundedAmount,
        paymentMethod: payload.paymentMethod || 'Cash',
        paymentStatus: payload.paymentStatus || 'paid',
        referenceNumber: cleanRef,
        vendorName: cleanVendor,
        invoiceNumber: cleanInvoice,
        invoiceUrl: payload.invoiceUrl ? payload.invoiceUrl.trim() : undefined,
        recurringExpenseId: payload.recurringExpenseId,
        billingMonth: payload.billingMonth,
        addedBy: staffUser.name,
        addedById: staffUser.id,
        updatedBy: staffUser.name,
        updatedById: staffUser.id,
        notes: payload.notes ? payload.notes.trim() : undefined,
        status: 'active',
        createdAt: now,
        updatedAt: now
      };

      this.data.expenseRecords.push(expense);
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'CREATE_EXPENSE',
        recordType: 'expense',
        recordId: expense.id,
        newValue: {
          expenseCode: expense.expenseCode,
          title: expense.title,
          date: expense.date,
          time: expense.time,
          category: expense.category,
          amount: expense.amount,
          paymentMethod: expense.paymentMethod,
          paymentStatus: expense.paymentStatus,
          vendorName: expense.vendorName,
          invoiceNumber: expense.invoiceNumber,
          referenceNumber: cleanRef
        },
        ipAddress: meta?.ipAddress,
        deviceInfo: meta?.deviceInfo
      });

      realtimeHub.broadcast({
        type: 'EXPENSE_UPDATED',
        date: expense.date,
        timestamp: now,
        meta: { expenseId: expense.id, amount: expense.amount, category: expense.category }
      });

      return expense;
    });
  }

  public async adminUpdateExpense(
    id: string,
    updates: {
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
    },
    reason: string,
    staffUser: User,
    meta?: { ipAddress?: string; deviceInfo?: string }
  ): Promise<ExpenseRecord> {
    return await this.mutex.run(async () => {
      this.data.expenseRecords = this.data.expenseRecords || [];
      const expense = this.data.expenseRecords.find((e) => e.id === id);
      if (!expense) throw new Error('Expense record not found.');
      if (expense.status === 'voided') throw new Error('Voided expense records are immutable and cannot be edited.');
      if (!reason || !reason.trim()) throw new Error('A clear modification reason is required to edit a financial record.');

      if (this.isDayClosed(expense.date)) {
        throw new Error(`Business day ${this.formatIndiaDateDisplay(expense.date)} is CLOSED. Reopen the daily closing before editing expenses from this date.`);
      }
      if (updates.date && updates.date !== expense.date && this.isDayClosed(updates.date)) {
        throw new Error(`Target date ${this.formatIndiaDateDisplay(updates.date)} is CLOSED. Cannot move expense into a closed day.`);
      }

      if (updates.amount !== undefined && (!Number.isFinite(updates.amount) || updates.amount <= 0)) {
        throw new Error('Expense amount must be greater than zero.');
      }

      const cleanRef = updates.referenceNumber !== undefined ? updates.referenceNumber.trim() || undefined : expense.referenceNumber;
      if (cleanRef && cleanRef.toLowerCase() !== (expense.referenceNumber || '').toLowerCase()) {
        const dup = this.data.expenseRecords.find(
          (e) => e.id !== id && e.status === 'active' && e.referenceNumber && e.referenceNumber.toLowerCase() === cleanRef.toLowerCase()
        );
        if (dup) {
          throw new Error(`Duplicate transaction reference "${cleanRef}" already exists on ${this.formatIndiaDateDisplay(dup.date)}.`);
        }
      }

      const oldSnapshot: Record<string, any> = {};
      const newSnapshot: Record<string, any> = {};

      const applyField = <K extends keyof ExpenseRecord>(key: K, nextVal: ExpenseRecord[K]) => {
        if (nextVal !== undefined && expense[key] !== nextVal) {
          oldSnapshot[String(key)] = expense[key] ?? null;
          newSnapshot[String(key)] = nextVal ?? null;
          expense[key] = nextVal;
        }
      };

      if (updates.date && /^\d{4}-\d{2}-\d{2}$/.test(updates.date)) applyField('date', updates.date);
      if (updates.time !== undefined) applyField('time', updates.time.trim() || expense.time);
      if (updates.title !== undefined && updates.title.trim()) applyField('title', updates.title.trim());
      if (updates.category !== undefined && updates.category.trim()) applyField('category', updates.category.trim());
      if (updates.description !== undefined && updates.description.trim()) applyField('description', updates.description.trim());
      if (updates.amount !== undefined) applyField('amount', Math.round(updates.amount * 100) / 100);
      if (updates.paymentMethod !== undefined) applyField('paymentMethod', updates.paymentMethod);
      if (updates.paymentStatus !== undefined) applyField('paymentStatus', updates.paymentStatus);
      if (updates.referenceNumber !== undefined) applyField('referenceNumber', cleanRef);
      if (updates.vendorName !== undefined) applyField('vendorName', updates.vendorName.trim() || undefined);
      if (updates.invoiceNumber !== undefined) applyField('invoiceNumber', updates.invoiceNumber.trim() || undefined);
      if (updates.invoiceUrl !== undefined) applyField('invoiceUrl', updates.invoiceUrl.trim() || undefined);
      if (updates.notes !== undefined) applyField('notes', updates.notes.trim() || undefined);

      if (Object.keys(newSnapshot).length === 0) {
        throw new Error('No changes were detected on this expense record.');
      }

      const now = new Date().toISOString();
      expense.updatedBy = staffUser.name;
      expense.updatedById = staffUser.id;
      expense.updatedAt = now;

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'UPDATE_EXPENSE',
        recordType: 'expense',
        recordId: expense.id,
        oldValue: oldSnapshot,
        newValue: newSnapshot,
        reason: reason.trim(),
        ipAddress: meta?.ipAddress,
        deviceInfo: meta?.deviceInfo
      });

      realtimeHub.broadcast({
        type: 'EXPENSE_UPDATED',
        date: expense.date,
        timestamp: now,
        meta: { expenseId: expense.id, action: 'updated' }
      });

      return expense;
    });
  }

  public async adminVoidExpense(
    id: string,
    reason: string,
    staffUser: User,
    meta?: { ipAddress?: string; deviceInfo?: string }
  ): Promise<ExpenseRecord> {
    return await this.mutex.run(async () => {
      this.data.expenseRecords = this.data.expenseRecords || [];
      const expense = this.data.expenseRecords.find((e) => e.id === id);
      if (!expense) throw new Error('Expense record not found');
      if (expense.status === 'voided') throw new Error('Expense record is already voided.');
      if (!reason || !reason.trim()) throw new Error('A reason is required to void an expense.');
      if (this.isDayClosed(expense.date)) {
        throw new Error(`Business day ${this.formatIndiaDateDisplay(expense.date)} is CLOSED. Reopen the daily closing before voiding this expense.`);
      }

      const now = new Date().toISOString();
      expense.status = 'voided';
      expense.voidReason = reason.trim();
      expense.voidedBy = staffUser.name;
      expense.voidedAt = now;
      expense.updatedBy = staffUser.name;
      expense.updatedById = staffUser.id;
      expense.notes = expense.notes
        ? `${expense.notes} | Voided by ${staffUser.name}: ${reason.trim()}`
        : `Voided by ${staffUser.name}: ${reason.trim()}`;
      expense.updatedAt = now;

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'VOID_EXPENSE',
        recordType: 'expense',
        recordId: expense.id,
        oldValue: {
          status: 'active',
          amount: expense.amount,
          title: expense.title || expense.description,
          category: expense.category
        },
        newValue: { status: 'voided', voidedBy: staffUser.name },
        reason: reason.trim(),
        ipAddress: meta?.ipAddress,
        deviceInfo: meta?.deviceInfo
      });

      realtimeHub.broadcast({
        type: 'EXPENSE_UPDATED',
        date: expense.date,
        timestamp: now,
        meta: { expenseId: expense.id, status: 'voided' }
      });

      return expense;
    });
  }

  // --- MONTHLY & RECURRING EXPENSES (Explicit Payment Confirmation Only) ---

  public adminGetRecurringExpenses(month?: string): RecurringExpenseMonthView[] {
    const today = this.getIndiaDateStr();
    const targetMonth = month && /^\d{4}-\d{2}$/.test(month) ? month : today.slice(0, 7);
    const [yr, mo] = targetMonth.split('-').map(Number);
    const maxDayInMonth = new Date(Date.UTC(yr, mo, 0)).getUTCDate();

    const templates = this.data.recurringExpenses || [];
    const activeExpenses = (this.data.expenseRecords || []).filter((e) => e.status === 'active');

    return templates
      .map((tpl): RecurringExpenseMonthView => {
        const clampedDay = Math.min(Math.max(1, tpl.dueDayOfMonth || 1), maxDayInMonth);
        const dueDate = `${targetMonth}-${String(clampedDay).padStart(2, '0')}`;

        const linked = activeExpenses.find(
          (e) =>
            e.recurringExpenseId === tpl.id &&
            (e.billingMonth === targetMonth || (!e.billingMonth && e.date.startsWith(targetMonth)))
        );

        let monthStatus: 'paid' | 'due_soon' | 'overdue' | 'upcoming' = 'upcoming';
        if (linked && this.normalizeExpensePaymentStatus(linked) === 'paid') {
          monthStatus = 'paid';
        } else if (dueDate < today) {
          monthStatus = 'overdue';
        } else {
          const remDays = Number.isFinite(Number(tpl.reminderDaysBefore)) ? Number(tpl.reminderDaysBefore) : 5;
          const reminderWindow = this.shiftYmd(dueDate, -remDays);
          monthStatus = today >= reminderWindow ? 'due_soon' : 'upcoming';
        }

        const actualPaidAmount = linked ? linked.amount : null;
        const variance = actualPaidAmount !== null ? Math.round((actualPaidAmount - tpl.expectedAmount) * 100) / 100 : null;

        return {
          ...tpl,
          month: targetMonth,
          dueDate,
          monthStatus,
          actualPaidAmount,
          variance,
          linkedExpenseId: linked?.id,
          linkedExpenseDate: linked?.date
        };
      })
      .sort((a, b) => a.dueDayOfMonth - b.dueDayOfMonth);
  }

  public async adminCreateRecurringExpense(
    payload: {
      title: string;
      category: string;
      expectedAmount: number;
      vendorName: string;
      dueDayOfMonth: number;
      paymentMethod: 'Cash' | 'UPI' | 'Bank Transfer' | 'Other';
      reminderDaysBefore?: number;
      notes?: string;
    },
    staffUser: User,
    meta?: { ipAddress?: string; deviceInfo?: string }
  ): Promise<RecurringExpense> {
    return await this.mutex.run(async () => {
      if (!payload.title || !payload.title.trim()) throw new Error('Recurring bill title is required.');
      if (!Number.isFinite(payload.expectedAmount) || payload.expectedAmount <= 0) {
        throw new Error('Expected amount must be greater than zero.');
      }
      const rawDueDay = Number(payload.dueDayOfMonth);
      const dueDay = Number.isFinite(rawDueDay) ? Math.min(31, Math.max(1, Math.round(rawDueDay))) : 1;
      const rawReminder = payload.reminderDaysBefore !== undefined && payload.reminderDaysBefore !== null
        ? Number(payload.reminderDaysBefore)
        : 5;
      const reminderDays = Number.isFinite(rawReminder) ? Math.min(20, Math.max(0, Math.round(rawReminder))) : 5;

      this.data.recurringExpenses = this.data.recurringExpenses || [];
      const now = new Date().toISOString();
      const item: RecurringExpense = {
        id: `rec_exp_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        title: payload.title.trim(),
        category: (payload.category || 'Miscellaneous Expenses').trim(),
        expectedAmount: Math.round(payload.expectedAmount * 100) / 100,
        vendorName: (payload.vendorName || '').trim() || 'General Vendor',
        dueDayOfMonth: dueDay,
        paymentMethod: payload.paymentMethod || 'UPI',
        reminderDaysBefore: reminderDays,
        isActive: true,
        notes: payload.notes ? payload.notes.trim() : undefined,
        createdBy: staffUser.name,
        updatedBy: staffUser.name,
        createdAt: now,
        updatedAt: now
      };

      this.data.recurringExpenses.push(item);
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'CREATE_RECURRING_EXPENSE',
        recordType: 'recurring_expense',
        recordId: item.id,
        newValue: {
          title: item.title,
          category: item.category,
          expectedAmount: item.expectedAmount,
          vendorName: item.vendorName,
          dueDayOfMonth: item.dueDayOfMonth
        },
        ipAddress: meta?.ipAddress,
        deviceInfo: meta?.deviceInfo
      });

      realtimeHub.broadcast({
        type: 'EXPENSE_UPDATED',
        timestamp: new Date().toISOString(),
        meta: { recurringExpenseId: item.id, action: 'created' }
      });

      return item;
    });
  }

  public async adminUpdateRecurringExpense(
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
    },
    reason: string,
    staffUser: User,
    meta?: { ipAddress?: string; deviceInfo?: string }
  ): Promise<RecurringExpense> {
    return await this.mutex.run(async () => {
      this.data.recurringExpenses = this.data.recurringExpenses || [];
      const item = this.data.recurringExpenses.find((r) => r.id === id);
      if (!item) throw new Error('Recurring expense bill not found.');
      const cleanReason = (reason || '').trim() || 'Schedule updated by admin';

      const oldVal = {
        title: item.title,
        category: item.category,
        expectedAmount: item.expectedAmount,
        vendorName: item.vendorName,
        dueDayOfMonth: item.dueDayOfMonth,
        paymentMethod: item.paymentMethod
      };

      if (payload.title !== undefined && payload.title.trim()) item.title = payload.title.trim();
      if (payload.category !== undefined && payload.category.trim()) item.category = payload.category.trim();
      if (payload.expectedAmount !== undefined) {
        if (!Number.isFinite(payload.expectedAmount) || payload.expectedAmount <= 0) {
          throw new Error('Expected amount must be greater than zero.');
        }
        item.expectedAmount = Math.round(payload.expectedAmount * 100) / 100;
      }
      if (payload.vendorName !== undefined && payload.vendorName.trim()) item.vendorName = payload.vendorName.trim();
      if (payload.dueDayOfMonth !== undefined && Number.isFinite(Number(payload.dueDayOfMonth))) {
        item.dueDayOfMonth = Math.min(31, Math.max(1, Math.round(Number(payload.dueDayOfMonth))));
      }
      if (payload.paymentMethod !== undefined) item.paymentMethod = payload.paymentMethod;
      if (payload.reminderDaysBefore !== undefined && Number.isFinite(Number(payload.reminderDaysBefore))) {
        item.reminderDaysBefore = Math.min(20, Math.max(0, Math.round(Number(payload.reminderDaysBefore))));
      }
      if (payload.notes !== undefined) item.notes = payload.notes.trim() || undefined;

      item.updatedBy = staffUser.name;
      item.updatedAt = new Date().toISOString();
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'UPDATE_RECURRING_EXPENSE',
        recordType: 'recurring_expense',
        recordId: item.id,
        oldValue: oldVal,
        newValue: {
          title: item.title,
          category: item.category,
          expectedAmount: item.expectedAmount,
          vendorName: item.vendorName,
          dueDayOfMonth: item.dueDayOfMonth,
          paymentMethod: item.paymentMethod
        },
        reason: cleanReason,
        ipAddress: meta?.ipAddress,
        deviceInfo: meta?.deviceInfo
      });

      realtimeHub.broadcast({
        type: 'EXPENSE_UPDATED',
        timestamp: new Date().toISOString(),
        meta: { recurringExpenseId: item.id, action: 'updated' }
      });

      return item;
    });
  }

  public async adminDeleteRecurringExpense(
    id: string,
    reason: string | undefined,
    staffUser: User,
    meta?: { ipAddress?: string; deviceInfo?: string }
  ): Promise<{ deletedId: string }> {
    return await this.mutex.run(async () => {
      this.data.recurringExpenses = this.data.recurringExpenses || [];
      const idx = this.data.recurringExpenses.findIndex((r) => r.id === id);
      if (idx === -1) throw new Error('Recurring expense bill not found.');
      const [removed] = this.data.recurringExpenses.splice(idx, 1);
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'DELETE_RECURRING_EXPENSE',
        recordType: 'recurring_expense',
        recordId: removed.id,
        oldValue: {
          title: removed.title,
          category: removed.category,
          expectedAmount: removed.expectedAmount,
          vendorName: removed.vendorName,
          dueDayOfMonth: removed.dueDayOfMonth
        },
        newValue: { deleted: true },
        reason: (reason || '').trim() || 'Removed recurring bill schedule',
        ipAddress: meta?.ipAddress,
        deviceInfo: meta?.deviceInfo
      });

      realtimeHub.broadcast({
        type: 'EXPENSE_UPDATED',
        timestamp: new Date().toISOString(),
        meta: { recurringExpenseId: removed.id, action: 'deleted' }
      });

      return { deletedId: removed.id };
    });
  }

  public async adminToggleRecurringExpense(
    id: string,
    isActive: boolean,
    staffUser: User,
    meta?: { ipAddress?: string; deviceInfo?: string }
  ): Promise<RecurringExpense> {
    return await this.mutex.run(async () => {
      this.data.recurringExpenses = this.data.recurringExpenses || [];
      const item = this.data.recurringExpenses.find((r) => r.id === id);
      if (!item) throw new Error('Recurring expense bill not found.');
      const oldStatus = item.isActive;
      item.isActive = Boolean(isActive);
      item.updatedBy = staffUser.name;
      item.updatedAt = new Date().toISOString();
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: isActive ? 'ACTIVATE_RECURRING_EXPENSE' : 'PAUSE_RECURRING_EXPENSE',
        recordType: 'recurring_expense',
        recordId: item.id,
        oldValue: { isActive: oldStatus },
        newValue: { isActive: item.isActive },
        ipAddress: meta?.ipAddress,
        deviceInfo: meta?.deviceInfo
      });

      realtimeHub.broadcast({
        type: 'EXPENSE_UPDATED',
        timestamp: new Date().toISOString(),
        meta: { recurringExpenseId: item.id, action: isActive ? 'activated' : 'paused' }
      });

      return item;
    });
  }

  public async adminConfirmRecurringExpensePayment(
    id: string,
    payload: {
      month: string; // "YYYY-MM"
      actualAmount: number;
      paymentDate: string; // "YYYY-MM-DD"
      paymentTime?: string;
      paymentMethod: 'Cash' | 'UPI' | 'Bank Transfer' | 'Other';
      referenceNumber?: string;
      invoiceNumber?: string;
      invoiceUrl?: string;
      notes?: string;
    },
    staffUser: User,
    meta?: { ipAddress?: string; deviceInfo?: string }
  ): Promise<{ recurring: RecurringExpense; expense: ExpenseRecord }> {
    return await this.mutex.run(async () => {
      this.data.recurringExpenses = this.data.recurringExpenses || [];
      const item = this.data.recurringExpenses.find((r) => r.id === id);
      if (!item) throw new Error('Recurring expense bill not found.');

      const targetMonth = payload.month && /^\d{4}-\d{2}$/.test(payload.month) ? payload.month : this.getIndiaDateStr().slice(0, 7);
      const alreadyPaid = (this.data.expenseRecords || []).find(
        (e) => e.status === 'active' && e.recurringExpenseId === item.id && e.billingMonth === targetMonth
      );
      if (alreadyPaid) {
        throw new Error(`"${item.title}" is already marked paid for ${targetMonth} (${alreadyPaid.expenseCode || alreadyPaid.id}).`);
      }

      const expense = await this.adminCreateExpense(
        {
          date: payload.paymentDate || this.getIndiaDateStr(),
          time: payload.paymentTime || this.getIndiaTime24Str(),
          title: `${item.title} (${targetMonth})`,
          category: item.category,
          description: `${item.title} — Monthly bill for ${targetMonth}`,
          amount: payload.actualAmount,
          paymentMethod: payload.paymentMethod || item.paymentMethod,
          paymentStatus: 'paid',
          referenceNumber: payload.referenceNumber,
          vendorName: item.vendorName,
          invoiceNumber: payload.invoiceNumber,
          invoiceUrl: payload.invoiceUrl,
          recurringExpenseId: item.id,
          billingMonth: targetMonth,
          notes: payload.notes || item.notes
        },
        staffUser,
        meta
      );

      item.lastPaidMonth = targetMonth;
      item.lastPaidAmount = expense.amount;
      item.lastPaidAt = expense.createdAt;
      item.lastExpenseId = expense.id;
      item.updatedBy = staffUser.name;
      item.updatedAt = new Date().toISOString();
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'CONFIRM_RECURRING_PAYMENT',
        recordType: 'recurring_expense',
        recordId: item.id,
        oldValue: { month: targetMonth, expectedAmount: item.expectedAmount, status: 'unpaid' },
        newValue: {
          month: targetMonth,
          actualAmount: expense.amount,
          variance: Math.round((expense.amount - item.expectedAmount) * 100) / 100,
          expenseId: expense.id,
          paymentMethod: expense.paymentMethod
        },
        reason: `Explicitly confirmed monthly bill payment for ${targetMonth}`,
        ipAddress: meta?.ipAddress,
        deviceInfo: meta?.deviceInfo
      });

      return { recurring: item, expense };
    });
  }

  // Comprehensive Financial Summary
  public adminGetFinancialSummary(period: 'today' | 'yesterday' | 'this_week' | 'this_month' | 'custom', customStart?: string, customEnd?: string): any {
    const today = this.getIndiaDateStr();
    let startDate = today;
    let endDate = today;

    if (period === 'yesterday') {
      const y = new Date();
      y.setDate(y.getDate() - 1);
      startDate = y.toISOString().split('T')[0];
      endDate = startDate;
    } else if (period === 'this_week') {
      const w = new Date();
      w.setDate(w.getDate() - 7);
      startDate = w.toISOString().split('T')[0];
      endDate = today;
    } else if (period === 'this_month') {
      const m = new Date();
      m.setDate(1);
      startDate = m.toISOString().split('T')[0];
      endDate = today;
    } else if (period === 'custom' && customStart && customEnd) {
      startDate = customStart;
      endDate = customEnd;
    }

    const filteredBookings = this.data.bookings.filter((b) => b.date >= startDate && b.date <= endDate);
    const validBookings = filteredBookings.filter((b) => b.status !== 'Cancelled' && b.status !== 'Rejected');

    const gamingRevenue = validBookings.reduce((sum, b) => sum + (b.pricing?.gamingTotal || 0), 0);
    const snacksRevenue = validBookings.reduce((sum, b) => sum + (b.pricing?.snacksTotal || 0), 0);
    const periodOffline = (this.data.offlineDailyRevenues || []).filter(
      (e) => e.date >= startDate && e.date <= endDate
    );
    const offlineRevenue = periodOffline.reduce((sum, e) => sum + (e.amount || 0), 0);
    const grossRevenue = gamingRevenue + snacksRevenue + offlineRevenue;

    let cashReceived = 0;
    let upiReceived = 0;
    let totalRefunds = 0;

    (this.data.paymentRecords || []).forEach((p) => {
      const pDate = p.recordedAt.split('T')[0];
      if (pDate >= startDate && pDate <= endDate) {
        if (p.paymentStatus === 'refunded') {
          totalRefunds += p.amount;
        } else if (p.paymentMethod === 'cash') {
          cashReceived += p.amount;
        } else if (p.paymentMethod === 'upi') {
          upiReceived += p.amount;
        }
      }
    });

    periodOffline.forEach((e) => {
      if (e.paymentMethod === 'cash') {
        cashReceived += e.amount;
      } else if (e.paymentMethod === 'upi') {
        upiReceived += e.amount;
      }
    });

    const activeExpenses = (this.data.expenseRecords || []).filter(
      (e) => e.status === 'active' && e.date >= startDate && e.date <= endDate
    );
    const totalExpenses = activeExpenses.reduce((sum, e) => sum + e.amount, 0);

    const netResult = grossRevenue - totalRefunds - totalExpenses;

    const outstandingPayments = validBookings.reduce((sum, b) => {
      const paid = b.amountPaid || 0;
      const rem = Math.max(0, b.pricing.grandTotal - paid);
      return sum + rem;
    }, 0);

    return {
      period,
      startDate,
      endDate,
      gamingRevenue,
      snacksRevenue,
      offlineRevenue,
      grossRevenue,
      totalRefunds,
      totalExpenses,
      netResult,
      cashReceived,
      upiReceived,
      outstandingPayments
    };
  }

  public adminGetLiveFloor(): any[] {
    const today = this.getIndiaDateStr();
    const stations = this.data.equipmentStations;
    const nowTime = new Date();

    return stations.map((st) => {
      // Find active or upcoming booking today
      const activeBooking = this.data.bookings.find((b) => {
        if (b.stationId !== st.id || b.date !== today) return false;
        return b.status === 'Playing' || b.sessionStatus === 'active';
      });

      const upcomingBooking = !activeBooking
        ? this.data.bookings.find((b) => {
            if (b.stationId !== st.id || b.date !== today) return false;
            return b.status === 'Confirmed' || b.status === 'Customer Arrived';
          })
        : undefined;

      let floorStatus = 'AVAILABLE';
      if (st.status === 'maintenance') {
        floorStatus = 'MAINTENANCE';
      } else if (st.status === 'offline' || !st.isActive) {
        floorStatus = 'OFFLINE';
      } else if (activeBooking) {
        floorStatus = 'CUSTOMER PLAYING';
      } else if (upcomingBooking) {
        floorStatus = 'RESERVED';
      }

      let remainingSeconds = 0;
      let isSessionEnded = false;
      if (activeBooking && activeBooking.sessionEndTime) {
        const diffMs = new Date(activeBooking.sessionEndTime).getTime() - nowTime.getTime();
        remainingSeconds = Math.max(0, Math.floor(diffMs / 1000));
        isSessionEnded = remainingSeconds === 0;
      }

      return {
        stationId: st.id,
        name: st.name,
        type: st.type,
        experienceId: st.experienceId,
        status: floorStatus,
        hardwareSpecs: st.hardwareSpecs,
        activeBooking: activeBooking
          ? {
              id: activeBooking.id,
              bookingCode: activeBooking.bookingCode,
              customerName: activeBooking.customerName,
              customerPhone: activeBooking.customerPhone,
              gameName: activeBooking.gameName,
              startTime: activeBooking.startTime,
              endTime: activeBooking.endTime,
              sessionStartTime: activeBooking.sessionStartTime,
              sessionEndTime: activeBooking.sessionEndTime,
              remainingSeconds,
              isSessionEnded,
              playersCount: activeBooking.playersCount
            }
          : null,
        upcomingBooking: upcomingBooking
          ? {
              id: upcomingBooking.id,
              bookingCode: upcomingBooking.bookingCode,
              customerName: upcomingBooking.customerName,
              gameName: upcomingBooking.gameName,
              startTime: upcomingBooking.startTime,
              endTime: upcomingBooking.endTime
            }
          : null
      };
    });
  }

  public getPublicLiveStatus(): PublicLiveZoneStatus[] {
    const floor = this.adminGetLiveFloor();
    const experiences = (this.data.gamingExperiences || []).filter((e) => e.isActive !== false);
    return experiences.map((exp) => {
      const zoneStations = floor.filter((s) => s.experienceId === exp.id);
      let availableNow = 0;
      let occupiedNow = 0;
      let reservedNow = 0;
      let offlineOrMaintenance = 0;
      zoneStations.forEach((s) => {
        if (s.status === 'AVAILABLE') availableNow += 1;
        else if (s.status === 'CUSTOMER PLAYING') occupiedNow += 1;
        else if (s.status === 'RESERVED') reservedNow += 1;
        else offlineOrMaintenance += 1;
      });
      const totalStations = zoneStations.length;
      const onlineStations = Math.max(0, totalStations - offlineOrMaintenance);
      return {
        experienceId: exp.id,
        experienceName: exp.name,
        totalStations,
        onlineStations,
        availableNow,
        occupiedNow,
        reservedNow,
        offlineOrMaintenance
      };
    });
  }

  public adminGetCalendarBookings(startDate?: string, endDate?: string): Booking[] {
    let list = this.data.bookings.filter((b) => b.status !== 'Cancelled' && b.status !== 'Rejected');
    if (startDate && endDate) {
      list = list.filter((b) => b.date >= startDate && b.date <= endDate);
    }
    return list;
  }

  public adminGetCustomers(searchQuery?: string): Customer[] {
    const customerMap = new Map<string, Customer>();

    // First seed from registered customers so password status, credits, and zero-booking signups appear
    (this.data.customers || []).forEach((cust) => {
      const normPhone = this.normalizeCustomerPhone(cust.phone);
      if (!normPhone) return;
      const safe = this.sanitizeCustomer(cust);
      customerMap.set(normPhone, {
        ...safe,
        phone: normPhone,
        totalBookings: 0,
        completedBookings: 0,
        cancelledBookings: 0,
        totalSpent: 0
      });
    });

    // Aggregate bookings by normalized phone
    (this.data.bookings || []).forEach((b) => {
      const normPhone = this.normalizeCustomerPhone(b.customerPhone);
      if (!normPhone) return;

      const existing = customerMap.get(normPhone);
      const isCompleted = b.status === 'Completed';
      const isCancelled = b.status === 'Cancelled' || b.status === 'Rejected';
      const spent = b.pricing?.grandTotal || 0;

      if (!existing) {
        customerMap.set(normPhone, {
          id: b.customerId || `cust_${normPhone}`,
          name: b.customerName,
          phone: normPhone,
          email: b.customerEmail,
          nitroCredits: 0,
          lifetimeCredits: 0,
          hasPassword: false,
          hasSecurityQuestion: false,
          mustChangePassword: false,
          totalBookings: 1,
          completedBookings: isCompleted ? 1 : 0,
          cancelledBookings: isCancelled ? 1 : 0,
          totalSpent: !isCancelled ? spent : 0,
          firstVisit: b.date,
          lastVisit: b.date,
          createdAt: b.createdAt
        });
      } else {
        if (!existing.name && b.customerName) existing.name = b.customerName;
        if (!existing.email && b.customerEmail) existing.email = b.customerEmail;
        existing.totalBookings = (existing.totalBookings || 0) + 1;
        if (isCompleted) existing.completedBookings = (existing.completedBookings || 0) + 1;
        if (isCancelled) existing.cancelledBookings = (existing.cancelledBookings || 0) + 1;
        if (!isCancelled) existing.totalSpent = (existing.totalSpent || 0) + spent;
        if (b.date && (!existing.lastVisit || b.date > existing.lastVisit)) existing.lastVisit = b.date;
        if (b.date && (!existing.firstVisit || b.date < existing.firstVisit)) existing.firstVisit = b.date;
      }
    });

    let customers = Array.from(customerMap.values());
    if (searchQuery && searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      customers = customers.filter(
        (c) =>
          (c.name || '').toLowerCase().includes(q) ||
          c.phone.includes(q) ||
          (c.email && c.email.toLowerCase().includes(q))
      );
    }

    return customers.sort((a, b) => {
      const blockDiff = Number(Boolean(b.bookingBlocked)) - Number(Boolean(a.bookingBlocked));
      if (blockDiff !== 0) return blockDiff;
      const spentDiff = (b.totalSpent || 0) - (a.totalSpent || 0);
      if (spentDiff !== 0) return spentDiff;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }

  public adminGetCustomerHistory(phoneOrId: string): Booking[] {
    const cleanPhone = phoneOrId.replace(/\D/g, '');
    return this.data.bookings
      .filter((b) => b.customerId === phoneOrId || (cleanPhone.length >= 10 && b.customerPhone.includes(cleanPhone)))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  public async adminUpdateExperience(
    id: string,
    updates: Partial<GamingExperience>,
    staffUser: User
  ): Promise<GamingExperience> {
    return await this.mutex.run(async () => {
      const exp = this.data.gamingExperiences.find((e) => e.id === id);
      if (!exp) throw new Error('Experience not found');

      const oldVal = { ...exp };
      Object.assign(exp, updates, { updatedAt: new Date().toISOString() });

      if (updates.basePrice !== undefined && Number.isFinite(Number(updates.basePrice))) {
        const numericRate = Number(updates.basePrice);
        exp.basePrice = numericRate;
        if (!exp.pricingReference) {
          exp.pricingReference = {
            amount: numericRate,
            unit: 'player / hour',
            formatted: `₹${numericRate} / player / hour`
          };
        } else {
          exp.pricingReference.amount = numericRate;
          exp.pricingReference.formatted = `₹${numericRate} / ${exp.pricingReference.unit || 'player / hour'}`;
        }
      }

      if (updates.stationCount !== undefined && Number.isFinite(Number(updates.stationCount))) {
        exp.stationCount = Number(updates.stationCount);
        exp.availableEquipmentCount = Number(updates.stationCount);
      }

      if (Array.isArray(updates.highlights)) {
        exp.highlights = updates.highlights;
        exp.features = updates.highlights;
      }

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'UPDATE_EXPERIENCE',
        recordType: 'settings',
        recordId: exp.id,
        oldValue: oldVal,
        newValue: exp
      });

      realtimeHub.broadcast({
        type: 'EXPERIENCES_UPDATED',
        experienceId: exp.id,
        timestamp: new Date().toISOString()
      });

      realtimeHub.broadcast({
        type: 'AVAILABILITY_INVALIDATED',
        experienceId: exp.id,
        timestamp: new Date().toISOString()
      });

      return exp;
    });
  }

  public async adminToggleExperienceActive(
    id: string,
    isActive: boolean,
    staffUser: User
  ): Promise<GamingExperience> {
    return await this.mutex.run(async () => {
      const exp = this.data.gamingExperiences.find((e) => e.id === id);
      if (!exp) throw new Error('Experience not found');

      exp.isActive = isActive;
      exp.updatedAt = new Date().toISOString();
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: isActive ? 'REACTIVATE_EXPERIENCE' : 'DEACTIVATE_EXPERIENCE',
        recordType: 'settings',
        recordId: exp.id,
        newValue: { isActive }
      });

      realtimeHub.broadcast({
        type: 'EXPERIENCES_UPDATED',
        experienceId: exp.id,
        timestamp: new Date().toISOString(),
        meta: { isActive }
      });

      realtimeHub.broadcast({
        type: 'AVAILABILITY_INVALIDATED',
        experienceId: exp.id,
        timestamp: new Date().toISOString()
      });

      return exp;
    });
  }

  public async adminAddGame(gameData: Omit<GameItem, 'id' | 'createdAt' | 'updatedAt'>, staffUser: User): Promise<GameItem> {
    return await this.mutex.run(async () => {
      const rawAdj = Number(gameData.hourlyPriceAdjustment);
      const sanitizedAdj = Number.isFinite(rawAdj)
        ? Math.max(-5000, Math.min(5000, Math.round(rawAdj)))
        : 0;
      const newGame: GameItem = {
        id: `game_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        ...gameData,
        hourlyPriceAdjustment: sanitizedAdj,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      this.data.games.push(newGame);
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'ADD_GAME',
        recordType: 'game',
        recordId: newGame.id,
        newValue: { name: newGame.name, platform: newGame.platform, hourlyPriceAdjustment: sanitizedAdj }
      });

      realtimeHub.broadcast({
        type: 'GAMES_UPDATED',
        timestamp: new Date().toISOString()
      });

      return newGame;
    });
  }

  public async adminUpdateGame(id: string, updates: Partial<GameItem>, staffUser: User): Promise<GameItem> {
    return await this.mutex.run(async () => {
      const game = this.data.games.find((g) => g.id === id);
      if (!game) throw new Error('Game not found');

      const oldVal = { ...game };
      const sanitizedUpdates: Partial<GameItem> = { ...updates };
      if ('hourlyPriceAdjustment' in sanitizedUpdates) {
        const rawAdj = Number(sanitizedUpdates.hourlyPriceAdjustment);
        sanitizedUpdates.hourlyPriceAdjustment = Number.isFinite(rawAdj)
          ? Math.max(-5000, Math.min(5000, Math.round(rawAdj)))
          : 0;
      }
      Object.assign(game, sanitizedUpdates, { updatedAt: new Date().toISOString() });
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'UPDATE_GAME',
        recordType: 'game',
        recordId: game.id,
        oldValue: oldVal,
        newValue: game
      });

      realtimeHub.broadcast({
        type: 'GAMES_UPDATED',
        timestamp: new Date().toISOString()
      });

      return game;
    });
  }

  public async adminToggleGameActive(id: string, isActive: boolean, staffUser: User, hiddenReason?: string): Promise<GameItem> {
    return await this.mutex.run(async () => {
      const game = this.data.games.find((g) => g.id === id);
      if (!game) throw new Error('Game not found');

      game.isActive = isActive;
      if (isActive) {
        game.hiddenReason = undefined;
      } else if (typeof hiddenReason === 'string' && hiddenReason.trim()) {
        game.hiddenReason = hiddenReason.trim();
      }
      game.updatedAt = new Date().toISOString();
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: isActive ? 'REACTIVATE_GAME' : 'DEACTIVATE_GAME',
        recordType: 'game',
        recordId: game.id,
        newValue: { isActive, hiddenReason: game.hiddenReason }
      });

      realtimeHub.broadcast({
        type: 'GAMES_UPDATED',
        timestamp: new Date().toISOString()
      });

      return game;
    });
  }

  public async adminArchiveGame(id: string, staffUser: User, reason?: string): Promise<GameItem> {
    return await this.mutex.run(async () => {
      const game = this.data.games.find((g) => g.id === id);
      if (!game) throw new Error('Game not found');

      const now = new Date().toISOString();
      game.isArchived = true;
      game.isActive = false;
      game.archivedAt = now;
      if (reason?.trim()) game.hiddenReason = reason.trim();
      game.updatedAt = now;
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'ARCHIVE_GAME',
        recordType: 'game',
        recordId: game.id,
        oldValue: { name: game.name },
        newValue: { isArchived: true, reason: game.hiddenReason }
      });

      realtimeHub.broadcast({
        type: 'GAMES_UPDATED',
        timestamp: now
      });

      return game;
    });
  }

  public async adminAddSnack(snackData: Omit<SnackBeverageItem, 'id' | 'createdAt' | 'updatedAt'>, staffUser: User): Promise<SnackBeverageItem> {
    return await this.mutex.run(async () => {
      const newSnack: SnackBeverageItem = {
        id: `snack_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        ...snackData,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      this.data.snacksAndBeverages.push(newSnack);
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'ADD_SNACK',
        recordType: 'snack',
        recordId: newSnack.id,
        newValue: { name: newSnack.name, price: newSnack.price }
      });

      realtimeHub.broadcast({
        type: 'SNACKS_UPDATED',
        timestamp: new Date().toISOString()
      });

      return newSnack;
    });
  }

  public async adminUpdateSnack(id: string, updates: Partial<SnackBeverageItem>, staffUser: User): Promise<SnackBeverageItem> {
    return await this.mutex.run(async () => {
      const snack = this.data.snacksAndBeverages.find((s) => s.id === id);
      if (!snack) throw new Error('Snack item not found');

      const oldVal = { ...snack };
      Object.assign(snack, updates, { updatedAt: new Date().toISOString() });
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'UPDATE_SNACK',
        recordType: 'snack',
        recordId: snack.id,
        oldValue: oldVal,
        newValue: snack
      });

      realtimeHub.broadcast({
        type: 'SNACKS_UPDATED',
        timestamp: new Date().toISOString()
      });

      return snack;
    });
  }

  public async adminToggleSnackActive(id: string, isAvailable: boolean, staffUser: User, hiddenReason?: string): Promise<SnackBeverageItem> {
    return await this.mutex.run(async () => {
      const snack = this.data.snacksAndBeverages.find((s) => s.id === id);
      if (!snack) throw new Error('Snack item not found');

      snack.isAvailable = isAvailable;
      if (isAvailable) {
        snack.hiddenReason = undefined;
      } else if (typeof hiddenReason === 'string' && hiddenReason.trim()) {
        snack.hiddenReason = hiddenReason.trim();
      }
      snack.updatedAt = new Date().toISOString();
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: isAvailable ? 'REACTIVATE_SNACK' : 'DEACTIVATE_SNACK',
        recordType: 'snack',
        recordId: snack.id,
        newValue: { isAvailable, hiddenReason: snack.hiddenReason }
      });

      realtimeHub.broadcast({
        type: 'SNACKS_UPDATED',
        timestamp: new Date().toISOString()
      });

      return snack;
    });
  }

  public async adminArchiveSnack(id: string, staffUser: User, reason?: string): Promise<SnackBeverageItem> {
    return await this.mutex.run(async () => {
      const snack = this.data.snacksAndBeverages.find((s) => s.id === id);
      if (!snack) throw new Error('Snack item not found');

      const now = new Date().toISOString();
      snack.isArchived = true;
      snack.isAvailable = false;
      snack.archivedAt = now;
      if (reason?.trim()) snack.hiddenReason = reason.trim();
      snack.updatedAt = now;
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'ARCHIVE_SNACK',
        recordType: 'snack',
        recordId: snack.id,
        oldValue: { name: snack.name },
        newValue: { isArchived: true, reason: snack.hiddenReason }
      });

      realtimeHub.broadcast({
        type: 'SNACKS_UPDATED',
        timestamp: now
      });

      return snack;
    });
  }

  public async adminUpdateEquipmentStatus(id: string, status: 'available' | 'maintenance' | 'reserved' | 'offline', staffUser: User): Promise<EquipmentStation> {
    return await this.mutex.run(async () => {
      const allowed: Array<'available' | 'maintenance' | 'reserved' | 'offline'> = ['available', 'maintenance', 'reserved', 'offline'];
      if (!allowed.includes(status)) {
        throw new Error(`Invalid station status "${status}".`);
      }

      const station = this.data.equipmentStations.find((s) => s.id === id);
      if (!station) throw new Error('Equipment station not found');

      // Prevent setting offline/maintenance while a customer session is actively playing on this station
      if (status === 'offline' || status === 'maintenance') {
        const today = this.getIndiaDateStr();
        const activeSession = this.data.bookings.find(
          (b) => b.stationId === station.id && b.date === today && (b.status === 'Playing' || b.sessionStatus === 'active')
        );
        if (activeSession) {
          throw new Error(
            `Cannot set ${station.name} to ${status} while ${activeSession.customerName} (${activeSession.bookingCode}) has an active session.`
          );
        }
      }

      const oldStatus = station.status;
      const oldActive = station.isActive;
      station.status = status;
      station.isActive = status !== 'offline';
      station.updatedAt = new Date().toISOString();
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'UPDATE_EQUIPMENT_STATUS',
        recordType: 'equipment',
        recordId: station.id,
        oldValue: { status: oldStatus, isActive: oldActive },
        newValue: { status, isActive: station.isActive }
      });

      realtimeHub.broadcast({
        type: 'STATION_STATUS_CHANGED',
        stationId: station.id,
        timestamp: station.updatedAt,
        meta: { status, isActive: station.isActive }
      });

      realtimeHub.broadcast({
        type: 'AVAILABILITY_INVALIDATED',
        timestamp: station.updatedAt
      });

      return station;
    });
  }

  public async adminUpdatePricingTier(id: string, updates: Partial<PricingTier>, staffUser: User): Promise<PricingTier> {
    return await this.mutex.run(async () => {
      const tier = this.data.pricingTiers.find((p) => p.id === id);
      if (!tier) throw new Error('Pricing tier not found');

      const oldVal = { ...tier };
      const normalizedUpdates: Partial<PricingTier> = { ...updates };
      if (updates.price !== undefined && updates.ratePerUnit === undefined && Number.isFinite(Number(updates.price))) {
        normalizedUpdates.ratePerUnit = Number(updates.price);
        normalizedUpdates.price = Number(updates.price);
      } else if (updates.ratePerUnit !== undefined && updates.price === undefined && Number.isFinite(Number(updates.ratePerUnit))) {
        normalizedUpdates.price = Number(updates.ratePerUnit);
        normalizedUpdates.ratePerUnit = Number(updates.ratePerUnit);
      }
      if (updates.durationMinutes !== undefined && Number.isFinite(Number(updates.durationMinutes))) {
        normalizedUpdates.durationMinutes = Number(updates.durationMinutes);
      }

      Object.assign(tier, normalizedUpdates, { updatedAt: new Date().toISOString() });

      const exp = this.data.gamingExperiences.find((e) => e.id === tier.experienceId);
      const updatedRate = normalizedUpdates.ratePerUnit ?? normalizedUpdates.price;
      if (exp && updatedRate !== undefined) {
        const expActiveTiers = this.data.pricingTiers.filter((p) => p.experienceId === exp.id && p.isActive);
        const primaryTier =
          expActiveTiers.sort((a, b) => (a.price ?? a.ratePerUnit) - (b.price ?? b.ratePerUnit))[0] || tier;
        const primaryRate = primaryTier.price ?? primaryTier.ratePerUnit;
        const unitLabel = primaryTier.unitLabel || (primaryTier.durationMinutes === 30 ? 'player / 30 mins' : 'player / hour');
        exp.basePrice = primaryRate;
        exp.pricingReference = {
          amount: primaryRate,
          unit: unitLabel,
          formatted: `₹${primaryRate} / ${unitLabel}`
        };
        exp.updatedAt = new Date().toISOString();
      }

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'UPDATE_PRICING',
        recordType: 'pricing',
        recordId: tier.id,
        oldValue: oldVal,
        newValue: tier
      });

      const nowIso = new Date().toISOString();
      realtimeHub.broadcast({
        type: 'PRICING_UPDATED',
        experienceId: tier.experienceId,
        timestamp: nowIso
      });

      realtimeHub.broadcast({
        type: 'EXPERIENCES_UPDATED',
        experienceId: tier.experienceId,
        timestamp: nowIso
      });

      realtimeHub.broadcast({
        type: 'AVAILABILITY_INVALIDATED',
        experienceId: tier.experienceId,
        timestamp: nowIso
      });

      return tier;
    });
  }

  public adminGetUsers(): Omit<User, 'passwordHash' | 'salt' | 'mfaSecret' | 'mfaPendingSecret' | 'mfaRecoveryCodeHashes'>[] {
    return (this.data.users || []).map((u) => this.sanitizeAdminUser(u));
  }

  private getRoleRank(roleId?: string): number {
    const id = (roleId || '').toLowerCase();
    if (id === 'role_super_admin') return 100;
    if (id === 'role_admin') return 80;
    if (id === 'role_manager') return 60;
    if (id === 'role_operations' || id === 'role_finance' || id === 'role_staff' || id === 'role_desk') return 40;
    if (id === 'role_viewer' || id === 'role_readonly') return 20;
    return 35;
  }

  public async adminCreateUser(userData: {
    username: string;
    name: string;
    email: string;
    phone: string;
    passwordPlain: string;
    roleId: string;
    permissions: AdminPermission[];
  }, staffUser: User): Promise<Omit<User, 'passwordHash' | 'salt' | 'mfaSecret' | 'mfaPendingSecret' | 'mfaRecoveryCodeHashes'>> {
    return await this.mutex.run(async () => {
      const cleanUsername = userData.username.trim().toLowerCase();
      const existing = this.data.users.find(
        (u) => u.username.toLowerCase() === cleanUsername || (u.email && u.email.toLowerCase() === userData.email.trim().toLowerCase())
      );
      if (existing) {
        throw new Error('A user with this username or email already exists.');
      }

      const roleId = userData.roleId || 'role_operations';
      const actorRank = this.getRoleRank(staffUser.roleId);
      const targetRoleRank = this.getRoleRank(roleId);

      if (roleId === 'role_super_admin' && staffUser.roleId !== 'role_super_admin') {
        throw new Error('Only an existing Super Admin can assign the Super Admin role.');
      }
      if (staffUser.roleId !== 'role_super_admin' && targetRoleRank >= actorRank) {
        throw new Error('You cannot create an account with a role equal to or higher than your own.');
      }

      const roleObj = (this.data.permissionRoles || []).find((r) => r.id === roleId);
      const roleName = roleObj ? roleObj.name : 'Staff';

      const minPassLength = this.data.securitySettings?.passwordMinLength || 8;
      const strength = validateAdminPasswordPolicy(userData.passwordPlain, minPassLength, [
        cleanUsername,
        userData.email?.split('@')[0],
        userData.phone
      ]);
      if (!strength.valid) {
        throw new Error(strength.reason || `Password must be at least ${minPassLength} characters with uppercase, lowercase, number, and symbol.`);
      }

      const actorPerms = new Set(this.resolveUserPermissions(staffUser));
      const sanitizedOverrides = (userData.permissions || []).filter((p) => {
        if (staffUser.roleId === 'role_super_admin') return true;
        if (p === '*' || p === 'MANAGE_SECURITY_SETTINGS' || p === 'MANAGE_ROLES') return false;
        return actorPerms.has('*') || actorPerms.has(p);
      });

      const salt = '';
      const passwordHash = await hashPasswordArgon2id(userData.passwordPlain);
      const now = new Date().toISOString();

      const newUser: User = {
        id: `usr_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        username: cleanUsername,
        name: userData.name.trim(),
        fullName: (userData as any).fullName || userData.name.trim(),
        email: userData.email.trim(),
        phone: userData.phone.trim(),
        passwordHash,
        salt,
        roleId,
        role: roleName,
        permissions: [],
        customPermissionsOverride: sanitizedOverrides,
        status: 'active',
        isActive: true,
        createdBy: staffUser.name,
        createdAt: now,
        updatedAt: now
      };

      newUser.permissions = this.resolveUserPermissions(newUser);

      this.data.users.push(newUser);
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'CREATE_USER',
        recordType: 'user',
        recordId: newUser.id,
        newValue: { username: newUser.username, name: newUser.name, roleId: newUser.roleId }
      });

      this.recordSecurityEvent({
        severity: 'info',
        category: 'access_control',
        action: 'CREATE_ADMIN_USER',
        actorId: staffUser.id,
        actorName: staffUser.name,
        summary: `${staffUser.name} created staff account "${newUser.username}" (${roleName}).`
      });

      return this.sanitizeAdminUser(newUser);
    });
  }

  public async adminUpdateUser(id: string, updates: Partial<User>, staffUser: User): Promise<Omit<User, 'passwordHash' | 'salt' | 'mfaSecret' | 'mfaPendingSecret' | 'mfaRecoveryCodeHashes'>> {
    return await this.mutex.run(async () => {
      const user = this.data.users.find((u) => u.id === id);
      if (!user) throw new Error('User not found');

      // Super Admin protection
      if (user.roleId === 'role_super_admin' && updates.roleId && updates.roleId !== 'role_super_admin') {
        const superAdminCount = this.data.users.filter((u) => u.roleId === 'role_super_admin' && u.isActive).length;
        if (superAdminCount <= 1) {
          throw new Error('Cannot demote the final Super Admin. At least one active Super Admin is required.');
        }
      }

      if (updates.roleId === 'role_super_admin' && staffUser.roleId !== 'role_super_admin') {
        throw new Error('Only a Super Admin can promote a user to Super Admin.');
      }

      if (user.roleId === 'role_super_admin' && staffUser.roleId !== 'role_super_admin') {
        throw new Error('Only a Super Admin can modify a Super Admin account.');
      }

      const actorRank = this.getRoleRank(staffUser.roleId);
      const targetRank = this.getRoleRank(user.roleId);
      if (staffUser.roleId !== 'role_super_admin' && user.id !== staffUser.id && targetRank >= actorRank) {
        throw new Error('You cannot modify an account with a role equal to or higher than your own.');
      }
      if (updates.roleId && staffUser.roleId !== 'role_super_admin' && this.getRoleRank(updates.roleId) >= actorRank) {
        throw new Error('You cannot assign a role equal to or higher than your own.');
      }

      // Strict allowlist to prevent mass assignment of credentials, MFA secrets, or wildcard overrides
      if (typeof updates.name === 'string' && updates.name.trim()) user.name = updates.name.trim();
      if (typeof updates.fullName === 'string' && updates.fullName.trim()) user.fullName = updates.fullName.trim();
      if (typeof updates.email === 'string') user.email = updates.email.trim();
      if (typeof updates.phone === 'string') user.phone = updates.phone.trim();
      if (typeof updates.roleId === 'string' && updates.roleId.trim()) {
        user.roleId = updates.roleId.trim();
        const rObj = (this.data.permissionRoles || []).find((r) => r.id === user.roleId);
        if (rObj) user.role = rObj.name;
      }
      if (Array.isArray(updates.customPermissionsOverride)) {
        const actorPerms = new Set(this.resolveUserPermissions(staffUser));
        user.customPermissionsOverride = updates.customPermissionsOverride.filter((p) => {
          if (staffUser.roleId === 'role_super_admin') return true;
          if (p === '*' || p === 'MANAGE_SECURITY_SETTINGS' || p === 'MANAGE_ROLES') return false;
          return actorPerms.has('*') || actorPerms.has(p);
        });
      }
      user.updatedAt = new Date().toISOString();
      user.permissions = this.resolveUserPermissions(user);
      await this.persist();

      // Realtime update for affected sessions
      for (const [, sess] of this.activeSessions.entries()) {
        if (sess.user.id === user.id) {
          sess.user = { ...user };
        }
      }

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'UPDATE_USER',
        recordType: 'user',
        recordId: user.id,
        newValue: { name: user.name, roleId: user.roleId, permissions: user.permissions }
      });

      this.recordSecurityEvent({
        severity: 'warning',
        category: 'access_control',
        action: 'ADMIN_USER_UPDATED',
        actorId: staffUser.id,
        actorName: staffUser.name,
        summary: `${staffUser.name} updated role/permissions for ${user.name} (${user.role || user.roleId}).`
      });

      return this.sanitizeAdminUser(user);
    });
  }

  public async adminToggleUserActive(id: string, isActive: boolean, staffUser: User): Promise<Omit<User, 'passwordHash' | 'salt' | 'mfaSecret' | 'mfaPendingSecret' | 'mfaRecoveryCodeHashes'>> {
    return await this.mutex.run(async () => {
      const user = this.data.users.find((u) => u.id === id);
      if (!user) throw new Error('User not found');

      if (user.roleId === 'role_super_admin' && !isActive) {
        const superAdminCount = this.data.users.filter((u) => u.roleId === 'role_super_admin' && u.isActive).length;
        if (superAdminCount <= 1) {
          throw new Error('Cannot deactivate the final Super Admin. At least one active Super Admin is required.');
        }
      }

      if (user.roleId === 'role_super_admin' && staffUser.roleId !== 'role_super_admin') {
        throw new Error('Only a Super Admin can modify another Super Admin status.');
      }
      if (staffUser.roleId !== 'role_super_admin' && this.getRoleRank(user.roleId) >= this.getRoleRank(staffUser.roleId)) {
        throw new Error('You cannot change the status of an account with a role equal to or higher than your own.');
      }

      user.isActive = isActive;
      user.status = isActive ? 'active' : 'inactive';
      user.updatedAt = new Date().toISOString();

      if (!isActive) {
        this.revokeAllSessionsForUser(user.id);
      }

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: isActive ? 'REACTIVATE_USER' : 'DEACTIVATE_USER',
        recordType: 'user',
        recordId: user.id,
        newValue: { isActive, status: user.status }
      });

      this.recordSecurityEvent({
        severity: isActive ? 'info' : 'warning',
        category: 'access_control',
        action: isActive ? 'USER_REACTIVATED' : 'USER_DEACTIVATED',
        actorId: staffUser.id,
        actorName: staffUser.name,
        summary: `${staffUser.name} ${isActive ? 'reactivated' : 'deactivated'} staff account ${user.name}.`
      });

      return this.sanitizeAdminUser(user);
    });
  }

  public async adminChangePassword(
    userId: string,
    currentPasswordPlain: string,
    newPasswordPlain: string,
    currentToken?: string
  ): Promise<{ rotatedToken?: string }> {
    return await this.mutex.run(async () => {
      const user = this.data.users.find((u) => u.id === userId);
      if (!user || !user.passwordHash) throw new Error('User not found');

      const currentCheck = await verifyPasswordWithUpgrade(currentPasswordPlain, user.passwordHash, user.salt);
      if (!currentCheck.matches) {
        throw new Error('Current password does not match.');
      }

      const minPassLength = this.data.securitySettings?.passwordMinLength || 8;
      const strength = validateAdminPasswordPolicy(newPasswordPlain, minPassLength, [
        user.username,
        user.email?.split('@')[0],
        user.phone
      ]);
      if (!strength.valid) {
        throw new Error(strength.reason || `New password must be at least ${minPassLength} characters with uppercase, lowercase, number, and symbol.`);
      }

      if (!user.mfaRecoveryCodeHashes || user.mfaRecoveryCodeHashes.length === 0) {
        user.salt = '';
      }
      user.passwordHash = await hashPasswordArgon2id(newPasswordPlain);
      user.mustChangePassword = false;
      user.updatedAt = new Date().toISOString();
      if (user.roleId === 'role_super_admin') {
        this.data.adminBootstrapClaimed = true;
      }
      await this.persist();

      // Invalidate ALL previous sessions (and rotate the current session token to defeat session fixation)
      const prevSession = currentToken ? this.activeSessions.get(currentToken) : undefined;
      this.revokeAllSessionsForUser(user.id);
      let rotatedToken: string | undefined;
      if (prevSession) {
        rotatedToken = this.issueAdminSession(user, {
          ipAddress: prevSession.ipAddress,
          userAgent: prevSession.userAgent
        });
      }

      await this.recordAudit({
        userId: user.id,
        userName: user.name,
        action: 'CHANGE_PASSWORD',
        recordType: 'user',
        recordId: user.id
      });

      this.recordSecurityEvent({
        severity: 'warning',
        category: 'auth',
        action: 'ADMIN_PASSWORD_CHANGED',
        actorId: user.id,
        actorName: user.name,
        summary: `${user.name} changed password; all prior sessions invalidated.`
      });

      this.createNotification({
        type: 'security_alert',
        title: 'Admin Password Changed',
        message: `${user.name} updated their account password. All prior active sessions were signed out.`,
        priority: 'important',
        channel: 'in_app'
      }).catch(() => {});

      return { rotatedToken };
    });
  }

  public async adminResetPassword(id: string, newPasswordPlain: string, staffUser: User): Promise<boolean> {
    return await this.mutex.run(async () => {
      const user = this.data.users.find((u) => u.id === id);
      if (!user) throw new Error('User not found');

      if (user.roleId === 'role_super_admin' && staffUser.roleId !== 'role_super_admin') {
        throw new Error('Only a Super Admin can reset the password of another Super Admin.');
      }
      if (staffUser.roleId !== 'role_super_admin' && user.id !== staffUser.id && this.getRoleRank(user.roleId) >= this.getRoleRank(staffUser.roleId)) {
        throw new Error('You cannot reset the password of an account with a role equal to or higher than your own.');
      }

      const minPassLength = this.data.securitySettings?.passwordMinLength || 8;
      const strength = validateAdminPasswordPolicy(newPasswordPlain, minPassLength, [
        user.username,
        user.email?.split('@')[0],
        user.phone
      ]);
      if (!strength.valid) {
        throw new Error(strength.reason || `Password must be at least ${minPassLength} characters with uppercase, lowercase, number, and symbol.`);
      }

      if (!user.mfaRecoveryCodeHashes || user.mfaRecoveryCodeHashes.length === 0) {
        user.salt = '';
      }
      user.passwordHash = await hashPasswordArgon2id(newPasswordPlain);
      user.updatedAt = new Date().toISOString();
      if (user.roleId === 'role_super_admin') {
        this.data.adminBootstrapClaimed = true;
      }
      await this.persist();

      // Immediately revoke all active sessions for the reset user
      const revokedCount = this.revokeAllSessionsForUser(user.id);

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'RESET_PASSWORD',
        recordType: 'user',
        recordId: user.id,
        newValue: { revokedSessions: revokedCount }
      });

      this.recordSecurityEvent({
        severity: 'warning',
        category: 'auth',
        action: 'ADMIN_PASSWORD_RESET',
        actorId: staffUser.id,
        actorName: staffUser.name,
        summary: `${staffUser.name} reset password for ${user.name} and revoked ${revokedCount} active session(s).`
      });

      this.createNotification({
        type: 'security_alert',
        title: 'Admin Password Reset Performed',
        message: `${staffUser.name} reset the password for ${user.name} and revoked ${revokedCount} active session(s).`,
        priority: 'critical',
        channel: 'in_app'
      }).catch(() => {});

      return true;
    });
  }

  public adminGetRoles(): PermissionRole[] {
    return this.data.permissionRoles || [];
  }

  public async adminUpdateRolePermissions(roleId: string, permissions: AdminPermission[], staffUser: User): Promise<PermissionRole> {
    return await this.mutex.run(async () => {
      if (roleId === 'role_super_admin') {
        throw new Error('The Super Admin role always maintains unrestricted wildcard authority.');
      }

      const role = (this.data.permissionRoles || []).find((r) => r.id === roleId);
      if (!role) throw new Error('Role not found');

      if (staffUser.roleId !== 'role_super_admin' && this.getRoleRank(roleId) >= this.getRoleRank(staffUser.roleId)) {
        throw new Error('You cannot edit permissions for a role equal to or higher than your own.');
      }

      const actorPerms = new Set(this.resolveUserPermissions(staffUser));
      const sanitized = (permissions || []).filter((p) => {
        if (staffUser.roleId === 'role_super_admin') return p !== '*';
        if (p === '*' || p === 'MANAGE_SECURITY_SETTINGS' || p === 'MANAGE_ROLES') return false;
        return actorPerms.has('*') || actorPerms.has(p);
      });

      role.permissions = sanitized;
      await this.persist();

      (this.data.users || []).forEach((u) => {
        if (u.roleId === roleId) {
          u.permissions = this.resolveUserPermissions(u);
        }
      });
      await this.persist();

      for (const [, sess] of this.activeSessions.entries()) {
        if (sess.user.roleId === roleId) {
          sess.user.permissions = this.resolveUserPermissions(sess.user);
        }
      }

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'UPDATE_ROLE_PERMISSIONS',
        recordType: 'user',
        recordId: roleId,
        newValue: { roleName: role.name, permissions }
      });

      return role;
    });
  }

  public adminGetSecuritySettings(): SecuritySettings {
    return this.data.securitySettings || {
      inactivityTimeoutMinutes: 5,
      maxFailedLoginAttempts: 5,
      lockoutDurationMinutes: 15,
      requireSensitiveActionConfirmation: true,
      passwordMinLength: 8,
      updatedAt: new Date().toISOString()
    };
  }

  public async adminUpdateSecuritySettings(settingsData: Partial<SecuritySettings>, staffUser: User): Promise<SecuritySettings> {
    return await this.mutex.run(async () => {
      this.data.securitySettings = {
        ...this.adminGetSecuritySettings(),
        ...settingsData,
        updatedAt: new Date().toISOString(),
        updatedBy: staffUser.name
      };

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'UPDATE_SECURITY_SETTINGS',
        recordType: 'settings',
        recordId: 'security_settings',
        newValue: this.data.securitySettings
      });

      return this.data.securitySettings;
    });
  }

  public adminGetAuditLogs(limit: number = 100, filterType?: string): AuditLog[] {
    let logs = this.data.auditLogs || [];
    if (filterType && filterType !== 'all') {
      logs = logs.filter((l) => (l.recordType || '').toLowerCase() === filterType.toLowerCase());
    }
    return logs.slice(0, limit);
  }

  public adminGetReports(period: 'today' | 'yesterday' | 'this_week' | 'this_month' | 'custom', customStart?: string, customEnd?: string): any {
    const today = this.getIndiaDateStr();
    let startDate = today;
    let endDate = today;

    if (period === 'yesterday') {
      const y = new Date();
      y.setDate(y.getDate() - 1);
      startDate = y.toISOString().split('T')[0];
      endDate = startDate;
    } else if (period === 'this_week') {
      const w = new Date();
      w.setDate(w.getDate() - 7);
      startDate = w.toISOString().split('T')[0];
      endDate = today;
    } else if (period === 'this_month') {
      const m = new Date();
      m.setDate(1);
      startDate = m.toISOString().split('T')[0];
      endDate = today;
    } else if (period === 'custom' && customStart && customEnd) {
      startDate = customStart;
      endDate = customEnd;
    }

    const filteredBookings = this.data.bookings.filter((b) => b.date >= startDate && b.date <= endDate);
    const validBookings = filteredBookings.filter((b) => b.status !== 'Cancelled' && b.status !== 'Rejected');

    const totalBookings = filteredBookings.length;
    const completedBookings = filteredBookings.filter((b) => b.status === 'Completed').length;
    const cancelledBookings = filteredBookings.filter((b) => b.status === 'Cancelled' || b.status === 'Rejected').length;
    const noShows = filteredBookings.filter((b) => b.status === 'No-show').length;

    const gamingRevenue = validBookings.reduce((sum, b) => sum + (b.pricing?.gamingTotal || 0), 0);
    const snacksRevenue = validBookings.reduce((sum, b) => sum + (b.pricing?.snacksTotal || 0), 0);
    const totalRevenue = gamingRevenue + snacksRevenue;

    let cashRevenue = 0;
    let upiRevenue = 0;
    let refunds = 0;

    (this.data.paymentRecords || []).forEach((p) => {
      const booking = this.data.bookings.find((b) => b.id === p.bookingId);
      if (booking && booking.date >= startDate && booking.date <= endDate) {
        if (p.paymentStatus === 'refunded') {
          refunds += p.amount;
        } else if (p.paymentMethod === 'cash') {
          cashRevenue += p.amount;
        } else if (p.paymentMethod === 'upi') {
          upiRevenue += p.amount;
        }
      }
    });

    // Breakdown by Experience
    const revenueByExperience: Record<string, { count: number; revenue: number }> = {};
    validBookings.forEach((b) => {
      const name = b.experienceName || 'Other';
      if (!revenueByExperience[name]) revenueByExperience[name] = { count: 0, revenue: 0 };
      revenueByExperience[name].count++;
      revenueByExperience[name].revenue += b.pricing?.grandTotal || 0;
    });

    // Breakdown by Game
    const revenueByGame: Record<string, { count: number; revenue: number }> = {};
    validBookings.forEach((b) => {
      const name = b.gameName || ANY_GAME_SHORT_LABEL;
      if (!revenueByGame[name]) revenueByGame[name] = { count: 0, revenue: 0 };
      revenueByGame[name].count++;
      revenueByGame[name].revenue += b.pricing?.grandTotal || 0;
    });

    // Breakdown by Booking Source
    const revenueBySource: Record<string, { count: number; revenue: number }> = {};
    validBookings.forEach((b) => {
      const src = b.bookingSource || b.bookingMethod || 'website';
      if (!revenueBySource[src]) revenueBySource[src] = { count: 0, revenue: 0 };
      revenueBySource[src].count++;
      revenueBySource[src].revenue += b.pricing?.grandTotal || 0;
    });

    // Breakdown by Station
    const revenueByStation: Record<string, { count: number; revenue: number }> = {};
    validBookings.forEach((b) => {
      const st = b.stationName || 'Unknown';
      if (!revenueByStation[st]) revenueByStation[st] = { count: 0, revenue: 0 };
      revenueByStation[st].count++;
      revenueByStation[st].revenue += b.pricing?.grandTotal || 0;
    });

    const avgBookingValue = validBookings.length > 0 ? Math.round(totalRevenue / validBookings.length) : 0;

    return {
      period,
      startDate,
      endDate,
      totalBookings,
      completedBookings,
      cancelledBookings,
      noShows,
      gamingRevenue,
      snacksRevenue,
      totalRevenue,
      cashRevenue,
      upiRevenue,
      refunds,
      avgBookingValue,
      revenueByExperience,
      revenueByGame,
      revenueBySource,
      revenueByStation
    };
  }

  public adminGetNotifications(filter?: { unreadOnly?: boolean; priority?: string; type?: string; limit?: number }): SystemNotification[] {
    let list = this.data.systemNotifications || [];
    if (filter?.unreadOnly) {
      list = list.filter((n) => !n.read);
    }
    if (filter?.priority && filter.priority !== 'all') {
      list = list.filter((n) => n.priority === filter.priority);
    }
    if (filter?.type && filter.type !== 'all') {
      list = list.filter((n) => n.type === filter.type);
    }
    const limit = filter?.limit || 200;
    return list.slice(0, limit);
  }

  public async adminMarkNotificationRead(id: string): Promise<boolean> {
    const notif = (this.data.systemNotifications || []).find((n) => n.id === id);
    if (notif) {
      notif.read = true;
      notif.readAt = new Date().toISOString();
      await this.persist();
      realtimeHub.broadcast({
        type: 'NOTIFICATION_READ',
        timestamp: new Date().toISOString(),
        meta: { id, read: true }
      });
      return true;
    }
    return false;
  }

  public async adminMarkAllNotificationsRead(): Promise<number> {
    const now = new Date().toISOString();
    let count = 0;
    (this.data.systemNotifications || []).forEach((n) => {
      if (!n.read) {
        n.read = true;
        n.readAt = now;
        count++;
      }
    });
    if (count > 0) {
      await this.persist();
      realtimeHub.broadcast({
        type: 'NOTIFICATION_READ',
        timestamp: now,
        meta: { all: true, count }
      });
    }
    return count;
  }

  public async adminUpdateSettings(settingsData: Partial<BusinessSettings>, staffUser: User): Promise<BusinessSettings> {
    return await this.mutex.run(async () => {
      const oldVal = { ...this.data.businessSettings };
      const mergedAddress = settingsData.address
        ? { ...this.data.businessSettings.address, ...settingsData.address }
        : this.data.businessSettings.address;

      const resolvedMapsUrl =
        settingsData.googleMapsUrl ||
        settingsData.address?.googleMapsUrl ||
        this.data.businessSettings.googleMapsUrl;

      if (mergedAddress && resolvedMapsUrl) {
        mergedAddress.googleMapsUrl = resolvedMapsUrl;
      }

      const formatDisplayTime = (raw: string): string => {
        const trimmed = (raw || '').trim();
        if (!trimmed) return '';
        if (/[ap]m$/i.test(trimmed)) return trimmed.toUpperCase();
        const match = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
        if (!match) return trimmed;
        const h24 = parseInt(match[1], 10);
        const mins = match[2];
        const suffix = h24 >= 12 ? 'PM' : 'AM';
        const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
        return `${h12}:${mins} ${suffix}`;
      };

      const nextOpeningTime = settingsData.openingTime || this.data.businessSettings.openingTime;
      const nextClosingTime = settingsData.closingTime || this.data.businessSettings.closingTime;
      const nextOpeningFormatted =
        settingsData.openingTimeFormatted ||
        (nextOpeningTime && nextClosingTime
          ? `${formatDisplayTime(nextOpeningTime)} – ${formatDisplayTime(nextClosingTime)}`
          : this.data.businessSettings.openingTimeFormatted);

      const addressChanged =
        Boolean(settingsData.address?.fullFormatted) &&
        settingsData.address!.fullFormatted !== this.data.businessSettings.address?.fullFormatted;
      const nextEmbedQuery =
        settingsData.googleMapsEmbedQuery ||
        (addressChanged ? settingsData.address!.fullFormatted : this.data.businessSettings.googleMapsEmbedQuery);

      const rawWebsiteTitle =
        typeof settingsData.websiteTitle === 'string'
          ? settingsData.websiteTitle.trim().slice(0, 120)
          : undefined;
      const rawMetaDescription =
        typeof settingsData.metaDescription === 'string'
          ? settingsData.metaDescription.trim().slice(0, 320)
          : undefined;
      let safeOgImageUrl: string | undefined = this.data.businessSettings.ogImageUrl;
      if (typeof settingsData.ogImageUrl === 'string') {
        const candidate = settingsData.ogImageUrl.trim();
        if (!candidate) {
          safeOgImageUrl = '/og-preview.jpg';
        } else if (candidate.startsWith('/') && !candidate.startsWith('//') && !candidate.includes('\\')) {
          safeOgImageUrl = candidate.slice(0, 500);
        } else {
          let validHttp = false;
          try {
            const parsed = new URL(candidate);
            validHttp = parsed.protocol === 'https:' || parsed.protocol === 'http:';
          } catch {
            validHttp = false;
          }
          if (!validHttp) {
            throw new Error('Preview image URL must start with https://, http://, or /.');
          }
          safeOgImageUrl = candidate.slice(0, 500);
        }
      }

      const preservedClosures = Array.isArray(this.data.businessSettings.storeClosures)
        ? this.data.businessSettings.storeClosures
        : [];
      const sanitizedIncoming = { ...settingsData } as any;
      delete sanitizedIncoming.storeClosureStatus;
      delete sanitizedIncoming.storeClosures;

      const mergedBookingRules =
        settingsData.bookingRules && typeof settingsData.bookingRules === 'object'
          ? {
              ...(this.data.businessSettings.bookingRules || {}),
              ...settingsData.bookingRules,
              ...(settingsData.bookingRules.maxAdvanceDays !== undefined
                ? {
                    maxAdvanceDays: Math.min(
                      30,
                      Math.max(1, Math.round(Number(settingsData.bookingRules.maxAdvanceDays) || 7))
                    ),
                  }
                : {}),
              ...(settingsData.bookingRules.minAdvanceHours !== undefined
                ? {
                    minAdvanceHours: Math.min(
                      24,
                      Math.max(0, Number(settingsData.bookingRules.minAdvanceHours) || 0)
                    ),
                  }
                : {}),
            }
          : this.data.businessSettings.bookingRules;

      Object.assign(this.data.businessSettings, sanitizedIncoming, {
        ...(rawWebsiteTitle !== undefined && rawWebsiteTitle.length > 0
          ? { websiteTitle: rawWebsiteTitle }
          : {}),
        ...(rawMetaDescription !== undefined && rawMetaDescription.length > 0
          ? { metaDescription: rawMetaDescription }
          : {}),
        ogImageUrl: safeOgImageUrl,
        address: mergedAddress,
        googleMapsUrl: resolvedMapsUrl,
        googleMapsEmbedQuery: nextEmbedQuery,
        openingTime: nextOpeningTime,
        closingTime: nextClosingTime,
        openingTimeFormatted: nextOpeningFormatted,
        bookingRules: mergedBookingRules,
        storeClosures: preservedClosures,
        updatedAt: new Date().toISOString()
      });
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'UPDATE_SETTINGS',
        recordType: 'settings',
        recordId: this.data.businessSettings.id,
        oldValue: oldVal,
        newValue: this.data.businessSettings
      });

      realtimeHub.broadcast({
        type: 'SETTINGS_UPDATED',
        timestamp: new Date().toISOString()
      });

      realtimeHub.broadcast({
        type: 'STORE_HOURS_CHANGED',
        timestamp: new Date().toISOString()
      });

      return this.data.businessSettings;
    });
  }

  // ==========================================
  // STEP 7: DAILY CLOSING & RECONCILIATION
  // ==========================================

  public adminGetDailyClosingPreview(dateStr?: string): { preview: DailyClosingRecord; existingRecord: DailyClosingRecord | null } {
    const targetDate = dateStr || this.getIndiaDateStr();
    this.data.dailyClosingRecords = this.data.dailyClosingRecords || [];

    const existingRecord = this.data.dailyClosingRecords.find((r) => r.closingDate === targetDate) || null;

    const dayBookings = this.data.bookings.filter((b) => b.date === targetDate);
    const validBookings = dayBookings.filter((b) => b.status !== 'Cancelled' && b.status !== 'Rejected');

    const totalBookings = dayBookings.length;
    const confirmedBookings = dayBookings.filter((b) => b.status === 'Confirmed' || b.status === 'Customer Arrived').length;
    const completedBookings = dayBookings.filter((b) => b.status === 'Completed').length;
    const cancelledBookings = dayBookings.filter((b) => b.status === 'Cancelled' || b.status === 'Rejected').length;
    const noShowBookings = dayBookings.filter((b) => b.status === 'No-show').length;
    const walkInBookings = dayBookings.filter((b) => (b.bookingSource || b.bookingMethod || '').toLowerCase() === 'walkin').length;

    const gamingRevenue = validBookings.reduce((sum, b) => sum + (b.pricing?.gamingTotal || 0), 0);
    const snackRevenue = validBookings.reduce((sum, b) => sum + (b.pricing?.snacksTotal || 0), 0);
    const dayOfflineEntries = (this.data.offlineDailyRevenues || []).filter((e) => e.date === targetDate);
    const offlineRevenue = dayOfflineEntries.reduce((sum, e) => sum + (e.amount || 0), 0);
    const grossRevenue = gamingRevenue + snackRevenue + offlineRevenue;

    let cashCollected = 0;
    let upiCollected = 0;
    let otherPayments = 0;
    let otherIncome = 0;
    let refunds = 0;
    let cashRefunds = 0;
    let upiRefunds = 0;

    (this.data.paymentRecords || []).forEach((p) => {
      const pDate = this.toIndiaDateStr(p.recordedAt);
      if (pDate === targetDate) {
        if (p.paymentStatus === 'refunded' || p.entryType === 'refund') {
          refunds += p.amount;
          if (p.paymentMethod === 'cash') cashRefunds += p.amount;
          else if (p.paymentMethod === 'upi') upiRefunds += p.amount;
        } else {
          if (p.entryType === 'other_income') otherIncome += p.amount;
          if (p.paymentMethod === 'cash') cashCollected += p.amount;
          else if (p.paymentMethod === 'upi') upiCollected += p.amount;
          else otherPayments += p.amount;
        }
      }
    });

    dayOfflineEntries.forEach((e) => {
      if (e.paymentMethod === 'cash') {
        cashCollected += e.amount;
      } else if (e.paymentMethod === 'upi') {
        upiCollected += e.amount;
      } else {
        otherPayments += e.amount;
      }
    });

    // Include membership purchases collected on this day
    (this.data.membershipTransactions || []).forEach((m) => {
      if (this.toIndiaDateStr(m.createdAt) === targetDate && m.action !== 'Cancellation') {
        otherIncome += m.amount || 0;
        const pm = (m.paymentMethod || 'upi').toLowerCase();
        if (pm === 'cash') cashCollected += m.amount || 0;
        else if (pm === 'upi') upiCollected += m.amount || 0;
        else otherPayments += m.amount || 0;
      }
    });

    const discounts = validBookings.reduce((sum, b) => sum + (b.pricing?.discountAmount || 0), 0);
    const totalGrossRevenue = grossRevenue + otherIncome;
    const netRevenue = Math.max(0, totalGrossRevenue - discounts - refunds);
    const actualCollections = cashCollected + upiCollected + otherPayments;

    let unpaidAmount = 0;
    let partiallyPaidAmount = 0;
    validBookings.forEach((b) => {
      const paid = b.amountPaid || 0;
      const total = b.pricing?.grandTotal || 0;
      if (b.paymentStatus === 'unpaid' || !b.paymentStatus) {
        unpaidAmount += total;
      } else if (b.paymentStatus === 'partially_paid') {
        partiallyPaidAmount += paid;
        unpaidAmount += Math.max(0, total - paid);
      }
    });

    const dayExpenses = (this.data.expenseRecords || []).filter((e) => e.status === 'active' && e.date === targetDate);
    const paidDayExpenses = dayExpenses.filter((e) => this.normalizeExpensePaymentStatus(e) === 'paid');
    const unpaidDayExpenses = dayExpenses.filter((e) => this.normalizeExpensePaymentStatus(e) !== 'paid');

    const totalExpenses = dayExpenses.reduce((sum, e) => sum + e.amount, 0);
    const cashExpenses = paidDayExpenses.filter((e) => e.paymentMethod === 'Cash').reduce((sum, e) => sum + e.amount, 0);
    const upiExpenses = paidDayExpenses.filter((e) => e.paymentMethod === 'UPI').reduce((sum, e) => sum + e.amount, 0);
    const bankExpenses = paidDayExpenses.filter((e) => e.paymentMethod === 'Bank Transfer').reduce((sum, e) => sum + e.amount, 0);
    const otherExpenses = paidDayExpenses
      .filter((e) => e.paymentMethod !== 'Cash' && e.paymentMethod !== 'UPI' && e.paymentMethod !== 'Bank Transfer')
      .reduce((sum, e) => sum + e.amount, 0);
    const outstandingBillsAmount = unpaidDayExpenses.reduce((sum, e) => sum + e.amount, 0);
    const outstandingBillsCount = unpaidDayExpenses.length;

    // Carry forward opening cash from most recent closed day prior to targetDate if not explicitly set
    const priorClosed = [...(this.data.dailyClosingRecords || [])]
      .filter((r) => r.closingDate < targetDate && r.status === 'CLOSED')
      .sort((a, b) => b.closingDate.localeCompare(a.closingDate))[0];
    const openingCashBalance = existingRecord?.openingCashBalance ?? (priorClosed?.actualCash || 0);

    const expectedCash = Math.max(0, openingCashBalance + cashCollected - cashExpenses - cashRefunds);
    const expectedUpi = Math.max(0, upiCollected - upiExpenses - upiRefunds);
    const expectedBank = Math.max(0, otherPayments - bankExpenses);

    const dayMovements = (this.data.stockMovements || []).filter((m) => this.toIndiaDateStr(m.timestamp) === targetDate);
    const snacksSoldQuantity = dayMovements
      .filter((m) => m.movementType === 'Customer Sale')
      .reduce((sum, m) => sum + Math.abs(m.quantity), 0);

    const lowStockItemsCount = (this.data.snacksAndBeverages || []).filter((s) => (s.currentStock ?? 0) <= (s.minimumStock ?? 5) && (s.currentStock ?? 0) > 0).length;
    const outOfStockItemsCount = (this.data.snacksAndBeverages || []).filter((s) => (s.currentStock ?? 0) <= 0).length;

    const completedSessionsCount = completedBookings;
    const activeSessionsCount = dayBookings.filter((b) => b.status === 'Playing' || b.sessionStatus === 'active').length;
    const maintenanceIncidentsCount = (this.data.maintenanceTickets || []).filter((t) => this.toIndiaDateStr(t.createdAt) === targetDate).length;
    const blockedTimeSlotsCount = (this.data.blockedTimeSlots || []).filter((bt) => bt.date === targetDate).length;

    const netProfitOrLoss = netRevenue - totalExpenses;

    const previewRecord: DailyClosingRecord = {
      id: existingRecord ? existingRecord.id : `closing_${targetDate}`,
      closingDate: targetDate,
      status: existingRecord ? existingRecord.status : 'OPEN',
      totalBookings,
      confirmedBookings,
      completedBookings,
      cancelledBookings,
      noShowBookings,
      walkInBookings,
      gamingRevenue,
      snackRevenue,
      offlineRevenue,
      otherIncome,
      discounts,
      grossRevenue: totalGrossRevenue,
      refunds,
      cashRefunds,
      upiRefunds,
      netRevenue,
      actualCollections,
      cashCollected,
      upiCollected,
      otherPayments,
      unpaidAmount,
      partiallyPaidAmount,
      totalExpenses,
      cashExpenses,
      upiExpenses,
      bankExpenses,
      otherExpenses,
      outstandingBillsAmount,
      outstandingBillsCount,
      openingCashBalance,
      expectedCash,
      actualCash: existingRecord ? existingRecord.actualCash : expectedCash,
      cashDifference: existingRecord ? existingRecord.cashDifference : 0,
      cashDifferenceReason: existingRecord?.cashDifferenceReason,
      expectedUpi,
      recordedUpi: existingRecord ? existingRecord.recordedUpi : expectedUpi,
      upiDifference: existingRecord ? existingRecord.upiDifference : 0,
      upiDifferenceReason: existingRecord?.upiDifferenceReason,
      expectedBank,
      recordedBank: existingRecord?.recordedBank ?? expectedBank,
      bankDifference: existingRecord?.bankDifference ?? 0,
      bankDifferenceReason: existingRecord?.bankDifferenceReason,
      netProfitOrLoss,
      snacksSoldQuantity,
      lowStockItemsCount,
      outOfStockItemsCount,
      completedSessionsCount,
      activeSessionsCount,
      maintenanceIncidentsCount,
      blockedTimeSlotsCount,
      notes: existingRecord?.notes || '',
      createdAt: existingRecord?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    return { preview: previewRecord, existingRecord };
  }

  public async adminCreateDailyClosing(payload: {
    closingDate: string;
    openingCashBalance?: number;
    actualCash: number;
    cashDifferenceReason?: string;
    recordedUpi: number;
    upiDifferenceReason?: string;
    recordedBank?: number;
    bankDifferenceReason?: string;
    notes?: string;
  }, staffUser: User, meta?: { ipAddress?: string; deviceInfo?: string }): Promise<DailyClosingRecord> {
    return await this.mutex.run(async () => {
      this.data.dailyClosingRecords = this.data.dailyClosingRecords || [];
      const targetDate = payload.closingDate || this.getIndiaDateStr();

      const existingClosed = this.data.dailyClosingRecords.find(
        (r) => r.closingDate === targetDate && r.status === 'CLOSED'
      );
      if (existingClosed) {
        throw new Error(`A final daily closing record already exists for ${this.formatIndiaDateDisplay(targetDate)}. Reopen the day first to make adjustments.`);
      }

      const { preview } = this.adminGetDailyClosingPreview(targetDate);
      const openingCashBalance =
        payload.openingCashBalance !== undefined && Number.isFinite(payload.openingCashBalance)
          ? Math.max(0, payload.openingCashBalance)
          : preview.openingCashBalance || 0;
      const expectedCash = Math.max(
        0,
        openingCashBalance + preview.cashCollected - preview.cashExpenses - (preview.cashRefunds || 0)
      );
      const expectedBank = preview.expectedBank || 0;
      const recordedBank =
        payload.recordedBank !== undefined && Number.isFinite(payload.recordedBank)
          ? payload.recordedBank
          : expectedBank;

      const cashDiff = payload.actualCash - expectedCash;
      const upiDiff = payload.recordedUpi - preview.expectedUpi;
      const bankDiff = recordedBank - expectedBank;

      if (cashDiff !== 0 && (!payload.cashDifferenceReason || !payload.cashDifferenceReason.trim())) {
        throw new Error(`Cash difference is ₹${cashDiff}. Explanation note required before closing.`);
      }

      if (upiDiff !== 0 && (!payload.upiDifferenceReason || !payload.upiDifferenceReason.trim())) {
        throw new Error(`UPI difference is ₹${upiDiff}. Explanation note required before closing.`);
      }

      if (bankDiff !== 0 && (!payload.bankDifferenceReason || !payload.bankDifferenceReason.trim())) {
        throw new Error(`Bank transfer difference is ₹${bankDiff}. Explanation note required before closing.`);
      }

      const now = new Date().toISOString();
      const closingRecord: DailyClosingRecord = {
        ...preview,
        id: `closing_${targetDate}_${Date.now()}`,
        closingDate: targetDate,
        status: 'CLOSED',
        closedAt: now,
        closedBy: staffUser.name,
        closedByUserId: staffUser.id,
        openingCashBalance,
        expectedCash,
        actualCash: payload.actualCash,
        cashDifference: cashDiff,
        cashDifferenceReason: payload.cashDifferenceReason?.trim(),
        recordedUpi: payload.recordedUpi,
        upiDifference: upiDiff,
        upiDifferenceReason: payload.upiDifferenceReason?.trim(),
        expectedBank,
        recordedBank,
        bankDifference: bankDiff,
        bankDifferenceReason: payload.bankDifferenceReason?.trim(),
        notes: payload.notes?.trim() || preview.notes,
        createdAt: now,
        updatedAt: now
      };

      const existingIndex = this.data.dailyClosingRecords.findIndex((r) => r.closingDate === targetDate);
      if (existingIndex >= 0) {
        this.data.dailyClosingRecords[existingIndex] = closingRecord;
      } else {
        this.data.dailyClosingRecords.push(closingRecord);
      }

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'CREATE_DAILY_CLOSING',
        recordType: 'daily_closing',
        recordId: closingRecord.id,
        newValue: {
          closingDate: targetDate,
          netRevenue: closingRecord.netRevenue,
          totalExpenses: closingRecord.totalExpenses,
          netProfitOrLoss: closingRecord.netProfitOrLoss,
          cashDiff,
          upiDiff,
          bankDiff
        },
        reason: payload.notes?.trim() || `Daily closing finalized for ${this.formatIndiaDateDisplay(targetDate)}`,
        ipAddress: meta?.ipAddress,
        deviceInfo: meta?.deviceInfo
      });

      realtimeHub.broadcast({
        type: 'AVAILABILITY_INVALIDATED',
        timestamp: now,
        meta: { closingDate: targetDate, status: 'CLOSED' }
      });

      // Daily Closing Notification to Management (Requirement 15)
      await this.createNotification({
        type: 'daily_closing',
        title: `Daily Business Closed: ${this.formatIndiaDateDisplay(targetDate)}`,
        message: `Business closing completed by ${staffUser.name}.\nRevenue: ₹${closingRecord.netRevenue} | Expenses: ₹${closingRecord.totalExpenses} | Net Result: ₹${closingRecord.netProfitOrLoss}\nCash Diff: ₹${closingRecord.cashDifference} | UPI Diff: ₹${closingRecord.upiDifference}`,
        priority: 'important',
        channel: 'in_app',
        relatedRecordId: closingRecord.id,
        relatedRecordType: 'closing'
      });

      return closingRecord;
    });
  }

  public async adminReopenDailyClosing(closingDate: string, reason: string, staffUser: User): Promise<DailyClosingRecord> {
    return await this.mutex.run(async () => {
      this.data.dailyClosingRecords = this.data.dailyClosingRecords || [];
      const record = this.data.dailyClosingRecords.find((r) => r.closingDate === closingDate);
      if (!record) {
        throw new Error(`No daily closing record found for ${closingDate}`);
      }

      if (!reason || !reason.trim()) {
        throw new Error('A reason is required to reopen a closed business day.');
      }

      const now = new Date().toISOString();
      record.status = 'REOPENED';
      record.reopenedAt = now;
      record.reopenedBy = staffUser.name;
      record.reopenReason = reason.trim();
      record.updatedAt = now;

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'REOPEN_DAILY_CLOSING',
        recordType: 'settings',
        recordId: record.id,
        newValue: { closingDate, reopenedBy: staffUser.name, reason }
      });

      realtimeHub.broadcast({
        type: 'AVAILABILITY_INVALIDATED',
        timestamp: now,
        meta: { closingDate, status: 'REOPENED' }
      });

      return record;
    });
  }

  public adminGetDailyClosingRecords(): DailyClosingRecord[] {
    return (this.data.dailyClosingRecords || []).sort(
      (a, b) => new Date(b.closingDate).getTime() - new Date(a.closingDate).getTime()
    );
  }

  // ==========================================
  // BUSINESS ANALYTICS & REVENUE ENGINE
  // ==========================================

  public adminGetBusinessAnalytics(period: 'today' | 'yesterday' | 'this_week' | 'this_month' | 'last_month' | 'custom', customStart?: string, customEnd?: string): BusinessAnalyticsSummary {
    const today = this.getIndiaDateStr();
    let startDate = today;
    let endDate = today;

    if (period === 'yesterday') {
      const y = new Date();
      y.setDate(y.getDate() - 1);
      startDate = y.toISOString().split('T')[0];
      endDate = startDate;
    } else if (period === 'this_week') {
      const w = new Date();
      w.setDate(w.getDate() - 7);
      startDate = w.toISOString().split('T')[0];
      endDate = today;
    } else if (period === 'this_month') {
      const m = new Date();
      m.setDate(1);
      startDate = m.toISOString().split('T')[0];
      endDate = today;
    } else if (period === 'last_month') {
      const lmStart = new Date();
      lmStart.setMonth(lmStart.getMonth() - 1);
      lmStart.setDate(1);
      const lmEnd = new Date(lmStart.getFullYear(), lmStart.getMonth() + 1, 0);
      startDate = lmStart.toISOString().split('T')[0];
      endDate = lmEnd.toISOString().split('T')[0];
    } else if (period === 'custom' && customStart && customEnd) {
      startDate = customStart;
      endDate = customEnd;
    }

    // Filter bookings and expenses in period
    const periodBookings = this.data.bookings.filter((b) => b.date >= startDate && b.date <= endDate);
    const validBookings = periodBookings.filter((b) => b.status !== 'Cancelled' && b.status !== 'Rejected');

    const gamingRevenue = validBookings.reduce((sum, b) => sum + (b.pricing?.gamingTotal || 0), 0);
    const snackRevenue = validBookings.reduce((sum, b) => sum + (b.pricing?.snacksTotal || 0), 0);
    const periodOfflineEntries = (this.data.offlineDailyRevenues || []).filter(
      (e) => e.date >= startDate && e.date <= endDate
    );
    const offlineRevenue = periodOfflineEntries.reduce((sum, e) => sum + (e.amount || 0), 0);
    const grossRevenue = gamingRevenue + snackRevenue + offlineRevenue;

    let refunds = 0;
    (this.data.paymentRecords || []).forEach((p) => {
      const pDate = p.recordedAt.split('T')[0];
      if (pDate >= startDate && pDate <= endDate && p.paymentStatus === 'refunded') {
        refunds += p.amount;
      }
    });

    const netRevenue = grossRevenue - refunds;

    const periodExpenses = (this.data.expenseRecords || []).filter(
      (e) => e.status === 'active' && e.date >= startDate && e.date <= endDate
    );
    const expenses = periodExpenses.reduce((sum, e) => sum + e.amount, 0);

    const netProfit = netRevenue - expenses;
    const profitMarginPercentage = netRevenue > 0 ? parseFloat(((netProfit / netRevenue) * 100).toFixed(1)) : 0;

    // Today specific cards
    const todayBookingsList = this.data.bookings.filter((b) => b.date === today && b.status !== 'Cancelled' && b.status !== 'Rejected');
    const todayGamingRevenue = todayBookingsList.reduce((sum, b) => sum + (b.pricing?.gamingTotal || 0), 0);
    const todaySnacksRevenue = todayBookingsList.reduce((sum, b) => sum + (b.pricing?.snacksTotal || 0), 0);
    const todayOfflineRevenue = (this.data.offlineDailyRevenues || [])
      .filter((e) => e.date === today)
      .reduce((sum, e) => sum + (e.amount || 0), 0);
    const todayGross = todayGamingRevenue + todaySnacksRevenue + todayOfflineRevenue;

    let todayRefunds = 0;
    (this.data.paymentRecords || []).forEach((p) => {
      if (p.recordedAt.split('T')[0] === today && p.paymentStatus === 'refunded') {
        todayRefunds += p.amount;
      }
    });

    const todayExpensesList = (this.data.expenseRecords || []).filter((e) => e.status === 'active' && e.date === today);
    const todayExpenses = todayExpensesList.reduce((sum, e) => sum + e.amount, 0);
    const todayNetResult = todayGross - todayRefunds - todayExpenses;

    const todayBookings = this.data.bookings.filter((b) => b.date === today).length;
    const todayCompletedSessions = this.data.bookings.filter((b) => b.date === today && b.status === 'Completed').length;

    const uniqueCustomersToday = new Set(this.data.bookings.filter((b) => b.date === today).map((b) => b.customerPhone)).size;

    const totalStations = Math.max(1, (this.data.equipmentStations || []).length);
    const totalDailyStationHours = totalStations * 12; // 12 operational hours
    const todaySessionMinutes = todayBookingsList.reduce((sum, b) => sum + (b.durationMinutes || 60), 0);
    const todayOccupancyPercentage = parseFloat(Math.min(100, (todaySessionMinutes / 60 / totalDailyStationHours) * 100).toFixed(1));

    // Calculate Daily Trends for chart
    const dailyMap: Record<string, { gamingRevenue: number; snackRevenue: number; offlineRevenue: number; expenses: number; bookingsCount: number }> = {};
    validBookings.forEach((b) => {
      if (!dailyMap[b.date]) dailyMap[b.date] = { gamingRevenue: 0, snackRevenue: 0, offlineRevenue: 0, expenses: 0, bookingsCount: 0 };
      dailyMap[b.date].gamingRevenue += b.pricing?.gamingTotal || 0;
      dailyMap[b.date].snackRevenue += b.pricing?.snacksTotal || 0;
      dailyMap[b.date].bookingsCount++;
    });

    periodOfflineEntries.forEach((e) => {
      if (!dailyMap[e.date]) dailyMap[e.date] = { gamingRevenue: 0, snackRevenue: 0, offlineRevenue: 0, expenses: 0, bookingsCount: 0 };
      dailyMap[e.date].offlineRevenue += e.amount || 0;
    });

    periodExpenses.forEach((e) => {
      if (!dailyMap[e.date]) dailyMap[e.date] = { gamingRevenue: 0, snackRevenue: 0, offlineRevenue: 0, expenses: 0, bookingsCount: 0 };
      dailyMap[e.date].expenses += e.amount;
    });

    const dailyTrends = Object.keys(dailyMap).sort().map((d) => {
      const item = dailyMap[d];
      const dayNetRevenue = item.gamingRevenue + item.snackRevenue + item.offlineRevenue;
      return {
        date: d,
        gamingRevenue: item.gamingRevenue,
        snackRevenue: item.snackRevenue,
        offlineRevenue: item.offlineRevenue,
        expenses: item.expenses,
        netProfit: dayNetRevenue - item.expenses,
        bookingsCount: item.bookingsCount
      };
    });

    // 1. Gaming by Experience Breakdown
    const gamingByExperience: GamingRevenueItem[] = (this.data.gamingExperiences || []).map((exp) => {
      const expBookings = validBookings.filter((b) => b.experienceId === exp.id || b.experienceSlug === exp.slug);
      const sessionsCount = expBookings.length;
      const playersCount = expBookings.reduce((sum, b) => sum + (b.playersCount || 1), 0);
      const rev = expBookings.reduce((sum, b) => sum + (b.pricing?.gamingTotal || 0), 0);
      return {
        experienceId: exp.id,
        experienceName: exp.name,
        sessionsCount,
        playersCount,
        revenue: rev,
        avgValue: sessionsCount > 0 ? Math.round(rev / sessionsCount) : 0
      };
    });

    // 2. Gaming by Game Breakdown
    const gameMap: Record<string, { name: string; platform: string; count: number; players: number; rev: number }> = {};
    validBookings.forEach((b) => {
      const gName = b.gameName || ANY_GAME_SHORT_LABEL;
      if (!gameMap[gName]) {
        gameMap[gName] = { name: gName, platform: b.experienceName || 'Station', count: 0, players: 0, rev: 0 };
      }
      gameMap[gName].count++;
      gameMap[gName].players += (b.playersCount || 1);
      gameMap[gName].rev += (b.pricing?.gamingTotal || 0);
    });

    const gamingByGame: GamePerformanceItem[] = Object.entries(gameMap)
      .map(([id, g]) => ({
        gameId: id,
        gameName: g.name,
        platform: g.platform,
        sessionsCount: g.count,
        playersCount: g.players,
        revenue: g.rev,
        avgValue: g.count > 0 ? Math.round(g.rev / g.count) : 0
      }))
      .sort((a, b) => b.revenue - a.revenue);

    // 3. Gaming by Station Breakdown
    const gamingByStation = (this.data.equipmentStations || []).map((st) => {
      const stBookings = validBookings.filter((b) => b.stationId === st.id);
      const rev = stBookings.reduce((sum, b) => sum + (b.pricing?.gamingTotal || 0), 0);
      return {
        stationName: st.name,
        experienceName: (this.data.gamingExperiences || []).find((e) => e.id === st.experienceId)?.name || st.type,
        sessions: stBookings.length,
        revenue: rev
      };
    });

    // 4. Booking Channels Breakdown
    const channels: ('website' | 'whatsapp' | 'walkin' | 'admin')[] = ['website', 'whatsapp', 'walkin', 'admin'];
    const gamingByChannel: ChannelAnalyticsItem[] = channels.map((ch) => {
      const chBookings = periodBookings.filter((b) => {
        const src = (b.bookingSource || b.bookingMethod || 'website').toLowerCase();
        if (ch === 'walkin') return src === 'walkin' || src === 'walk-in';
        if (ch === 'admin') return src === 'admin' || src === 'manual';
        return src === ch;
      });
      const completed = chBookings.filter((b) => b.status === 'Completed').length;
      const cancelled = chBookings.filter((b) => b.status === 'Cancelled' || b.status === 'Rejected').length;
      const chValid = chBookings.filter((b) => b.status !== 'Cancelled' && b.status !== 'Rejected');
      const rev = chValid.reduce((sum, b) => sum + (b.pricing?.grandTotal || 0), 0);

      const labels: Record<string, string> = {
        website: 'Website Online',
        whatsapp: 'WhatsApp Direct',
        walkin: 'Walk-In Counter',
        admin: 'Admin Manual'
      };

      return {
        channel: ch,
        channelLabel: labels[ch],
        bookingCount: chBookings.length,
        completedCount: completed,
        cancelledCount: cancelled,
        revenue: rev
      };
    });

    // 5. Snacks Sales Breakdown
    const snackMap: Record<string, { name: string; category: string; qty: number; price: number; rev: number }> = {};
    validBookings.forEach((b) => {
      (b.snacks || []).forEach((s) => {
        if (!snackMap[s.id]) {
          const item = (this.data.snacksAndBeverages || []).find((sn) => sn.id === s.id);
          snackMap[s.id] = {
            name: s.name || item?.name || 'Snack Item',
            category: item?.category || 'Snacks',
            qty: 0,
            price: s.price || item?.price || 0,
            rev: 0
          };
        }
        snackMap[s.id].qty += s.quantity;
        snackMap[s.id].rev += (s.price * s.quantity);
      });
    });

    const topSellingSnacks: SnackSalesItem[] = Object.entries(snackMap)
      .map(([id, s]) => ({
        productId: id,
        productName: s.name,
        category: s.category,
        quantitySold: s.qty,
        sellingPrice: s.price,
        totalRevenue: s.rev
      }))
      .sort((a, b) => b.quantitySold - a.quantitySold);

    // 6. Expenses by Category Breakdown
    const standardCategories = [
      'Rent',
      'Electricity',
      'Internet',
      'Salary',
      'Maintenance',
      'Equipment',
      'Snacks Purchase',
      'Cleaning',
      'Marketing',
      'Software',
      'Other'
    ];

    const expensesByCategory = standardCategories.map((cat) => {
      const match = periodExpenses.filter((e) => e.category.toLowerCase() === cat.toLowerCase());
      return {
        category: cat,
        count: match.length,
        total: match.reduce((sum, e) => sum + e.amount, 0)
      };
    }).filter((c) => c.total > 0 || period === 'today');

    // 7. Staff Performance Breakdown
    const staffPerformance: StaffPerformanceItem[] = (this.data.users || []).map((u) => {
      const uBookings = periodBookings.filter((b) => b.checkedInBy === u.name || (b as any).createdBy === u.id);
      const walkIns = periodBookings.filter((b) => {
        const src = String(b.bookingSource || b.bookingMethod || '').toLowerCase().replace('-', '_');
        const isWalkIn = src === 'walkin' || src === 'walk_in';
        return isWalkIn && ((b as any).createdBy === u.id || b.checkedInBy === u.name);
      }).length;
      const checkIns = periodBookings.filter((b) => b.checkedInBy === u.name).length;
      const completed = periodBookings.filter((b) => b.status === 'Completed' && b.checkedInBy === u.name).length;

      const userPayments = (this.data.paymentRecords || []).filter((p) => {
        const pDate = p.recordedAt.split('T')[0];
        return pDate >= startDate && pDate <= endDate && p.recordedBy === u.name;
      });
      const paymentsSum = userPayments.reduce((sum, p) => sum + (p.paymentStatus === 'refunded' ? -p.amount : p.amount), 0);

      const userExpenses = periodExpenses.filter((e) => e.addedBy === u.name);
      const expensesSum = userExpenses.reduce((sum, e) => sum + e.amount, 0);

      let snacksSold = 0;
      uBookings.forEach((b) => {
        (b.snacks || []).forEach((s) => {
          snacksSold += s.quantity;
        });
      });

      const cancellations = periodBookings.filter((b) => (b.status === 'Cancelled' || b.status === 'Rejected') && (b as any).cancelledBy === u.name).length;

      return {
        staffUserId: u.id,
        staffName: u.name,
        bookingsHandled: uBookings.length,
        walkInsCreated: walkIns,
        checkIns,
        sessionsCompleted: completed,
        paymentsRecordedCount: userPayments.length,
        paymentsRecordedSum: paymentsSum,
        snacksSoldQuantity: snacksSold,
        expensesRecordedCount: userExpenses.length,
        expensesRecordedSum: expensesSum,
        cancellationsHandled: cancellations
      };
    });

    // 8. Station Utilization Breakdown
    const startD = new Date(startDate).getTime();
    const endD = new Date(endDate).getTime();
    const daysDiff = Math.max(1, Math.round((endD - startD) / (1000 * 60 * 60 * 24)) + 1);

    const stationUtilization: StationUtilizationItem[] = (this.data.equipmentStations || []).map((st) => {
      const exp = (this.data.gamingExperiences || []).find((e) => e.id === st.experienceId);
      const availableHours = daysDiff * 12; // 12 hours per operating day

      const stBookings = validBookings.filter((b) => b.stationId === st.id);
      const bookedMinutes = stBookings.reduce((sum, b) => sum + (b.durationMinutes || 60), 0);
      const bookedHours = Math.round((bookedMinutes / 60) * 10) / 10;

      const completedStBookings = stBookings.filter((b) => b.status === 'Completed' || b.status === 'Playing');
      const actualMinutes = completedStBookings.reduce((sum, b) => sum + (b.durationMinutes || 60), 0);
      const actualSessionHours = Math.round((actualMinutes / 60) * 10) / 10;

      const maintTickets = (this.data.maintenanceTickets || []).filter((t) => t.stationId === st.id && t.createdAt.split('T')[0] >= startDate && t.createdAt.split('T')[0] <= endDate);
      const maintenanceHours = maintTickets.length * 2; // ~2 hrs per maintenance incident

      const blockedSlots = (this.data.blockedTimeSlots || []).filter((bt) => bt.stationId === st.id && bt.date >= startDate && bt.date <= endDate);
      const blockedHours = blockedSlots.length * 1; // 1 hr each

      const utilizationPercentage = Math.min(100, Math.round((actualSessionHours / Math.max(1, availableHours)) * 100));

      return {
        stationId: st.id,
        stationName: st.name,
        experienceName: exp?.name || st.type.toUpperCase(),
        availableHours,
        bookedHours,
        actualSessionHours,
        maintenanceHours,
        blockedHours,
        utilizationPercentage
      };
    });

    // 9. Customer Analytics Breakdown
    const periodCustomerPhones = new Set(periodBookings.map((b) => b.customerPhone));
    const newCustomersCount = (this.data.customers || []).filter((c) => {
      const cDate = c.createdAt ? c.createdAt.split('T')[0] : '';
      return cDate >= startDate && cDate <= endDate;
    }).length;

    const customerAnalytics = {
      totalCustomers: periodCustomerPhones.size,
      newCustomers: newCustomersCount,
      returningCustomers: Math.max(0, periodCustomerPhones.size - newCustomersCount),
      totalSessions: validBookings.length,
      totalSpent: validBookings.reduce((sum, b) => sum + (b.pricing?.grandTotal || 0), 0),
      avgBookingValue: validBookings.length > 0 ? Math.round(grossRevenue / validBookings.length) : 0
    };

    const labelMap: Record<string, string> = {
      today: "Today's Performance",
      yesterday: "Yesterday's Performance",
      this_week: "This Week's Performance",
      this_month: "This Month's Performance",
      last_month: "Last Month's Performance",
      custom: `Custom Range (${this.formatIndiaDateDisplay(startDate)} to ${this.formatIndiaDateDisplay(endDate)})`
    };

    return {
      dateRangeLabel: labelMap[period] || 'Business Performance',
      startDate,
      endDate,
      todayRevenue: todayGross - todayRefunds,
      todayGamingRevenue,
      todaySnacksRevenue,
      todayOfflineRevenue,
      todayRefunds,
      todayExpenses,
      todayNetResult,
      todayBookings,
      todayCompletedSessions,
      todayCustomers: uniqueCustomersToday,
      todayOccupancyPercentage,
      gamingRevenue,
      snackRevenue,
      offlineRevenue,
      grossRevenue,
      refunds,
      netRevenue,
      expenses,
      netProfit,
      profitMarginPercentage,
      dailyTrends,
      gamingByExperience,
      gamingByGame,
      gamingByStation,
      gamingByChannel,
      topSellingSnacks,
      expensesByCategory,
      staffPerformance,
      stationUtilization,
      customerAnalytics
    };
  }

  // ==========================================
  // STEP 9: NOTIFICATIONS, FCM PUSH & WHATSAPP
  // ==========================================

  public async createNotification(payload: {
    recipientUserId?: string;
    recipientPhone?: string;
    type: SystemNotification['type'];
    title: string;
    message: string;
    relatedRecordId?: string;
    relatedRecordType?: SystemNotification['relatedRecordType'];
    channel?: SystemNotification['channel'];
    priority?: SystemNotification['priority'];
    idempotencyKey?: string;
    meta?: Record<string, any>;
  }): Promise<SystemNotification> {
    return await this.mutex.run(async () => {
      this.data.systemNotifications = this.data.systemNotifications || [];

      // Idempotency check: if key is provided and already exists, do not duplicate
      if (payload.idempotencyKey) {
        const existing = this.data.systemNotifications.find((n) => n.idempotencyKey === payload.idempotencyKey);
        if (existing) {
          return existing;
        }
      }

      const now = new Date().toISOString();
      const notification: SystemNotification = {
        id: `notif_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        recipientUserId: payload.recipientUserId || 'ALL_ADMINS',
        recipientPhone: payload.recipientPhone,
        type: payload.type,
        title: payload.title,
        message: payload.message,
        relatedRecordId: payload.relatedRecordId,
        relatedRecordType: payload.relatedRecordType,
        channel: payload.channel || 'all',
        priority: payload.priority || 'normal',
        read: false,
        createdAt: now,
        deliveryStatus: 'delivered',
        idempotencyKey: payload.idempotencyKey,
        meta: payload.meta
      };

      this.data.systemNotifications.unshift(notification);
      if (this.data.systemNotifications.length > 1000) {
        this.data.systemNotifications = this.data.systemNotifications.slice(0, 1000);
      }

      // If channel is whatsapp or all, and recipientPhone is provided, record outbound message in whatsapp log
      if ((payload.channel === 'whatsapp' || payload.channel === 'all') && payload.recipientPhone) {
        this.data.whatsAppMessages = this.data.whatsAppMessages || [];
        const cleanPhone = payload.recipientPhone.replace(/\D/g, '');
        const waMsg: WhatsAppMessage = {
          id: `wamsg_out_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          conversationId: `conv_${cleanPhone}`,
          direction: 'outbound',
          customerPhone: payload.recipientPhone,
          text: `*${payload.title}*\n\n${payload.message}`,
          timestamp: now,
          status: 'delivered',
          bookingId: payload.relatedRecordType === 'booking' ? payload.relatedRecordId : undefined,
          metadata: payload.meta
        };
        this.data.whatsAppMessages.unshift(waMsg);
      }

      await this.persist();

      // Broadcast realtime notification to connected admin dashboards
      realtimeHub.broadcast({
        type: 'NOTIFICATION_NEW',
        timestamp: now,
        meta: {
          id: notification.id,
          type: notification.type,
          title: notification.title,
          message: notification.message,
          priority: notification.priority,
          relatedRecordId: notification.relatedRecordId,
          relatedRecordType: notification.relatedRecordType,
          recipientUserId: notification.recipientUserId
        }
      });

      return notification;
    });
  }

  // Customer Notification Methods (Step 11A)
  public customerGetNotifications(phone: string, filter?: string): SystemNotification[] {
    const cleanPhone = phone.replace(/\D/g, '');
    let list = (this.data.systemNotifications || []).filter((n) => {
      if (n.recipientPhone) {
        return n.recipientPhone.replace(/\D/g, '').includes(cleanPhone);
      }
      return false;
    });

    if (filter === 'unread') {
      list = list.filter((n) => !n.read);
    } else if (filter === 'bookings') {
      list = list.filter((n) => n.relatedRecordType === 'booking' || n.type.includes('booking') || n.type.includes('alternative') || n.type.includes('reminder'));
    } else if (filter === 'rewards') {
      list = list.filter((n) => n.type.includes('reward') || n.relatedRecordType === 'reward');
    } else if (filter === 'credits') {
      list = list.filter((n) => n.type.includes('credit') || n.relatedRecordType === 'credit');
    } else if (filter === 'announcements') {
      list = list.filter((n) => n.type === 'system' || n.type === 'announcement' || n.type === 'retention_inactivity');
    }

    return list;
  }

  public async customerMarkNotificationRead(id: string, phone: string): Promise<boolean> {
    return await this.mutex.run(async () => {
      this.data.systemNotifications = this.data.systemNotifications || [];
      const cleanPhone = phone.replace(/\D/g, '');
      const notif = this.data.systemNotifications.find((n) => n.id === id);
      if (notif && notif.recipientPhone && notif.recipientPhone.replace(/\D/g, '').includes(cleanPhone)) {
        notif.read = true;
        notif.readAt = new Date().toISOString();
        notif.read_at = notif.readAt;
        notif.status = 'read';
        await this.persist();
        return true;
      }
      return false;
    });
  }

  public async customerMarkAllNotificationsRead(phone: string): Promise<number> {
    return await this.mutex.run(async () => {
      this.data.systemNotifications = this.data.systemNotifications || [];
      const cleanPhone = phone.replace(/\D/g, '');
      let count = 0;
      const now = new Date().toISOString();
      for (const n of this.data.systemNotifications) {
        if (n.recipientPhone && n.recipientPhone.replace(/\D/g, '').includes(cleanPhone) && !n.read) {
          n.read = true;
          n.readAt = now;
          n.read_at = now;
          n.status = 'read';
          count++;
        }
      }
      if (count > 0) {
        await this.persist();
      }
      return count;
    });
  }

  public customerGetNotificationPreferences(phone: string): CustomerNotificationPreferences {
    this.data.customerNotificationPreferences = this.data.customerNotificationPreferences || [];
    const cleanPhone = phone.replace(/\D/g, '');
    const found = this.data.customerNotificationPreferences.find((p) => p.customerPhone.replace(/\D/g, '') === cleanPhone);
    if (found) return found;

    return {
      customerPhone: cleanPhone,
      bookingNotifications: true,
      bookingReminders: true,
      creditNotifications: true,
      rewardNotifications: true,
      leaderboardNotifications: true,
      retentionNotifications: true,
      pushEnabled: true,
      whatsappEnabled: true,
      soundEnabled: true,
      quietHoursEnabled: true,
      quietHoursStart: '22:00',
      quietHoursEnd: '08:00',
      updatedAt: new Date().toISOString()
    };
  }

  public async customerUpdateNotificationPreferences(
    phone: string,
    updates: Partial<CustomerNotificationPreferences>
  ): Promise<CustomerNotificationPreferences> {
    return await this.mutex.run(async () => {
      this.data.customerNotificationPreferences = this.data.customerNotificationPreferences || [];
      const cleanPhone = phone.replace(/\D/g, '');
      let pref = this.data.customerNotificationPreferences.find((p) => p.customerPhone.replace(/\D/g, '') === cleanPhone);
      const current = this.customerGetNotificationPreferences(cleanPhone);

      const updated: CustomerNotificationPreferences = {
        ...current,
        ...updates,
        customerPhone: cleanPhone,
        updatedAt: new Date().toISOString()
      };

      if (!pref) {
        this.data.customerNotificationPreferences.push(updated);
      } else {
        Object.assign(pref, updated);
      }

      await this.persist();
      return updated;
    });
  }

  // Device Tokens for FCM
  public async adminRegisterDeviceToken(
    userId: string,
    token: string,
    deviceName: string = 'Browser Device',
    platform: 'web' | 'android' | 'ios' = 'web'
  ): Promise<DeviceToken> {
    return await this.mutex.run(async () => {
      this.data.deviceTokens = this.data.deviceTokens || [];
      const cleanToken = token.trim();
      const existing = this.data.deviceTokens.find((d) => d.token === cleanToken);
      const now = new Date().toISOString();

      if (existing) {
        existing.userId = userId;
        existing.deviceName = deviceName;
        existing.platform = platform;
        existing.lastUsedAt = now;
        existing.isActive = true;
        await this.persist();
        return existing;
      }

      const newDevice: DeviceToken = {
        id: `dev_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        userId,
        token: cleanToken,
        deviceName,
        platform,
        createdAt: now,
        lastUsedAt: now,
        isActive: true
      };

      this.data.deviceTokens.push(newDevice);
      await this.persist();
      return newDevice;
    });
  }

  public async adminRemoveDeviceToken(token: string): Promise<boolean> {
    return await this.mutex.run(async () => {
      this.data.deviceTokens = this.data.deviceTokens || [];
      const idx = this.data.deviceTokens.findIndex((d) => d.token === token.trim());
      if (idx !== -1) {
        this.data.deviceTokens.splice(idx, 1);
        await this.persist();
        return true;
      }
      return false;
    });
  }

  public adminGetDeviceTokens(userId?: string): DeviceToken[] {
    const list = this.data.deviceTokens || [];
    if (userId) {
      return list.filter((d) => d.userId === userId && d.isActive);
    }
    return list;
  }

  public async adminCleanupInvalidTokens(): Promise<number> {
    return await this.mutex.run(async () => {
      this.data.deviceTokens = this.data.deviceTokens || [];
      const initialCount = this.data.deviceTokens.length;
      this.data.deviceTokens = this.data.deviceTokens.filter((d) => d.isActive);
      const removed = initialCount - this.data.deviceTokens.length;
      if (removed > 0) {
        await this.persist();
      }
      return removed;
    });
  }

  // Notification Preferences
  public adminGetNotificationPreferences(userId: string): NotificationPreference {
    this.data.notificationPreferences = this.data.notificationPreferences || [];
    const pref = this.data.notificationPreferences.find((p) => p.userId === userId);
    if (pref) return pref;

    // Default preferences
    return {
      userId,
      newBooking: true,
      bookingConfirmation: true,
      cancellation: true,
      sessionWarning: true,
      payment: true,
      inventory: true,
      dailyClosing: true,
      security: true,
      reports: true,
      channels: {
        inApp: true,
        fcmPush: true,
        whatsapp: true
      },
      updatedAt: new Date().toISOString()
    };
  }

  public async adminUpdateNotificationPreferences(
    userId: string,
    updates: Partial<NotificationPreference>
  ): Promise<NotificationPreference> {
    return await this.mutex.run(async () => {
      this.data.notificationPreferences = this.data.notificationPreferences || [];
      let pref = this.data.notificationPreferences.find((p) => p.userId === userId);
      const current = this.adminGetNotificationPreferences(userId);

      const updated: NotificationPreference = {
        ...current,
        ...updates,
        // Security notifications cannot be disabled by policy
        security: true,
        channels: {
          ...current.channels,
          ...(updates.channels || {})
        },
        updatedAt: new Date().toISOString()
      };

      if (!pref) {
        this.data.notificationPreferences.push(updated);
      } else {
        Object.assign(pref, updated);
      }

      await this.persist();
      return updated;
    });
  }

  // Suggest Alternative Slot
  public async adminSuggestAlternativeSlot(
    bookingId: string,
    payload: { date: string; startTime: string; note?: string },
    staffUser: User
  ): Promise<Booking> {
    return await this.mutex.run(async () => {
      const booking = this.data.bookings.find((b) => b.id === bookingId || b.bookingCode === bookingId);
      if (!booking) throw new Error('Booking not found');

      // Check slot availability on alternative date/time
      const slots = this.getAvailableSlots(booking.experienceId, payload.date, booking.durationMinutes, booking.playersCount);
      const targetSlot = slots.find((s) => s.startTime === payload.startTime);
      if (!targetSlot || !targetSlot.isAvailable) {
        throw new Error(targetSlot?.reason || 'The alternative time slot is not available.');
      }

      const startMin = this.timeToMinutes(payload.startTime);
      const endMin = startMin + booking.durationMinutes;
      const endTime = this.minutesToTime(endMin);

      const oldStatus = booking.status;
      booking.status = 'Alternative Suggested';
      booking.alternativeSlot = {
        date: payload.date,
        startTime: payload.startTime,
        endTime,
        stationId: targetSlot.stationId,
        stationName: targetSlot.stationName,
        offeredAt: new Date().toISOString(),
        offeredBy: staffUser.name,
        status: 'offered'
      };
      if (payload.note) {
        booking.staffNotes = `${booking.staffNotes ? booking.staffNotes + '\n' : ''}[Alt Time Note]: ${payload.note}`;
      }
      booking.updatedAt = new Date().toISOString();

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'SUGGEST_ALTERNATIVE_TIME',
        recordType: 'booking',
        recordId: booking.id,
        oldValue: { status: oldStatus },
        newValue: { alternativeSlot: booking.alternativeSlot }
      });

      realtimeHub.broadcast({
        type: 'BOOKING_ALTERNATIVE_OFFERED',
        bookingCode: booking.bookingCode,
        date: payload.date,
        startTime: payload.startTime,
        endTime,
        timestamp: new Date().toISOString(),
        meta: {
          customerName: booking.customerName,
          customerPhone: booking.customerPhone,
          note: payload.note
        }
      });

      // Send Customer Notification
      const altMessage = `Your requested slot is unavailable.\n\nAlternative slot:\nDate: ${payload.date}\nTime: ${this.formatMinutesDisplay(startMin)} – ${this.formatMinutesDisplay(endMin)}\nExperience: ${booking.experienceName}\n\nPlease reply or click to confirm your reservation.`;

      await this.createNotification({
        recipientPhone: booking.customerPhone,
        type: 'alternative_suggested',
        title: 'Alternative Slot Suggested',
        message: altMessage,
        priority: 'important',
        channel: 'all',
        relatedRecordId: booking.id,
        relatedRecordType: 'booking',
        meta: {
          bookingCode: booking.bookingCode,
          altDate: payload.date,
          altTime: payload.startTime
        }
      });

      return booking;
    });
  }

  // Customer responds to alternative slot
  public async customerRespondToAlternativeSlot(
    bookingId: string,
    action: 'accept' | 'decline'
  ): Promise<Booking> {
    return await this.mutex.run(async () => {
      const booking = this.data.bookings.find((b) => b.id === bookingId || b.bookingCode === bookingId);
      if (!booking) throw new Error('Booking not found');
      if (!booking.alternativeSlot || booking.alternativeSlot.status !== 'offered') {
        throw new Error('No pending alternative slot offer on this booking.');
      }

      const now = new Date().toISOString();

      if (action === 'accept') {
        const alt = booking.alternativeSlot;
        const startMin = this.timeToMinutes(alt.startTime);
        const endMin = this.timeToMinutes(alt.endTime);

        booking.date = alt.date;
        booking.startTime = alt.startTime;
        booking.endTime = alt.endTime;
        booking.displayTimeRange = `${this.formatMinutesDisplay(startMin)} – ${this.formatMinutesDisplay(endMin)}`;
        if (alt.stationId) booking.stationId = alt.stationId;
        if (alt.stationName) booking.stationName = alt.stationName;

        booking.status = 'Confirmed';
        booking.alternativeSlot.status = 'accepted';
        booking.updatedAt = now;

        await this.persist();

        await this.recordAudit({
          userId: 'customer',
          userName: booking.customerName,
          action: 'ACCEPT_ALTERNATIVE_SLOT',
          recordType: 'booking',
          recordId: booking.id,
          newValue: { date: booking.date, time: booking.startTime, status: 'Confirmed' }
        });

        realtimeHub.broadcast({
          type: 'BOOKING_STATUS_CHANGED',
          bookingCode: booking.bookingCode,
          stationId: booking.stationId,
          date: booking.date,
          startTime: booking.startTime,
          endTime: booking.endTime,
          timestamp: now,
          meta: { status: 'Confirmed', message: 'Customer accepted alternative slot.' }
        });

        // Notify staff
        await this.createNotification({
          type: 'alternative_accepted',
          title: 'Alternative Slot Accepted',
          message: `Customer ${booking.customerName} accepted alternative slot for ${booking.bookingCode} on ${this.formatIndiaDateDisplay(booking.date)} at ${booking.startTime}.`,
          priority: 'normal',
          channel: 'in_app',
          relatedRecordId: booking.id,
          relatedRecordType: 'booking'
        });
      } else {
        booking.status = 'Rejected';
        booking.alternativeSlot.status = 'declined';
        booking.rejectionReason = 'Customer declined alternative slot offer.';
        booking.updatedAt = now;

        await this.persist();

        realtimeHub.broadcast({
          type: 'BOOKING_STATUS_CHANGED',
          bookingCode: booking.bookingCode,
          timestamp: now,
          meta: { status: 'Rejected', message: 'Customer declined alternative slot.' }
        });

        await this.createNotification({
          type: 'alternative_declined',
          title: 'Alternative Slot Declined',
          message: `Customer ${booking.customerName} declined alternative slot for ${booking.bookingCode}.`,
          priority: 'normal',
          channel: 'in_app',
          relatedRecordId: booking.id,
          relatedRecordType: 'booking'
        });
      }

      return booking;
    });
  }

  // WhatsApp Incoming Message Handler & Bot Engine
  public async whatsAppHandleIncomingMessage(
    customerPhone: string,
    rawText: string,
    customerName?: string
  ): Promise<{ replyText: string; bookingCreated?: Booking }> {
    return await this.mutex.run(async () => {
      this.data.whatsAppMessages = this.data.whatsAppMessages || [];
      const cleanPhone = customerPhone.replace(/\D/g, '');
      const text = rawText.trim();
      const lower = text.toLowerCase();
      const now = new Date().toISOString();

      // 1. Record inbound message
      const inboundMsg: WhatsAppMessage = {
        id: `wamsg_in_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        conversationId: `conv_${cleanPhone}`,
        direction: 'inbound',
        customerPhone,
        customerName,
        text,
        timestamp: now,
        status: 'read'
      };
      this.data.whatsAppMessages.unshift(inboundMsg);

      let replyText = '';
      let bookingCreated: Booking | undefined;

      const storeLocation = `The Nitro Station – Gaming Adda\nShop No. 6, Channamma Arcade,\nPrashant Layout, Vidyanagar,\nHubli – 580031, Karnataka, India\n\nGet Directions: https://maps.app.goo.gl/oNoAPxpcmVDkoER57`;
      const storeHours = `Store Timings:\nMonday – Sunday: ${this.data.businessSettings?.openingTimeFormatted || this.data.businessSettings?.openingTime || '11:00 AM'} – ${this.data.businessSettings?.closingTime || '11:00 PM'}\nOpen 7 Days a week in Vidyanagar, Hubli.`;

      // Check greetings or menu command
      if (lower === 'hi' || lower === 'hello' || lower === 'hey' || lower === 'start' || lower === 'menu' || lower === '0') {
        replyText = `The Nitro Station – Gaming Adda\n\nOptions:\n1. Book a Slot\n2. Gaming & Prices\n3. Games\n4. Check Availability\n5. Snacks & Beverages\n6. Tournaments\n7. Location & Directions\n8. Store Timings\n9. Contact\n10. Open Website\n\nReply with a number (1-10) to choose an option.`;
      } else if (lower === '1' || lower === 'book' || lower === 'book slot') {
        replyText = `To book a slot via WhatsApp, reply with your details in this format:\n\n*BOOK [Experience] [Date YYYY-MM-DD] [Time HH:MM] [Duration Mins] [Players]*\n\nExample:\nBOOK PS5 2026-10-04 18:00 60 2\n\nExperiences: PS5, Racing, VR\n\nOr reserve directly on our website:\nhttps://thenitrostation.com`;
      } else if (lower === '2' || lower === 'prices' || lower === 'pricing') {
        replyText = `The Nitro Station – Gaming & Prices:\n\n• PS5 Gaming: ₹100 / player / hr (4K HDR, DualSense Wireless)\n• Racing Simulator: ₹200 / hr (Pro Rig, Force Feedback)\n• VR Gaming: ₹250 / 30 mins (Adrenaline VR)\n\nPayment: Cash or UPI at Store. No advance online payment required!`;
      } else if (lower === '3' || lower === 'games') {
        replyText = `Featured Games at The Nitro Station:\n\n• PS5: Marvel's Spider-Man 2, FC 24, God of War Ragnarök, Mortal Kombat 1, Horizon Forbidden West, Tekken 8\n• Racing Simulator: Gran Turismo 7, F1 24, Assetto Corsa Competizione\n• VR Gaming: Beat Saber, SUPERHOT VR, Horizon Call of the Mountain\n\nAll games pre-installed and ready to play!`;
      } else if (lower === '4' || lower === 'availability' || lower === 'check availability') {
        const today = this.getIndiaDateStr();
        const ps5Slots = this.getAvailableSlots('exp_ps5', today, 60, 1).filter((s) => s.isAvailable).length;
        const racingSlots = this.getAvailableSlots('exp_racing_sim', today, 60, 1).filter((s) => s.isAvailable).length;
        const vrSlots = this.getAvailableSlots('exp_vr', today, 30, 1).filter((s) => s.isAvailable).length;

        replyText = `Live Availability for Today (${today}):\n\n• PS5 Gaming: ${ps5Slots} slots available\n• Racing Simulator: ${racingSlots} slots available\n• VR Gaming: ${vrSlots} slots available\n\nStore is Open from 11:00 AM onwards.\nReply *1* to book your slot now!`;
      } else if (lower === '5' || lower === 'snacks' || lower === 'beverages') {
        replyText = `Snacks & Chilled Beverages:\n\n• Loaded Nachos with Warm Cheese: ₹90\n• Crispy Peri-Peri Fries: ₹80\n• Grilled Cheese & Corn Sandwich: ₹90\n• Red Bull Energy Drink: ₹125\n• Monster Energy Drink: ₹120\n• Mountain Dew / Thums Up (Chilled): ₹40\n• Packaged Mineral Water: ₹20`;
      } else if (lower === '6' || lower === 'tournaments') {
        replyText = `Tournaments & Community:\n\n• Weekly EA FC 24 Showdown\n• Monthly F1 Hot-Lap Championship\n• Weekend Knockout Cups\n\nVisit store or follow @thenitrostation for registrations and prize pools!`;
      } else if (lower === '7' || lower === 'location' || lower === 'directions') {
        replyText = `${storeLocation}`;
      } else if (lower === '8' || lower === 'timings' || lower === 'hours') {
        replyText = `${storeHours}`;
      } else if (lower === '9' || lower === 'contact') {
        replyText = `The Nitro Station Support:\n\nPhone: +91 8088147099\nEmail: info@thenitrostation.com\nWhatsApp: +91 8088147099\nLocation: Shop No. 6, Channamma Arcade, Vidyanagar, Hubli`;
      } else if (lower === '10' || lower === 'website') {
        replyText = `Visit our website:\nhttps://thenitrostation.com\nExplore live station statuses, full game library, and instant bookings!`;
      } else if (lower.startsWith('book ') || lower.startsWith('booking ')) {
        // Structured WhatsApp booking parser:
        // Format: BOOK [EXP] [DATE] [TIME] [DURATION] [PLAYERS]
        try {
          const parts = text.split(/\s+/).slice(1);
          let expKeyword = parts[0]?.toLowerCase() || 'ps5';
          let expId = 'exp_ps5';
          if (expKeyword.includes('race') || expKeyword.includes('sim')) expId = 'exp_racing_sim';
          if (expKeyword.includes('vr')) expId = 'exp_vr';

          const targetDate = parts[1] && parts[1].includes('-') ? parts[1] : this.getIndiaDateStr();
          const targetTime = parts[2] && parts[2].includes(':') ? parts[2] : '18:00';
          const duration = parts[3] ? parseInt(parts[3], 10) : (expId === 'exp_vr' ? 30 : 60);
          const players = parts[4] ? parseInt(parts[4], 10) : 1;

          // 1. Create central hold
          const hold = await this.createTemporaryHold({
            experienceId: expId,
            date: targetDate,
            startTime: targetTime,
            durationMinutes: duration,
            playersCount: players
          });

          // 2. Create pending booking via central booking engine
          const booking = await this.createBooking({
            holdToken: hold.holdToken,
            customerName: customerName || 'WhatsApp Customer',
            customerPhone: customerPhone,
            bookingMethod: 'whatsapp',
            experienceId: expId,
            date: targetDate,
            startTime: targetTime,
            durationMinutes: duration,
            playersCount: players
          });

          bookingCreated = booking;

          replyText = `New Booking Request Received!\n\nBooking ID: ${booking.bookingCode}\nExperience: ${booking.experienceName}\nDate: ${this.formatIndiaDateDisplay(booking.date)}\nTime: ${booking.displayTimeRange}\nPlayers: ${booking.playersCount}\nTotal: ₹${booking.pricing.grandTotal}\nStatus: Pending Staff Review\n\nPayment: Pay at store via Cash or UPI.\nOur team will review and confirm your slot shortly!`;
        } catch (err: any) {
          replyText = `Could not create booking: ${err.message || 'Slot unavailable'}.\n\nPlease check availability by replying *4* or book directly online at https://thenitrostation.com.`;
        }
      } else {
        replyText = `Hello! Thank you for messaging The Nitro Station – Gaming Adda.\n\nReply *menu* to see all options or *1* to book a gaming session.`;
      }

      // Record outbound message
      const outboundMsg: WhatsAppMessage = {
        id: `wamsg_out_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        conversationId: `conv_${cleanPhone}`,
        direction: 'outbound',
        customerPhone,
        text: replyText,
        timestamp: new Date().toISOString(),
        status: 'delivered',
        bookingId: bookingCreated?.id
      };
      this.data.whatsAppMessages.unshift(outboundMsg);

      await this.persist();

      // Realtime broadcast of WhatsApp message
      realtimeHub.broadcast({
        type: 'WHATSAPP_MESSAGE_RECEIVED',
        timestamp: new Date().toISOString(),
        meta: {
          customerPhone,
          text,
          replyText,
          bookingCreated: bookingCreated ? { id: bookingCreated.id, code: bookingCreated.bookingCode } : undefined
        }
      });

      return { replyText, bookingCreated };
    });
  }

  public adminGetWhatsAppMessages(phone?: string, limit: number = 100): WhatsAppMessage[] {
    let list = this.data.whatsAppMessages || [];
    if (phone) {
      const clean = phone.replace(/\D/g, '');
      list = list.filter((m) => m.customerPhone.replace(/\D/g, '').includes(clean));
    }
    return list.slice(0, limit);
  }

  public adminGetWhatsAppConfig(): WhatsAppConfig {
    const raw = this.data.whatsAppConfig;
    if (!raw) {
      return {
        phoneNumberId: 'wh_pn_hubli_prod_01',
        businessAccountId: 'wh_waba_nitro_hubli',
        displayPhoneNumber: '+91 8088147099',
        webhookVerifyToken: process.env.WHATSAPP_VERIFY_TOKEN || '',
        isEnabled: true,
        autoReplyEnabled: true,
        officialMapsUrl: 'https://maps.app.goo.gl/oNoAPxpcmVDkoER57',
        updatedAt: new Date().toISOString()
      };
    }
    return {
      ...raw,
      webhookVerifyToken: decryptSecret(raw.webhookVerifyToken)
    };
  }

  public adminGetWhatsAppConfigMasked(): WhatsAppConfig {
    const cfg = this.adminGetWhatsAppConfig();
    return {
      ...cfg,
      webhookVerifyToken: cfg.webhookVerifyToken ? '••••••••' : ''
    };
  }

  public async adminUpdateWhatsAppConfig(updates: Partial<WhatsAppConfig>, staffUser: User): Promise<WhatsAppConfig> {
    return await this.mutex.run(async () => {
      const current = this.adminGetWhatsAppConfig();
      const next: WhatsAppConfig = {
        ...current,
        updatedAt: new Date().toISOString()
      };
      if (typeof updates.phoneNumberId === 'string') next.phoneNumberId = updates.phoneNumberId.trim().slice(0, 100);
      if (typeof updates.businessAccountId === 'string') next.businessAccountId = updates.businessAccountId.trim().slice(0, 100);
      if (typeof updates.displayPhoneNumber === 'string') next.displayPhoneNumber = updates.displayPhoneNumber.trim().slice(0, 32);
      if (
        typeof updates.webhookVerifyToken === 'string' &&
        updates.webhookVerifyToken.trim() &&
        updates.webhookVerifyToken.trim() !== '••••••••'
      ) {
        next.webhookVerifyToken = updates.webhookVerifyToken.trim().slice(0, 200);
      }
      if (typeof updates.isEnabled === 'boolean') next.isEnabled = updates.isEnabled;
      if (typeof updates.autoReplyEnabled === 'boolean') next.autoReplyEnabled = updates.autoReplyEnabled;
      if (typeof updates.officialMapsUrl === 'string' && /^https:\/\//i.test(updates.officialMapsUrl.trim())) {
        next.officialMapsUrl = updates.officialMapsUrl.trim().slice(0, 300);
      }

      const storedConfig: WhatsAppConfig = {
        ...next,
        webhookVerifyToken: next.webhookVerifyToken ? encryptSecret(next.webhookVerifyToken) : ''
      };
      this.data.whatsAppConfig = storedConfig;
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'UPDATE_WHATSAPP_CONFIG',
        recordType: 'settings',
        recordId: 'whatsapp_config',
        newValue: this.redactSensitive(next)
      });

      return this.adminGetWhatsAppConfigMasked();
    });
  }

  // Automatic Booking Reminders (24h and 2h before session)
  public async checkAndSendBookingReminders(): Promise<void> {
    const confirmedBookings = (this.data.bookings || []).filter(
      (b) => b.status === 'Confirmed'
    );
    const nowTime = new Date().getTime();

    for (const b of confirmedBookings) {
      try {
        const sessionDate = b.date;
        const [h, m] = b.startTime.split(':').map(Number);
        const bookingStartTime = new Date(`${sessionDate}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).getTime();
        const diffHours = (bookingStartTime - nowTime) / (1000 * 60 * 60);

        // 24 Hours Reminder (between 23h and 25h)
        if (diffHours >= 23 && diffHours <= 25) {
          const key = `reminder_24h_${b.id}`;
          await this.createNotification({
            recipientPhone: b.customerPhone,
            type: 'booking_reminder',
            title: 'Gaming Session Tomorrow!',
            message: `Reminder: Your gaming session at The Nitro Station is tomorrow on ${b.date} at ${b.displayTimeRange} (${b.experienceName}). Location: Vidyanagar, Hubli. See you soon!`,
            priority: 'normal',
            channel: 'all',
            relatedRecordId: b.id,
            relatedRecordType: 'booking',
            idempotencyKey: key
          });
        }

        // 2 Hours Reminder (between 1.5h and 2.5h)
        if (diffHours >= 1.5 && diffHours <= 2.5) {
          const key = `reminder_2h_${b.id}`;
          await this.createNotification({
            recipientPhone: b.customerPhone,
            type: 'booking_reminder',
            title: 'Session Starts in 2 Hours',
            message: `Reminder: Your gaming session starts at ${b.startTime} today at The Nitro Station (${b.stationName || b.experienceName}). Get Directions: https://maps.app.goo.gl/oNoAPxpcmVDkoER57`,
            priority: 'normal',
            channel: 'all',
            relatedRecordId: b.id,
            relatedRecordType: 'booking',
            idempotencyKey: key
          });
        }

        // 30 Minutes Reminder (between 25 mins and 35 mins)
        if (diffHours >= 0.41 && diffHours <= 0.6) {
          const key = `reminder_30m_${b.id}`;
          await this.createNotification({
            recipientPhone: b.customerPhone,
            type: 'booking_reminder',
            title: 'Your Session Starts in 30 Minutes!',
            message: `Reminder: Your gaming session starts in 30 minutes at ${b.startTime} today at The Nitro Station (${b.stationName || b.experienceName}). Get Directions: https://maps.app.goo.gl/oNoAPxpcmVDkoER57`,
            priority: 'normal',
            channel: 'all',
            relatedRecordId: b.id,
            relatedRecordType: 'booking',
            idempotencyKey: key
          });
        }
      } catch {
        // Continue loop if date calculation fails
      }
    }
  }

  // Automatic Session End Warning (10 minutes before session ends)
  public async checkActiveSessionsForWarnings(): Promise<void> {
    const activeBookings = (this.data.bookings || []).filter(
      (b) => (b.status === 'Playing' || b.sessionStatus === 'active') && b.sessionEndTime
    );
    const nowTime = new Date().getTime();

    for (const b of activeBookings) {
      try {
        const endTime = new Date(b.sessionEndTime!).getTime();
        const remainingMinutes = (endTime - nowTime) / (1000 * 60);

        // If between 8 and 12 minutes remaining, send 10-minute warning
        if (remainingMinutes >= 8 && remainingMinutes <= 12) {
          const key = `session_warn_10m_${b.id}`;
          await this.createNotification({
            type: 'session_ending',
            title: 'Session ending soon',
            message: `Station: ${b.stationName || 'Station'}\nCustomer: ${b.customerName}\nBooking: ${b.bookingCode}\nEnds in: 10 minutes`,
            priority: 'important',
            channel: 'in_app',
            relatedRecordId: b.id,
            relatedRecordType: 'booking',
            idempotencyKey: key,
            meta: {
              stationId: b.stationId,
              bookingCode: b.bookingCode,
              customerName: b.customerName
            }
          });
        }
      } catch {
        // Continue loop
      }
    }
  }
  // ==========================================
  // STEP 10: CUSTOMER BOOKING MANAGEMENT
  // ==========================================

  public customerGetBookingsByPhone(phone: string): Booking[] {
    const cleanPhone = phone.replace(/\D/g, '');
    if (!cleanPhone || cleanPhone.length < 5) return [];

    const bookings = (this.data.bookings || [])
      .filter((b) => {
        const bPhone = (b.customerPhone || '').replace(/\D/g, '');
        return bPhone.includes(cleanPhone) || cleanPhone.includes(bPhone);
      })
      .map((b) => this.sanitizeBookingForClient(b));

    return bookings.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  public customerGetBookingById(idOrCode: string, phone?: string): Booking {
    const clean = idOrCode.trim();
    const booking = (this.data.bookings || []).find(
      (b) => b.id === clean || b.bookingCode.toUpperCase() === clean.toUpperCase()
    );
    if (!booking) {
      throw new Error('Booking not found with the provided details.');
    }

    if (phone) {
      const cleanPhone = phone.replace(/\D/g, '');
      const bPhone = (booking.customerPhone || '').replace(/\D/g, '');
      if (!bPhone.includes(cleanPhone) && !cleanPhone.includes(bPhone)) {
        throw new Error('Unauthorized access. This booking belongs to a different contact number.');
      }
    }

    return this.sanitizeBookingForClient(booking);
  }

  public customerGetRescheduleAvailability(
    bookingId: string,
    targetDate: string,
    durationMinutes?: number,
    playersCount?: number
  ): AvailableTimeSlot[] {
    const booking = this.data.bookings.find((b) => b.id === bookingId || b.bookingCode === bookingId);
    if (!booking) throw new Error('Booking not found');

    const duration = durationMinutes || booking.durationMinutes;
    const players = playersCount || booking.playersCount;

    // Get all slots for target experience and date
    const allSlots = this.getAvailableSlots(booking.experienceId, targetDate, duration, players);

    // If target date is same as booking date, current booking's slot can be considered available for the same customer
    if (booking.date === targetDate) {
      return allSlots.map((slot) => {
        if (!slot.isAvailable && slot.stationId === booking.stationId && slot.startTime === booking.startTime) {
          return {
            ...slot,
            isAvailable: true,
            status: 'AVAILABLE' as SlotAvailabilityStatus,
            reason: undefined
          };
        }
        return slot;
      });
    }

    return allSlots;
  }

  public async customerCancelBooking(
    bookingId: string,
    phone: string,
    reason?: string
  ): Promise<Booking> {
    return await this.mutex.run(async () => {
      const booking = this.data.bookings.find((b) => b.id === bookingId || b.bookingCode === bookingId);
      if (!booking) throw new Error('Booking not found.');

      // Server-side customer ownership check
      const cleanPhone = phone.replace(/\D/g, '');
      const bPhone = (booking.customerPhone || '').replace(/\D/g, '');
      if (!bPhone.includes(cleanPhone) && !cleanPhone.includes(bPhone)) {
        throw new Error('Unauthorized: You can only cancel your own bookings.');
      }

      // Check cancellable state
      if (booking.status === 'Cancelled') {
        throw new Error('This booking is already cancelled.');
      }
      if (booking.status === 'Completed') {
        throw new Error('Cannot cancel a booking that has already been completed.');
      }
      if (booking.status === 'Playing' || booking.sessionStatus === 'active') {
        throw new Error('Cannot cancel a session that is currently in progress.');
      }

      // Check cancellation window from business settings
      const minNoticeMinutes = this.data.businessSettings?.bookingRules?.cancellationWindowMinutes ?? 60;
      const { todayDate, currentMinutes } = this.getIndiaTime();

      if (booking.date < todayDate) {
        throw new Error('Cannot cancel a past booking.');
      }

      const bookingStartMin = this.timeToMinutes(booking.startTime);
      if (booking.date === todayDate && bookingStartMin - currentMinutes < minNoticeMinutes) {
        if (bookingStartMin <= currentMinutes) {
          throw new Error('Cannot cancel because the slot time has already passed.');
        }
      }

      const oldStatus = booking.status;
      const now = new Date().toISOString();

      booking.status = 'Cancelled';
      booking.cancellationReason = reason ? reason.trim() : 'Cancelled by customer online';
      booking.updatedAt = now;

      // Release station if currently reserved for this booking
      const station = this.data.equipmentStations.find((s) => s.id === booking.stationId);
      if (station && station.status === 'reserved') {
        station.status = 'available';
        station.updatedAt = now;
      }

      await this.persist();

      // Record Audit
      await this.recordAudit({
        userId: 'customer',
        userName: booking.customerName,
        action: 'CUSTOMER_CANCEL_BOOKING',
        recordType: 'booking',
        recordId: booking.id,
        oldValue: { status: oldStatus },
        newValue: { status: 'Cancelled', reason: booking.cancellationReason }
      });

      // Realtime Broadcasts
      realtimeHub.broadcast({
        type: 'BOOKING_CANCELLED',
        bookingCode: booking.bookingCode,
        experienceId: booking.experienceId,
        stationId: booking.stationId,
        date: booking.date,
        startTime: booking.startTime,
        endTime: booking.endTime,
        timestamp: now,
        meta: { reason: booking.cancellationReason, cancelledBy: 'customer' }
      });

      realtimeHub.broadcast({
        type: 'SLOT_AVAILABLE',
        experienceId: booking.experienceId,
        stationId: booking.stationId,
        date: booking.date,
        startTime: booking.startTime,
        endTime: booking.endTime,
        timestamp: now,
        meta: { reason: 'Slot released after customer cancellation' }
      });

      // Check waitlist to notify any waiting customer
      const waitlist = this.data.waitlistEntries || [];
      const waiting = waitlist.find(
        (w) => w.experienceId === booking.experienceId && w.date === booking.date && w.status === 'WAITING'
      );
      if (waiting) {
        waiting.status = 'NOTIFIED';
        waiting.notifiedAt = now;
        waiting.notes = `${waiting.notes ? waiting.notes + ' | ' : ''}Slot opened by cancellation of ${booking.bookingCode}`;
        await this.persist();

        await this.createNotification({
          type: 'system',
          title: 'Waitlist Customer Notified',
          message: `Slot on ${this.formatIndiaDateDisplay(booking.date)} at ${booking.startTime} released by ${booking.bookingCode}. Waitlist customer ${waiting.customerName} (${waiting.customerPhone}) notified.`,
          priority: 'normal',
          channel: 'in_app'
        });
      }

      // Notification to Staff
      await this.createNotification({
        type: 'booking_cancelled',
        title: 'Booking Cancelled by Customer',
        message: `Booking ${booking.bookingCode} for ${booking.customerName} on ${this.formatIndiaDateDisplay(booking.date)} at ${booking.displayTimeRange} was cancelled.\nReason: ${booking.cancellationReason}`,
        priority: 'important',
        channel: 'all',
        relatedRecordId: booking.id,
        relatedRecordType: 'booking',
        recipientPhone: booking.customerPhone
      });

      return booking;
    });
  }

  public async customerRescheduleBooking(
    bookingId: string,
    phone: string,
    payload: {
      newDate: string;
      newStartTime: string;
      holdToken?: string;
      durationMinutes?: number;
      playersCount?: number;
    }
  ): Promise<Booking> {
    return await this.mutex.run(async () => {
      const booking = this.data.bookings.find((b) => b.id === bookingId || b.bookingCode === bookingId);
      if (!booking) throw new Error('Booking not found.');

      // Server-side customer ownership check
      const cleanPhone = phone.replace(/\D/g, '');
      const bPhone = (booking.customerPhone || '').replace(/\D/g, '');
      if (!bPhone.includes(cleanPhone) && !cleanPhone.includes(bPhone)) {
        throw new Error('Unauthorized: You can only reschedule your own bookings.');
      }

      // State check
      if (booking.status === 'Cancelled' || booking.status === 'Completed' || booking.status === 'Rejected') {
        throw new Error(`Cannot reschedule a booking with status ${booking.status}.`);
      }
      if (booking.status === 'Playing' || booking.sessionStatus === 'active') {
        throw new Error('Cannot reschedule a session currently in progress.');
      }

      const durationMinutes = payload.durationMinutes || booking.durationMinutes;
      const playersCount = payload.playersCount || booking.playersCount;
      const newDate = payload.newDate;
      const newStartTime = payload.newStartTime;

      const startMin = this.timeToMinutes(newStartTime);
      const endMin = startMin + durationMinutes;
      const newEndTime = this.minutesToTime(endMin);

      // Business hours check (11:00 AM - 11:00 PM)
      if (startMin < 660 || endMin > 1380) {
        throw new Error('Reschedule slot must fall within store hours (11:00 AM to 11:00 PM).');
      }

      // Past time & store closure check (Asia/Kolkata)
      const { todayDate, currentMinutes } = this.getIndiaTime();
      if (newDate < todayDate) {
        throw new Error('Cannot reschedule to a past date.');
      }
      const closureForDate = this.getStoreClosureForDate(newDate);
      if (closureForDate && this.doesIntervalOverlapClosure(closureForDate, startMin, endMin)) {
        throw new Error(this.formatClosureMessage(closureForDate, todayDate));
      }
      if (newDate === todayDate && startMin < currentMinutes - 5) {
        throw new Error('Selected time slot has already passed today.');
      }

      let targetStationId = booking.stationId;
      let targetStationName = booking.stationName;

      // If holdToken provided, verify hold
      if (payload.holdToken) {
        const hold = this.data.temporaryHolds.find((h) => h.holdToken === payload.holdToken);
        if (hold && hold.status === 'active') {
          targetStationId = hold.stationId;
          targetStationName = hold.stationName;
          hold.status = 'converted';
        }
      }

      // Re-verify slot availability atomically
      const conflict = this.data.bookings.find((b) => {
        if (b.id === booking.id) return false; // Exclude own booking
        if (b.stationId !== targetStationId || b.date !== newDate) return false;
        if (b.status === 'Cancelled' || b.status === 'Rejected') return false;
        const bStart = this.timeToMinutes(b.startTime);
        const bEnd = this.timeToMinutes(b.endTime);
        return Math.max(startMin, bStart) < Math.min(endMin, bEnd);
      });

      if (conflict) {
        throw new Error('This time is no longer available. Please select another slot.');
      }

      const oldDate = booking.date;
      const oldStartTime = booking.startTime;
      const oldEndTime = booking.endTime;
      const oldStationId = booking.stationId;
      const oldDisplayRange = booking.displayTimeRange;

      // Price calculation if duration or players changed
      const exp = this.data.gamingExperiences.find((e) => e.id === booking.experienceId);
      const pricingTier = this.data.pricingTiers.find((p) => p.experienceId === booking.experienceId);
      const ratePerUnit = pricingTier?.ratePerUnit || exp?.pricingReference.amount || 100;
      const unitDurationMinutes = pricingTier?.durationMinutes || (booking.experienceId === 'exp_vr' ? 30 : 60);
      const unitsBilled = Math.ceil(durationMinutes / unitDurationMinutes);
      const newGamingTotal = Math.round(ratePerUnit * unitsBilled * playersCount);
      const snacksTotal = booking.pricing?.snacksTotal || 0;
      const newGrandTotal = newGamingTotal + snacksTotal;

      const now = new Date().toISOString();

      booking.date = newDate;
      booking.startTime = newStartTime;
      booking.endTime = newEndTime;
      booking.displayTimeRange = `${this.formatMinutesDisplay(startMin)} – ${this.formatMinutesDisplay(endMin)}`;
      booking.durationMinutes = durationMinutes;
      booking.durationLabel = durationMinutes >= 60 ? `${durationMinutes / 60} Hour${durationMinutes / 60 > 1 ? 's' : ''}` : `${durationMinutes} Mins`;
      booking.playersCount = playersCount;
      booking.stationId = targetStationId;
      booking.stationName = targetStationName;
      booking.status = 'Confirmed';
      booking.updatedAt = now;

      // Update pricing structure
      booking.pricing = {
        ratePerUnit,
        unitLabel: pricingTier?.unitLabel || exp?.pricingReference.unit || 'player / hour',
        unitsBilled,
        gamingTotal: newGamingTotal,
        snacksTotal,
        grandTotal: newGrandTotal
      };

      // Recalculate payment status based on amount already paid vs new grand total
      const amountPaid = booking.amountPaid || 0;
      if (amountPaid >= newGrandTotal) {
        booking.paymentStatus = 'paid';
      } else if (amountPaid > 0) {
        booking.paymentStatus = 'partially_paid';
      } else {
        booking.paymentStatus = 'unpaid';
      }

      const noteEntry = `[${this.formatIndiaDateTimeDisplay()} - Customer Rescheduled]: From ${this.formatIndiaDateDisplay(oldDate)} ${oldDisplayRange} to ${this.formatIndiaDateDisplay(newDate)} ${booking.displayTimeRange}`;
      booking.staffNotes = booking.staffNotes ? `${booking.staffNotes}\n${noteEntry}` : noteEntry;
      // Rotate opaque QR pass and update expiry to the new rescheduled end time
      this.issueOpaqueBookingQrPass(booking);

      await this.persist();

      // Record Audit
      await this.recordAudit({
        userId: 'customer',
        userName: booking.customerName,
        action: 'CUSTOMER_RESCHEDULE_BOOKING',
        recordType: 'booking',
        recordId: booking.id,
        oldValue: { date: oldDate, startTime: oldStartTime, endTime: oldEndTime, stationId: oldStationId },
        newValue: { date: newDate, startTime: newStartTime, endTime: newEndTime, stationId: targetStationId, grandTotal: newGrandTotal }
      });

      // Broadcast old slot availability
      realtimeHub.broadcast({
        type: 'SLOT_AVAILABLE',
        experienceId: booking.experienceId,
        stationId: oldStationId,
        date: oldDate,
        startTime: oldStartTime,
        endTime: oldEndTime,
        timestamp: now,
        meta: { reason: 'Slot released by customer rescheduling' }
      });

      // Broadcast new booking schedule
      realtimeHub.broadcast({
        type: 'BOOKING_RESCHEDULED',
        bookingCode: booking.bookingCode,
        experienceId: booking.experienceId,
        stationId: targetStationId,
        date: newDate,
        startTime: newStartTime,
        endTime: newEndTime,
        timestamp: now,
        meta: { previousDate: oldDate, previousTime: oldStartTime }
      });

      // Notification
      await this.createNotification({
        type: 'system',
        title: 'Booking Rescheduled',
        message: `Booking ${booking.bookingCode} rescheduled by customer to ${newDate} at ${booking.displayTimeRange}.`,
        priority: 'normal',
        channel: 'all',
        relatedRecordId: booking.id,
        relatedRecordType: 'booking',
        recipientPhone: booking.customerPhone
      });

      return booking;
    });
  }

  public customerGetProfile(phone: string): {
    name: string;
    phone: string;
    email?: string;
    avatarUrl?: string;
    totalBookings: number;
    totalSpent: number;
    bookings: Booking[];
    nitroCredits: number;
    lifetimeCredits: number;
    hasPassword: boolean;
    hasSecurityQuestion: boolean;
    securityQuestion?: string;
    mustChangePassword: boolean;
    passwordUpdatedAt?: string;
  } {
    const normPhone = this.normalizeCustomerPhone(phone);
    const bookings = this.customerGetBookingsByPhone(normPhone);
    const completedOrConfirmed = bookings.filter((b) => b.status !== 'Cancelled' && b.status !== 'Rejected');
    const totalSpent = completedOrConfirmed.reduce((sum, b) => sum + (b.pricing?.grandTotal || 0), 0);

    const cust = (this.data.customers || []).find(
      (c) => this.normalizeCustomerPhone(c.phone) === normPhone
    );
    const latest = bookings[0];
    const name = cust?.name || latest?.customerName || 'Customer';
    const email = cust?.email || latest?.customerEmail;

    return {
      name,
      phone: normPhone,
      email,
      avatarUrl: cust?.avatarUrl,
      totalBookings: bookings.length,
      totalSpent,
      bookings,
      nitroCredits: cust?.nitroCredits || 0,
      lifetimeCredits: cust?.lifetimeCredits || 0,
      hasPassword: Boolean(cust?.passwordHash),
      hasSecurityQuestion: Boolean(cust?.securityQuestion && cust?.securityAnswerHash),
      securityQuestion: cust?.securityQuestion,
      mustChangePassword: Boolean(cust?.mustChangePassword),
      passwordUpdatedAt: cust?.passwordUpdatedAt
    };
  }

  public async customerUpdateAvatar(
    phone: string,
    avatarUrl?: string,
    avatarStoragePath?: string
  ): Promise<{
    customer: Customer;
    previousAvatarUrl?: string;
    previousStoragePath?: string;
  }> {
    return await this.mutex.run(async () => {
      const normPhone = this.normalizeCustomerPhone(phone);
      if (normPhone.length < 10) {
        throw new Error('Valid customer phone number is required.');
      }
      this.data.customers = this.data.customers || [];
      let cust = this.data.customers.find(
        (c) => this.normalizeCustomerPhone(c.phone) === normPhone
      );
      if (!cust) {
        throw new Error('Customer profile not found.');
      }
      const previousAvatarUrl = cust.avatarUrl;
      const previousStoragePath = cust.avatarStoragePath;
      cust.avatarUrl = avatarUrl;
      cust.avatarStoragePath = avatarStoragePath;
      cust.updatedAt = new Date().toISOString();
      await this.persist();
      return {
        customer: this.sanitizeCustomer(cust),
        previousAvatarUrl,
        previousStoragePath
      };
    });
  }

  public async customerUpdateProfile(
    phone: string,
    updates: { name?: string; email?: string }
  ): Promise<{ name: string; phone: string; email?: string }> {
    return await this.mutex.run(async () => {
      const cleanPhone = phone.replace(/\D/g, '');
      const bookings = this.customerGetBookingsByPhone(phone);

      const newName = updates.name ? updates.name.trim() : undefined;
      const newEmail = updates.email ? updates.email.trim() : undefined;

      // Update in active/pending bookings
      bookings.forEach((b) => {
        if (newName) b.customerName = newName;
        if (newEmail !== undefined) b.customerEmail = newEmail;
        b.updatedAt = new Date().toISOString();
      });

      // Also update in customers array if exists
      this.data.customers = this.data.customers || [];
      let cust = this.data.customers.find((c) => c.phone.replace(/\D/g, '').includes(cleanPhone));
      if (!cust && newName) {
        const newCust: Customer = {
          id: `cust_${Date.now()}`,
          name: newName,
          phone: cleanPhone,
          email: newEmail,
          totalBookings: bookings.length,
          totalSpent: bookings.reduce((sum, b) => sum + (b.pricing?.grandTotal || 0), 0),
          createdAt: new Date().toISOString(),
          lastVisit: new Date().toISOString()
        };
        this.data.customers.push(newCust);
        cust = newCust;
      } else if (cust) {
        if (newName) cust.name = newName;
        if (newEmail !== undefined) cust.email = newEmail;
      }

      await this.persist();

      return {
        name: newName || (cust?.name ?? 'Customer'),
        phone,
        email: newEmail || cust?.email
      };
    });
  }

  // Nitro Credits & Rewards System (Step 11B)
  public customerGetRewards(): NitroReward[] {
    return (this.data.nitroRewards || []).filter((r) => r.isActive);
  }

  public customerGetRedemptions(phone: string): CustomerRewardRedemption[] {
    const cleanPhone = phone.replace(/\D/g, '');
    return (this.data.rewardRedemptions || [])
      .filter((r) => r.customerPhone.replace(/\D/g, '').includes(cleanPhone))
      .sort((a, b) => new Date(b.redeemedAt).getTime() - new Date(a.redeemedAt).getTime());
  }

  public customerGetCreditBalance(phone: string): {
    balance: number;
    lifetimeCredits: number;
    transactions: NitroCreditTransaction[];
  } {
    const cleanPhone = phone.replace(/\D/g, '');
    const cust = (this.data.customers || []).find((c) => c.phone.replace(/\D/g, '').includes(cleanPhone));
    const txs = (this.data.creditTransactions || [])
      .filter((t) => t.customerPhone.replace(/\D/g, '').includes(cleanPhone))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return {
      balance: cust?.nitroCredits || 0,
      lifetimeCredits: cust?.lifetimeCredits || cust?.nitroCredits || 0,
      transactions: txs
    };
  }

  public async customerRedeemReward(phone: string, rewardId: string): Promise<CustomerRewardRedemption> {
    return await this.mutex.run(async () => {
      const cleanPhone = phone.replace(/\D/g, '');
      this.data.customers = this.data.customers || [];
      let cust = this.data.customers.find((c) => c.phone.replace(/\D/g, '').includes(cleanPhone));

      if (!cust) {
        // Fallback: create customer record if bookings exist
        const bookings = this.customerGetBookingsByPhone(phone);
        if (bookings.length > 0) {
          cust = {
            id: `cust_${Date.now()}`,
            name: bookings[0].customerName,
            phone: cleanPhone,
            nitroCredits: 0,
            lifetimeCredits: 0,
            createdAt: new Date().toISOString()
          };
          this.data.customers.push(cust);
        } else {
          throw new Error('Customer account not found.');
        }
      }

      const rewards = this.data.nitroRewards || [];
      const reward = rewards.find((r) => r.id === rewardId && r.isActive);
      if (!reward) throw new Error('Reward offer is not available or has expired.');

      const currentBalance = cust.nitroCredits || 0;
      if (currentBalance < reward.creditsCost) {
        throw new Error(`Insufficient Nitro Credits. You need ${reward.creditsCost} credits (Current Balance: ${currentBalance}).`);
      }

      // Atomic deduction
      const previousBalance = currentBalance;
      const newBalance = previousBalance - reward.creditsCost;
      cust.nitroCredits = newBalance;

      const rewardCode = `NS-${Math.floor(1000 + Math.random() * 9000)}`;
      const now = new Date().toISOString();

      const redemption: CustomerRewardRedemption = {
        id: `rdm_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        rewardId: reward.id,
        rewardTitle: reward.title,
        rewardCode,
        customerPhone: cleanPhone,
        customerName: cust.name,
        creditsUsed: reward.creditsCost,
        redeemedAt: now,
        status: 'available'
      };

      this.data.rewardRedemptions = this.data.rewardRedemptions || [];
      this.data.rewardRedemptions.push(redemption);

      // Record credit transaction
      const tx: NitroCreditTransaction = {
        id: `tx_rdm_${redemption.id}`,
        customerPhone: cleanPhone,
        amount: -reward.creditsCost,
        type: 'reward_redemption',
        reason: `Redeemed ${reward.title} (${rewardCode})`,
        previousBalance,
        newBalance,
        createdAt: now
      };

      this.data.creditTransactions = this.data.creditTransactions || [];
      this.data.creditTransactions.push(tx);

      await this.persist();

      // Customer Notification
      await this.createNotification({
        recipientPhone: cleanPhone,
        type: 'reward_redeemed',
        title: 'Reward Redeemed ✓',
        message: `Reward: ${reward.title}\nReward Code: ${rewardCode}\nCredits Used: ${reward.creditsCost}\nRemaining Balance: ${newBalance} Nitro Credits\n\nShow this code to store staff to claim your perk!`,
        priority: 'important',
        channel: 'all',
        relatedRecordId: redemption.id,
        relatedRecordType: 'reward',
        idempotencyKey: `notif_rdm_${redemption.id}`
      });

      realtimeHub.broadcast({
        type: 'NOTIFICATION_NEW',
        timestamp: now,
        meta: { rewardCode, customerPhone: cleanPhone, newBalance }
      });

      return redemption;
    });
  }

  // Leaderboard Calculation Engine (Main Website, Public & Account)
  public getLeaderboard(period: 'monthly' | 'lifetime' | 'all_time' = 'all_time'): Array<{
    rank: number;
    customerName: string;
    avatarUrl?: string;
    rewardTier: string;
    winsCount: number;
    lifetimeCredits: number;
    monthlyCredits: number;
    displayCredits: number;
    isChampion: boolean;
  }> {
    const customers = this.data.customers || [];
    const bookings = this.data.bookings || [];
    const now = new Date();
    const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const creditTxs = this.data.creditTransactions || [];

    const resolveRewardTier = (credits: number): string => {
      if (credits >= 2500) return 'Legend';
      if (credits >= 1000) return 'Elite';
      if (credits >= 300) return 'Contender';
      return 'Rookie';
    };

    const list = customers
      .filter((c) => !c.leaderboardOptOut)
      .map((c) => {
        const cleanPhone = c.phone.replace(/\D/g, '');
        const last10 = cleanPhone.slice(-10);

        const txsForCust = creditTxs.filter((t) => t.customerPhone.replace(/\D/g, '') === cleanPhone);
        const earnedTxs = txsForCust.filter((t) => t.amount > 0 && t.type !== 'reward_redemption');
        const computedLifetime = earnedTxs.reduce((sum, t) => sum + t.amount, 0);

        // Lifetime credits must NEVER be reduced by redemptions!
        const lifetimeCredits = Math.max(c.lifetimeCredits || 0, computedLifetime, c.nitroCredits || 0);

        const monthlyEarnedTxs = earnedTxs.filter((t) => t.createdAt.startsWith(currentMonthStr));
        const monthlyCredits = monthlyEarnedTxs.reduce((sum, t) => sum + t.amount, 0);

        const winsCount = bookings.filter((b) => {
          const bLast10 = String(b.customerPhone || '').replace(/\D/g, '').slice(-10);
          return bLast10 && bLast10 === last10 && b.status === 'Completed';
        }).length;

        const displayCredits = (period === 'monthly') ? monthlyCredits : lifetimeCredits;

        return {
          id: c.id,
          customerName: c.name || 'Nitro Gamer',
          avatarUrl: c.avatarUrl || undefined,
          rewardTier: resolveRewardTier(lifetimeCredits),
          winsCount,
          lifetimeCredits,
          monthlyCredits,
          displayCredits,
          isChampion: false
        };
      })
      .filter((item) => item.displayCredits > 0)
      .sort((a, b) => b.displayCredits - a.displayCredits);

    return list.slice(0, 10).map((item, idx) => ({
      rank: idx + 1,
      customerName: item.customerName,
      avatarUrl: item.avatarUrl,
      rewardTier: item.rewardTier,
      winsCount: item.winsCount,
      lifetimeCredits: item.lifetimeCredits,
      monthlyCredits: item.monthlyCredits,
      displayCredits: item.displayCredits,
      isChampion: idx === 0
    }));
  }

  // Admin Notification Settings (Step 11B)
  public adminGetNotificationSettings(): AdminNotificationSettings {
    return (
      this.data.adminNotificationSettings || {
        remindersEnabled: true,
        remind24h: true,
        remind2h: true,
        remind30m: true,
        lateArrivalReminderEnabled: true,
        retentionEnabled: true,
        retentionInactivityDays: 14,
        birthdayBonusEnabled: true,
        birthdayBonusCredits: 200,
        quietHoursStart: '22:00',
        quietHoursEnd: '08:00',
        maxDailyNotificationsPerCustomer: 3,
        soundEnabled: true,
        channels: {
          inApp: true,
          fcmPush: true,
          whatsapp: true,
          email: false
        },
        updatedAt: new Date().toISOString()
      }
    );
  }

  public async adminUpdateNotificationSettings(
    updates: Partial<AdminNotificationSettings>,
    staffUser: User
  ): Promise<AdminNotificationSettings> {
    return await this.mutex.run(async () => {
      this.data.adminNotificationSettings = {
        ...this.adminGetNotificationSettings(),
        ...updates,
        channels: {
          ...this.adminGetNotificationSettings().channels,
          ...(updates.channels || {})
        },
        updatedAt: new Date().toISOString()
      };

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'UPDATE_NOTIFICATION_SETTINGS',
        recordType: 'settings',
        recordId: 'admin_notification_settings',
        newValue: this.data.adminNotificationSettings
      });

      return this.data.adminNotificationSettings;
    });
  }

  // ==========================================
  // STEP 12: CUSTOMER REFERRAL SYSTEM METHODS
  // ==========================================

  public async awardNitroCredits(
    phone: string,
    amount: number,
    type: NitroCreditTransaction['type'],
    reason: string,
    relatedBookingId?: string
  ): Promise<number> {
    const cleanPhone = phone.replace(/\D/g, '');
    this.data.customers = this.data.customers || [];
    let cust = this.data.customers.find((c) => c.phone.replace(/\D/g, '') === cleanPhone);

    if (!cust) {
      cust = {
        id: `cust_${Date.now()}`,
        name: 'Nitro Gamer',
        phone: cleanPhone,
        nitroCredits: 0,
        lifetimeCredits: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      this.data.customers.push(cust);
    }

    const previousBalance = cust.nitroCredits || 0;
    const newBalance = previousBalance + amount;
    cust.nitroCredits = newBalance;
    if (amount > 0) {
      cust.lifetimeCredits = (cust.lifetimeCredits || previousBalance) + amount;
    }
    cust.updatedAt = new Date().toISOString();

    const tx: NitroCreditTransaction = {
      id: `tx_cred_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      customerPhone: cleanPhone,
      amount,
      type,
      reason,
      previousBalance,
      newBalance,
      relatedBookingId,
      createdAt: new Date().toISOString()
    };

    this.data.creditTransactions = this.data.creditTransactions || [];
    this.data.creditTransactions.push(tx);

    await this.persist();
    return newBalance;
  }

  public generateReferralCode(name: string, phone: string): string {
    const cleanPhone = phone.replace(/\D/g, '');
    const cleanName = (name || 'NITRO').replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 5) || 'NITRO';
    const suffix = cleanPhone.slice(-4) || String(Math.floor(1000 + Math.random() * 9000));
    let code = `${cleanName}${suffix}`;

    const customers = this.data.customers || [];
    let counter = 1;
    while (customers.some((c) => c.referralCode === code)) {
      code = `${cleanName}${suffix}${counter}`;
      counter++;
    }
    return code;
  }

  public customerGetReferralInfo(phone: string): {
    referralCode: string;
    shareUrl: string;
    totalReferrals: number;
    successfulReferrals: number;
    pendingReferrals: number;
    rewardsEarnedCredits: number;
    history: Array<{
      id: string;
      referredName: string;
      registeredAt: string;
      status: string;
      firstSessionCompleted: boolean;
      creditsEarned: number;
      rewardedAt?: string;
    }>;
    settings: ReferralSettings;
    leaderboard: Array<{
      rank: number;
      customerName: string;
      successfulReferrals: number;
    }>;
    appliedReferral: {
      code: string;
      status: string;
      appliedAt?: string;
      rewardedAt?: string;
      creditsEarned: number;
      referrerFirstName?: string;
    } | null;
  } {
    const cleanPhone = phone.replace(/\D/g, '');
    let customer = (this.data.customers || []).find((c) => c.phone.replace(/\D/g, '') === cleanPhone);

    if (!customer) {
      const newCode = this.generateReferralCode('Nitro Gamer', cleanPhone);
      customer = {
        id: `cust_${Date.now()}`,
        name: 'Nitro Gamer',
        phone: cleanPhone,
        referralCode: newCode,
        nitroCredits: 0,
        lifetimeCredits: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      this.data.customers = this.data.customers || [];
      this.data.customers.push(customer);
      this.persist();
    } else if (!customer.referralCode) {
      customer.referralCode = this.generateReferralCode(customer.name, customer.phone);
      customer.updatedAt = new Date().toISOString();
      this.persist();
    }

    const referralCode = customer.referralCode || 'NITRO';
    const allReferrals = (this.data.referrals || []).filter(
      (r) => r.referrerPhone.replace(/\D/g, '') === cleanPhone || r.referrerCode === referralCode
    );

    const totalReferrals = allReferrals.length;
    const successfulReferrals = allReferrals.filter((r) => r.status === 'Successful' || r.status === 'Rewarded').length;
    const pendingReferrals = allReferrals.filter((r) => r.status === 'Pending' || r.status === 'Registered').length;
    const rewardsEarnedCredits = allReferrals.reduce((sum, r) => sum + (r.referrerCreditsEarned || 0), 0);

    const history = allReferrals.map((r) => {
      const parts = r.referredName.trim().split(' ');
      const maskedName = parts.length > 1 ? `${parts[0]} ${parts[1][0]}.` : parts[0];
      return {
        id: r.id,
        referredName: maskedName,
        registeredAt: r.registeredAt,
        status: r.status,
        firstSessionCompleted: !!r.firstSessionCompletedAt,
        creditsEarned: r.referrerCreditsEarned || 0,
        rewardedAt: r.rewardedAt
      };
    });

    const settings = this.data.referralSettings || {
      enabled: true,
      referrerCredits: 150,
      referredCredits: 100,
      monthlyLimitPerCustomer: 0,
      leaderboardEnabled: true,
      allowStackingWithMembership: false
    };

    const leaderboard = settings.leaderboardEnabled ? this.getReferralLeaderboard() : [];

    const cleanLast10 = cleanPhone.slice(-10);
    const appliedRecord = (this.data.referrals || [])
      .filter((r) => {
        const refDigits = r.referredPhone.replace(/\D/g, '');
        return refDigits === cleanPhone || (cleanLast10.length === 10 && refDigits.slice(-10) === cleanLast10);
      })
      .sort((a, b) => new Date(b.registeredAt || 0).getTime() - new Date(a.registeredAt || 0).getTime())[0];

    const appliedReferral = appliedRecord
      ? {
          code: appliedRecord.referrerCode || customer.referredByCode || '',
          status: appliedRecord.status || 'Pending',
          appliedAt: appliedRecord.registeredAt,
          rewardedAt: appliedRecord.rewardedAt,
          creditsEarned: appliedRecord.referredCreditsEarned ?? settings.referredCredits ?? 0,
          referrerFirstName: appliedRecord.referrerName?.trim().split(' ')[0] || undefined
        }
      : customer.referredByCode
      ? {
          code: customer.referredByCode,
          status: 'Pending',
          appliedAt: customer.createdAt,
          creditsEarned: settings.referredCredits ?? 0
        }
      : null;

    return {
      referralCode,
      shareUrl: `${this.data.businessSettings.googleMapsUrl || 'https://thenitrostation.com'}?ref=${referralCode}`,
      totalReferrals,
      successfulReferrals,
      pendingReferrals,
      rewardsEarnedCredits,
      history,
      settings,
      leaderboard,
      appliedReferral
    };
  }

  public getReferralLeaderboard(): Array<{ rank: number; customerName: string; successfulReferrals: number }> {
    const referrals = this.data.referrals || [];
    const countMap: Record<string, { name: string; count: number; optOut: boolean }> = {};

    referrals.forEach((r) => {
      if (r.status === 'Successful' || r.status === 'Rewarded') {
        const clean = r.referrerPhone.replace(/\D/g, '');
        const cust = (this.data.customers || []).find((c) => c.phone.replace(/\D/g, '') === clean);
        const optOut = cust?.leaderboardOptOut || false;
        const rawName = r.referrerName || cust?.name || 'Nitro Gamer';

        const parts = rawName.trim().split(' ');
        const maskedName = parts.length > 1 ? `${parts[0]} ${parts[1][0]}.` : parts[0];

        if (!countMap[clean]) {
          countMap[clean] = { name: maskedName, count: 0, optOut };
        }
        countMap[clean].count++;
      }
    });

    const list = Object.values(countMap)
      .filter((item) => item.count > 0 && !item.optOut)
      .sort((a, b) => b.count - a.count);

    return list.slice(0, 10).map((item, idx) => ({
      rank: idx + 1,
      customerName: item.name,
      successfulReferrals: item.count
    }));
  }

  public async customerApplyReferralCode(
    newCustomerPhone: string,
    referralCode: string,
    newCustomerName?: string
  ): Promise<{
    success: boolean;
    referrerName: string;
    message: string;
    appliedReferral: {
      code: string;
      status: string;
      appliedAt: string;
      creditsEarned: number;
      referrerFirstName?: string;
    };
  }> {
    return await this.mutex.run(async () => {
      const settings = this.data.referralSettings || {
        enabled: true,
        referrerCredits: 150,
        referredCredits: 100,
        monthlyLimitPerCustomer: 0,
        leaderboardEnabled: true,
        allowStackingWithMembership: false
      };
      if (!settings.enabled) {
        throw new Error('Referral rewards program is currently inactive.');
      }

      const cleanNewPhone = newCustomerPhone.replace(/\D/g, '');
      const cleanCode = referralCode.trim().toUpperCase();

      if (!cleanCode) {
        throw new Error('Please enter a valid referral code.');
      }

      const referrer = (this.data.customers || []).find((c) => c.referralCode?.toUpperCase() === cleanCode);
      if (!referrer) {
        throw new Error('Referral code not found. Please double check the code.');
      }

      const cleanReferrerPhone = referrer.phone.replace(/\D/g, '');
      if (cleanReferrerPhone === cleanNewPhone) {
        throw new Error('You cannot refer yourself!');
      }

      this.data.customers = this.data.customers || [];
      let newCust = this.data.customers.find((c) => c.phone.replace(/\D/g, '') === cleanNewPhone);

      const cleanNewLast10 = cleanNewPhone.slice(-10);
      const existingReferral = (this.data.referrals || []).find((r) => {
        const refDigits = r.referredPhone.replace(/\D/g, '');
        return refDigits === cleanNewPhone || (cleanNewLast10.length === 10 && refDigits.slice(-10) === cleanNewLast10);
      });
      if ((newCust && newCust.referredByCode) || existingReferral) {
        const existingCode = newCust?.referredByCode || existingReferral?.referrerCode || '';
        throw new Error(
          existingCode
            ? `Your account has already applied referral code: ${existingCode}`
            : 'Your account has already applied a referral code.'
        );
      }

      if (referrer.bookingBlocked) {
        throw new Error('This referral code cannot be used right now. Please contact the store desk.');
      }

      if (newCust?.bookingBlocked) {
        throw new Error('Your account is currently restricted from redeeming referral codes due to missed bookings.');
      }

      // Rolling 24-hour burst guard per referrer code to curb fake-number spam
      const dayAgoMs = Date.now() - 24 * 60 * 60 * 1000;
      const recentPendingCount = (this.data.referrals || []).filter((r) => {
        const refPhone = r.referrerPhone.replace(/\D/g, '');
        if (refPhone !== cleanReferrerPhone) return false;
        const ts = new Date(r.registeredAt).getTime();
        return Number.isFinite(ts) && ts >= dayAgoMs && (r.status === 'Pending' || r.status === 'Registered');
      }).length;
      if (recentPendingCount >= 5) {
        throw new Error('This referral code has reached its daily invite limit. Rewards unlock after friends check in at the desk.');
      }

      if (settings.monthlyLimitPerCustomer > 0) {
        const now = new Date();
        const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const referrerMonthlyCount = (this.data.referrals || []).filter(
          (r) => r.referrerPhone.replace(/\D/g, '') === cleanReferrerPhone && r.registeredAt.startsWith(currentMonthStr)
        ).length;

        if (referrerMonthlyCount >= settings.monthlyLimitPerCustomer) {
          throw new Error('Referrer has reached their maximum monthly referral limit.');
        }
      }

      if (!newCust) {
        newCust = {
          id: `cust_${Date.now()}`,
          name: newCustomerName?.trim() || 'Nitro Gamer',
          phone: cleanNewPhone,
          referralCode: this.generateReferralCode(newCustomerName || 'Nitro Gamer', cleanNewPhone),
          referredByCode: cleanCode,
          referredByPhone: referrer.phone,
          nitroCredits: 0,
          lifetimeCredits: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        this.data.customers.push(newCust);
      } else {
        newCust.referredByCode = cleanCode;
        newCust.referredByPhone = referrer.phone;
        newCust.updatedAt = new Date().toISOString();
      }

      const now = new Date().toISOString();
      const referralRecord: ReferralRecord = {
        id: `ref_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        referrerCustomerId: referrer.id,
        referrerPhone: referrer.phone,
        referrerName: referrer.name,
        referrerCode: cleanCode,
        referredCustomerId: newCust.id,
        referredPhone: newCust.phone,
        referredName: newCust.name,
        status: 'Pending',
        registeredAt: now,
        referrerCreditsEarned: settings.referrerCredits || 150,
        referredCreditsEarned: settings.referredCredits || 100
      };

      this.data.referrals = this.data.referrals || [];
      this.data.referrals.push(referralRecord);

      await this.persist();

      await this.createNotification({
        recipientPhone: referrer.phone,
        type: 'referral_joined',
        title: 'New Friend Joined! 🎮',
        message: `Your friend ${newCust.name} registered using your referral code (${cleanCode})!\n\nYou'll earn +${settings.referrerCredits} Nitro Credits as soon as they complete their first paid gaming session!`,
        priority: 'normal',
        channel: 'all',
        relatedRecordId: referralRecord.id,
        relatedRecordType: 'referral'
      });

      realtimeHub.broadcast({
        type: 'REFERRAL_UPDATED',
        timestamp: now,
        meta: { referrerPhone: cleanReferrerPhone, referredPhone: cleanNewPhone, status: 'Pending' }
      });

      return {
        success: true,
        referrerName: referrer.name,
        message: `Referral code applied! You will receive +${settings.referredCredits} bonus Nitro Credits after completing your first paid session!`,
        appliedReferral: {
          code: cleanCode,
          status: 'Pending',
          appliedAt: now,
          creditsEarned: settings.referredCredits || 100,
          referrerFirstName: referrer.name?.trim().split(' ')[0] || undefined
        }
      };
    });
  }

  public async processReferralOnSessionCompletion(booking: Booking): Promise<void> {
    const cleanPhone = booking.customerPhone.replace(/\D/g, '');
    const referrals = this.data.referrals || [];

    const referral = referrals.find(
      (r) => r.referredPhone.replace(/\D/g, '') === cleanPhone && (r.status === 'Pending' || r.status === 'Registered')
    );

    if (!referral) return;

    const completedPaidSessions = (this.data.bookings || []).filter(
      (b) =>
        b.customerPhone.replace(/\D/g, '') === cleanPhone &&
        b.status === 'Completed' &&
        (b.paymentStatus === 'paid' || (b.amountPaid && b.amountPaid > 0))
    );

    if (completedPaidSessions.length === 0) return;

    if (referral.status === 'Successful' || referral.status === 'Rewarded') return;

    const now = new Date().toISOString();
    const settings = this.data.referralSettings || {
      enabled: true,
      referrerCredits: 150,
      referredCredits: 100,
      monthlyLimitPerCustomer: 0,
      leaderboardEnabled: true,
      allowStackingWithMembership: false
    };

    referral.status = 'Rewarded';
    referral.firstSessionCompletedAt = now;
    referral.firstBookingId = booking.id;
    referral.rewardedAt = now;
    referral.referrerCreditsEarned = settings.referrerCredits || 150;
    referral.referredCreditsEarned = settings.referredCredits || 100;

    await this.persist();

    await this.awardNitroCredits(
      referral.referrerPhone,
      referral.referrerCreditsEarned,
      'retention_bonus',
      `Referral Reward: ${booking.customerName} completed their 1st gaming session!`,
      booking.id
    );

    await this.createNotification({
      recipientPhone: referral.referrerPhone,
      type: 'referral_successful',
      title: 'Referral Reward Unlocked! 🎉',
      message: `Referral Successful!\n+${referral.referrerCreditsEarned} Nitro Credits added to your balance because ${booking.customerName} completed their first gaming session.`,
      priority: 'important',
      channel: 'all',
      relatedRecordId: referral.id,
      relatedRecordType: 'referral'
    });

    await this.awardNitroCredits(
      referral.referredPhone,
      referral.referredCreditsEarned,
      'retention_bonus',
      `Welcome Bonus: Joined with referral code ${referral.referrerCode}`,
      booking.id
    );

    await this.createNotification({
      recipientPhone: referral.referredPhone,
      type: 'referral_welcome',
      title: 'Welcome Bonus Unlocked! 🎁',
      message: `Welcome to Nitro Station!\n+${referral.referredCreditsEarned} Nitro Credits added to your balance for completing your first session using referral code ${referral.referrerCode}.`,
      priority: 'important',
      channel: 'all',
      relatedRecordId: referral.id,
      relatedRecordType: 'referral'
    });

    await this.recordAudit({
      userId: 'system',
      userName: 'Referral Engine',
      action: 'REFERRAL_REWARD_ISSUED',
      recordType: 'referral',
      recordId: referral.id,
      newValue: {
        referrerPhone: referral.referrerPhone,
        referredPhone: referral.referredPhone,
        referrerCredits: referral.referrerCreditsEarned,
        referredCredits: referral.referredCreditsEarned
      }
    });

    realtimeHub.broadcast({
      type: 'REFERRAL_REWARDED',
      timestamp: now,
      meta: { referrerPhone: referral.referrerPhone, referredPhone: referral.referredPhone }
    });
  }

  public adminGetReferralDashboard(): {
    totalReferrals: number;
    successfulReferrals: number;
    pendingReferrals: number;
    conversionRatePercent: number;
    totalCreditsIssued: number;
    topReferrers: Array<{ rank: number; name: string; phone: string; code: string; successfulCount: number; creditsEarned: number }>;
    referralsHistory: ReferralRecord[];
    settings: ReferralSettings;
    abuseFlags: AbuseFlagItem[];
    flaggedCount: number;
  } {
    const referrals = this.data.referrals || [];
    const totalReferrals = referrals.length;
    const successfulReferrals = referrals.filter((r) => r.status === 'Successful' || r.status === 'Rewarded').length;
    const pendingReferrals = referrals.filter((r) => r.status === 'Pending' || r.status === 'Registered').length;
    const conversionRatePercent = totalReferrals > 0 ? parseFloat(((successfulReferrals / totalReferrals) * 100).toFixed(1)) : 0;

    const totalCreditsIssued = referrals.reduce(
      (sum, r) => sum + (r.status === 'Rewarded' ? (r.referrerCreditsEarned || 0) + (r.referredCreditsEarned || 0) : 0),
      0
    );

    const map: Record<string, { name: string; phone: string; code: string; successfulCount: number; pendingCount: number; recent24hPending: number; creditsEarned: number }> = {};
    const dayAgoMs = Date.now() - 24 * 60 * 60 * 1000;
    referrals.forEach((r) => {
      const clean = r.referrerPhone.replace(/\D/g, '');
      if (!map[clean]) {
        map[clean] = { name: r.referrerName, phone: r.referrerPhone, code: r.referrerCode, successfulCount: 0, pendingCount: 0, recent24hPending: 0, creditsEarned: 0 };
      }
      if (r.status === 'Successful' || r.status === 'Rewarded') {
        map[clean].successfulCount++;
        map[clean].creditsEarned += r.referrerCreditsEarned || 0;
      } else if (r.status === 'Pending' || r.status === 'Registered') {
        map[clean].pendingCount++;
        const ts = new Date(r.registeredAt).getTime();
        if (Number.isFinite(ts) && ts >= dayAgoMs) map[clean].recent24hPending++;
      }
    });

    const topReferrers = Object.values(map)
      .sort((a, b) => b.successfulCount - a.successfulCount)
      .map((item, idx) => ({
        rank: idx + 1,
        name: item.name,
        phone: item.phone,
        code: item.code,
        successfulCount: item.successfulCount,
        creditsEarned: item.creditsEarned
      }));

    // Compute real anti-abuse flags across referrals, no-shows, and rapid cancellations
    const nowIso = new Date().toISOString();
    const weekAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const customerByPhone = new Map<string, Customer>();
    (this.data.customers || []).forEach((c) => {
      customerByPhone.set(c.phone.replace(/\D/g, ''), c);
    });

    const abuseFlags: AbuseFlagItem[] = [];
    Object.entries(map).forEach(([cleanPhone, info]) => {
      const cust = customerByPhone.get(cleanPhone);
      if (info.recent24hPending >= 3) {
        abuseFlags.push({
          id: `flag_burst_${cleanPhone}`,
          severity: 'high',
          category: 'referral_burst',
          customerName: info.name,
          customerPhone: info.phone,
          referralCode: info.code,
          reason: `${info.recent24hPending} pending referral claims received in the last 24 hours without desk check-in.`,
          count: info.recent24hPending,
          isBlocked: Boolean(cust?.bookingBlocked),
          detectedAt: nowIso
        });
      } else if (info.pendingCount >= 3 && info.successfulCount === 0) {
        abuseFlags.push({
          id: `flag_unconv_${cleanPhone}`,
          severity: 'medium',
          category: 'unconverted_referrals',
          customerName: info.name,
          customerPhone: info.phone,
          referralCode: info.code,
          reason: `${info.pendingCount} referred accounts have never checked in at the lounge (0% conversion).`,
          count: info.pendingCount,
          isBlocked: Boolean(cust?.bookingBlocked),
          detectedAt: nowIso
        });
      }
    });

    // No-show pattern & rapid cancellations across bookings
    const bookingStatsByPhone = new Map<
      string,
      { name: string; phone: string; noShows: number; recentCancels: number; completed: number }
    >();
    (this.data.bookings || []).forEach((b) => {
      const clean = (b.customerPhone || '').replace(/\D/g, '');
      if (!clean) return;
      const entry = bookingStatsByPhone.get(clean) || {
        name: b.customerName,
        phone: b.customerPhone,
        noShows: 0,
        recentCancels: 0,
        completed: 0
      };
      if (b.status === 'No-show') entry.noShows += 1;
      if (b.status === 'Completed') entry.completed += 1;
      if (b.status === 'Cancelled') {
        const ts = new Date(b.cancellationRequest?.requestedAt || b.updatedAt || b.createdAt).getTime();
        if (Number.isFinite(ts) && ts >= weekAgoMs) entry.recentCancels += 1;
      }
      bookingStatsByPhone.set(clean, entry);
    });

    bookingStatsByPhone.forEach((st, cleanPhone) => {
      const cust = customerByPhone.get(cleanPhone);
      if (cust?.bookingBlocked || st.noShows >= 2) {
        abuseFlags.push({
          id: `flag_noshow_${cleanPhone}`,
          severity: cust?.bookingBlocked || st.noShows >= 3 ? 'high' : 'medium',
          category: 'no_show_pattern',
          customerName: cust?.name || st.name,
          customerPhone: cust?.phone || st.phone,
          referralCode: cust?.referralCode,
          reason: cust?.bookingBlocked
            ? `Auto-blocked for repeated missed bookings (${st.noShows} recorded no-show${st.noShows === 1 ? '' : 's'}). Review in Customers to unblock.`
            : `${st.noShows} missed bookings recorded — next consecutive no-show will auto-block new bookings.`,
          count: st.noShows,
          isBlocked: Boolean(cust?.bookingBlocked),
          detectedAt: nowIso
        });
      }
      if (st.recentCancels >= 3 && st.completed === 0) {
        abuseFlags.push({
          id: `flag_cancel_${cleanPhone}`,
          severity: 'medium',
          category: 'rapid_cancellations',
          customerName: cust?.name || st.name,
          customerPhone: cust?.phone || st.phone,
          referralCode: cust?.referralCode,
          reason: `${st.recentCancels} bookings cancelled in the last 7 days with zero completed lounge visits.`,
          count: st.recentCancels,
          isBlocked: Boolean(cust?.bookingBlocked),
          detectedAt: nowIso
        });
      }
    });

    abuseFlags.sort((a, b) => (a.severity === b.severity ? b.count - a.count : a.severity === 'high' ? -1 : 1));

    const settings = this.data.referralSettings || {
      enabled: true,
      referrerCredits: 150,
      referredCredits: 100,
      monthlyLimitPerCustomer: 0,
      leaderboardEnabled: true,
      allowStackingWithMembership: false
    };

    return {
      totalReferrals,
      successfulReferrals,
      pendingReferrals,
      conversionRatePercent,
      totalCreditsIssued,
      topReferrers,
      referralsHistory: referrals,
      settings,
      abuseFlags,
      flaggedCount: abuseFlags.length
    };
  }

  public async adminUpdateReferralSettings(
    updates: Partial<ReferralSettings>,
    staffUser: User
  ): Promise<ReferralSettings> {
    return await this.mutex.run(async () => {
      this.data.referralSettings = {
        ...(this.data.referralSettings || {
          enabled: true,
          referrerCredits: 150,
          referredCredits: 100,
          monthlyLimitPerCustomer: 0,
          leaderboardEnabled: true,
          allowStackingWithMembership: false
        }),
        ...updates,
        updatedAt: new Date().toISOString()
      };

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'UPDATE_REFERRAL_SETTINGS',
        recordType: 'settings',
        recordId: 'referral_settings',
        newValue: this.data.referralSettings
      });

      realtimeHub.broadcast({
        type: 'REFERRAL_SETTINGS_UPDATED',
        timestamp: new Date().toISOString(),
        meta: this.data.referralSettings
      });

      return this.data.referralSettings;
    });
  }

  // ==========================================
  // STEP 12: MEMBERSHIP SYSTEM METHODS
  // ==========================================

  private isMembershipPlanVisible(planId: string): boolean {
    const plan = (this.data.membershipPlans || []).find((p) => p.id === planId);
    return Boolean(plan && plan.isActive && !plan.isHidden && !plan.isArchived);
  }

  public getMembershipPlans(activeOnly = true): MembershipPlan[] {
    const plans = this.data.membershipPlans || [];
    if (activeOnly) {
      return plans
        .filter((p) => p.isActive && !p.isHidden && !p.isArchived)
        .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    }
    return [...plans].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
  }

  public customerGetMembershipInfo(phone: string): {
    activeMembership: CustomerMembership | null;
    pendingMembership: CustomerMembership | null;
    history: CustomerMembership[];
    availablePlans: MembershipPlan[];
  } {
    const cleanPhone = this.normalizeCustomerPhone(phone);
    const allMemberships = (this.data.customerMemberships || []).filter(
      (m) => this.normalizeCustomerPhone(m.customerPhone) === cleanPhone
    );

    const today = new Date().toISOString().split('T')[0];

    let activeMembership: CustomerMembership | null = null;
    let pendingMembership: CustomerMembership | null = null;

    allMemberships.forEach((m) => {
      if (m.status === 'Active') {
        if (!m.expiryDate || m.expiryDate < today) {
          m.status = 'Expired';
          m.updatedAt = new Date().toISOString();
        } else if (this.isMembershipPlanVisible(m.planId)) {
          // Only expose active pass details when the underlying plan is visible (not hidden/archived)
          activeMembership = m;
        }
      } else if (m.status === 'Pending' && !pendingMembership && this.isMembershipPlanVisible(m.planId)) {
        pendingMembership = m;
      }
    });

    // Never expose hidden/inactive/archived plan details to customers
    const visibleHistory = allMemberships.filter((m) => this.isMembershipPlanVisible(m.planId));
    const plans = this.getMembershipPlans(true);

    return {
      activeMembership,
      pendingMembership,
      history: visibleHistory,
      availablePlans: plans
    };
  }

  public async customerPurchaseOrRenewMembership(
    phone: string,
    planId: string,
    paymentMethod = 'UPI'
  ): Promise<CustomerMembership> {
    return await this.mutex.run(async () => {
      const cleanPhone = this.normalizeCustomerPhone(phone);
      const plan = (this.data.membershipPlans || []).find(
        (p) => p.id === planId && p.isActive && !p.isHidden && !p.isArchived
      );

      if (!plan) {
        throw new Error('This membership plan is currently unavailable.');
      }

      this.data.customerMemberships = this.data.customerMemberships || [];
      const existingPending = this.data.customerMemberships.find(
        (m) =>
          this.normalizeCustomerPhone(m.customerPhone) === cleanPhone &&
          m.status === 'Pending'
      );
      if (existingPending) {
        throw new Error(
          `You already have a pending request for ${existingPending.planName}. Waiting for admin approval.`
        );
      }

      let customer = (this.data.customers || []).find(
        (c) => this.normalizeCustomerPhone(c.phone) === cleanPhone
      );

      if (!customer) {
        customer = {
          id: `cust_${Date.now()}`,
          name: 'Nitro Gamer',
          phone: cleanPhone,
          nitroCredits: 0,
          lifetimeCredits: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        this.data.customers = this.data.customers || [];
        this.data.customers.push(customer);
      }

      const now = new Date();
      const nowIso = now.toISOString();
      const safePaymentMethod = ['UPI', 'Cash', 'Card', 'Desk'].includes(String(paymentMethod))
        ? String(paymentMethod)
        : 'Desk';

      // Create a Pending request ONLY — never self-activate, never expire current active pass,
      // never record revenue, and never attach pass benefits until Admin approves.
      const membershipId = `mem_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const membership: CustomerMembership = {
        id: membershipId,
        customerId: customer.id,
        customerPhone: customer.phone,
        customerName: customer.name,
        planId: plan.id,
        planName: plan.name,
        status: 'Pending',
        startDate: '',
        expiryDate: '',
        pricePaid: 0,
        requestedPrice: plan.price,
        paymentMethod: safePaymentMethod,
        requestedAt: nowIso,
        gamingDiscountPercent: plan.gamingDiscountPercent,
        snackDiscountPercent: plan.snackDiscountPercent,
        createdAt: nowIso,
        updatedAt: nowIso
      };

      this.data.customerMemberships.unshift(membership);
      await this.persist();

      await this.createNotification({
        recipientPhone: customer.phone,
        type: 'membership_activated',
        title: 'Pass Request Submitted',
        message: `Your request for ${plan.name} (₹${plan.price}) is waiting for admin approval. Pass discounts will apply on bookings once approved at the desk.`,
        priority: 'important',
        channel: 'all',
        relatedRecordId: membership.id,
        relatedRecordType: 'membership'
      });

      await this.recordAudit({
        userId: customer.id,
        userName: customer.name,
        action: 'MEMBERSHIP_REQUESTED',
        recordType: 'membership',
        recordId: membership.id,
        newValue: { planName: plan.name, requestedPrice: plan.price, status: 'Pending' }
      });

      realtimeHub.broadcast({
        type: 'MEMBERSHIP_UPDATED',
        timestamp: nowIso,
        meta: { customerPhone: cleanPhone, planName: plan.name, status: 'Pending' }
      });

      return membership;
    });
  }

  public calculateBookingMembershipDiscount(
    phone: string,
    gamingTotal: number,
    snacksTotal: number
  ): {
    hasActiveMembership: boolean;
    planName?: string;
    gamingDiscountPercent: number;
    snackDiscountPercent: number;
    gamingDiscountAmount: number;
    snackDiscountAmount: number;
    totalDiscountAmount: number;
    discountedGamingTotal: number;
    discountedSnacksTotal: number;
    finalGrandTotal: number;
  } {
    if (!phone) {
      return {
        hasActiveMembership: false,
        gamingDiscountPercent: 0,
        snackDiscountPercent: 0,
        gamingDiscountAmount: 0,
        snackDiscountAmount: 0,
        totalDiscountAmount: 0,
        discountedGamingTotal: gamingTotal,
        discountedSnacksTotal: snacksTotal,
        finalGrandTotal: gamingTotal + snacksTotal
      };
    }

    const cleanPhone = this.normalizeCustomerPhone(phone);
    const today = new Date().toISOString().split('T')[0];

    // Strictly require admin-approved Active status, valid date window, and visible plan
    const activeMem = (this.data.customerMemberships || []).find(
      (m) =>
        this.normalizeCustomerPhone(m.customerPhone) === cleanPhone &&
        m.status === 'Active' &&
        Boolean(m.startDate) &&
        Boolean(m.expiryDate) &&
        m.expiryDate >= today &&
        this.isMembershipPlanVisible(m.planId)
    );

    if (!activeMem) {
      return {
        hasActiveMembership: false,
        gamingDiscountPercent: 0,
        snackDiscountPercent: 0,
        gamingDiscountAmount: 0,
        snackDiscountAmount: 0,
        totalDiscountAmount: 0,
        discountedGamingTotal: gamingTotal,
        discountedSnacksTotal: snacksTotal,
        finalGrandTotal: gamingTotal + snacksTotal
      };
    }

    const gamingDiscountAmount = Math.round(gamingTotal * (activeMem.gamingDiscountPercent / 100));
    const snackDiscountAmount = Math.round(snacksTotal * (activeMem.snackDiscountPercent / 100));
    const totalDiscountAmount = gamingDiscountAmount + snackDiscountAmount;

    const discountedGamingTotal = Math.max(0, gamingTotal - gamingDiscountAmount);
    const discountedSnacksTotal = Math.max(0, snacksTotal - snackDiscountAmount);
    const finalGrandTotal = discountedGamingTotal + discountedSnacksTotal;

    return {
      hasActiveMembership: true,
      planName: activeMem.planName,
      gamingDiscountPercent: activeMem.gamingDiscountPercent,
      snackDiscountPercent: activeMem.snackDiscountPercent,
      gamingDiscountAmount,
      snackDiscountAmount,
      totalDiscountAmount,
      discountedGamingTotal,
      discountedSnacksTotal,
      finalGrandTotal
    };
  }

  public adminGetMembershipDashboard(): {
    totalMembers: number;
    pendingRequestsCount: number;
    activeMembersCount: number;
    expiringMembersCount: number;
    expiredMembersCount: number;
    totalMembershipRevenue: number;
    plans: MembershipPlan[];
    pendingRequestsList: CustomerMembership[];
    activeMembersList: CustomerMembership[];
    transactions: MembershipTransaction[];
  } {
    const memberships = this.data.customerMemberships || [];
    const today = new Date().toISOString().split('T')[0];

    const d = new Date();
    d.setDate(d.getDate() + 7);
    const in7Days = d.toISOString().split('T')[0];

    let pendingRequestsCount = 0;
    let activeMembersCount = 0;
    let expiringMembersCount = 0;
    let expiredMembersCount = 0;
    const pendingRequestsList: CustomerMembership[] = [];

    memberships.forEach((m) => {
      if (m.status === 'Pending') {
        pendingRequestsCount++;
        pendingRequestsList.push(m);
      } else if (m.status === 'Active') {
        if (!m.expiryDate || m.expiryDate < today) {
          m.status = 'Expired';
          expiredMembersCount++;
        } else {
          activeMembersCount++;
          if (m.expiryDate <= in7Days) {
            expiringMembersCount++;
          }
        }
      } else if (m.status === 'Expired') {
        expiredMembersCount++;
      }
    });

    const transactions = this.data.membershipTransactions || [];
    const totalMembershipRevenue = transactions.reduce((sum, t) => sum + (t.amount || 0), 0);

    return {
      totalMembers: memberships.filter((m) => m.status !== 'Pending' && m.status !== 'Rejected').length,
      pendingRequestsCount,
      activeMembersCount,
      expiringMembersCount,
      expiredMembersCount,
      totalMembershipRevenue,
      plans: this.getMembershipPlans(false),
      pendingRequestsList,
      activeMembersList: memberships,
      transactions
    };
  }

  public async adminCreateOrEditMembershipPlan(
    planData: Partial<MembershipPlan>,
    staffUser: User
  ): Promise<MembershipPlan> {
    return await this.mutex.run(async () => {
      this.data.membershipPlans = this.data.membershipPlans || [];
      const now = new Date().toISOString();

      if (planData.id) {
        const existing = this.data.membershipPlans.find((p) => p.id === planData.id);
        if (!existing) throw new Error('Membership plan not found.');

        if (typeof planData.name === 'string' && planData.name.trim()) existing.name = planData.name.trim();
        if (typeof planData.tagline === 'string') existing.tagline = planData.tagline.trim();
        if (typeof planData.badgeColor === 'string') existing.badgeColor = planData.badgeColor.trim();
        if (typeof planData.durationDays === 'number' && Number.isFinite(planData.durationDays)) {
          existing.durationDays = Math.max(1, Math.round(planData.durationDays));
        }
        if (typeof planData.price === 'number' && Number.isFinite(planData.price)) {
          existing.price = Math.max(0, Math.round(planData.price));
        }
        if (typeof planData.gamingDiscountPercent === 'number' && Number.isFinite(planData.gamingDiscountPercent)) {
          existing.gamingDiscountPercent = Math.max(0, Math.min(100, Math.round(planData.gamingDiscountPercent)));
        }
        if (typeof planData.snackDiscountPercent === 'number' && Number.isFinite(planData.snackDiscountPercent)) {
          existing.snackDiscountPercent = Math.max(0, Math.min(100, Math.round(planData.snackDiscountPercent)));
        }
        if (typeof planData.bonusCreditsMultiplier === 'number' && Number.isFinite(planData.bonusCreditsMultiplier)) {
          existing.bonusCreditsMultiplier = Math.max(1, Number(planData.bonusCreditsMultiplier.toFixed(2)));
        }
        if (Array.isArray(planData.benefits)) {
          existing.benefits = planData.benefits.map((b) => String(b || '').trim()).filter(Boolean);
        }
        if (typeof planData.isActive === 'boolean') existing.isActive = planData.isActive;
        if (typeof planData.isHidden === 'boolean') existing.isHidden = planData.isHidden;
        if (typeof planData.hiddenReason === 'string' || planData.hiddenReason === undefined) {
          existing.hiddenReason = planData.hiddenReason;
        }
        if (typeof planData.isArchived === 'boolean') existing.isArchived = planData.isArchived;
        if (typeof planData.sortOrder === 'number' && Number.isFinite(planData.sortOrder)) {
          existing.sortOrder = Math.round(planData.sortOrder);
        }
        existing.updatedAt = now;
        await this.persist();

        await this.recordAudit({
          userId: staffUser.id,
          userName: staffUser.name,
          action: 'EDIT_MEMBERSHIP_PLAN',
          recordType: 'settings',
          recordId: existing.id,
          newValue: existing
        });

        realtimeHub.broadcast({
          type: 'MEMBERSHIP_UPDATED',
          timestamp: now
        });

        return existing;
      } else {
        const plan: MembershipPlan = {
          id: `plan_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          name: planData.name?.trim() || 'New Tier Plan',
          tagline: planData.tagline?.trim(),
          badgeColor: planData.badgeColor || '#4F46E5',
          durationDays: Math.max(1, Math.round(Number(planData.durationDays) || 30)),
          price: Math.max(0, Math.round(Number(planData.price) || 499)),
          gamingDiscountPercent: Math.max(0, Math.min(100, Math.round(Number(planData.gamingDiscountPercent) || 10))),
          snackDiscountPercent: Math.max(0, Math.min(100, Math.round(Number(planData.snackDiscountPercent) || 5))),
          bonusCreditsMultiplier: Math.max(1, Number(planData.bonusCreditsMultiplier) || 1.1),
          benefits: Array.isArray(planData.benefits)
            ? planData.benefits.map((b) => String(b || '').trim()).filter(Boolean)
            : [],
          isActive: planData.isActive ?? true,
          isHidden: Boolean(planData.isHidden),
          isArchived: false,
          sortOrder: Number(planData.sortOrder) || this.data.membershipPlans.length + 1,
          createdAt: now,
          updatedAt: now
        };

        this.data.membershipPlans.push(plan);
        await this.persist();

        await this.recordAudit({
          userId: staffUser.id,
          userName: staffUser.name,
          action: 'CREATE_MEMBERSHIP_PLAN',
          recordType: 'settings',
          recordId: plan.id,
          newValue: plan
        });

        realtimeHub.broadcast({
          type: 'MEMBERSHIP_UPDATED',
          timestamp: now
        });

        return plan;
      }
    });
  }

  public async adminArchiveMembershipPlan(id: string, staffUser: User, reason?: string): Promise<MembershipPlan> {
    return await this.mutex.run(async () => {
      const plan = (this.data.membershipPlans || []).find((p) => p.id === id);
      if (!plan) throw new Error('Membership plan not found.');

      const now = new Date().toISOString();
      plan.isArchived = true;
      plan.isActive = false;
      plan.isHidden = true;
      plan.archivedAt = now;
      if (reason?.trim()) plan.hiddenReason = reason.trim();
      plan.updatedAt = now;
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'ARCHIVE_MEMBERSHIP_PLAN',
        recordType: 'settings',
        recordId: plan.id,
        oldValue: { name: plan.name },
        newValue: { isArchived: true, reason: plan.hiddenReason }
      });

      realtimeHub.broadcast({ type: 'MEMBERSHIP_UPDATED', timestamp: now });
      return plan;
    });
  }

  public async adminUpdateCustomerMembership(
    membershipId: string,
    updates: Partial<CustomerMembership>,
    staffUser: User
  ): Promise<CustomerMembership> {
    return await this.mutex.run(async () => {
      const membership = (this.data.customerMemberships || []).find((m) => m.id === membershipId);
      if (!membership) throw new Error('Customer membership record not found.');

      const now = new Date();
      const nowIso = now.toISOString();
      const todayStr = nowIso.split('T')[0];
      const oldVal = { ...membership };
      const cleanPhone = this.normalizeCustomerPhone(membership.customerPhone);
      const nextStatus = updates.status;
      const allowedStatuses = new Set(['Pending', 'Active', 'Expired', 'Cancelled', 'Rejected']);
      if (nextStatus && !allowedStatuses.has(nextStatus)) {
        throw new Error('Invalid membership status.');
      }

      if (typeof updates.notes === 'string') {
        membership.notes = updates.notes.trim();
      }
      if (typeof updates.rejectionReason === 'string') {
        membership.rejectionReason = updates.rejectionReason.trim();
      }

      const plan = (this.data.membershipPlans || []).find((p) => p.id === membership.planId);
      const customer = (this.data.customers || []).find(
        (c) => this.normalizeCustomerPhone(c.phone) === cleanPhone
      );

      // Admin approving a Pending request (or activating/reactivating a pass)
      if (nextStatus === 'Active' && oldVal.status !== 'Active') {
        const durationDays = Math.max(1, plan?.durationDays || 30);
        const expDate = new Date(now);
        expDate.setDate(expDate.getDate() + durationDays);
        const expiryDateStr = expDate.toISOString().split('T')[0];

        // Expire any older active pass for the same customer
        (this.data.customerMemberships || []).forEach((m) => {
          if (
            m.id !== membership.id &&
            this.normalizeCustomerPhone(m.customerPhone) === cleanPhone &&
            m.status === 'Active'
          ) {
            m.status = 'Expired';
            m.updatedAt = nowIso;
          }
        });

        membership.status = 'Active';
        membership.startDate = todayStr;
        membership.expiryDate = expiryDateStr;
        membership.approvedAt = nowIso;
        membership.approvedBy = staffUser.name;
        if (oldVal.status === 'Pending') {
          membership.pricePaid = membership.requestedPrice ?? plan?.price ?? 0;
          const tx: MembershipTransaction = {
            id: `mtx_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            membershipId: membership.id,
            customerId: membership.customerId,
            customerPhone: membership.customerPhone,
            planId: membership.planId,
            planName: membership.planName,
            amount: membership.pricePaid,
            action: 'Purchase',
            paymentMethod: membership.paymentMethod || 'Desk',
            createdAt: nowIso
          };
          this.data.membershipTransactions = this.data.membershipTransactions || [];
          this.data.membershipTransactions.unshift(tx);
        }

        if (customer) {
          customer.activeMembershipId = membership.id;
          customer.membershipPlanName = membership.planName;
          customer.membershipExpiryDate = expiryDateStr;
          customer.updatedAt = nowIso;
        }
      } else if (nextStatus === 'Rejected') {
        membership.status = 'Rejected';
        membership.rejectedAt = nowIso;
      } else if (nextStatus === 'Cancelled' || nextStatus === 'Expired') {
        membership.status = nextStatus;
        if (customer && customer.activeMembershipId === membership.id) {
          customer.activeMembershipId = undefined;
          customer.membershipPlanName = undefined;
          customer.membershipExpiryDate = undefined;
          customer.updatedAt = nowIso;
        }
      } else if (nextStatus) {
        membership.status = nextStatus;
      }

      membership.updatedAt = nowIso;
      await this.persist();

      if (nextStatus === 'Active' && oldVal.status === 'Pending') {
        await this.createNotification({
          recipientPhone: membership.customerPhone,
          type: 'membership_activated',
          title: 'Membership Pass Approved',
          message: `Your ${membership.planName} pass is now active until ${membership.expiryDate}. Enjoy ${membership.gamingDiscountPercent}% off gaming sessions and ${membership.snackDiscountPercent}% off snacks!`,
          priority: 'important',
          channel: 'all',
          relatedRecordId: membership.id,
          relatedRecordType: 'membership'
        });
      } else if (nextStatus === 'Rejected' && oldVal.status === 'Pending') {
        await this.createNotification({
          recipientPhone: membership.customerPhone,
          type: 'membership_activated',
          title: 'Pass Request Declined',
          message: `Your request for ${membership.planName} could not be approved.${membership.rejectionReason ? ` Reason: ${membership.rejectionReason}` : ' Please contact the lounge desk for details.'}`,
          priority: 'important',
          channel: 'all',
          relatedRecordId: membership.id,
          relatedRecordType: 'membership'
        });
      }

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action:
          nextStatus === 'Active' && oldVal.status === 'Pending'
            ? 'MEMBERSHIP_APPROVED'
            : nextStatus === 'Rejected'
              ? 'MEMBERSHIP_REJECTED'
              : 'UPDATE_CUSTOMER_MEMBERSHIP',
        recordType: 'membership',
        recordId: membership.id,
        oldValue: oldVal,
        newValue: membership
      });

      realtimeHub.broadcast({
        type: 'MEMBERSHIP_UPDATED',
        timestamp: nowIso,
        meta: { customerPhone: cleanPhone, planName: membership.planName, status: membership.status }
      });

      return membership;
    });
  }

  // ==========================================
  // CUSTOMER PASSWORD AUTH & ZERO-OTP RECOVERY
  // ==========================================

  public normalizeCustomerPhone(phone: string): string {
    const digits = String(phone || '').replace(/\D/g, '');
    if (digits.length === 12 && digits.startsWith('91')) {
      return digits.slice(2);
    }
    if (digits.length === 11 && digits.startsWith('0')) {
      return digits.slice(1);
    }
    return digits;
  }

  private async hashCustomerSecretArgon2id(secret: string): Promise<{ hash: string; salt: string }> {
    const hash = await hashPasswordArgon2id(secret);
    return { hash, salt: '' };
  }

  private async verifyCustomerSecretWithUpgrade(
    secret: string,
    salt?: string,
    expectedHash?: string
  ): Promise<{ matches: boolean; needsRehash: boolean }> {
    return verifyPasswordWithUpgrade(secret, expectedHash, salt);
  }

  public sanitizeCustomer(cust: Customer): Customer {
    const {
      passwordHash,
      passwordSalt,
      securityAnswerHash,
      securityAnswerSalt,
      ...rest
    } = cust;
    return {
      ...rest,
      hasPassword: Boolean(passwordHash),
      hasSecurityQuestion: Boolean(cust.securityQuestion && securityAnswerHash),
      mustChangePassword: Boolean(cust.mustChangePassword)
    };
  }

  private checkCustomerRateLimit(key: string): void {
    const now = Date.now();
    const record = this.customerAuthAttempts.get(key);
    if (record && record.lockedUntil > now) {
      const waitMins = Math.max(1, Math.ceil((record.lockedUntil - now) / 60000));
      throw new Error(`Too many failed attempts. Please try again in ${waitMins} minute(s) or contact store staff.`);
    }
  }

  private recordCustomerAuthFailure(key: string): void {
    const now = Date.now();
    const prev = this.customerAuthAttempts.get(key);
    const count = (prev && prev.lockedUntil <= now ? prev.count : prev ? prev.count : 0) + 1;
    const lockedUntil = count >= 5 ? now + 15 * 60 * 1000 : 0;
    this.customerAuthAttempts.set(key, { count: count >= 5 ? 0 : count, lockedUntil });
  }

  private clearCustomerAuthFailures(key: string): void {
    this.customerAuthAttempts.delete(key);
  }

  private findCustomerByPhone(normPhone: string): Customer | undefined {
    this.data.customers = this.data.customers || [];
    return this.data.customers.find((c) => this.normalizeCustomerPhone(c.phone) === normPhone);
  }

  private createCustomerSession(customer: Customer): { token: string; expiresAt: number } {
    const token = `cust_sess_${crypto.randomBytes(32).toString('hex')}`;
    const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000; // 7 days
    this.customerSessions.set(token, {
      customerId: customer.id,
      phone: this.normalizeCustomerPhone(customer.phone),
      expiresAt
    });
    return { token, expiresAt };
  }

  public verifyCustomerToken(token: string): Customer | null {
    if (!token) return null;
    const session = this.customerSessions.get(token);
    if (!session) return null;
    if (Date.now() > session.expiresAt) {
      this.customerSessions.delete(token);
      return null;
    }
    const cust =
      (this.data.customers || []).find((c) => c.id === session.customerId) ||
      this.findCustomerByPhone(session.phone);
    if (!cust) {
      this.customerSessions.delete(token);
      return null;
    }
    return this.sanitizeCustomer(cust);
  }

  public revokeCustomerSession(token: string): boolean {
    return this.customerSessions.delete(token);
  }

  public revokeAllCustomerSessions(phoneOrId: string): number {
    const normPhone = this.normalizeCustomerPhone(phoneOrId);
    let removed = 0;
    for (const [tok, sess] of this.customerSessions.entries()) {
      if (sess.customerId === phoneOrId || (normPhone.length >= 10 && sess.phone === normPhone)) {
        this.customerSessions.delete(tok);
        removed++;
      }
    }
    return removed;
  }

  public checkCustomerPhoneStatus(phone: string): CustomerPhoneStatus {
    const normPhone = this.normalizeCustomerPhone(phone);
    if (!normPhone || normPhone.length < 10) {
      throw new Error('Please enter a valid 10-digit mobile number.');
    }

    const existingCust = this.findCustomerByPhone(normPhone);
    const hasBookings = (this.data.bookings || []).some(
      (b) => this.normalizeCustomerPhone(b.customerPhone) === normPhone
    );

    if (existingCust && existingCust.passwordHash) {
      return {
        status: 'password_protected',
        hasPassword: true,
        hasSecurityQuestion: Boolean(existingCust.securityQuestion && existingCust.securityAnswerHash),
        hasExistingHistory: true
      };
    }

    if (existingCust || hasBookings) {
      return {
        status: 'guest_unclaimed',
        hasPassword: false,
        hasSecurityQuestion: false,
        hasExistingHistory: true
      };
    }

    return {
      status: 'new',
      hasPassword: false,
      hasSecurityQuestion: false,
      hasExistingHistory: false
    };
  }

  public async customerRegisterOrClaim(
    payload: {
      phone: string;
      name: string;
      email?: string;
      password: string;
      securityQuestion: string;
      securityAnswer: string;
    },
    rateLimitKey: string
  ): Promise<CustomerAuthResult> {
    this.checkCustomerRateLimit(rateLimitKey);

    return await this.mutex.run(async () => {
      const normPhone = this.normalizeCustomerPhone(payload.phone);
      if (!normPhone || normPhone.length !== 10) {
        throw new Error('Please enter a valid 10-digit mobile number.');
      }

      const submittedName = (payload.name || '').trim();
      if (submittedName.length < 2) {
        throw new Error('Please enter your full name.');
      }

      const password = String(payload.password || '');
      const pwdCheck = validateCustomerPasswordPolicy(password, [
        { kind: 'phone', value: normPhone },
        { kind: 'email', value: payload.email?.split('@')[0] },
      ]);
      if (!pwdCheck.valid) {
        throw new Error(pwdCheck.reason || 'Password does not meet security requirements.');
      }

      const securityQuestion = (payload.securityQuestion || '').trim();
      const securityAnswer = (payload.securityAnswer || '').trim().toLowerCase();
      if (!securityQuestion || securityAnswer.length < 2) {
        throw new Error('Please choose a security question and enter an answer (at least 2 characters) for password recovery.');
      }

      this.data.customers = this.data.customers || [];
      let existingCust = this.findCustomerByPhone(normPhone);

      if (existingCust && existingCust.passwordHash) {
        throw new Error('An account with this mobile number already exists. Please sign in or use Forgot Password.');
      }

      const matchingBookings = (this.data.bookings || []).filter(
        (b) => this.normalizeCustomerPhone(b.customerPhone) === normPhone
      );

      const now = new Date().toISOString();
      const pwd = await this.hashCustomerSecretArgon2id(password);
      const ans = await this.hashCustomerSecretArgon2id(securityAnswer);

      let claimedExisting = false;

      if (existingCust) {
        // First-time account creation for an existing guest profile — no name match required
        existingCust.name = submittedName;
        if (payload.email && payload.email.trim()) {
          existingCust.email = payload.email.trim();
        }
        existingCust.phone = normPhone;
        existingCust.passwordHash = pwd.hash;
        existingCust.passwordSalt = pwd.salt;
        existingCust.securityQuestion = securityQuestion;
        existingCust.securityAnswerHash = ans.hash;
        existingCust.securityAnswerSalt = ans.salt;
        existingCust.mustChangePassword = false;
        existingCust.passwordUpdatedAt = now;
        existingCust.lastActiveAt = now;
        existingCust.updatedAt = now;
        if (!existingCust.referralCode) {
          existingCust.referralCode = this.generateReferralCode(submittedName, normPhone);
        }
        claimedExisting = true;
      } else if (matchingBookings.length > 0) {
        // Guest had past bookings without a Customer row yet — create account with their submitted name and link history
        const latestBooking = matchingBookings[0];
        existingCust = {
          id: latestBooking.customerId || `cust_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          name: submittedName,
          phone: normPhone,
          email: payload.email?.trim() || latestBooking.customerEmail,
          referralCode: this.generateReferralCode(submittedName, normPhone),
          nitroCredits: 0,
          lifetimeCredits: 0,
          passwordHash: pwd.hash,
          passwordSalt: pwd.salt,
          securityQuestion,
          securityAnswerHash: ans.hash,
          securityAnswerSalt: ans.salt,
          mustChangePassword: false,
          passwordUpdatedAt: now,
          lastActiveAt: now,
          createdAt: latestBooking.createdAt || now,
          updatedAt: now
        };
        this.data.customers.push(existingCust);
        claimedExisting = true;
      } else {
        // Brand new customer registration
        existingCust = {
          id: `cust_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          name: submittedName,
          phone: normPhone,
          email: payload.email?.trim() || undefined,
          referralCode: this.generateReferralCode(submittedName, normPhone),
          nitroCredits: 0,
          lifetimeCredits: 0,
          passwordHash: pwd.hash,
          passwordSalt: pwd.salt,
          securityQuestion,
          securityAnswerHash: ans.hash,
          securityAnswerSalt: ans.salt,
          mustChangePassword: false,
          passwordUpdatedAt: now,
          lastActiveAt: now,
          createdAt: now,
          updatedAt: now
        };
        this.data.customers.push(existingCust);
      }

      this.clearCustomerAuthFailures(rateLimitKey);
      await this.persist();

      const { token } = this.createCustomerSession(existingCust);
      return {
        success: true,
        customer: this.sanitizeCustomer(existingCust),
        sessionToken: token,
        isNew: !claimedExisting,
        claimedExisting,
        preservedBookingsCount: matchingBookings.length,
        preservedCredits: existingCust.nitroCredits || 0,
        mustChangePassword: false
      };
    });
  }

  public async customerLoginWithPassword(
    phone: string,
    password: string,
    rateLimitKey: string
  ): Promise<CustomerAuthResult & { requiresClaim?: boolean }> {
    this.checkCustomerRateLimit(rateLimitKey);

    return await this.mutex.run(async () => {
      const normPhone = this.normalizeCustomerPhone(phone);
      if (!normPhone || normPhone.length !== 10) {
        throw new Error('Please enter a valid 10-digit mobile number.');
      }

      const plainPassword = String(password || '');
      if (!plainPassword) {
        throw new Error('Please enter your password.');
      }

      const existingCust = this.findCustomerByPhone(normPhone);
      const hasBookings = (this.data.bookings || []).some(
        (b) => this.normalizeCustomerPhone(b.customerPhone) === normPhone
      );

      if ((existingCust && !existingCust.passwordHash) || (!existingCust && hasBookings)) {
        const err: any = new Error('This number has earlier Nitro Station records without a password yet. Claim your account to set a password and keep all your bookings and bonuses.');
        err.code = 'ACCOUNT_UNCLAIMED';
        throw err;
      }

      if (!existingCust) {
        await performDummyPasswordVerify(plainPassword);
        this.recordCustomerAuthFailure(rateLimitKey);
        const failCount = this.customerAuthAttempts.get(rateLimitKey)?.count || 1;
        const delayMs = getProgressiveDelayMs(failCount);
        if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
        throw new Error('Invalid mobile number or password.');
      }

      const pwdCheck = await this.verifyCustomerSecretWithUpgrade(
        plainPassword,
        existingCust.passwordSalt,
        existingCust.passwordHash
      );
      if (!pwdCheck.matches) {
        this.recordCustomerAuthFailure(rateLimitKey);
        const failCount = this.customerAuthAttempts.get(rateLimitKey)?.count || 1;
        const delayMs = getProgressiveDelayMs(failCount);
        if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
        throw new Error('Invalid mobile number or password.');
      }

      // Transparently upgrade legacy scrypt hash to Argon2id on successful sign-in
      if (pwdCheck.needsRehash) {
        const upgraded = await this.hashCustomerSecretArgon2id(plainPassword);
        existingCust.passwordHash = upgraded.hash;
        existingCust.passwordSalt = upgraded.salt;
      }

      this.clearCustomerAuthFailures(rateLimitKey);
      existingCust.lastActiveAt = new Date().toISOString();
      await this.persist();

      const { token } = this.createCustomerSession(existingCust);
      return {
        success: true,
        customer: this.sanitizeCustomer(existingCust),
        sessionToken: token,
        isNew: false,
        mustChangePassword: Boolean(existingCust.mustChangePassword)
      };
    });
  }

  public customerGetSecurityQuestion(
    phone: string,
    rateLimitKey: string
  ): {
    status: 'ready' | 'no_security_question' | 'unclaimed' | 'not_found';
    securityQuestion?: string;
  } {
    this.checkCustomerRateLimit(rateLimitKey);
    const normPhone = this.normalizeCustomerPhone(phone);
    if (!normPhone || normPhone.length !== 10) {
      throw new Error('Please enter a valid 10-digit mobile number.');
    }

    const existingCust = this.findCustomerByPhone(normPhone);
    const hasBookings = (this.data.bookings || []).some(
      (b) => this.normalizeCustomerPhone(b.customerPhone) === normPhone
    );

    if (!existingCust && !hasBookings) {
      return { status: 'not_found' };
    }
    if ((existingCust && !existingCust.passwordHash) || (!existingCust && hasBookings)) {
      return { status: 'unclaimed' };
    }
    if (!existingCust?.securityQuestion || !existingCust?.securityAnswerHash) {
      return { status: 'no_security_question' };
    }

    return {
      status: 'ready',
      securityQuestion: existingCust.securityQuestion
    };
  }

  public async customerResetPasswordWithSecurityAnswer(
    phone: string,
    securityAnswer: string,
    newPassword: string,
    rateLimitKey: string
  ): Promise<CustomerAuthResult> {
    this.checkCustomerRateLimit(rateLimitKey);

    return await this.mutex.run(async () => {
      const normPhone = this.normalizeCustomerPhone(phone);
      if (!normPhone || normPhone.length !== 10) {
        throw new Error('Please enter a valid 10-digit mobile number.');
      }

      const normalizedAnswer = (securityAnswer || '').trim().toLowerCase();
      if (!normalizedAnswer) {
        throw new Error('Please enter your security answer.');
      }

      const pwdStr = String(newPassword || '');
      const pwdPolicy = validateCustomerPasswordPolicy(pwdStr, [
        { kind: 'phone', value: normPhone },
      ]);
      if (!pwdPolicy.valid) {
        throw new Error(pwdPolicy.reason || 'New password does not meet security requirements.');
      }

      const cust = this.findCustomerByPhone(normPhone);
      if (!cust || !cust.securityAnswerHash) {
        await performDummyPasswordVerify(normalizedAnswer);
        this.recordCustomerAuthFailure(rateLimitKey);
        throw new Error('Security answer did not match. Please try again or ask Nitro Station counter staff for a quick desk reset.');
      }
      const ansCheck = await this.verifyCustomerSecretWithUpgrade(
        normalizedAnswer,
        cust.securityAnswerSalt,
        cust.securityAnswerHash
      );
      if (!ansCheck.matches) {
        this.recordCustomerAuthFailure(rateLimitKey);
        throw new Error('Security answer did not match. Please try again or ask Nitro Station counter staff for a quick desk reset.');
      }

      this.clearCustomerAuthFailures(rateLimitKey);
      const now = new Date().toISOString();
      const hashed = await this.hashCustomerSecretArgon2id(pwdStr);
      cust.passwordHash = hashed.hash;
      cust.passwordSalt = hashed.salt;
      if (ansCheck.needsRehash) {
        const ansUpgraded = await this.hashCustomerSecretArgon2id(normalizedAnswer);
        cust.securityAnswerHash = ansUpgraded.hash;
        cust.securityAnswerSalt = ansUpgraded.salt;
      }
      cust.mustChangePassword = false;
      cust.passwordResetByStaff = undefined;
      cust.passwordUpdatedAt = now;
      cust.lastActiveAt = now;
      cust.updatedAt = now;

      // Invalidate previous sessions on password reset
      this.revokeAllCustomerSessions(cust.phone);
      await this.persist();

      const { token } = this.createCustomerSession(cust);
      return {
        success: true,
        customer: this.sanitizeCustomer(cust),
        sessionToken: token,
        mustChangePassword: false
      };
    });
  }

  public async customerChangePassword(
    customerPhone: string,
    currentPassword: string | undefined,
    newPassword: string,
    options?: { securityQuestion?: string; securityAnswer?: string }
  ): Promise<CustomerAuthResult> {
    return await this.mutex.run(async () => {
      const normPhone = this.normalizeCustomerPhone(customerPhone);
      const cust = this.findCustomerByPhone(normPhone);
      if (!cust || !cust.passwordHash) {
        throw new Error('Customer account not found.');
      }

      const pwdStr = String(newPassword || '');
      const pwdPolicy = validateCustomerPasswordPolicy(pwdStr, [
        { kind: 'phone', value: normPhone },
        { kind: 'email', value: cust.email?.split('@')[0] },
      ]);
      if (!pwdPolicy.valid) {
        throw new Error(pwdPolicy.reason || 'New password does not meet security requirements.');
      }

      // If not forced after staff reset, require current password verification
      if (!cust.mustChangePassword) {
        const curCheck = await this.verifyCustomerSecretWithUpgrade(
          String(currentPassword || ''),
          cust.passwordSalt,
          cust.passwordHash
        );
        if (!currentPassword || !curCheck.matches) {
          throw new Error('Current password is incorrect.');
        }
      }

      const now = new Date().toISOString();
      const hashed = await this.hashCustomerSecretArgon2id(pwdStr);
      cust.passwordHash = hashed.hash;
      cust.passwordSalt = hashed.salt;
      cust.mustChangePassword = false;
      cust.passwordResetByStaff = undefined;
      cust.passwordUpdatedAt = now;
      cust.updatedAt = now;

      if (options?.securityQuestion && options?.securityAnswer && options.securityAnswer.trim().length >= 2) {
        const ans = await this.hashCustomerSecretArgon2id(options.securityAnswer.trim().toLowerCase());
        cust.securityQuestion = options.securityQuestion.trim();
        cust.securityAnswerHash = ans.hash;
        cust.securityAnswerSalt = ans.salt;
      }

      this.revokeAllCustomerSessions(cust.phone);
      await this.persist();

      const { token } = this.createCustomerSession(cust);
      return {
        success: true,
        customer: this.sanitizeCustomer(cust),
        sessionToken: token,
        mustChangePassword: false
      };
    });
  }

  public async customerUpdateSecurityQuestion(
    customerPhone: string,
    currentPassword: string,
    securityQuestion: string,
    securityAnswer: string
  ): Promise<Customer> {
    return await this.mutex.run(async () => {
      const normPhone = this.normalizeCustomerPhone(customerPhone);
      const cust = this.findCustomerByPhone(normPhone);
      if (!cust || !cust.passwordHash) {
        throw new Error('Customer account not found.');
      }

      const curCheck = await this.verifyCustomerSecretWithUpgrade(
        String(currentPassword || ''),
        cust.passwordSalt,
        cust.passwordHash
      );
      if (!currentPassword || !curCheck.matches) {
        throw new Error('Current password is incorrect.');
      }

      const q = (securityQuestion || '').trim();
      const a = (securityAnswer || '').trim().toLowerCase();
      if (!q || a.length < 2) {
        throw new Error('Please choose a security question and provide an answer of at least 2 characters.');
      }

      const ans = await this.hashCustomerSecretArgon2id(a);
      cust.securityQuestion = q;
      cust.securityAnswerHash = ans.hash;
      cust.securityAnswerSalt = ans.salt;
      cust.updatedAt = new Date().toISOString();

      await this.persist();
      return this.sanitizeCustomer(cust);
    });
  }

  public async adminResetCustomerPassword(
    customerIdOrPhone: string,
    tempPassword: string,
    requirePasswordChange: boolean,
    staffUser: User
  ): Promise<Customer> {
    return await this.mutex.run(async () => {
      const pwdStr = String(tempPassword || '').trim();
      if (pwdStr.length < 6) {
        throw new Error('Temporary password must be at least 6 characters long.');
      }

      this.data.customers = this.data.customers || [];
      const normCandidate = this.normalizeCustomerPhone(customerIdOrPhone);

      let cust = this.data.customers.find(
        (c) =>
          c.id === customerIdOrPhone ||
          (normCandidate.length >= 10 && this.normalizeCustomerPhone(c.phone) === normCandidate)
      );

      const now = new Date().toISOString();
      if (!cust) {
        // Legacy guest customer from bookings only — materialize Customer record cleanly
        const matchingBooking = (this.data.bookings || []).find(
          (b) =>
            b.customerId === customerIdOrPhone ||
            (normCandidate.length >= 10 && this.normalizeCustomerPhone(b.customerPhone) === normCandidate)
        );
        if (!matchingBooking) {
          throw new Error('Customer record not found.');
        }
        const normPhone = this.normalizeCustomerPhone(matchingBooking.customerPhone);
        cust = {
          id: matchingBooking.customerId || `cust_${Date.now()}`,
          name: matchingBooking.customerName.trim(),
          phone: normPhone,
          email: matchingBooking.customerEmail,
          referralCode: this.generateReferralCode(matchingBooking.customerName, normPhone),
          nitroCredits: 0,
          lifetimeCredits: 0,
          createdAt: matchingBooking.createdAt || now,
          updatedAt: now
        };
        this.data.customers.push(cust);
      }

      const hashed = await this.hashCustomerSecretArgon2id(pwdStr);
      cust.passwordHash = hashed.hash;
      cust.passwordSalt = hashed.salt;
      cust.mustChangePassword = Boolean(requirePasswordChange);
      cust.passwordResetByStaff = staffUser.name;
      cust.passwordUpdatedAt = now;
      cust.updatedAt = now;

      // Immediately revoke any active sessions for this customer
      this.revokeAllCustomerSessions(cust.phone);
      this.clearCustomerAuthFailures(`login:${cust.phone}`);
      this.clearCustomerAuthFailures(`reset:${cust.phone}`);

      this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'CUSTOMER_PASSWORD_RESET',
        recordType: 'customer',
        recordId: cust.id,
        newValue: {
          customerName: cust.name,
          phone: cust.phone,
          mustChangePassword: cust.mustChangePassword
        }
      });

      await this.persist();
      return this.sanitizeCustomer(cust);
    });
  }

  // ==========================================
  // NO-SHOW STREAK, AUTO-BLOCK & ADMIN UNBLOCK
  // ==========================================
  private static readonly NO_SHOW_BLOCK_THRESHOLD = 3;

  private isCustomerBookingBlocked(rawPhone?: string): Customer | null {
    const normPhone = this.normalizeCustomerPhone(rawPhone || '');
    if (normPhone.length < 10) return null;
    const cust = this.findCustomerByPhone(normPhone);
    return cust?.bookingBlocked ? cust : null;
  }

  private getOrCreateCustomerForStreak(rawPhone: string, name?: string, email?: string): Customer | null {
    const normPhone = this.normalizeCustomerPhone(rawPhone || '');
    if (normPhone.length < 10) return null;
    this.data.customers = this.data.customers || [];
    let cust = this.findCustomerByPhone(normPhone);
    if (!cust) {
      const now = new Date().toISOString();
      cust = {
        id: `cust_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        name: (name || 'Customer').trim(),
        phone: normPhone,
        email: email || undefined,
        referralCode: this.generateReferralCode(name || 'Customer', normPhone),
        nitroCredits: 0,
        lifetimeCredits: 0,
        consecutiveNoShows: 0,
        totalNoShows: 0,
        bookingBlocked: false,
        bookingBlockHistory: [],
        createdAt: now,
        updatedAt: now
      };
      this.data.customers.push(cust);
    }
    return cust;
  }

  private resetNoShowStreak(rawPhone?: string): void {
    const normPhone = this.normalizeCustomerPhone(rawPhone || '');
    if (normPhone.length < 10) return;
    const cust = this.findCustomerByPhone(normPhone);
    if (!cust) return;
    if ((cust.consecutiveNoShows || 0) > 0) {
      cust.consecutiveNoShows = 0;
      cust.updatedAt = new Date().toISOString();
    }
  }

  private async recordNoShowStrike(
    booking: Booking,
    source: 'auto' | 'manual',
    staffName?: string
  ): Promise<boolean> {
    const cust = this.getOrCreateCustomerForStreak(
      booking.customerPhone,
      booking.customerName,
      booking.customerEmail
    );
    if (!cust) return false;

    const now = new Date().toISOString();
    const nextStreak = (cust.consecutiveNoShows || 0) + 1;
    cust.consecutiveNoShows = nextStreak;
    cust.totalNoShows = (cust.totalNoShows || 0) + 1;
    cust.updatedAt = now;

    let newlyBlocked = false;
    if (!cust.bookingBlocked && nextStreak >= CentralDatabase.NO_SHOW_BLOCK_THRESHOLD) {
      const blockReason =
        source === 'auto'
          ? `Auto-blocked after ${nextStreak} consecutive missed bookings without desk check-in (latest: ${booking.bookingCode}).`
          : `Blocked after ${nextStreak} consecutive no-shows (latest: ${booking.bookingCode}, marked by ${staffName || 'staff'}).`;

      cust.bookingBlocked = true;
      cust.bookingBlockedAt = now;
      cust.bookingBlockedReason = blockReason;
      cust.bookingBlockHistory = cust.bookingBlockHistory || [];
      cust.bookingBlockHistory.push({
        action: 'auto_blocked',
        reason: blockReason,
        staffName: source === 'manual' ? staffName : 'System Auto-Block',
        at: now,
        noShowCountAtTime: nextStreak
      });
      newlyBlocked = true;

      await this.recordAudit({
        userId: source === 'manual' ? 'staff' : 'system',
        userName: source === 'manual' ? (staffName || 'Staff') : 'System Auto-Block',
        action: 'AUTO_BLOCK_CUSTOMER_BOOKINGS',
        recordType: 'customer',
        recordId: cust.id,
        oldValue: { bookingBlocked: false, consecutiveNoShows: nextStreak - 1 },
        newValue: {
          bookingBlocked: true,
          consecutiveNoShows: nextStreak,
          reason: blockReason,
          phone: cust.phone
        }
      });

      await this.createNotification({
        recipientPhone: cust.phone,
        type: 'system_alert',
        title: 'New bookings paused',
        message:
          'New bookings are paused for your mobile number after 3 consecutive missed bookings without check-in. You can still sign in to view past bookings and rewards. Contact the counter desk to unblock your number.',
        priority: 'HIGH',
        channel: 'in_app',
        relatedRecordId: booking.id,
        relatedRecordType: 'booking'
      });

      await this.createNotification({
        type: 'system_alert',
        title: `Customer auto-blocked: ${cust.name}`,
        message: `${cust.name} (+91 ${cust.phone}) reached 3 consecutive missed bookings (latest: ${booking.bookingCode}). New bookings are now blocked until an admin unblocks the number with an explanation.`,
        priority: 'HIGH',
        channel: 'in_app',
        relatedRecordId: cust.id,
        relatedRecordType: 'customer'
      });
    }

    return newlyBlocked;
  }

  public async sweepExpiredPendingBookings(): Promise<number> {
    return await this.mutex.run(async () => {
      let expiredCount = 0;
      const now = new Date().toISOString();

      for (const booking of this.data.bookings || []) {
        if (booking.status !== 'Pending') continue;
        if (!this.isBookingQrExpired(booking)) continue;

        const oldStatus = booking.status;
        booking.status = 'Expired';
        booking.cancellationReason = 'Auto-expired: pending request date/slot passed (Asia/Kolkata).';
        booking.updatedAt = now;
        expiredCount += 1;

        await this.recordAudit({
          userId: 'system',
          userName: 'System Auto-Expiry',
          action: 'AUTO_EXPIRE_PENDING_BOOKING',
          recordType: 'booking',
          recordId: booking.id,
          oldValue: { status: oldStatus },
          newValue: {
            status: 'Expired',
            bookingCode: booking.bookingCode,
            date: booking.date,
            startTime: booking.startTime,
            endTime: booking.endTime,
            reason: booking.cancellationReason
          }
        });

        await this.createNotification({
          type: 'booking_cancelled',
          title: `Pending Booking Expired: ${booking.bookingCode}`,
          message: `Pending request for ${booking.customerName} (${booking.experienceName}, ${this.formatIndiaDateDisplay(booking.date)} · ${booking.displayTimeRange}) expired automatically and the slot was released.`,
          priority: 'normal',
          channel: 'in_app',
          relatedRecordId: booking.id,
          relatedRecordType: 'booking'
        });

        realtimeHub.broadcast({
          type: 'BOOKING_STATUS_CHANGED',
          bookingCode: booking.bookingCode,
          stationId: booking.stationId,
          date: booking.date,
          startTime: booking.startTime,
          endTime: booking.endTime,
          timestamp: now,
          meta: { status: 'Expired' }
        });

        realtimeHub.broadcast({
          type: 'SLOT_AVAILABLE',
          experienceId: booking.experienceId,
          stationId: booking.stationId,
          date: booking.date,
          startTime: booking.startTime,
          timestamp: now
        });
      }

      if (expiredCount > 0) {
        await this.persist();
      }
      return expiredCount;
    });
  }

  public async sweepMissedBookingsToNoShow(): Promise<number> {
    return await this.mutex.run(async () => {
      let updatedCount = 0;
      const now = new Date().toISOString();

      for (const booking of this.data.bookings || []) {
        // Only Confirmed bookings count as No-show; Pending requests auto-expire via sweepExpiredPendingBookings()
        if (booking.status !== 'Confirmed') continue;
        if (!this.isBookingQrExpired(booking)) continue;

        const oldStatus = booking.status;
        booking.status = 'No-show';
        booking.cancellationReason = 'Auto-marked No-show: slot ended without check-in.';
        booking.updatedAt = now;
        updatedCount += 1;

        const blockTriggered = await this.recordNoShowStrike(booking, 'auto');

        await this.recordAudit({
          userId: 'system',
          userName: 'System Auto-Sweep',
          action: 'AUTO_MARK_NO_SHOW',
          recordType: 'booking',
          recordId: booking.id,
          oldValue: { status: oldStatus },
          newValue: {
            status: 'No-show',
            autoBlockedCustomer: blockTriggered,
            reason: booking.cancellationReason
          }
        });

        realtimeHub.broadcast({
          type: 'BOOKING_STATUS_CHANGED',
          bookingCode: booking.bookingCode,
          stationId: booking.stationId,
          date: booking.date,
          startTime: booking.startTime,
          endTime: booking.endTime,
          timestamp: now,
          meta: { status: 'No-show', autoBlockedCustomer: blockTriggered }
        });
      }

      if (updatedCount > 0) {
        await this.persist();
      }
      return updatedCount;
    });
  }

  public async adminUnblockCustomerBookings(
    customerIdOrPhone: string,
    reason: string,
    staffUser: User
  ): Promise<Customer> {
    return await this.mutex.run(async () => {
      const cleanReason = String(reason || '').trim();
      if (cleanReason.length < 5) {
        throw new Error('Please enter an explanation of at least 5 characters before unblocking.');
      }
      if (cleanReason.length > 500) {
        throw new Error('Explanation must be 500 characters or fewer.');
      }

      this.data.customers = this.data.customers || [];
      const normCandidate = this.normalizeCustomerPhone(customerIdOrPhone);
      const cust = this.data.customers.find(
        (c) =>
          c.id === customerIdOrPhone ||
          (normCandidate.length >= 10 && this.normalizeCustomerPhone(c.phone) === normCandidate)
      );

      if (!cust) {
        throw new Error('Customer record not found.');
      }

      const now = new Date().toISOString();
      const prevBlocked = Boolean(cust.bookingBlocked);
      const prevStreak = cust.consecutiveNoShows || 0;

      cust.bookingBlocked = false;
      cust.bookingBlockedAt = undefined;
      cust.bookingBlockedReason = undefined;
      cust.consecutiveNoShows = 0;
      cust.updatedAt = now;
      cust.bookingBlockHistory = cust.bookingBlockHistory || [];
      cust.bookingBlockHistory.push({
        action: 'unblocked',
        reason: cleanReason,
        staffName: staffUser.name,
        staffId: staffUser.id,
        at: now,
        noShowCountAtTime: prevStreak
      });

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'UNBLOCK_CUSTOMER_BOOKINGS',
        recordType: 'customer',
        recordId: cust.id,
        oldValue: { bookingBlocked: prevBlocked, consecutiveNoShows: prevStreak },
        newValue: {
          bookingBlocked: false,
          consecutiveNoShows: 0,
          explanation: cleanReason,
          phone: cust.phone
        }
      });

      await this.createNotification({
        recipientPhone: cust.phone,
        type: 'system_alert',
        title: 'Booking access restored',
        message: `Your account has been unblocked by our desk team and your missed booking count has been reset to 0. Note: ${cleanReason}`,
        priority: 'normal',
        channel: 'in_app',
        relatedRecordId: cust.id,
        relatedRecordType: 'customer'
      });

      realtimeHub.broadcast({
        type: 'CUSTOMER_UNBLOCKED',
        timestamp: now,
        meta: { customerUnblocked: true }
      });

      return this.sanitizeCustomer(cust);
    });
  }

  // ==========================================
  // SITE IMAGE MANAGEMENT METHODS
  // ==========================================

  public getSiteImages(category?: string): SiteImage[] {
    this.ensureStorefrontImageSlots();
    if (category && category !== 'ALL') {
      return this.data.siteImages!.filter((img) => img.category === category.toUpperCase() && img.active);
    }
    return this.data.siteImages!;
  }

  public async adminUpdateSiteImage(
    id: string,
    updates: Partial<SiteImage>,
    staffUser: User
  ): Promise<SiteImage> {
    return await this.mutex.run(async () => {
      this.ensureStorefrontImageSlots();
      let target = this.data.siteImages!.find((img) => img.id === id);
      const now = new Date().toISOString();
      const previousUrl = target?.imageUrl;

      if (!target) {
        target = {
          id: id || `img_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          category: updates.category || 'OTHER',
          itemType: updates.itemType,
          itemId: updates.itemId,
          title: updates.title || 'Site Image',
          imageUrl: updates.imageUrl || '',
          defaultImageUrl: updates.defaultImageUrl || '',
          isCustomUploaded: Boolean(updates.isCustomUploaded),
          storagePath: updates.storagePath,
          fileType: updates.fileType,
          originalFormat: updates.originalFormat,
          outputFormat: updates.outputFormat,
          compressionMode: updates.compressionMode,
          originalSizeBytes: updates.originalSizeBytes,
          savedSizeBytes: updates.savedSizeBytes,
          savingsPercent: updates.savingsPercent,
          width: updates.width,
          height: updates.height,
          hasAlpha: updates.hasAlpha,
          active: true,
          createdAt: now,
          updatedAt: now,
          updatedBy: staffUser.name
        };
        this.data.siteImages!.push(target);
      } else {
        if (!target.defaultImageUrl && target.imageUrl && !target.isCustomUploaded) {
          target.defaultImageUrl = target.imageUrl;
        }
        Object.assign(target, updates, { active: true, updatedAt: now, updatedBy: staffUser.name });
      }

      // Clean up replaced managed file from disk if a new file replaced it
      if (previousUrl && previousUrl !== target.imageUrl) {
        deleteManagedSiteImageFile(previousUrl);
      }

      // Sync custom uploaded image URL to specific Game, Experience, or Snack Item
      if (target.itemId && target.imageUrl && target.isCustomUploaded) {
        const itemId = target.itemId;
        const game = (this.data.games || []).find((g) => g.id === itemId || g.id === `g_${itemId}`);
        if (game) {
          game.image = target.imageUrl;
        }

        const exp = (this.data.gamingExperiences || []).find(
          (e) =>
            e.id === itemId ||
            e.id === `exp_${itemId}` ||
            e.id.replace('_sim', '') === itemId.replace('_sim', '')
        );
        if (exp) {
          exp.image = target.imageUrl;
        }

        const snack = (this.data.snacksAndBeverages || []).find((s) => s.id === itemId);
        if (snack) {
          snack.image = target.imageUrl;
        }
      }

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'UPDATE_SITE_IMAGE',
        recordType: 'settings',
        recordId: target.id,
        newValue: {
          id: target.id,
          title: target.title,
          imageUrl: target.imageUrl,
          outputFormat: target.outputFormat,
          originalSizeBytes: target.originalSizeBytes,
          savedSizeBytes: target.savedSizeBytes,
          savingsPercent: target.savingsPercent,
        }
      });

      realtimeHub.broadcast({
        type: 'SITE_IMAGE_UPDATED',
        timestamp: now,
        meta: target
      });

      return target;
    });
  }

  public async adminResetSiteImage(id: string, staffUser: User): Promise<SiteImage | null> {
    return await this.mutex.run(async () => {
      this.ensureStorefrontImageSlots();
      const img = this.data.siteImages!.find((i) => i.id === id);
      if (!img) return null;

      const now = new Date().toISOString();
      const previousUrl = img.imageUrl;
      deleteManagedSiteImageFile(previousUrl);

      img.imageUrl = img.defaultImageUrl || '';
      img.isCustomUploaded = false;
      img.storagePath = undefined;
      img.fileType = undefined;
      img.originalFormat = undefined;
      img.outputFormat = undefined;
      img.compressionMode = undefined;
      img.originalSizeBytes = undefined;
      img.savedSizeBytes = undefined;
      img.savingsPercent = undefined;
      img.width = undefined;
      img.height = undefined;
      img.hasAlpha = undefined;
      img.active = true;
      img.updatedAt = now;
      img.updatedBy = staffUser.name;

      // Restore linked item image back to default
      if (img.itemId) {
        const itemId = img.itemId;
        const game = (this.data.games || []).find((g) => g.id === itemId || g.id === `g_${itemId}`);
        if (game && game.image === previousUrl) {
          game.image = img.defaultImageUrl || '';
        }
        const exp = (this.data.gamingExperiences || []).find(
          (e) => e.id === itemId || e.id === `exp_${itemId}`
        );
        if (exp && exp.image === previousUrl) {
          exp.image = img.defaultImageUrl || '';
        }
        const snack = (this.data.snacksAndBeverages || []).find((s) => s.id === itemId);
        if (snack && snack.image === previousUrl) {
          snack.image = img.defaultImageUrl || '';
        }
      }

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'RESET_SITE_IMAGE',
        recordType: 'settings',
        recordId: img.id,
        newValue: { id: img.id, isCustomUploaded: false }
      });

      realtimeHub.broadcast({
        type: 'SITE_IMAGE_UPDATED',
        timestamp: now,
        meta: img
      });

      return img;
    });
  }

  public async adminDeleteSiteImage(id: string, staffUser: User): Promise<boolean> {
    const resetResult = await this.adminResetSiteImage(id, staffUser);
    return Boolean(resetResult);
  }

  // ==========================================
  // ADVERTISING & MONETISATION MODULE
  // (Google AdSense + Direct Brand Sponsorships)
  // ==========================================

  private static readonly VALID_AD_PLACEMENTS: AdPlacementId[] = [
    'featured_partners',
    'below_games_banner',
    'between_store_and_pricing',
    'above_location_banner',
    'games_catalogue_footer'
  ];

  private createDefaultAdMonetizationConfig(): AdMonetizationConfig {
    const now = new Date().toISOString();
    return {
      adsenseEnabled: false,
      adsenseApprovalStatus: 'not_configured',
      publisherId: '',
      requireConsent: true,
      consentRegionMode: 'global',
      partnerInquiryCta: 'Partner with The Nitro Station — Reach Hubli’s Premier Gaming Audience',
      placements: {
        featured_partners: {
          placement: 'featured_partners',
          label: 'Featured Partners Showcase',
          description: 'Dedicated high-impact brand sponsorship showcase band between Arena Tour and Pricing.',
          enabled: false,
          adSlotId: '',
          adFormat: 'card'
        },
        below_games_banner: {
          placement: 'below_games_banner',
          label: 'Below Games Library Banner',
          description: 'Clean horizontal placement directly beneath the Games Collection carousel.',
          enabled: false,
          adSlotId: '',
          adFormat: 'horizontal'
        },
        between_store_and_pricing: {
          placement: 'between_store_and_pricing',
          label: 'Between Arena Tour & Pricing',
          description: 'Editorial divider banner positioned safely before the Pricing & Plans section.',
          enabled: false,
          adSlotId: '',
          adFormat: 'responsive'
        },
        above_location_banner: {
          placement: 'above_location_banner',
          label: 'Above Location & Footer Banner',
          description: 'Low-distraction banner above the Hubli venue location and map section.',
          enabled: false,
          adSlotId: '',
          adFormat: 'horizontal'
        },
        games_catalogue_footer: {
          placement: 'games_catalogue_footer',
          label: 'Full Games Catalogue Footer',
          description: 'Footer banner at the bottom of the full searchable Games Library page.',
          enabled: false,
          adSlotId: '',
          adFormat: 'responsive'
        }
      },
      updatedAt: now
    };
  }

  private mergeAdMonetizationConfig(existing?: Partial<AdMonetizationConfig>): AdMonetizationConfig {
    const defaults = this.createDefaultAdMonetizationConfig();
    if (!existing) return defaults;

    const mergedPlacements = { ...defaults.placements };
    for (const key of CentralDatabase.VALID_AD_PLACEMENTS) {
      if (existing.placements && existing.placements[key]) {
        mergedPlacements[key] = {
          ...defaults.placements[key],
          ...existing.placements[key],
          placement: key
        };
      }
    }

    return {
      ...defaults,
      ...existing,
      placements: mergedPlacements
    };
  }

  private ensureAdCollections(): void {
    this.data.adMonetizationConfig = this.mergeAdMonetizationConfig(this.data.adMonetizationConfig);
    this.data.adCampaigns = Array.isArray(this.data.adCampaigns) ? this.data.adCampaigns : [];
    this.data.adRevenueRecords = Array.isArray(this.data.adRevenueRecords) ? this.data.adRevenueRecords : [];
    this.data.adDailyStats = Array.isArray(this.data.adDailyStats) ? this.data.adDailyStats : [];
  }

  private isValidPublisherId(publisherId: string): boolean {
    return /^ca-pub-\d{16}$/.test(publisherId.trim());
  }

  private isValidAdSlotId(slotId: string): boolean {
    return /^\d{6,20}$/.test(slotId.trim());
  }

  private isValidPlacement(placement: string): placement is AdPlacementId {
    return (CentralDatabase.VALID_AD_PLACEMENTS as string[]).includes(placement);
  }

  private isValidIsoDate(dateStr: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
    const parsed = new Date(`${dateStr}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(dateStr);
  }

  private validateSafeExternalUrl(rawUrl: string): string {
    const trimmed = (rawUrl || '').trim();
    if (!trimmed) {
      throw new Error('Destination URL is required.');
    }
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new Error('Destination URL must be a valid https:// or http:// address.');
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('Destination URL must use https:// or http:// protocol.');
    }
    if (parsed.username || parsed.password) {
      throw new Error('Destination URL must not embed credentials.');
    }
    return parsed.toString();
  }

  private validateAdCreativeUrl(rawUrl?: string): string | undefined {
    const trimmed = (rawUrl || '').trim();
    if (!trimmed) return undefined;
    if (trimmed.startsWith('/ad-creatives/')) {
      if (trimmed.includes('..') || !/^\/ad-creatives\/[a-zA-Z0-9._-]+$/.test(trimmed)) {
        throw new Error('Invalid uploaded creative asset path.');
      }
      return trimmed;
    }
    return this.validateSafeExternalUrl(trimmed);
  }

  private isCampaignLiveToday(campaign: AdCampaign, todayIst: string): boolean {
    return (
      campaign.isActive &&
      campaign.startDate <= todayIst &&
      campaign.endDate >= todayIst
    );
  }

  public getPublicAds(): PublicAdsPayload {
    this.ensureAdCollections();
    const config = this.data.adMonetizationConfig!;
    const todayIst = this.getIndiaTime().todayDate;

    // AdSense is strictly gated: never activates unless approved + enabled + valid publisher ID
    const validPubId = this.isValidPublisherId(config.publisherId);
    const adsenseReady =
      Boolean(config.adsenseEnabled) &&
      config.adsenseApprovalStatus === 'approved' &&
      validPubId;

    const adsensePlacements: Partial<Record<AdPlacementId, { adSlotId: string; adFormat: AdFormatType }>> = {};
    if (adsenseReady) {
      for (const placement of CentralDatabase.VALID_AD_PLACEMENTS) {
        const slotCfg = config.placements[placement];
        if (slotCfg && slotCfg.enabled && this.isValidAdSlotId(slotCfg.adSlotId)) {
          adsensePlacements[placement] = {
            adSlotId: slotCfg.adSlotId.trim(),
            adFormat: slotCfg.adFormat
          };
        }
      }
    }

    const tierWeight: Record<SponsorTier, number> = {
      title: 3,
      featured: 2,
      community: 1
    };

    const activeCampaigns: PublicAdItem[] = (this.data.adCampaigns || [])
      .filter((c) => {
        if (!this.isValidPlacement(c.placement)) return false;
        if (!this.isCampaignLiveToday(c, todayIst)) return false;
        if (c.channel === 'google_adsense' && !adsenseReady) return false;
        return true;
      })
      .sort((a, b) => {
        const tierDiff = (tierWeight[b.tier] || 0) - (tierWeight[a.tier] || 0);
        if (tierDiff !== 0) return tierDiff;
        return (b.priority || 0) - (a.priority || 0);
      })
      .map((c) => ({
        id: c.id,
        channel: c.channel,
        placement: c.placement,
        sponsorName: c.sponsorName,
        title: c.title,
        tagline: c.tagline,
        description: c.description,
        ctaLabel: c.ctaLabel,
        destinationUrl: c.destinationUrl,
        logoUrl: c.logoUrl,
        bannerUrl: c.bannerUrl,
        tier: c.tier,
        adSlotId: c.channel === 'google_adsense' ? c.adSlotId : undefined,
        adFormat: c.adFormat,
        priority: c.priority
      }));

    return {
      adsenseReady,
      publisherId: adsenseReady ? config.publisherId.trim() : null,
      requireConsent: Boolean(config.requireConsent),
      consentRegionMode: config.consentRegionMode || 'global',
      partnerInquiryCta: config.partnerInquiryCta,
      adsensePlacements,
      campaigns: activeCampaigns
    };
  }

  public getAdsTxtLine(): string | null {
    this.ensureAdCollections();
    const rawPublisherId = String(this.data.adMonetizationConfig?.publisherId || '').trim();
    if (!this.isValidPublisherId(rawPublisherId)) {
      return null;
    }
    const pubId = rawPublisherId.replace(/^ca-/, '');
    return `google.com, ${pubId}, DIRECT, f08c47fec0942fa0\n`;
  }

  public adminGetAdsOverview(): AdminAdsOverview {
    this.ensureAdCollections();
    const config = this.data.adMonetizationConfig!;
    const campaigns = [...(this.data.adCampaigns || [])].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    const revenueRecords = [...(this.data.adRevenueRecords || [])].sort(
      (a, b) => b.receivedDate.localeCompare(a.receivedDate) || b.createdAt.localeCompare(a.createdAt)
    );

    const todayIst = this.getIndiaTime().todayDate;

    let totalImpressions = 0;
    let totalClicks = 0;
    let activeCampaignsCount = 0;
    let scheduledCampaignsCount = 0;
    let pausedCampaignsCount = 0;
    let endedCampaignsCount = 0;
    let totalContractedRevenue = 0;

    for (const c of campaigns) {
      totalImpressions += Number(c.impressions || 0);
      totalClicks += Number(c.clicks || 0);
      totalContractedRevenue += Number(c.revenueAmount || 0);

      if (c.endDate < todayIst) {
        endedCampaignsCount++;
      } else if (!c.isActive) {
        pausedCampaignsCount++;
      } else if (c.startDate > todayIst) {
        scheduledCampaignsCount++;
      } else {
        activeCampaignsCount++;
      }
    }

    const totalCollectedRevenue = revenueRecords
      .filter((r) => r.status === 'paid')
      .reduce((sum, r) => sum + Number(r.amount || 0), 0);

    const pendingRevenue = Math.max(0, totalContractedRevenue - totalCollectedRevenue);
    const averageCtr = totalImpressions > 0 ? Number(((totalClicks / totalImpressions) * 100).toFixed(2)) : 0;

    const byPlacement = CentralDatabase.VALID_AD_PLACEMENTS.map((placement) => {
      const slotCfg = config.placements[placement];
      const matched = campaigns.filter((c) => c.placement === placement);
      const impressions = matched.reduce((s, c) => s + Number(c.impressions || 0), 0);
      const clicks = matched.reduce((s, c) => s + Number(c.clicks || 0), 0);
      const revenue = matched.reduce((s, c) => s + Number(c.revenueAmount || 0), 0);
      const activeSponsors = matched.filter(
        (c) => c.channel === 'direct_sponsor' && this.isCampaignLiveToday(c, todayIst)
      ).length;

      return {
        placement,
        label: slotCfg.label,
        activeSponsors,
        adsenseEnabled:
          Boolean(config.adsenseEnabled) &&
          config.adsenseApprovalStatus === 'approved' &&
          this.isValidPublisherId(config.publisherId) &&
          Boolean(slotCfg.enabled) &&
          this.isValidAdSlotId(slotCfg.adSlotId),
        impressions,
        clicks,
        ctr: impressions > 0 ? Number(((clicks / impressions) * 100).toFixed(2)) : 0,
        revenue
      };
    });

    // Build continuous 14-day trend anchored to todayIst
    const statsByDate = new Map<string, AdDailyStat>();
    for (const row of this.data.adDailyStats || []) {
      statsByDate.set(row.date, row);
    }

    const dailyTrend: AdDailyStat[] = [];
    const baseDate = new Date(`${todayIst}T00:00:00Z`);
    for (let offset = 13; offset >= 0; offset--) {
      const d = new Date(baseDate.getTime() - offset * 86400000);
      const iso = d.toISOString().slice(0, 10);
      const existing = statsByDate.get(iso);
      dailyTrend.push({
        date: iso,
        impressions: existing?.impressions || 0,
        clicks: existing?.clicks || 0
      });
    }

    const analytics: AdAnalyticsSummary = {
      totalImpressions,
      totalClicks,
      averageCtr,
      activeCampaignsCount,
      scheduledCampaignsCount,
      pausedCampaignsCount,
      endedCampaignsCount,
      totalContractedRevenue,
      totalCollectedRevenue,
      pendingRevenue,
      byPlacement,
      dailyTrend
    };

    return {
      config,
      campaigns,
      revenueRecords,
      analytics
    };
  }

  public async adminUpdateAdConfig(
    updates: Partial<AdMonetizationConfig>,
    staffUser: User
  ): Promise<AdMonetizationConfig> {
    return await this.mutex.run(async () => {
      this.ensureAdCollections();
      const current = this.data.adMonetizationConfig!;
      const validStatuses: AdSenseApprovalStatus[] = ['not_configured', 'pending_review', 'approved', 'paused'];
      const validFormats: AdFormatType[] = ['responsive', 'horizontal', 'in_feed', 'card'];

      const nextStatus: AdSenseApprovalStatus = updates.adsenseApprovalStatus ?? current.adsenseApprovalStatus;
      if (!validStatuses.includes(nextStatus)) {
        throw new Error('Invalid AdSense approval status.');
      }

      const nextPublisherId = (updates.publisherId !== undefined ? String(updates.publisherId) : current.publisherId).trim();
      if (nextPublisherId && !this.isValidPublisherId(nextPublisherId)) {
        throw new Error('Google AdSense Publisher ID must match ca-pub-XXXXXXXXXXXXXXXX (16 digits).');
      }

      const requestedEnable = updates.adsenseEnabled !== undefined ? Boolean(updates.adsenseEnabled) : current.adsenseEnabled;
      if (requestedEnable) {
        if (nextStatus !== 'approved') {
          throw new Error('Google AdSense cannot be enabled until account approval status is set to Approved.');
        }
        if (!this.isValidPublisherId(nextPublisherId)) {
          throw new Error('A valid Google AdSense Publisher ID (ca-pub-XXXXXXXXXXXXXXXX) is required before enabling AdSense.');
        }
      }

      const nextConsentMode = updates.consentRegionMode ?? current.consentRegionMode;
      if (nextConsentMode !== 'global' && nextConsentMode !== 'eea_uk_only') {
        throw new Error('Invalid consent region mode.');
      }

      const nextPlacements: Record<AdPlacementId, AdSensePlacementConfig> = { ...current.placements };
      if (updates.placements && typeof updates.placements === 'object') {
        for (const [key, rawSlot] of Object.entries(updates.placements)) {
          if (!this.isValidPlacement(key)) {
            throw new Error(`Placement "${key}" is prohibited. Hero and booking placements are permanently blocked.`);
          }
          const existingSlot = current.placements[key];
          const nextSlotId = (rawSlot.adSlotId !== undefined ? String(rawSlot.adSlotId) : existingSlot.adSlotId).trim();
          const nextEnabled = rawSlot.enabled !== undefined ? Boolean(rawSlot.enabled) : existingSlot.enabled;
          const nextFormat = (rawSlot.adFormat || existingSlot.adFormat) as AdFormatType;

          if (!validFormats.includes(nextFormat)) {
            throw new Error(`Invalid ad format for placement ${key}.`);
          }
          if (nextSlotId && !this.isValidAdSlotId(nextSlotId)) {
            throw new Error(`AdSense Slot ID for "${existingSlot.label}" must be 6–20 digits.`);
          }
          if (nextEnabled && requestedEnable && !this.isValidAdSlotId(nextSlotId)) {
            throw new Error(`Please provide a valid AdSense Slot ID before enabling "${existingSlot.label}".`);
          }

          nextPlacements[key] = {
            ...existingSlot,
            enabled: nextEnabled,
            adSlotId: nextSlotId,
            adFormat: nextFormat
          };
        }
      }

      const now = new Date().toISOString();
      const updated: AdMonetizationConfig = {
        ...current,
        adsenseEnabled: nextStatus === 'approved' ? requestedEnable : false,
        adsenseApprovalStatus: nextStatus,
        publisherId: nextPublisherId,
        requireConsent: updates.requireConsent !== undefined ? Boolean(updates.requireConsent) : current.requireConsent,
        consentRegionMode: nextConsentMode,
        partnerInquiryCta:
          updates.partnerInquiryCta !== undefined
            ? String(updates.partnerInquiryCta).trim().slice(0, 160) || current.partnerInquiryCta
            : current.partnerInquiryCta,
        placements: nextPlacements,
        updatedAt: now,
        updatedBy: staffUser.name
      };

      this.data.adMonetizationConfig = updated;
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'UPDATE_AD_MONETIZATION_CONFIG',
        recordType: 'settings',
        recordId: 'ad_monetization_config',
        oldValue: current,
        newValue: updated
      });

      realtimeHub.broadcast({
        type: 'ADS_UPDATED',
        timestamp: now,
        meta: { scope: 'config' }
      });

      return updated;
    });
  }

  public async adminSaveAdCampaign(
    payload: Partial<AdCampaign> & { id?: string },
    staffUser: User
  ): Promise<AdCampaign> {
    return await this.mutex.run(async () => {
      this.ensureAdCollections();
      const config = this.data.adMonetizationConfig!;

      const channel: AdChannel = payload.channel === 'google_adsense' ? 'google_adsense' : 'direct_sponsor';
      const placementRaw = String(payload.placement || '');
      if (!this.isValidPlacement(placementRaw)) {
        throw new Error('Selected placement is not allowed. Ads are strictly prohibited in Hero and Booking sections.');
      }

      const sponsorName = String(payload.sponsorName || '').trim();
      if (sponsorName.length < 2 || sponsorName.length > 100) {
        throw new Error('Sponsor or advertiser name must be between 2 and 100 characters.');
      }

      const title = String(payload.title || '').trim();
      if (title.length < 3 || title.length > 120) {
        throw new Error('Campaign headline must be between 3 and 120 characters.');
      }

      const description = String(payload.description || '').trim();
      if (description.length < 8 || description.length > 360) {
        throw new Error('Campaign description must be between 8 and 360 characters.');
      }

      const startDate = String(payload.startDate || '').trim();
      const endDate = String(payload.endDate || '').trim();
      if (!this.isValidIsoDate(startDate) || !this.isValidIsoDate(endDate)) {
        throw new Error('Valid startDate and endDate (YYYY-MM-DD) are required.');
      }
      if (endDate < startDate) {
        throw new Error('Campaign end date must be on or after the start date.');
      }

      const validTiers: SponsorTier[] = ['title', 'featured', 'community'];
      const tier: SponsorTier = validTiers.includes(payload.tier as SponsorTier) ? (payload.tier as SponsorTier) : 'featured';

      const validBilling: Array<'pending' | 'invoiced' | 'paid'> = ['pending', 'invoiced', 'paid'];
      const billingStatus = validBilling.includes(payload.billingStatus as any)
        ? (payload.billingStatus as 'pending' | 'invoiced' | 'paid')
        : 'pending';

      const revenueAmount = Number(payload.revenueAmount ?? 0);
      if (Number.isNaN(revenueAmount) || revenueAmount < 0 || revenueAmount > 100000000) {
        throw new Error('Revenue amount must be a valid non-negative number.');
      }

      const priority = Math.max(0, Math.min(100, Math.round(Number(payload.priority ?? 10))));
      const isActive = Boolean(payload.isActive);

      let destinationUrl = 'https://thenitrostation.com';
      let adSlotId: string | undefined;

      if (channel === 'direct_sponsor') {
        destinationUrl = this.validateSafeExternalUrl(String(payload.destinationUrl || ''));
      } else {
        if (isActive && (!config.adsenseEnabled || config.adsenseApprovalStatus !== 'approved' || !this.isValidPublisherId(config.publisherId))) {
          throw new Error('Cannot activate a Google AdSense campaign until AdSense is approved and enabled in AdSense settings.');
        }
        const rawSlot = String(payload.adSlotId || config.placements[placementRaw]?.adSlotId || '').trim();
        if (rawSlot && !this.isValidAdSlotId(rawSlot)) {
          throw new Error('AdSense Slot ID must be 6–20 digits.');
        }
        adSlotId = rawSlot || undefined;
        if (payload.destinationUrl && String(payload.destinationUrl).trim()) {
          destinationUrl = this.validateSafeExternalUrl(String(payload.destinationUrl));
        }
      }

      const logoUrl = this.validateAdCreativeUrl(payload.logoUrl);
      const bannerUrl = this.validateAdCreativeUrl(payload.bannerUrl);
      const ctaLabel = String(payload.ctaLabel || 'Visit Partner').trim().slice(0, 40) || 'Visit Partner';
      const tagline = payload.tagline ? String(payload.tagline).trim().slice(0, 90) : undefined;
      const contractNotes = payload.contractNotes ? String(payload.contractNotes).trim().slice(0, 500) : undefined;
      const adFormat: AdFormatType | undefined = payload.adFormat && ['responsive', 'horizontal', 'in_feed', 'card'].includes(payload.adFormat)
        ? payload.adFormat
        : undefined;

      const now = new Date().toISOString();
      const existingIndex = payload.id ? this.data.adCampaigns!.findIndex((c) => c.id === payload.id) : -1;

      let saved: AdCampaign;
      if (existingIndex >= 0) {
        const prev = this.data.adCampaigns![existingIndex];
        saved = {
          ...prev,
          channel,
          placement: placementRaw,
          sponsorName,
          title,
          tagline,
          description,
          ctaLabel,
          destinationUrl,
          logoUrl,
          bannerUrl,
          tier,
          adSlotId,
          adFormat,
          startDate,
          endDate,
          isActive,
          priority,
          revenueAmount,
          revenueCurrency: 'INR',
          billingStatus,
          contractNotes,
          updatedAt: now
        };
        this.data.adCampaigns![existingIndex] = saved;
      } else {
        saved = {
          id: `ad_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          channel,
          placement: placementRaw,
          sponsorName,
          title,
          tagline,
          description,
          ctaLabel,
          destinationUrl,
          logoUrl,
          bannerUrl,
          tier,
          adSlotId,
          adFormat,
          startDate,
          endDate,
          isActive,
          priority,
          impressions: 0,
          clicks: 0,
          revenueAmount,
          revenueCurrency: 'INR',
          billingStatus,
          contractNotes,
          createdBy: staffUser.name,
          createdAt: now,
          updatedAt: now
        };
        this.data.adCampaigns!.push(saved);
      }

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: existingIndex >= 0 ? 'UPDATE_AD_CAMPAIGN' : 'CREATE_AD_CAMPAIGN',
        recordType: 'settings',
        recordId: saved.id,
        newValue: {
          sponsorName: saved.sponsorName,
          placement: saved.placement,
          channel: saved.channel,
          isActive: saved.isActive,
          startDate: saved.startDate,
          endDate: saved.endDate,
          revenueAmount: saved.revenueAmount
        }
      });

      realtimeHub.broadcast({
        type: 'ADS_UPDATED',
        timestamp: now,
        meta: { scope: 'campaign', id: saved.id }
      });

      return saved;
    });
  }

  public async adminToggleAdCampaign(id: string, isActive: boolean, staffUser: User): Promise<AdCampaign> {
    return await this.mutex.run(async () => {
      this.ensureAdCollections();
      const target = this.data.adCampaigns!.find((c) => c.id === id);
      if (!target) {
        throw new Error('Advertisement campaign not found.');
      }

      if (isActive && target.channel === 'google_adsense') {
        const cfg = this.data.adMonetizationConfig!;
        if (!cfg.adsenseEnabled || cfg.adsenseApprovalStatus !== 'approved' || !this.isValidPublisherId(cfg.publisherId)) {
          throw new Error('Cannot activate a Google AdSense campaign until AdSense is approved and enabled.');
        }
      }

      const now = new Date().toISOString();
      target.isActive = Boolean(isActive);
      target.updatedAt = now;

      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: target.isActive ? 'ACTIVATE_AD_CAMPAIGN' : 'DEACTIVATE_AD_CAMPAIGN',
        recordType: 'settings',
        recordId: target.id,
        newValue: { isActive: target.isActive }
      });

      realtimeHub.broadcast({
        type: 'ADS_UPDATED',
        timestamp: now,
        meta: { scope: 'campaign_toggle', id: target.id, isActive: target.isActive }
      });

      return target;
    });
  }

  public async adminDeleteAdCampaign(id: string, staffUser: User): Promise<boolean> {
    return await this.mutex.run(async () => {
      this.ensureAdCollections();
      const idx = this.data.adCampaigns!.findIndex((c) => c.id === id);
      if (idx === -1) {
        throw new Error('Advertisement campaign not found.');
      }

      const [removed] = this.data.adCampaigns!.splice(idx, 1);
      const now = new Date().toISOString();
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'DELETE_AD_CAMPAIGN',
        recordType: 'settings',
        recordId: id,
        oldValue: { sponsorName: removed.sponsorName, title: removed.title }
      });

      realtimeHub.broadcast({
        type: 'ADS_UPDATED',
        timestamp: now,
        meta: { scope: 'campaign_delete', id }
      });

      return true;
    });
  }

  public async adminRecordAdRevenue(
    payload: {
      campaignId?: string;
      sponsorName: string;
      amount: number;
      paymentMethod: AdRevenueRecord['paymentMethod'];
      invoiceRef?: string;
      receivedDate: string;
      status: AdRevenueRecord['status'];
      notes?: string;
    },
    staffUser: User
  ): Promise<AdRevenueRecord> {
    return await this.mutex.run(async () => {
      this.ensureAdCollections();

      const sponsorName = String(payload.sponsorName || '').trim();
      if (sponsorName.length < 2 || sponsorName.length > 100) {
        throw new Error('Sponsor name is required (2–100 characters).');
      }

      const amount = Number(payload.amount);
      if (Number.isNaN(amount) || amount <= 0 || amount > 100000000) {
        throw new Error('Sponsorship revenue amount must be greater than zero.');
      }

      const receivedDate = String(payload.receivedDate || '').trim();
      if (!this.isValidIsoDate(receivedDate)) {
        throw new Error('Valid received date (YYYY-MM-DD) is required.');
      }

      const validMethods: AdRevenueRecord['paymentMethod'][] = ['UPI', 'Bank Transfer', 'Cash', 'Cheque', 'Other'];
      const paymentMethod = validMethods.includes(payload.paymentMethod) ? payload.paymentMethod : 'UPI';

      const validStatuses: AdRevenueRecord['status'][] = ['paid', 'pending', 'invoiced'];
      const status = validStatuses.includes(payload.status) ? payload.status : 'paid';

      let linkedCampaignId: string | undefined;
      if (payload.campaignId) {
        const campaign = this.data.adCampaigns!.find((c) => c.id === payload.campaignId);
        if (!campaign) {
          throw new Error('Linked campaign was not found.');
        }
        linkedCampaignId = campaign.id;
        if (status === 'paid') {
          campaign.billingStatus = 'paid';
          campaign.updatedAt = new Date().toISOString();
        }
      }

      const now = new Date().toISOString();
      const record: AdRevenueRecord = {
        id: `adrev_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        campaignId: linkedCampaignId,
        sponsorName,
        amount,
        currency: 'INR',
        paymentMethod,
        invoiceRef: payload.invoiceRef ? String(payload.invoiceRef).trim().slice(0, 80) : undefined,
        receivedDate,
        status,
        notes: payload.notes ? String(payload.notes).trim().slice(0, 300) : undefined,
        recordedBy: staffUser.name,
        createdAt: now
      };

      this.data.adRevenueRecords!.push(record);
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'RECORD_AD_REVENUE',
        recordType: 'payment',
        recordId: record.id,
        newValue: {
          sponsorName: record.sponsorName,
          amount: record.amount,
          status: record.status,
          paymentMethod: record.paymentMethod
        }
      });

      realtimeHub.broadcast({
        type: 'ADS_UPDATED',
        timestamp: now,
        meta: { scope: 'revenue', id: record.id }
      });

      return record;
    });
  }

  public async adminDeleteAdRevenue(id: string, staffUser: User): Promise<boolean> {
    return await this.mutex.run(async () => {
      this.ensureAdCollections();
      const idx = this.data.adRevenueRecords!.findIndex((r) => r.id === id);
      if (idx === -1) {
        throw new Error('Revenue record not found.');
      }

      const [removed] = this.data.adRevenueRecords!.splice(idx, 1);
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'DELETE_AD_REVENUE',
        recordType: 'payment',
        recordId: id,
        oldValue: { sponsorName: removed.sponsorName, amount: removed.amount }
      });

      realtimeHub.broadcast({
        type: 'ADS_UPDATED',
        timestamp: new Date().toISOString(),
        meta: { scope: 'revenue_delete', id }
      });

      return true;
    });
  }

  public async trackPublicAdEvent(params: {
    adId: string;
    eventType: 'impression' | 'click';
    placement?: string;
    visitorKey?: string;
  }): Promise<{ recorded: boolean }> {
    const adId = String(params.adId || '').trim();
    const eventType = params.eventType;
    if (!adId || (eventType !== 'impression' && eventType !== 'click')) {
      return { recorded: false };
    }

    const nowMs = Date.now();
    // Prune stale cache entries periodically
    if (this.adTrackingCache.size > 5000) {
      for (const [k, expiry] of this.adTrackingCache.entries()) {
        if (expiry <= nowMs) this.adTrackingCache.delete(k);
      }
    }

    const visitor = String(params.visitorKey || 'anon').slice(0, 64);
    const dedupeKey = `${eventType}:${adId}:${visitor}`;
    const existingExpiry = this.adTrackingCache.get(dedupeKey);
    if (existingExpiry && existingExpiry > nowMs) {
      return { recorded: false };
    }

    const ttlMs = eventType === 'impression' ? 60_000 : 10_000;
    this.adTrackingCache.set(dedupeKey, nowMs + ttlMs);

    return await this.mutex.run(async () => {
      this.ensureAdCollections();
      const todayIst = this.getIndiaTime().todayDate;
      const campaign = this.data.adCampaigns!.find((c) => c.id === adId);
      if (!campaign || !this.isCampaignLiveToday(campaign, todayIst)) {
        return { recorded: false };
      }

      if (eventType === 'impression') {
        campaign.impressions = Number(campaign.impressions || 0) + 1;
      } else {
        campaign.clicks = Number(campaign.clicks || 0) + 1;
      }

      let daily = this.data.adDailyStats!.find((d) => d.date === todayIst);
      if (!daily) {
        daily = { date: todayIst, impressions: 0, clicks: 0 };
        this.data.adDailyStats!.push(daily);
      }
      if (eventType === 'impression') {
        daily.impressions += 1;
      } else {
        daily.clicks += 1;
      }

      // Keep rolling 90 days of daily ad stats
      if (this.data.adDailyStats!.length > 90) {
        this.data.adDailyStats!.sort((a, b) => a.date.localeCompare(b.date));
        this.data.adDailyStats = this.data.adDailyStats!.slice(-90);
      }

      await this.persist();
      return { recorded: true };
    });
  }

  // =========================================================================
  // ENTERPRISE ERP UPGRADE: CANCELLATION REQUESTS, ADMIN BOOKING EDIT,
  // WAITLIST CONVERSION, OTHER INCOME, CA P&L STATEMENT, OFFERS & DISCOUNTS
  // =========================================================================

  public async requestBookingCancellation(
    bookingId: string,
    reason: string,
    requestedBy: 'customer' | 'admin' = 'customer'
  ): Promise<Booking> {
    return await this.mutex.run(async () => {
      const booking = this.data.bookings.find((b) => b.id === bookingId || b.bookingCode === bookingId);
      if (!booking) throw new Error('Booking not found');

      // Block cancellation strictly after check-in or session start
      const postCheckInStatuses = ['Customer Arrived', 'Playing', 'Completed'];
      if (postCheckInStatuses.includes(booking.status) || (requestedBy === 'customer' && booking.checkInTime)) {
        await this.createNotification({
          type: 'security_alert',
          title: `Blocked Cancellation After Check-In: ${booking.bookingCode}`,
          message: `${booking.customerName} (+91 ${booking.customerPhone}) attempted to cancel ${booking.bookingCode} while status is "${booking.status}". Cancellation was blocked server-side.`,
          priority: 'important',
          channel: 'in_app',
          relatedRecordId: booking.id,
          relatedRecordType: 'booking'
        });
        throw new Error('Cancellation is not allowed after check-in or once your session has started. Please speak with desk staff.');
      }

      if (['Cancelled', 'Rejected', 'Expired', 'No-show'].includes(booking.status)) {
        throw new Error(`Cannot cancel a booking with status "${booking.status}".`);
      }

      const cleanReason = (reason || 'Customer requested cancellation').trim();
      const now = new Date().toISOString();
      const previousStatus = booking.status;

      // Auto-cancel eligible pre-check-in bookings immediately (refunds stay separate for manual review)
      if (requestedBy === 'customer' && ['Pending', 'Confirmed', 'Alternative Suggested', 'Cancellation Requested'].includes(booking.status)) {
        const paid = Number(booking.amountPaid || 0);
        const needsRefundReview = paid > 0;

        // Restore snack stock if previously deducted before session start
        if (booking.snacksStockDeducted && booking.snacks && booking.snacks.length > 0) {
          this.data.stockMovements = this.data.stockMovements || [];
          for (const item of booking.snacks) {
            const dbSnack = this.data.snacksAndBeverages.find((s) => s.id === item.id);
            if (dbSnack && dbSnack.currentStock !== undefined) {
              const prevStock = dbSnack.currentStock;
              dbSnack.currentStock = prevStock + item.quantity;
              dbSnack.updatedAt = now;
              this.data.stockMovements.push({
                id: `move_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                productId: dbSnack.id,
                productName: dbSnack.name,
                movementType: 'Correction',
                quantity: item.quantity,
                previousStock: prevStock,
                newStock: dbSnack.currentStock,
                reason: `Restocked from auto-cancelled booking ${booking.bookingCode}`,
                recordedBy: 'System (Customer Auto-Cancel)',
                bookingId: booking.id,
                bookingCode: booking.bookingCode,
                timestamp: now
              });
            }
          }
          booking.snacksStockDeducted = false;
        }

        booking.status = 'Cancelled';
        booking.cancellationReason = cleanReason;
        booking.cancellationRequest = {
          requestedAt: now,
          requestedBy: 'customer',
          reason: cleanReason,
          previousStatus,
          status: 'approved',
          reviewedAt: now,
          reviewedBy: 'System (Auto-Cancel Policy)',
          reviewNotes: needsRefundReview
            ? 'Booking cancelled automatically before check-in. Payment refund requires manual desk review.'
            : 'Booking cancelled automatically before check-in and slot released.',
          refundStatus: needsRefundReview ? 'pending_review' : 'not_applicable',
          cancellationSource: 'customer_auto',
          autoCancelled: true
        };
        booking.updatedAt = now;

        await this.persist();

        await this.recordAudit({
          userId: booking.customerId || 'customer',
          userName: booking.customerName,
          action: 'CUSTOMER_AUTO_CANCEL_BOOKING',
          recordType: 'booking',
          recordId: booking.id,
          oldValue: { status: previousStatus },
          newValue: {
            status: 'Cancelled',
            bookingCode: booking.bookingCode,
            reason: cleanReason,
            source: 'customer_auto',
            refundStatus: booking.cancellationRequest.refundStatus
          }
        });

        await this.createNotification({
          type: 'booking_cancelled',
          title: `Booking Cancelled by Customer: ${booking.bookingCode}`,
          message: `${booking.customerName} (+91 ${booking.customerPhone}) auto-cancelled ${booking.experienceName} on ${this.formatIndiaDateDisplay(booking.date)} (${booking.displayTimeRange}). Slot released immediately.\nReason: ${cleanReason}${needsRefundReview ? `\nAction needed: Refund review pending (₹${paid} paid).` : ''}`,
          priority: needsRefundReview ? 'critical' : 'important',
          channel: 'in_app',
          relatedRecordId: booking.id,
          relatedRecordType: 'booking'
        });

        await this.createNotification({
          type: 'booking_cancelled',
          title: `Booking Cancelled: ${booking.bookingCode}`,
          message: `Your booking for ${booking.experienceName} on ${this.formatIndiaDateDisplay(booking.date)} (${booking.displayTimeRange}) has been cancelled.${needsRefundReview ? ` Any eligible refund for ₹${paid} paid will be reviewed by our desk team.` : ''}`,
          priority: 'important',
          channel: 'all',
          relatedRecordId: booking.id,
          relatedRecordType: 'booking',
          recipientPhone: booking.customerPhone
        });

        realtimeHub.broadcast({
          type: 'BOOKING_CANCELLED',
          experienceId: booking.experienceId,
          stationId: booking.stationId,
          date: booking.date,
          startTime: booking.startTime,
          endTime: booking.endTime,
          bookingCode: booking.bookingCode,
          timestamp: now
        });
        realtimeHub.broadcast({
          type: 'SLOT_AVAILABLE',
          experienceId: booking.experienceId,
          stationId: booking.stationId,
          date: booking.date,
          startTime: booking.startTime,
          timestamp: now
        });
        realtimeHub.broadcast({
          type: 'CANCELLATION_UPDATED',
          bookingCode: booking.bookingCode,
          experienceId: booking.experienceId,
          date: booking.date,
          timestamp: now,
          meta: { status: 'Cancelled', autoCancelled: true, bookingId: booking.id }
        });
        realtimeHub.broadcast({
          type: 'BOOKING_STATUS_CHANGED',
          bookingCode: booking.bookingCode,
          experienceId: booking.experienceId,
          date: booking.date,
          timestamp: now,
          meta: { status: 'Cancelled' }
        });

        return booking;
      }

      if (booking.status === 'Cancellation Requested') {
        throw new Error('A cancellation request is already pending staff approval.');
      }

      booking.status = 'Cancellation Requested';
      booking.cancellationReason = cleanReason;
      booking.cancellationRequest = {
        requestedAt: now,
        requestedBy,
        reason: cleanReason,
        previousStatus,
        status: 'pending',
        refundStatus: (booking.amountPaid || 0) > 0 ? 'pending_review' : 'not_applicable',
        cancellationSource: requestedBy === 'admin' ? 'admin' : 'customer_auto',
        autoCancelled: false
      };
      booking.updatedAt = now;

      await this.persist();

      await this.createNotification({
        type: 'booking_cancelled',
        title: `Cancellation Requested: ${booking.bookingCode}`,
        message: `${booking.customerName} (+91 ${booking.customerPhone}) requested cancellation for ${booking.experienceName} on ${this.formatIndiaDateDisplay(booking.date)} (${booking.displayTimeRange}).\nReason: ${cleanReason}`,
        priority: 'important',
        channel: 'in_app',
        relatedRecordId: booking.id,
        relatedRecordType: 'booking'
      });

      realtimeHub.broadcast({
        type: 'CANCELLATION_UPDATED',
        bookingCode: booking.bookingCode,
        experienceId: booking.experienceId,
        date: booking.date,
        timestamp: now,
        meta: { status: booking.status, bookingId: booking.id }
      });

      realtimeHub.broadcast({
        type: 'BOOKING_STATUS_CHANGED',
        bookingCode: booking.bookingCode,
        experienceId: booking.experienceId,
        date: booking.date,
        timestamp: now,
        meta: { status: booking.status }
      });

      return booking;
    });
  }

  public adminGetCancellationRequests(): Booking[] {
    return this.data.bookings
      .filter((b) => b.status === 'Cancellation Requested' || Boolean(b.cancellationRequest) || b.status === 'Cancelled')
      .sort((a, b) => {
        const aPending = a.status === 'Cancellation Requested' || a.cancellationRequest?.refundStatus === 'pending_review' ? 0 : 1;
        const bPending = b.status === 'Cancellation Requested' || b.cancellationRequest?.refundStatus === 'pending_review' ? 0 : 1;
        if (aPending !== bPending) return aPending - bPending;
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }

  public async adminReviewCancellationRequest(
    bookingId: string,
    decision: 'approve' | 'reject',
    options: {
      reviewNotes?: string;
      refundAmount?: number;
      refundMethod?: 'cash' | 'upi' | 'bank';
      refundReference?: string;
    },
    staffUser: User
  ): Promise<Booking> {
    return await this.mutex.run(async () => {
      const booking = this.data.bookings.find((b) => b.id === bookingId || b.bookingCode === bookingId);
      if (!booking) throw new Error('Booking not found');

      const isPendingRefundForAutoCancel =
        booking.status === 'Cancelled' && booking.cancellationRequest?.refundStatus === 'pending_review';
      if (booking.status !== 'Cancellation Requested' && !(decision === 'approve' && isPendingRefundForAutoCancel)) {
        throw new Error('This booking does not have a pending cancellation or refund review.');
      }

      const now = new Date().toISOString();
      const reqMeta = booking.cancellationRequest || {
        requestedAt: booking.updatedAt,
        requestedBy: 'customer' as const,
        reason: booking.cancellationReason || 'Requested cancellation',
        previousStatus: 'Confirmed' as const,
        status: 'pending' as const
      };

      if (decision === 'approve') {
        const refundAmt = Number(options.refundAmount || 0);
        const paid = booking.amountPaid || 0;
        if (refundAmt < 0) throw new Error('Refund amount cannot be negative.');
        if (refundAmt > paid) {
          throw new Error(`Refund amount (₹${refundAmt}) exceeds amount paid (₹${paid}).`);
        }

        if (refundAmt > 0) {
          const method = options.refundMethod || booking.paymentMethod || 'upi';
          const cleanRef = options.refundReference?.trim();
          this.data.paymentRecords = this.data.paymentRecords || [];
          if (cleanRef) {
            const dup = this.data.paymentRecords.find(
              (p) => p.referenceNumber && p.referenceNumber.toLowerCase() === cleanRef.toLowerCase()
            );
            if (dup) throw new Error(`Duplicate refund reference "${cleanRef}" already exists.`);
          }

          const refundRecord: PaymentRecord = {
            id: `ref_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            bookingId: booking.id,
            bookingCode: booking.bookingCode,
            entryType: 'refund',
            category: 'Cancellation Refund',
            customerName: booking.customerName,
            customerPhone: booking.customerPhone,
            amount: refundAmt,
            paymentMethod: method,
            paymentStatus: 'refunded',
            referenceNumber: cleanRef,
            recordedBy: staffUser.name,
            recordedAt: now,
            notes: `Cancellation Approved Refund: ${options.reviewNotes?.trim() || reqMeta.reason}`
          };
          this.data.paymentRecords.push(refundRecord);
          booking.amountPaid = Math.max(0, paid - refundAmt);
          booking.paymentStatus = booking.amountPaid === 0 ? 'refunded' : 'partially_paid';
        }

        // Restore snack stock if deducted and session not yet started
        if (booking.snacksStockDeducted && booking.snacks && booking.snacks.length > 0) {
          this.data.stockMovements = this.data.stockMovements || [];
          for (const item of booking.snacks) {
            const dbSnack = this.data.snacksAndBeverages.find((s) => s.id === item.id);
            if (dbSnack && dbSnack.currentStock !== undefined) {
              const prevStock = dbSnack.currentStock;
              dbSnack.currentStock = prevStock + item.quantity;
              dbSnack.updatedAt = now;
              this.data.stockMovements.push({
                id: `move_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                productId: dbSnack.id,
                productName: dbSnack.name,
                movementType: 'Correction',
                quantity: item.quantity,
                previousStock: prevStock,
                newStock: dbSnack.currentStock,
                reason: `Restocked from cancelled booking ${booking.bookingCode}`,
                recordedBy: staffUser.name,
                bookingId: booking.id,
                bookingCode: booking.bookingCode,
                timestamp: now
              });
            }
          }
          booking.snacksStockDeducted = false;
        }

        booking.status = 'Cancelled';
        booking.cancellationRequest = {
          ...reqMeta,
          status: 'approved',
          reviewedAt: now,
          reviewedBy: staffUser.name,
          reviewNotes: options.reviewNotes?.trim() || reqMeta.reviewNotes,
          refundAmount: refundAmt > 0 ? refundAmt : reqMeta.refundAmount,
          refundMethod: refundAmt > 0 ? (options.refundMethod || booking.paymentMethod || 'upi') : reqMeta.refundMethod,
          refundReference: options.refundReference?.trim() || reqMeta.refundReference,
          refundStatus: refundAmt > 0 ? 'refunded' : (paid > 0 ? 'pending_review' : 'not_applicable')
        };
        booking.updatedAt = now;

        await this.persist();

        await this.recordAudit({
          userId: staffUser.id,
          userName: staffUser.name,
          action: 'APPROVE_CANCELLATION',
          recordType: 'booking',
          recordId: booking.id,
          newValue: {
            bookingCode: booking.bookingCode,
            refundAmount: refundAmt,
            reviewNotes: options.reviewNotes
          }
        });

        await this.createNotification({
          type: 'booking_cancelled',
          title: `Cancellation Approved: ${booking.bookingCode}`,
          message:
            refundAmt > 0
              ? `Your cancellation for ${booking.experienceName} (${this.formatIndiaDateDisplay(booking.date)}) was approved and a refund of ₹${refundAmt} has been recorded.`
              : `Your cancellation for ${booking.experienceName} (${this.formatIndiaDateDisplay(booking.date)}) has been approved and the slot has been released.`,
          priority: 'important',
          channel: 'all',
          relatedRecordId: booking.id,
          relatedRecordType: 'booking',
          recipientPhone: booking.customerPhone
        });

        realtimeHub.broadcast({
          type: 'BOOKING_CANCELLED',
          experienceId: booking.experienceId,
          stationId: booking.stationId,
          date: booking.date,
          startTime: booking.startTime,
          endTime: booking.endTime,
          bookingCode: booking.bookingCode,
          timestamp: now
        });
        realtimeHub.broadcast({
          type: 'SLOT_AVAILABLE',
          experienceId: booking.experienceId,
          stationId: booking.stationId,
          date: booking.date,
          startTime: booking.startTime,
          timestamp: now
        });
        realtimeHub.broadcast({
          type: 'CANCELLATION_UPDATED',
          bookingCode: booking.bookingCode,
          timestamp: now,
          meta: { decision: 'approved' }
        });
        if (refundAmt > 0) {
          realtimeHub.broadcast({
            type: 'PAYMENT_UPDATED',
            bookingCode: booking.bookingCode,
            timestamp: now,
            meta: { refundAmount: refundAmt }
          });
        }
      } else {
        const restoredStatus =
          reqMeta.previousStatus && reqMeta.previousStatus !== 'Cancellation Requested'
            ? reqMeta.previousStatus
            : 'Confirmed';

        booking.status = restoredStatus;
        booking.cancellationRequest = {
          ...reqMeta,
          status: 'rejected',
          reviewedAt: now,
          reviewedBy: staffUser.name,
          reviewNotes: options.reviewNotes?.trim() || 'Cancellation request declined by counter staff.'
        };
        booking.updatedAt = now;

        await this.persist();

        await this.recordAudit({
          userId: staffUser.id,
          userName: staffUser.name,
          action: 'REJECT_CANCELLATION',
          recordType: 'booking',
          recordId: booking.id,
          newValue: {
            bookingCode: booking.bookingCode,
            restoredStatus,
            reviewNotes: options.reviewNotes
          }
        });

        await this.createNotification({
          type: 'booking_confirmed',
          title: `Cancellation Request Declined: ${booking.bookingCode}`,
          message: `Your cancellation request for ${booking.experienceName} (${this.formatIndiaDateDisplay(booking.date)} · ${booking.displayTimeRange}) was declined. Booking remains ${restoredStatus}.${options.reviewNotes ? `\nNote: ${options.reviewNotes.trim()}` : ''}`,
          priority: 'important',
          channel: 'all',
          relatedRecordId: booking.id,
          relatedRecordType: 'booking',
          recipientPhone: booking.customerPhone
        });

        realtimeHub.broadcast({
          type: 'CANCELLATION_UPDATED',
          bookingCode: booking.bookingCode,
          timestamp: now,
          meta: { decision: 'rejected', status: restoredStatus }
        });
        realtimeHub.broadcast({
          type: 'BOOKING_STATUS_CHANGED',
          bookingCode: booking.bookingCode,
          timestamp: now,
          meta: { status: restoredStatus }
        });
      }

      return booking;
    });
  }

  public async adminUpdateBooking(
    bookingId: string,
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
    },
    staffUser: User
  ): Promise<Booking> {
    return await this.mutex.run(async () => {
      const booking = this.data.bookings.find((b) => b.id === bookingId || b.bookingCode === bookingId);
      if (!booking) throw new Error('Booking not found');

      const oldSnapshot = {
        customerName: booking.customerName,
        date: booking.date,
        startTime: booking.startTime,
        endTime: booking.endTime,
        durationMinutes: booking.durationMinutes,
        playersCount: booking.playersCount,
        stationId: booking.stationId,
        grandTotal: booking.pricing.grandTotal
      };

      const nextDate = updates.date || booking.date;
      const nextStartTime = updates.startTime || booking.startTime;
      const nextDuration = updates.durationMinutes ? Number(updates.durationMinutes) : booking.durationMinutes;
      const nextPlayers = updates.playersCount ? Math.max(1, Number(updates.playersCount)) : booking.playersCount;
      const nextStationId = updates.stationId || booking.stationId;

      const scheduleChanged =
        nextDate !== booking.date ||
        nextStartTime !== booking.startTime ||
        nextDuration !== booking.durationMinutes ||
        nextStationId !== booking.stationId;

      if (scheduleChanged) {
        const startMin = this.timeToMinutes(nextStartTime);
        const endMin = startMin + nextDuration;
        if (startMin < 11 * 60 || endMin > 23 * 60) {
          throw new Error('Updated slot falls outside operating hours (11:00 AM – 11:00 PM).');
        }

        const station = this.data.equipmentStations.find((s) => s.id === nextStationId);
        if (!station) throw new Error('Selected station not found.');
        if (station.status === 'maintenance' || station.status === 'offline' || !station.isActive) {
          throw new Error(`Station ${station.name} is currently offline or under maintenance.`);
        }

        const conflict = this.data.bookings.find((b) => {
          if (b.id === booking.id) return false;
          if (b.stationId !== nextStationId || b.date !== nextDate) return false;
          if (['Cancelled', 'Rejected', 'Expired', 'No-show'].includes(b.status)) return false;
          const bStart = this.timeToMinutes(b.startTime);
          const bEnd = this.timeToMinutes(b.endTime);
          return Math.max(startMin, bStart) < Math.min(endMin, bEnd);
        });

        if (conflict) {
          throw new Error(`Station ${station.name} is already booked (${conflict.bookingCode}) during ${nextStartTime} – ${this.minutesToTime(endMin)}.`);
        }

        booking.date = nextDate;
        booking.startTime = nextStartTime;
        booking.endTime = this.minutesToTime(endMin);
        booking.displayTimeRange = `${this.formatMinutesDisplay(startMin)} – ${this.formatMinutesDisplay(endMin)}`;
        booking.durationMinutes = nextDuration;
        booking.durationLabel =
          nextDuration >= 60 ? `${nextDuration / 60} Hour${nextDuration / 60 > 1 ? 's' : ''}` : `${nextDuration} Mins`;
        booking.stationId = station.id;
        booking.stationName = station.name;
        this.issueOpaqueBookingQrPass(booking);
      }

      if (updates.customerName !== undefined && updates.customerName.trim()) {
        booking.customerName = updates.customerName.trim();
      }
      if (updates.customerPhone !== undefined && updates.customerPhone.trim()) {
        booking.customerPhone = updates.customerPhone.replace(/\D/g, '').slice(-10) || booking.customerPhone;
      }
      if (updates.customerEmail !== undefined) {
        booking.customerEmail = updates.customerEmail.trim() || undefined;
      }
      if (updates.customerNotes !== undefined) {
        booking.customerNotes = updates.customerNotes.trim() || undefined;
      }
      if (updates.staffNotes !== undefined) {
        booking.staffNotes = updates.staffNotes.trim() || undefined;
      }

      // Recalculate pricing authoritatively if duration or players changed
      if (nextPlayers !== booking.playersCount || nextDuration !== oldSnapshot.durationMinutes) {
        booking.playersCount = nextPlayers;
        const exp = this.data.gamingExperiences.find((e) => e.id === booking.experienceId);
        const pricingTier = this.data.pricingTiers.find((p) => p.experienceId === booking.experienceId);
        const ratePerUnit = pricingTier?.ratePerUnit || booking.pricing.ratePerUnit;
        const unitDuration = pricingTier?.durationMinutes || (exp?.slug?.includes('vr') ? 30 : 60);
        const unitsBilled = booking.durationMinutes / unitDuration;
        const basePrice = Math.round(ratePerUnit * unitsBilled);
        const gamingTotal = Math.round(ratePerUnit * unitsBilled * booking.playersCount);
        const additionalPlayerCharges = Math.max(0, gamingTotal - basePrice);
        const discountAmt = booking.pricing.discountAmount || 0;
        const snacksTotal = booking.pricing.snacksTotal || 0;
        booking.pricing = {
          ...booking.pricing,
          ratePerUnit,
          unitsBilled,
          basePrice,
          additionalPlayerCharges,
          gamingTotal,
          grandTotal: Math.max(0, gamingTotal + snacksTotal - discountAmt)
        };
      }

      booking.updatedAt = new Date().toISOString();
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'EDIT_BOOKING',
        recordType: 'booking',
        recordId: booking.id,
        oldValue: oldSnapshot,
        newValue: {
          customerName: booking.customerName,
          date: booking.date,
          startTime: booking.startTime,
          endTime: booking.endTime,
          durationMinutes: booking.durationMinutes,
          playersCount: booking.playersCount,
          stationId: booking.stationId,
          grandTotal: booking.pricing.grandTotal
        }
      });

      realtimeHub.broadcast({
        type: 'BOOKING_STATUS_CHANGED',
        bookingCode: booking.bookingCode,
        experienceId: booking.experienceId,
        date: booking.date,
        timestamp: booking.updatedAt,
        meta: { edited: true }
      });
      if (scheduleChanged) {
        realtimeHub.broadcast({
          type: 'AVAILABILITY_INVALIDATED',
          experienceId: booking.experienceId,
          date: booking.date,
          timestamp: booking.updatedAt
        });
      }

      return booking;
    });
  }

  public async adminConvertWaitlistToBooking(
    waitlistId: string,
    overrides: { date?: string; startTime?: string; stationId?: string } = {},
    staffUser: User
  ): Promise<{ entry: WaitlistEntry; booking: Booking }> {
    const entry = (this.data.waitlistEntries || []).find((w) => w.id === waitlistId);
    if (!entry) throw new Error('Waitlist entry not found');
    if (entry.status === 'BOOKED') throw new Error('This waitlist entry is already converted to a booking.');

    const targetDate = overrides.date || entry.date;
    const targetStartTime = overrides.startTime || entry.preferredTime;

    const booking = await this.adminCreateWalkInBooking(
      {
        customerName: entry.customerName,
        customerPhone: entry.customerPhone,
        experienceId: entry.experienceId,
        gameId: entry.gameId,
        stationId: overrides.stationId,
        date: targetDate,
        startTime: targetStartTime,
        durationMinutes: entry.durationMinutes,
        playersCount: entry.playersCount,
        notes: entry.notes ? `Converted from waitlist: ${entry.notes}` : 'Converted from waitlist'
      },
      staffUser
    );

    return await this.mutex.run(async () => {
      const target = (this.data.waitlistEntries || []).find((w) => w.id === waitlistId);
      if (target) {
        target.status = 'BOOKED';
        target.updatedAt = new Date().toISOString();
        await this.persist();
      }

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'CONVERT_WAITLIST_TO_BOOKING',
        recordType: 'waitlist',
        recordId: waitlistId,
        newValue: { bookingCode: booking.bookingCode, date: targetDate, startTime: targetStartTime }
      });

      return { entry: target || entry, booking };
    });
  }

  public async adminPurgeExpiredWaitlist(staffUser: User): Promise<{ removedCount: number }> {
    return await this.mutex.run(async () => {
      this.data.waitlistEntries = this.data.waitlistEntries || [];
      const { todayDate, currentMinutes } = this.getIndiaTime();
      const before = this.data.waitlistEntries.length;

      this.data.waitlistEntries = this.data.waitlistEntries.filter((w) => {
        if (w.status === 'EXPIRED' || w.status === 'CANCELLED') return false;
        if (w.status === 'BOOKED') return true;
        if (w.date < todayDate) return false;
        if (w.date === todayDate && this.timeToMinutes(w.preferredTime) + w.durationMinutes < currentMinutes) {
          return false;
        }
        return true;
      });

      const removedCount = before - this.data.waitlistEntries.length;
      if (removedCount > 0) {
        await this.persist();
        await this.recordAudit({
          userId: staffUser.id,
          userName: staffUser.name,
          action: 'PURGE_EXPIRED_WAITLIST',
          recordType: 'waitlist',
          recordId: 'batch',
          newValue: { removedCount }
        });
      }
      return { removedCount };
    });
  }

  public async adminRecordOtherIncome(
    payload: {
      date?: string;
      category: string;
      description: string;
      amount: number;
      paymentMethod: 'cash' | 'upi' | 'bank';
      referenceNumber?: string;
      customerName?: string;
    },
    staffUser: User
  ): Promise<PaymentRecord> {
    return await this.mutex.run(async () => {
      if (!Number.isFinite(payload.amount) || payload.amount <= 0) {
        throw new Error('Income amount must be greater than zero.');
      }
      if (!payload.description?.trim()) {
        throw new Error('Income description is required.');
      }

      this.data.paymentRecords = this.data.paymentRecords || [];
      const cleanRef = payload.referenceNumber?.trim();
      if (cleanRef) {
        const dup = this.data.paymentRecords.find(
          (p) => p.referenceNumber && p.referenceNumber.toLowerCase() === cleanRef.toLowerCase()
        );
        if (dup) throw new Error(`Duplicate reference "${cleanRef}" already exists.`);
      }

      const now = new Date().toISOString();
      const targetDate = payload.date || this.getIndiaDateStr();
      const recordedAt = targetDate === this.getIndiaDateStr() ? now : `${targetDate}T12:00:00.000Z`;

      const record: PaymentRecord = {
        id: `inc_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        bookingId: 'other_income',
        bookingCode: `INC-${targetDate.replace(/-/g, '')}-${String(this.data.paymentRecords.length + 1).padStart(3, '0')}`,
        entryType: 'other_income',
        category: payload.category?.trim() || 'Other Income',
        customerName: payload.customerName?.trim() || 'Counter / Misc',
        amount: Math.round(payload.amount * 100) / 100,
        paymentMethod: payload.paymentMethod,
        paymentStatus: 'paid',
        referenceNumber: cleanRef,
        recordedBy: staffUser.name,
        recordedAt,
        notes: payload.description.trim()
      };

      this.data.paymentRecords.push(record);
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'RECORD_OTHER_INCOME',
        recordType: 'payment',
        recordId: record.id,
        newValue: {
          category: record.category,
          amount: record.amount,
          paymentMethod: record.paymentMethod,
          referenceNumber: cleanRef
        }
      });

      realtimeHub.broadcast({
        type: 'PAYMENT_UPDATED',
        date: targetDate,
        timestamp: now,
        meta: { incomeId: record.id, amount: record.amount }
      });

      return record;
    });
  }

  public adminGetProfitLossStatement(
    period: FinanceDatePreset | 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual' | 'custom' = 'this_month',
    customStart?: string,
    customEnd?: string,
    skipGrowth = false
  ): ProfitLossStatement {
    const resolved = this.resolveFinanceDateRange(period, customStart, customEnd);
    const startDate = resolved.startDate;
    const endDate = resolved.endDate;
    const periodLabel = `${resolved.label} (${this.formatIndiaDateDisplay(startDate)} to ${this.formatIndiaDateDisplay(endDate)})`;

    const inRange = (d?: string) => Boolean(d && d >= startDate && d <= endDate);

    // 1. Bookings in period (for counts, discounts, receivables, and experience attribution)
    const rangeBookings = (this.data.bookings || []).filter((b) => inRange(b.date));
    const validBookings = rangeBookings.filter(
      (b) => !['Cancelled', 'Rejected', 'Expired', 'No-show'].includes(b.status)
    );
    const totalBookingsCount = rangeBookings.length;
    const totalCompletedSessions = rangeBookings.filter((b) => b.status === 'Completed').length;

    const snackCategoryMap = new Map(
      (this.data.snacksAndBeverages || []).map((s) => [s.id, (s.category || '').toLowerCase()])
    );

    const allocateBookingBreakdown = (
      bk: Booking | undefined,
      paidAmount: number,
      isWalkIn: boolean,
      bucket: NonNullable<ProfitLossStatement['revenueBreakdown']>
    ) => {
      if (paidAmount <= 0) return;
      if (!bk) {
        if (isWalkIn) bucket.walkInRevenue += paidAmount;
        else bucket.otherGamingBookings += paidAmount;
        return;
      }

      const grand = bk.pricing?.grandTotal || paidAmount;
      const ratio = grand > 0 ? Math.min(1, paidAmount / grand) : 1;
      const snackTotal = (bk.pricing?.snacksTotal || 0) * ratio;
      const gamingPortion = Math.max(0, paidAmount - snackTotal);

      // Split snacks vs beverages proportionally from booked snack items
      if (snackTotal > 0) {
        let bevRaw = 0;
        let snackRaw = 0;
        (bk.snacks || []).forEach((item) => {
          const cat = snackCategoryMap.get(item.id) || '';
          const nm = (item.name || '').toLowerCase();
          const amt = (item.price || 0) * (item.quantity || 1);
          if (
            cat.includes('bev') ||
            cat.includes('drink') ||
            nm.includes('coke') ||
            nm.includes('pepsi') ||
            nm.includes('red bull') ||
            nm.includes('monster') ||
            nm.includes('coffee') ||
            nm.includes('tea') ||
            nm.includes('juice') ||
            nm.includes('water') ||
            nm.includes('shake') ||
            nm.includes('soda')
          ) {
            bevRaw += amt;
          } else {
            snackRaw += amt;
          }
        });
        const rawSum = bevRaw + snackRaw;
        if (rawSum > 0) {
          bucket.beverageRevenue += snackTotal * (bevRaw / rawSum);
          bucket.snacksRevenue += snackTotal * (snackRaw / rawSum);
        } else {
          bucket.snacksRevenue += snackTotal;
        }
      }

      if (gamingPortion > 0) {
        if (isWalkIn) {
          bucket.walkInRevenue += gamingPortion;
        } else {
          const expLabel = `${bk.experienceId || ''} ${bk.experienceName || ''}`.toLowerCase();
          if (expLabel.includes('ps5') || expLabel.includes('playstation')) {
            bucket.ps5Bookings += gamingPortion;
          } else if (expLabel.includes('racing') || expLabel.includes('sim') || expLabel.includes('f1')) {
            bucket.racingSimBookings += gamingPortion;
          } else if (expLabel.includes('vr') || expLabel.includes('virtual')) {
            bucket.vrBookings += gamingPortion;
          } else {
            bucket.otherGamingBookings += gamingPortion;
          }
        }
      }
    };

    // Revenue Recognition: strictly verified paid collections + completed settlements
    let bookingCollections = 0;
    let walkInCollections = 0;
    let otherIncome = 0;
    let refunds = 0;
    let cashCollections = 0;
    let upiCollections = 0;
    let bankCollections = 0;

    const revenueBreakdown: NonNullable<ProfitLossStatement['revenueBreakdown']> = {
      ps5Bookings: 0,
      racingSimBookings: 0,
      vrBookings: 0,
      otherGamingBookings: 0,
      walkInRevenue: 0,
      snacksRevenue: 0,
      beverageRevenue: 0,
      membershipRevenue: 0,
      otherIncome: 0
    };

    const bookingMap = new Map((this.data.bookings || []).map((b) => [b.id, b]));
    const paymentBookedIds = new Set<string>();

    (this.data.paymentRecords || []).forEach((p) => {
      const pDate = this.toIndiaDateStr(p.recordedAt);
      if (!inRange(pDate)) return;

      if (p.paymentStatus === 'refunded' || p.entryType === 'refund') {
        refunds += p.amount || 0;
        return;
      }

      if (p.paymentMethod === 'cash') cashCollections += p.amount || 0;
      else if (p.paymentMethod === 'upi') upiCollections += p.amount || 0;
      else bankCollections += p.amount || 0;

      if (p.entryType === 'other_income') {
        otherIncome += p.amount || 0;
        revenueBreakdown.otherIncome += p.amount || 0;
      } else {
        paymentBookedIds.add(p.bookingId);
        const bk = bookingMap.get(p.bookingId);
        const src = (p.bookingSource || bk?.bookingSource || bk?.bookingMethod || '').toLowerCase();
        const isWalkIn = src === 'walk_in' || src === 'walkin';
        if (isWalkIn) {
          walkInCollections += p.amount || 0;
        } else {
          bookingCollections += p.amount || 0;
        }
        allocateBookingBreakdown(bk, p.amount || 0, isWalkIn, revenueBreakdown);
      }
    });

    // Include legacy/direct completed paid bookings that don't have separate paymentRecords entries
    validBookings.forEach((b) => {
      if (b.paymentStatus === 'paid' && !paymentBookedIds.has(b.id) && (b.amountPaid || b.pricing?.grandTotal || 0) > 0) {
        const paidAmt = b.amountPaid || b.pricing.grandTotal;
        const src = (b.bookingSource || b.bookingMethod || '').toLowerCase();
        const isWalkIn = src === 'walk_in' || src === 'walkin';
        if (isWalkIn) walkInCollections += paidAmt;
        else bookingCollections += paidAmt;
        if (b.paymentMethod === 'cash') cashCollections += paidAmt;
        else upiCollections += paidAmt;
        allocateBookingBreakdown(b, paidAmt, isWalkIn, revenueBreakdown);
      }
    });

    // Include offline daily revenue entries as Walk-In / Counter collections
    (this.data.offlineDailyRevenues || []).forEach((e) => {
      if (!inRange(e.date)) return;
      walkInCollections += e.amount || 0;
      revenueBreakdown.walkInRevenue += e.amount || 0;
      if (e.paymentMethod === 'cash') cashCollections += e.amount || 0;
      else if (e.paymentMethod === 'upi') upiCollections += e.amount || 0;
      else bankCollections += e.amount || 0;
    });

    // Include membership purchases
    let membershipCollections = 0;
    (this.data.membershipTransactions || []).forEach((m) => {
      if (inRange(this.toIndiaDateStr(m.createdAt)) && m.action !== 'Cancellation') {
        membershipCollections += m.amount || 0;
        revenueBreakdown.membershipRevenue += m.amount || 0;
        const pm = (m.paymentMethod || 'upi').toLowerCase();
        if (pm === 'cash') cashCollections += m.amount || 0;
        else if (pm === 'upi') upiCollections += m.amount || 0;
        else bankCollections += m.amount || 0;
      }
    });

    // Round breakdown values cleanly
    (Object.keys(revenueBreakdown) as Array<keyof typeof revenueBreakdown>).forEach((k) => {
      revenueBreakdown[k] = Math.round(revenueBreakdown[k] * 100) / 100;
    });

    // Discounts granted on paid/completed bookings
    const discounts = validBookings
      .filter((b) => b.paymentStatus === 'paid' || b.paymentStatus === 'partially_paid' || b.status === 'Completed')
      .reduce((sum, b) => sum + (b.pricing?.discountAmount || 0), 0);

    const actualCollections = Math.round((cashCollections + upiCollections + bankCollections) * 100) / 100;
    const grossRevenue = Math.round((bookingCollections + walkInCollections + membershipCollections + otherIncome + discounts) * 100) / 100;
    const netRevenue = Math.max(0, Math.round((grossRevenue - discounts - refunds) * 100) / 100);

    // Total Booked Value (distinct from actual collections and recognised revenue)
    const bookingValue = Math.round(
      validBookings.reduce((sum, b) => sum + (b.pricing?.grandTotal || 0), 0) * 100
    ) / 100;

    // Outstanding Receivables (unpaid / partially paid confirmed or completed bookings)
    const outstandingReceivables = validBookings.reduce((sum, b) => {
      const total = b.pricing?.grandTotal || 0;
      const paid = b.amountPaid || 0;
      if (b.paymentStatus === 'paid' || b.paymentStatus === 'refunded') return sum;
      return sum + Math.max(0, total - paid);
    }, 0);

    // Expenses Breakdown (only active, never voided; strictly non-overlapping buckets)
    const activeExpenses = (this.data.expenseRecords || []).filter(
      (e) => e.status === 'active' && inRange(e.date)
    );

    let directOperatingCosts = 0;
    let cashExpenses = 0;
    let upiExpenses = 0;
    let bankExpenses = 0;
    let pendingBillsTotal = 0;

    const operatingExpenses = {
      employeeExpenses: 0,
      rent: 0,
      electricity: 0,
      internet: 0,
      maintenance: 0,
      repairs: 0,
      marketing: 0,
      transportation: 0,
      snacksPurchases: 0,
      beveragePurchases: 0,
      otherExpenses: 0
    };

    activeExpenses.forEach((e) => {
      const ps = this.normalizeExpensePaymentStatus(e);
      if (ps !== 'paid') {
        pendingBillsTotal += e.amount;
      } else {
        if (e.paymentMethod === 'Cash') cashExpenses += e.amount;
        else if (e.paymentMethod === 'UPI') upiExpenses += e.amount;
        else if (e.paymentMethod === 'Bank Transfer') bankExpenses += e.amount;
      }

      const cat = (e.category || '').toLowerCase();
      if (cat.includes('beverage') || cat.includes('drink')) {
        directOperatingCosts += e.amount;
        operatingExpenses.beveragePurchases += e.amount;
      } else if (cat.includes('snack') || cat.includes('food') || cat.includes('inventory') || cat.includes('direct') || cat.includes('cogs')) {
        directOperatingCosts += e.amount;
        operatingExpenses.snacksPurchases += e.amount;
      } else if (cat.includes('salary') || cat.includes('staff') || cat.includes('employee') || cat.includes('payroll')) {
        operatingExpenses.employeeExpenses += e.amount;
      } else if (cat.includes('rent') || cat.includes('lease')) {
        operatingExpenses.rent += e.amount;
      } else if (cat.includes('electric') || cat.includes('power') || cat.includes('utility')) {
        operatingExpenses.electricity += e.amount;
      } else if (cat.includes('internet') || cat.includes('wifi') || cat.includes('broadband')) {
        operatingExpenses.internet += e.amount;
      } else if (cat.includes('repair')) {
        operatingExpenses.repairs += e.amount;
      } else if (cat.includes('maint') || cat.includes('equipment') || cat.includes('controller') || cat.includes('vr') || cat.includes('racing') || cat.includes('clean')) {
        operatingExpenses.maintenance += e.amount;
      } else if (cat.includes('market') || cat.includes('ad') || cat.includes('promo')) {
        operatingExpenses.marketing += e.amount;
      } else if (cat.includes('transport') || cat.includes('fuel') || cat.includes('travel') || cat.includes('delivery')) {
        operatingExpenses.transportation += e.amount;
      } else {
        operatingExpenses.otherExpenses += e.amount;
      }
    });

    const grossProfit = Math.round((netRevenue - directOperatingCosts) * 100) / 100;
    const totalOperatingExpenses = Math.round(
      (operatingExpenses.employeeExpenses +
        operatingExpenses.rent +
        operatingExpenses.electricity +
        operatingExpenses.internet +
        operatingExpenses.maintenance +
        operatingExpenses.repairs +
        operatingExpenses.marketing +
        operatingExpenses.transportation +
        operatingExpenses.otherExpenses) * 100
    ) / 100;
    const totalAllExpenses = Math.round((directOperatingCosts + totalOperatingExpenses) * 100) / 100;

    const operatingProfitLoss = Math.round((grossProfit - totalOperatingExpenses) * 100) / 100;
    const operatingMarginPercent =
      netRevenue > 0 ? Math.round((operatingProfitLoss / netRevenue) * 10000) / 100 : 0;
    const expensePercentage =
      netRevenue > 0 ? Math.round((totalAllExpenses / netRevenue) * 10000) / 100 : null;

    let revenueGrowthPercent: number | null = null;
    let expenseGrowthPercent: number | null = null;
    let profitGrowthPercent: number | null = null;
    if (!skipGrowth) {
      const prevRange = this.getPreviousEquivalentRangeForPreset(resolved.preset, startDate, endDate);
      const prevPnl = this.adminGetProfitLossStatement('custom', prevRange.startDate, prevRange.endDate, true);
      if (prevPnl.netRevenue > 0) {
        revenueGrowthPercent = Math.round(((netRevenue - prevPnl.netRevenue) / prevPnl.netRevenue) * 10000) / 100;
      }
      const prevTotalExp = prevPnl.totalAllExpenses ?? (prevPnl.directOperatingCosts + prevPnl.totalOperatingExpenses);
      if (prevTotalExp > 0) {
        expenseGrowthPercent = Math.round(((totalAllExpenses - prevTotalExp) / prevTotalExp) * 10000) / 100;
      }
      if (prevPnl.operatingProfitLoss > 0 && operatingProfitLoss >= 0) {
        profitGrowthPercent =
          Math.round(((operatingProfitLoss - prevPnl.operatingProfitLoss) / Math.abs(prevPnl.operatingProfitLoss)) * 10000) / 100;
      }
    }

    return {
      period: resolved.preset,
      periodLabel,
      startDate,
      endDate,
      generatedAt: new Date().toISOString(),
      revenueRecognitionBasis: 'Recognized strictly on verified paid collections & completed settlements (Asia/Kolkata)',
      bookingCollections: Math.round(bookingCollections * 100) / 100,
      walkInCollections: Math.round(walkInCollections * 100) / 100,
      membershipCollections: Math.round(membershipCollections * 100) / 100,
      otherIncome: Math.round(otherIncome * 100) / 100,
      revenueBreakdown,
      grossRevenue,
      discounts: Math.round(discounts * 100) / 100,
      refunds: Math.round(refunds * 100) / 100,
      netRevenue,
      directOperatingCosts: Math.round(directOperatingCosts * 100) / 100,
      grossProfit,
      operatingExpenses,
      totalOperatingExpenses,
      totalAllExpenses,
      operatingProfitLoss,
      operatingMarginPercent,
      expensePercentage,
      revenueGrowthPercent,
      expenseGrowthPercent,
      profitGrowthPercent,
      bookingValue,
      actualCollections,
      cashCollections: Math.round(cashCollections * 100) / 100,
      upiCollections: Math.round(upiCollections * 100) / 100,
      bankCollections: Math.round(bankCollections * 100) / 100,
      cashExpenses: Math.round(cashExpenses * 100) / 100,
      upiExpenses: Math.round(upiExpenses * 100) / 100,
      bankExpenses: Math.round(bankExpenses * 100) / 100,
      pendingBillsTotal: Math.round(pendingBillsTotal * 100) / 100,
      outstandingReceivables: Math.round(outstandingReceivables * 100) / 100,
      totalCompletedSessions,
      totalBookingsCount
    };
  }

  public adminGetFinancialAnalytics(
    preset: FinanceDatePreset | string = 'this_month',
    customStart?: string,
    customEnd?: string
  ): FinancialAnalyticsPayload {
    const resolved = this.resolveFinanceDateRange(preset, customStart, customEnd);
    const pnl = this.adminGetProfitLossStatement(resolved.preset, resolved.startDate, resolved.endDate);
    const expenseSummary = this.adminGetExpenseDashboard(resolved.preset, resolved.startDate, resolved.endDate);

    // Helper: compute daily net revenue & active expenses by YYYY-MM-DD (IST)
    const revByDay = new Map<string, number>();
    const expByDay = new Map<string, number>();

    const addRev = (dateKey: string, amt: number) => {
      if (!dateKey || !amt) return;
      revByDay.set(dateKey, (revByDay.get(dateKey) || 0) + amt);
    };
    const addExp = (dateKey: string, amt: number) => {
      if (!dateKey || !amt) return;
      expByDay.set(dateKey, (expByDay.get(dateKey) || 0) + amt);
    };

    const paymentBookedIds = new Set<string>();
    (this.data.paymentRecords || []).forEach((p) => {
      const d = this.toIndiaDateStr(p.recordedAt);
      if (p.paymentStatus === 'refunded' || p.entryType === 'refund') {
        addRev(d, -(p.amount || 0));
      } else {
        if (p.bookingId) paymentBookedIds.add(p.bookingId);
        addRev(d, p.amount || 0);
      }
    });

    (this.data.bookings || []).forEach((b) => {
      if (
        !['Cancelled', 'Rejected', 'Expired', 'No-show'].includes(b.status) &&
        b.paymentStatus === 'paid' &&
        !paymentBookedIds.has(b.id)
      ) {
        addRev(b.date, b.amountPaid || b.pricing?.grandTotal || 0);
      }
    });

    (this.data.offlineDailyRevenues || []).forEach((e) => {
      addRev(e.date, e.amount || 0);
    });

    (this.data.membershipTransactions || []).forEach((m) => {
      if (m.action !== 'Cancellation') {
        addRev(this.toIndiaDateStr(m.createdAt), m.amount || 0);
      }
    });

    (this.data.expenseRecords || []).forEach((e) => {
      if (e.status === 'active') {
        addExp(e.date, e.amount || 0);
      }
    });

    // Build Graph 1 & 2 Series: daily if <= 45 days, monthly otherwise
    const startMs = new Date(`${resolved.startDate}T12:00:00+05:30`).getTime();
    const endMs = new Date(`${resolved.endDate}T12:00:00+05:30`).getTime();
    const spanDays = Math.max(1, Math.round((endMs - startMs) / 86400000) + 1);
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    const revenueVsExpenseSeries: FinancialAnalyticsPayload['revenueVsExpenseSeries'] = [];
    if (spanDays <= 45) {
      for (let i = 0; i < spanDays; i++) {
        const key = this.shiftYmd(resolved.startDate, i);
        const label = this.formatIndiaDateDisplay(key);
        const rev = Math.max(0, Math.round((revByDay.get(key) || 0) * 100) / 100);
        const exp = Math.round((expByDay.get(key) || 0) * 100) / 100;
        revenueVsExpenseSeries.push({
          key,
          label,
          revenue: rev,
          expenses: exp,
          profit: Math.round((rev - exp) * 100) / 100
        });
      }
    } else {
      const monthBuckets = new Map<string, { revenue: number; expenses: number }>();
      let cursor = resolved.startDate.slice(0, 7);
      const endYm = resolved.endDate.slice(0, 7);
      let safety = 0;
      while (cursor <= endYm && safety < 36) {
        monthBuckets.set(cursor, { revenue: 0, expenses: 0 });
        const [cy, cm] = cursor.split('-').map(Number);
        cursor = cm === 12 ? `${cy + 1}-01` : `${cy}-${String(cm + 1).padStart(2, '0')}`;
        safety++;
      }
      revByDay.forEach((val, d) => {
        if (d >= resolved.startDate && d <= resolved.endDate) {
          const ym = d.slice(0, 7);
          const b = monthBuckets.get(ym);
          if (b) b.revenue += val;
        }
      });
      expByDay.forEach((val, d) => {
        if (d >= resolved.startDate && d <= resolved.endDate) {
          const ym = d.slice(0, 7);
          const b = monthBuckets.get(ym);
          if (b) b.expenses += val;
        }
      });
      monthBuckets.forEach((vals, ym) => {
        const [y, m] = ym.split('-');
        const rev = Math.max(0, Math.round(vals.revenue * 100) / 100);
        const exp = Math.round(vals.expenses * 100) / 100;
        revenueVsExpenseSeries.push({
          key: ym,
          label: `${monthNames[Number(m) - 1]} ${y.slice(-2)}`,
          revenue: rev,
          expenses: exp,
          profit: Math.round((rev - exp) * 100) / 100
        });
      });
    }

    // Graph 4: Monthly Performance (last 12 calendar months IST)
    const today = this.getIndiaDateStr();
    const [nowY, nowM] = today.split('-').map(Number);
    const monthlyPerformance: FinancialAnalyticsPayload['monthlyPerformance'] = [];
    for (let offset = 11; offset >= 0; offset--) {
      const d = new Date(Date.UTC(nowY, nowM - 1 - offset, 1));
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth() + 1;
      const ym = `${y}-${String(m).padStart(2, '0')}`;
      let rev = 0;
      let exp = 0;
      revByDay.forEach((val, day) => {
        if (day.startsWith(ym)) rev += val;
      });
      expByDay.forEach((val, day) => {
        if (day.startsWith(ym)) exp += val;
      });
      rev = Math.max(0, Math.round(rev * 100) / 100);
      exp = Math.round(exp * 100) / 100;
      const net = Math.round((rev - exp) * 100) / 100;
      monthlyPerformance.push({
        month: ym,
        label: `${monthNames[m - 1]} ${String(y).slice(-2)}`,
        revenue: rev,
        expenses: exp,
        profit: net > 0 ? net : 0,
        loss: net < 0 ? Math.abs(net) : 0
      });
    }

    // Graph 5: Payment Method Breakdown
    const paymentMethodBreakdown: FinancialAnalyticsPayload['paymentMethodBreakdown'] = [
      {
        method: 'Cash',
        collections: pnl.cashCollections || 0,
        expenses: expenseSummary.cashTotal || 0,
        netFlow: Math.round(((pnl.cashCollections || 0) - (expenseSummary.cashTotal || 0)) * 100) / 100
      },
      {
        method: 'UPI',
        collections: pnl.upiCollections || 0,
        expenses: expenseSummary.upiTotal || 0,
        netFlow: Math.round(((pnl.upiCollections || 0) - (expenseSummary.upiTotal || 0)) * 100) / 100
      },
      {
        method: 'Bank Transfer',
        collections: pnl.bankCollections || 0,
        expenses: expenseSummary.bankTotal || 0,
        netFlow: Math.round(((pnl.bankCollections || 0) - (expenseSummary.bankTotal || 0)) * 100) / 100
      },
      {
        method: 'Other',
        collections: 0,
        expenses: expenseSummary.otherTotal || 0,
        netFlow: Math.round(-(expenseSummary.otherTotal || 0) * 100) / 100
      }
    ];

    return {
      preset: resolved.preset,
      startDate: resolved.startDate,
      endDate: resolved.endDate,
      periodLabel: pnl.periodLabel,
      pnl,
      expenseSummary,
      revenueVsExpenseSeries,
      expenseByCategory: expenseSummary.categoryBreakdown,
      monthlyPerformance,
      paymentMethodBreakdown
    };
  }

  private formatINRShort(amount: number): string {
    const abs = Math.abs(Math.round(amount * 100) / 100);
    const formatted = abs.toLocaleString('en-IN', { maximumFractionDigits: 2 });
    return `${amount < 0 ? '-' : ''}₹${formatted}`;
  }

  private calculateGrowthMetric(current: number, previous: number, isProfitMetric = false): GrowthMetric {
    const curr = Math.round(current * 100) / 100;
    const prev = Math.round(previous * 100) / 100;
    const delta = Math.round((curr - prev) * 100) / 100;
    const direction: 'up' | 'down' | 'flat' = delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';

    // Handle zero baseline cleanly without misleading Infinity / +100%
    if (prev === 0) {
      if (curr === 0) {
        return {
          current: curr,
          previous: prev,
          delta: 0,
          percent: 0,
          displayPercent: '0%',
          direction: 'flat',
          transition: 'zero_baseline'
        };
      }
      return {
        current: curr,
        previous: prev,
        delta,
        percent: null,
        displayPercent: curr > 0 ? `New (+${this.formatINRShort(curr)})` : `New loss (${this.formatINRShort(curr)})`,
        direction,
        transition: 'zero_baseline'
      };
    }

    // Handle Profit <-> Loss transitions cleanly without sign-inversion confusion
    if (isProfitMetric) {
      if (prev < 0 && curr > 0) {
        return {
          current: curr,
          previous: prev,
          delta,
          percent: null,
          displayPercent: `Turned Profitable (+${this.formatINRShort(delta)})`,
          direction: 'up',
          transition: 'loss_to_profit'
        };
      }
      if (prev > 0 && curr < 0) {
        return {
          current: curr,
          previous: prev,
          delta,
          percent: null,
          displayPercent: `Turned to Loss (${this.formatINRShort(delta)})`,
          direction: 'down',
          transition: 'profit_to_loss'
        };
      }
      if (prev < 0 && curr < 0) {
        const pct = Math.round(((curr - prev) / Math.abs(prev)) * 10000) / 100;
        const absPct = Math.abs(pct).toFixed(2).replace(/\.00$/, '');
        return {
          current: curr,
          previous: prev,
          delta,
          percent: pct,
          displayPercent: delta > 0 ? `Loss reduced ${absPct}%` : delta < 0 ? `Loss widened ${absPct}%` : '0%',
          direction,
          transition: 'both_loss'
        };
      }
    }

    const pct = Math.round(((curr - prev) / Math.abs(prev)) * 10000) / 100;
    const fmt = `${pct > 0 ? '+' : ''}${pct.toFixed(2).replace(/\.00$/, '')}%`;
    return {
      current: curr,
      previous: prev,
      delta,
      percent: pct,
      displayPercent: fmt,
      direction,
      transition: 'normal'
    };
  }

  private evaluateBusinessHealthStatus(
    currentPnl: ProfitLossStatement,
    previousPnl: ProfitLossStatement,
    revGrowth: GrowthMetric,
    expGrowth: GrowthMetric,
    profGrowth: GrowthMetric
  ): AutomatedBusinessAnalysisPayload['healthStatus'] {
    const netRev = currentPnl.netRevenue;
    const totalExp = currentPnl.totalAllExpenses ?? (currentPnl.directOperatingCosts + currentPnl.totalOperatingExpenses);
    const profit = currentPnl.operatingProfitLoss;
    const margin = currentPnl.operatingMarginPercent;
    const expPct = currentPnl.expensePercentage ?? null;
    const criteria: string[] = [];

    if (netRev === 0 && totalExp === 0) {
      return {
        code: 'BLUE',
        label: 'NO FINANCIAL ACTIVITY',
        shortBadge: 'NO DATA',
        summary: 'No verified revenue collections or active expenses were recorded in the selected period.',
        criteria: ['Net Revenue: ₹0', 'Total Expenses: ₹0']
      };
    }

    if (profit < 0) {
      criteria.push(`Operating Loss of ${this.formatINRShort(Math.abs(profit))}`);
      if (netRev > 0 && expPct !== null) criteria.push(`Expenses are ${expPct.toFixed(1)}% of Net Revenue`);
      if (profGrowth.transition === 'profit_to_loss') criteria.push('Shifted from Profit to Loss vs previous period');
      return {
        code: 'RED',
        label: 'OPERATING LOSS',
        shortBadge: 'NET LOSS',
        summary: `Total expenses (${this.formatINRShort(totalExp)}) exceeded net revenue (${this.formatINRShort(netRev)}) by ${this.formatINRShort(Math.abs(profit))}.`,
        criteria
      };
    }

    if (profGrowth.percent !== null && profGrowth.percent <= -15) {
      criteria.push(`Operating profit declined ${profGrowth.displayPercent} (${this.formatINRShort(profGrowth.delta)})`);
      if (revGrowth.delta < 0) criteria.push(`Revenue fell ${revGrowth.displayPercent}`);
      if (expGrowth.delta > 0) criteria.push(`Expenses rose ${expGrowth.displayPercent}`);
      return {
        code: 'RED',
        label: 'DECLINING PROFITABILITY',
        shortBadge: 'DECLINING',
        summary: `The business remains profitable (${this.formatINRShort(profit)}), but operating profit dropped ${profGrowth.displayPercent} compared with the previous period.`,
        criteria
      };
    }

    const expensesOutpacingRevenue =
      expGrowth.percent !== null &&
      revGrowth.percent !== null &&
      expGrowth.percent > revGrowth.percent + 2 &&
      totalExp > 0;
    const highExpenseRatio = expPct !== null && expPct >= 80;
    const expensesRoseWhileRevFlatOrDown = expGrowth.delta > 0 && revGrowth.delta <= 0 && previousPnl.netRevenue > 0;

    if (expensesOutpacingRevenue || highExpenseRatio || expensesRoseWhileRevFlatOrDown) {
      if (expensesOutpacingRevenue) {
        criteria.push(`Expenses grew faster (${expGrowth.displayPercent}) than revenue (${revGrowth.displayPercent})`);
      }
      if (highExpenseRatio && expPct !== null) {
        criteria.push(`High expense-to-revenue ratio (${expPct.toFixed(1)}%)`);
      }
      if (expensesRoseWhileRevFlatOrDown) {
        criteria.push(`Expenses increased by ${this.formatINRShort(expGrowth.delta)} without matching revenue growth`);
      }
      criteria.push(`Current Profit Margin: ${margin.toFixed(1)}%`);
      return {
        code: 'YELLOW',
        label: 'COST PRESSURE WARNING',
        shortBadge: 'WATCH COSTS',
        summary: `Profitable (${this.formatINRShort(profit)}, ${margin.toFixed(1)}% margin), but operating cost growth requires management attention.`,
        criteria
      };
    }

    if (
      profit > 0 &&
      (profGrowth.delta > 0 ||
        revGrowth.delta > 0 ||
        profGrowth.transition === 'loss_to_profit' ||
        (previousPnl.netRevenue === 0 && netRev > 0))
    ) {
      criteria.push(`Net Operating Profit: ${this.formatINRShort(profit)} (${margin.toFixed(1)}% margin)`);
      if (revGrowth.delta > 0) criteria.push(`Revenue Growth: ${revGrowth.displayPercent}`);
      if (profGrowth.delta > 0) criteria.push(`Profit Change: ${profGrowth.displayPercent}`);
      return {
        code: 'GREEN',
        label: 'PROFITABLE & GROWING',
        shortBadge: 'PROFITABLE',
        summary: `Healthy financial performance with ${this.formatINRShort(profit)} operating profit (${margin.toFixed(1)}% margin) and positive momentum.`,
        criteria
      };
    }

    criteria.push(`Net Operating Profit: ${this.formatINRShort(profit)} (${margin.toFixed(1)}% margin)`);
    criteria.push(`Revenue Change: ${revGrowth.displayPercent}`);
    criteria.push(`Expense Change: ${expGrowth.displayPercent}`);
    return {
      code: 'BLUE',
      label: 'STABLE PERFORMANCE',
      shortBadge: 'STABLE',
      summary: `Financial results are steady at ${this.formatINRShort(profit)} operating profit with controlled expenses.`,
      criteria
    };
  }

  private computePeriodSourceTrace(startDate: string, endDate: string): FinancialPeriodSnapshot['sourceTrace'] {
    const inRange = (d?: string) => Boolean(d && d >= startDate && d <= endDate);
    const payments = (this.data.paymentRecords || [])
      .filter((p) => inRange(this.toIndiaDateStr(p.recordedAt)))
      .map((p) => `${p.id}:${p.amount}:${p.paymentStatus}:${p.entryType || ''}`)
      .sort();
    const expenses = (this.data.expenseRecords || [])
      .filter((e) => e.status === 'active' && inRange(e.date))
      .map((e) => `${e.id}:${e.amount}:${e.category}:${e.updatedAt || e.createdAt}`)
      .sort();
    const bookings = (this.data.bookings || [])
      .filter((b) => inRange(b.date))
      .map((b) => `${b.id}:${b.status}:${b.paymentStatus}:${b.amountPaid || 0}:${b.pricing?.grandTotal || 0}`)
      .sort();
    const offline = (this.data.offlineDailyRevenues || [])
      .filter((o) => inRange(o.date))
      .map((o) => `${o.id}:${o.amount}:${o.updatedAt || o.createdAt}`)
      .sort();
    const memberships = (this.data.membershipTransactions || [])
      .filter((m) => inRange(this.toIndiaDateStr(m.createdAt)))
      .map((m) => `${m.id}:${m.amount}:${m.action}`)
      .sort();

    const payload = JSON.stringify({ payments, expenses, bookings, offline, memberships });
    const sourceHash = crypto.createHash('sha256').update(payload).digest('hex').slice(0, 16);

    return {
      paymentCount: payments.length,
      expenseCount: expenses.length,
      bookingCount: bookings.length,
      offlineRevenueCount: offline.length,
      membershipTxCount: memberships.length,
      sourceHash
    };
  }

  private getIsoWeekKey(ymd: string): string {
    const dt = new Date(`${ymd}T12:00:00Z`);
    const dayNum = dt.getUTCDay() || 7;
    dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((dt.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
    return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
  }

  private getPeriodIdentityForPreset(
    preset: FinanceDatePreset,
    startDate: string,
    endDate: string
  ): { periodType: FinancialPeriodType; periodKey: string; periodLabel: string } | null {
    const [sy, sm] = startDate.split('-').map(Number);
    if (preset === 'today' || preset === 'yesterday' || startDate === endDate) {
      return { periodType: 'daily', periodKey: startDate, periodLabel: `Daily (${this.formatIndiaDateDisplay(startDate)})` };
    }
    if (preset === 'last_7_days') {
      return { periodType: 'weekly', periodKey: this.getIsoWeekKey(endDate), periodLabel: `Weekly (${this.formatIndiaDateDisplay(startDate)} to ${this.formatIndiaDateDisplay(endDate)})` };
    }
    if (preset === 'this_month' || preset === 'previous_month') {
      const ym = `${sy}-${String(sm).padStart(2, '0')}`;
      return { periodType: 'monthly', periodKey: ym, periodLabel: `Monthly (${String(sm).padStart(2, '0')}-${sy})` };
    }
    if (preset === 'this_quarter') {
      const q = Math.floor((sm - 1) / 3) + 1;
      return { periodType: 'quarterly', periodKey: `${sy}-Q${q}`, periodLabel: `Quarterly (${sy}-Q${q})` };
    }
    if (preset === 'this_year') {
      return { periodType: 'yearly', periodKey: `${sy}`, periodLabel: `Yearly (${sy})` };
    }
    return null;
  }

  private buildFinancialSnapshot(
    periodType: FinancialPeriodType,
    periodKey: string,
    periodLabel: string,
    startDate: string,
    endDate: string,
    previousStartDate: string,
    previousEndDate: string,
    currentPnl: ProfitLossStatement,
    previousPnl: ProfitLossStatement,
    generatedBy: string,
    generationTrigger: 'auto' | 'manual' | 'recalculation',
    version: number,
    previousSnapshotId?: string,
    recalculationReason?: string
  ): FinancialPeriodSnapshot {
    const currExp = currentPnl.totalAllExpenses ?? (currentPnl.directOperatingCosts + currentPnl.totalOperatingExpenses);
    const prevExp = previousPnl.totalAllExpenses ?? (previousPnl.directOperatingCosts + previousPnl.totalOperatingExpenses);
    const revGrowth = this.calculateGrowthMetric(currentPnl.netRevenue, previousPnl.netRevenue, false);
    const expGrowth = this.calculateGrowthMetric(currExp, prevExp, false);
    const profGrowth = this.calculateGrowthMetric(currentPnl.operatingProfitLoss, previousPnl.operatingProfitLoss, true);
    const health = this.evaluateBusinessHealthStatus(currentPnl, previousPnl, revGrowth, expGrowth, profGrowth);
    const sourceTrace = this.computePeriodSourceTrace(startDate, endDate);

    return {
      id: `snap_${periodType}_${periodKey}_v${version}_${Date.now().toString(36)}`,
      periodType,
      periodKey,
      periodLabel,
      startDate,
      endDate,
      previousStartDate,
      previousEndDate,
      version,
      isLatest: true,
      previousSnapshotId,
      recalculationReason,
      totalGrossIncome: currentPnl.grossRevenue,
      totalDiscounts: currentPnl.discounts,
      totalRefunds: currentPnl.refunds,
      netRevenue: currentPnl.netRevenue,
      totalExpenses: currExp,
      operatingProfitLoss: currentPnl.operatingProfitLoss,
      profitMarginPercent: currentPnl.operatingMarginPercent,
      expensePercentage: currentPnl.expensePercentage ?? null,
      bookingValue: currentPnl.bookingValue ?? 0,
      actualCollections: currentPnl.actualCollections ?? (currentPnl.cashCollections + currentPnl.upiCollections + (currentPnl.bankCollections || 0)),
      outstandingReceivables: currentPnl.outstandingReceivables,
      revenueGrowth: revGrowth,
      expenseGrowth: expGrowth,
      profitGrowth: profGrowth,
      previousPeriodSummary: {
        netRevenue: previousPnl.netRevenue,
        totalExpenses: prevExp,
        operatingProfitLoss: previousPnl.operatingProfitLoss,
        profitMarginPercent: previousPnl.operatingMarginPercent
      },
      businessStatus: health.code,
      businessStatusLabel: health.label,
      sourceTrace,
      calculatedAt: new Date().toISOString(),
      generatedBy,
      generationTrigger
    };
  }

  public adminGetBusinessFinancialAnalysis(
    preset: FinanceDatePreset | string = 'this_month',
    customStart?: string,
    customEnd?: string,
    actorName = 'System'
  ): AutomatedBusinessAnalysisPayload {
    const resolved = this.resolveFinanceDateRange(preset, customStart, customEnd);
    const prevRange = this.getPreviousEquivalentRangeForPreset(resolved.preset, resolved.startDate, resolved.endDate);

    const currentPnl = this.adminGetProfitLossStatement('custom', resolved.startDate, resolved.endDate, true);
    const previousPnl = this.adminGetProfitLossStatement('custom', prevRange.startDate, prevRange.endDate, true);

    const currExp = currentPnl.totalAllExpenses ?? (currentPnl.directOperatingCosts + currentPnl.totalOperatingExpenses);
    const prevExp = previousPnl.totalAllExpenses ?? (previousPnl.directOperatingCosts + previousPnl.totalOperatingExpenses);

    const revenueGrowth = this.calculateGrowthMetric(currentPnl.netRevenue, previousPnl.netRevenue, false);
    const expenseGrowth = this.calculateGrowthMetric(currExp, prevExp, false);
    const profitGrowth = this.calculateGrowthMetric(currentPnl.operatingProfitLoss, previousPnl.operatingProfitLoss, true);

    // Enrich currentPnl growth fields consistently
    currentPnl.period = resolved.preset;
    currentPnl.periodLabel = `${resolved.label} (${this.formatIndiaDateDisplay(resolved.startDate)} to ${this.formatIndiaDateDisplay(resolved.endDate)})`;
    currentPnl.revenueGrowthPercent = revenueGrowth.percent;
    currentPnl.expenseGrowthPercent = expenseGrowth.percent;
    currentPnl.profitGrowthPercent = profitGrowth.percent;

    const healthStatus = this.evaluateBusinessHealthStatus(
      currentPnl,
      previousPnl,
      revenueGrowth,
      expenseGrowth,
      profitGrowth
    );

    // 1. Multi-Period Automatic P&L Matrix (Today, Yesterday, Weekly, Monthly, Previous Month, Yearly)
    const buildPeriodCard = (
      id: MultiPeriodPnlCard['id'],
      label: string,
      pPreset: FinanceDatePreset
    ): MultiPeriodPnlCard => {
      const r = this.resolveFinanceDateRange(pPreset);
      const pr = this.getPreviousEquivalentRangeForPreset(pPreset, r.startDate, r.endDate);
      const cp = this.adminGetProfitLossStatement('custom', r.startDate, r.endDate, true);
      const pp = this.adminGetProfitLossStatement('custom', pr.startDate, pr.endDate, true);
      const cExp = cp.totalAllExpenses ?? (cp.directOperatingCosts + cp.totalOperatingExpenses);
      const pExp = pp.totalAllExpenses ?? (pp.directOperatingCosts + pp.totalOperatingExpenses);
      return {
        id,
        label,
        startDate: r.startDate,
        endDate: r.endDate,
        previousStartDate: pr.startDate,
        previousEndDate: pr.endDate,
        grossIncome: cp.grossRevenue,
        discounts: cp.discounts,
        refunds: cp.refunds,
        netRevenue: cp.netRevenue,
        totalExpenses: cExp,
        operatingProfitLoss: cp.operatingProfitLoss,
        isLoss: cp.operatingProfitLoss < 0,
        profitMarginPercent: cp.operatingMarginPercent,
        expensePercentage: cp.expensePercentage ?? null,
        revenueGrowth: this.calculateGrowthMetric(cp.netRevenue, pp.netRevenue, false),
        expenseGrowth: this.calculateGrowthMetric(cExp, pExp, false),
        profitGrowth: this.calculateGrowthMetric(cp.operatingProfitLoss, pp.operatingProfitLoss, true)
      };
    };

    const multiPeriodPnl: MultiPeriodPnlCard[] = [
      buildPeriodCard('today', 'Today', 'today'),
      buildPeriodCard('yesterday', 'Yesterday', 'yesterday'),
      buildPeriodCard('weekly', 'Weekly (Last 7 Days)', 'last_7_days'),
      buildPeriodCard('monthly', 'This Month', 'this_month'),
      buildPeriodCard('previous_month', 'Previous Month', 'previous_month'),
      buildPeriodCard('yearly', 'This Year (YTD)', 'this_year')
    ];

    // 2. Graph 1 (Income vs Expenses buckets) via existing analytics series
    const analytics = this.adminGetFinancialAnalytics(resolved.preset, resolved.startDate, resolved.endDate);
    const incomeVsExpenses = analytics.revenueVsExpenseSeries.map((pt) => ({
      key: pt.key,
      label: pt.label,
      revenue: pt.revenue,
      expenses: pt.expenses,
      netProfit: pt.profit
    }));

    // 3. Graphs 2, 3, 4, 5: 13-month calculation -> 12-month growth trends
    const today = this.getIndiaDateStr();
    const [nowY, nowM] = today.split('-').map(Number);
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const raw13: Array<{ month: string; label: string; revenue: number; expenses: number; netProfit: number }> = [];

    for (let offset = 12; offset >= 0; offset--) {
      const d = new Date(Date.UTC(nowY, nowM - 1 - offset, 1));
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth() + 1;
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const ym = `${y}-${String(m).padStart(2, '0')}`;
      const mStart = `${ym}-01`;
      const mEnd = `${ym}-${String(lastDay).padStart(2, '0')}`;
      const mp = this.adminGetProfitLossStatement('custom', mStart, mEnd, true);
      const mExp = mp.totalAllExpenses ?? (mp.directOperatingCosts + mp.totalOperatingExpenses);
      raw13.push({
        month: ym,
        label: `${monthNames[m - 1]} ${String(y).slice(-2)}`,
        revenue: mp.netRevenue,
        expenses: mExp,
        netProfit: mp.operatingProfitLoss
      });
    }

    const monthlyGrowthTrends: MonthlyGrowthTrendPoint[] = [];
    for (let i = 1; i < raw13.length; i++) {
      const curr = raw13[i];
      const prev = raw13[i - 1];
      const rg = this.calculateGrowthMetric(curr.revenue, prev.revenue, false);
      const eg = this.calculateGrowthMetric(curr.expenses, prev.expenses, false);
      const pg = this.calculateGrowthMetric(curr.netProfit, prev.netProfit, true);
      monthlyGrowthTrends.push({
        month: curr.month,
        label: curr.label,
        revenue: curr.revenue,
        previousRevenue: prev.revenue,
        expenses: curr.expenses,
        previousExpenses: prev.expenses,
        netProfit: curr.netProfit,
        previousNetProfit: prev.netProfit,
        profit: curr.netProfit > 0 ? curr.netProfit : 0,
        loss: curr.netProfit < 0 ? Math.abs(curr.netProfit) : 0,
        revenueGrowthPercent: rg.percent,
        revenueGrowthLabel: rg.displayPercent,
        expenseGrowthPercent: eg.percent,
        expenseGrowthLabel: eg.displayPercent,
        profitGrowthPercent: pg.percent,
        profitGrowthLabel: pg.displayPercent
      });
    }

    // 4. Graph 6: Category-wise Expenses Comparison (Current vs Previous Period)
    const currExpMap = new Map<string, { amount: number; count: number }>();
    const prevExpMap = new Map<string, { amount: number; count: number }>();
    (this.data.expenseRecords || []).forEach((e) => {
      if (e.status !== 'active') return;
      const cat = (e.category || 'Miscellaneous Expenses').trim();
      if (e.date >= resolved.startDate && e.date <= resolved.endDate) {
        const c = currExpMap.get(cat) || { amount: 0, count: 0 };
        c.amount += e.amount;
        c.count += 1;
        currExpMap.set(cat, c);
      } else if (e.date >= prevRange.startDate && e.date <= prevRange.endDate) {
        const p = prevExpMap.get(cat) || { amount: 0, count: 0 };
        p.amount += e.amount;
        p.count += 1;
        prevExpMap.set(cat, p);
      }
    });

    const allCats = new Set([...currExpMap.keys(), ...prevExpMap.keys()]);
    const categoryExpenses: CategoryComparisonItem[] = Array.from(allCats)
      .map((cat) => {
        const c = currExpMap.get(cat) || { amount: 0, count: 0 };
        const p = prevExpMap.get(cat) || { amount: 0, count: 0 };
        const currentAmount = Math.round(c.amount * 100) / 100;
        const previousAmount = Math.round(p.amount * 100) / 100;
        return {
          category: cat,
          currentAmount,
          previousAmount,
          delta: Math.round((currentAmount - previousAmount) * 100) / 100,
          growth: this.calculateGrowthMetric(currentAmount, previousAmount, false),
          sharePercent: currExp > 0 ? Math.round((currentAmount / currExp) * 1000) / 10 : 0,
          count: c.count
        };
      })
      .filter((x) => x.currentAmount > 0 || x.previousAmount > 0)
      .sort((a, b) => b.currentAmount - a.currentAmount);

    // 5. Graph 7: Experience & Revenue Stream Comparison (Current vs Previous Period)
    const cb = currentPnl.revenueBreakdown || {
      ps5Bookings: 0,
      racingSimBookings: 0,
      vrBookings: 0,
      otherGamingBookings: 0,
      walkInRevenue: 0,
      snacksRevenue: 0,
      beverageRevenue: 0,
      membershipRevenue: 0,
      otherIncome: 0
    };
    const pb = previousPnl.revenueBreakdown || {
      ps5Bookings: 0,
      racingSimBookings: 0,
      vrBookings: 0,
      otherGamingBookings: 0,
      walkInRevenue: 0,
      snacksRevenue: 0,
      beverageRevenue: 0,
      membershipRevenue: 0,
      otherIncome: 0
    };
    const streamDefs: Array<{ key: keyof typeof cb; label: string }> = [
      { key: 'ps5Bookings', label: 'PS5 Gaming' },
      { key: 'racingSimBookings', label: 'Racing Simulator' },
      { key: 'vrBookings', label: 'VR Experience' },
      { key: 'otherGamingBookings', label: 'Other Gaming' },
      { key: 'walkInRevenue', label: 'Walk-In Collections' },
      { key: 'snacksRevenue', label: 'Snacks Sales' },
      { key: 'beverageRevenue', label: 'Beverage Sales' },
      { key: 'membershipRevenue', label: 'Memberships' },
      { key: 'otherIncome', label: 'Other Income' }
    ];
    const totalStreamCurrent = streamDefs.reduce((s, d) => s + (cb[d.key] || 0), 0);
    const experienceRevenue: ExperienceRevenueComparisonItem[] = streamDefs
      .map((d) => {
        const curAmt = Math.round((cb[d.key] || 0) * 100) / 100;
        const prevAmt = Math.round((pb[d.key] || 0) * 100) / 100;
        return {
          key: d.key,
          label: d.label,
          currentAmount: curAmt,
          previousAmount: prevAmt,
          delta: Math.round((curAmt - prevAmt) * 100) / 100,
          growth: this.calculateGrowthMetric(curAmt, prevAmt, false),
          sharePercent: totalStreamCurrent > 0 ? Math.round((curAmt / totalStreamCurrent) * 1000) / 10 : 0
        };
      })
      .filter((x) => x.currentAmount > 0 || x.previousAmount > 0 || ['ps5Bookings', 'racingSimBookings', 'vrBookings', 'walkInRevenue', 'snacksRevenue'].includes(x.key))
      .sort((a, b) => b.currentAmount - a.currentAmount);

    // 6. Highlights (Strict live data only)
    const activeCatCurrent = categoryExpenses.filter((c) => c.currentAmount > 0);
    const highestExpenseCategory = activeCatCurrent.length > 0
      ? {
          category: activeCatCurrent[0].category,
          amount: activeCatCurrent[0].currentAmount,
          sharePercent: activeCatCurrent[0].sharePercent
        }
      : null;

    const growingCats = categoryExpenses
      .filter((c) => c.delta > 0 && c.currentAmount > 0)
      .sort((a, b) => b.delta - a.delta);
    const fastestGrowingExpense = growingCats.length > 0
      ? {
          category: growingCats[0].category,
          currentAmount: growingCats[0].currentAmount,
          previousAmount: growingCats[0].previousAmount,
          growthLabel: growingCats[0].growth.displayPercent
        }
      : null;

    const activeExpRev = experienceRevenue.filter((e) => e.currentAmount > 0);
    const topRevenueExperience = activeExpRev.length > 0
      ? {
          label: activeExpRev[0].label,
          amount: activeExpRev[0].currentAmount,
          sharePercent: activeExpRev[0].sharePercent
        }
      : null;

    const activeMonths = monthlyGrowthTrends.filter((m) => m.revenue > 0 || m.expenses > 0);
    const sortedByProfitDesc = [...activeMonths].sort((a, b) => b.netProfit - a.netProfit);
    const bestMonth = sortedByProfitDesc.length > 0
      ? {
          label: sortedByProfitDesc[0].label,
          month: sortedByProfitDesc[0].month,
          netProfit: sortedByProfitDesc[0].netProfit,
          revenue: sortedByProfitDesc[0].revenue
        }
      : null;
    const worstMonth = sortedByProfitDesc.length > 1
      ? {
          label: sortedByProfitDesc[sortedByProfitDesc.length - 1].label,
          month: sortedByProfitDesc[sortedByProfitDesc.length - 1].month,
          netProfit: sortedByProfitDesc[sortedByProfitDesc.length - 1].netProfit,
          revenue: sortedByProfitDesc[sortedByProfitDesc.length - 1].revenue
        }
      : bestMonth;

    // 7. Intelligent Deterministic Financial Insights & Management Recommendations (100% database-backed)
    const insights: FinancialInsightItem[] = [];
    const recommendations: string[] = [];

    if (currentPnl.netRevenue === 0 && currExp === 0) {
      insights.push({
        id: 'ins_no_activity',
        severity: 'neutral',
        category: 'growth',
        headline: 'No verified transactions recorded in this period',
        detail: `No paid collections or active expense vouchers were recorded between ${this.formatIndiaDateDisplay(resolved.startDate)} and ${this.formatIndiaDateDisplay(resolved.endDate)}.`
      });
      recommendations.push('Verify that completed gaming sessions and daily store expenses are recorded under Payments and Expenses.');
    } else {
      // Revenue insight
      if (revenueGrowth.transition === 'normal' && revenueGrowth.percent !== null) {
        if (revenueGrowth.delta > 0) {
          insights.push({
            id: 'ins_rev_up',
            severity: 'positive',
            category: 'revenue',
            headline: `Revenue increased by ${revenueGrowth.displayPercent} compared with the previous period`,
            detail: `Net revenue rose from ${this.formatINRShort(previousPnl.netRevenue)} to ${this.formatINRShort(currentPnl.netRevenue)} (+${this.formatINRShort(revenueGrowth.delta)}).`,
            metricValue: revenueGrowth.displayPercent
          });
        } else if (revenueGrowth.delta < 0) {
          insights.push({
            id: 'ins_rev_down',
            severity: 'warning',
            category: 'revenue',
            headline: `Revenue declined by ${revenueGrowth.displayPercent} compared with the previous period`,
            detail: `Net revenue moved from ${this.formatINRShort(previousPnl.netRevenue)} to ${this.formatINRShort(currentPnl.netRevenue)} (${this.formatINRShort(revenueGrowth.delta)}).`,
            metricValue: revenueGrowth.displayPercent
          });
          recommendations.push('Review off-peak slot occupancy and run targeted combo offers to recover booking revenue.');
        } else {
          insights.push({
            id: 'ins_rev_flat',
            severity: 'neutral',
            category: 'revenue',
            headline: `Revenue held steady at ${this.formatINRShort(currentPnl.netRevenue)}`,
            detail: 'Net revenue matches the previous equivalent period.',
            metricValue: '0%'
          });
        }
      } else if (revenueGrowth.transition === 'zero_baseline' && currentPnl.netRevenue > 0) {
        insights.push({
          id: 'ins_rev_new',
          severity: 'positive',
          category: 'revenue',
          headline: `Generated ${this.formatINRShort(currentPnl.netRevenue)} in recognised revenue`,
          detail: 'Previous comparison period had ₹0 recorded revenue, so percentage growth is omitted to prevent misleading ratios.',
          metricValue: this.formatINRShort(currentPnl.netRevenue)
        });
      }

      // Operating profit / loss insight
      if (currentPnl.operatingProfitLoss < 0) {
        insights.push({
          id: 'ins_net_loss',
          severity: 'critical',
          category: 'profitability',
          headline: `Business is operating at a Net Loss of ${this.formatINRShort(Math.abs(currentPnl.operatingProfitLoss))}`,
          detail: `Total expenses (${this.formatINRShort(currExp)}) exceeded recognised net revenue (${this.formatINRShort(currentPnl.netRevenue)}).`,
          metricValue: this.formatINRShort(currentPnl.operatingProfitLoss)
        });
        recommendations.push(`Reduce discretionary operating costs or increase revenue by at least ${this.formatINRShort(Math.abs(currentPnl.operatingProfitLoss))} to reach break-even.`);
      } else if (profitGrowth.transition === 'loss_to_profit') {
        insights.push({
          id: 'ins_profit_turnaround',
          severity: 'positive',
          category: 'profitability',
          headline: `Turned profitable with ${this.formatINRShort(currentPnl.operatingProfitLoss)} operating profit`,
          detail: `Improved by +${this.formatINRShort(profitGrowth.delta)} from a previous-period loss of ${this.formatINRShort(Math.abs(previousPnl.operatingProfitLoss))}.`,
          metricValue: `+${this.formatINRShort(profitGrowth.delta)}`
        });
      } else if (profitGrowth.delta > 0) {
        insights.push({
          id: 'ins_profit_up',
          severity: 'positive',
          category: 'profitability',
          headline: `Operating profit improved by ${this.formatINRShort(profitGrowth.delta)}`,
          detail: `Profit margin stands at ${currentPnl.operatingMarginPercent.toFixed(1)}% (${profitGrowth.displayPercent} vs previous period).`,
          metricValue: profitGrowth.displayPercent
        });
      } else if (profitGrowth.delta < 0) {
        insights.push({
          id: 'ins_profit_down',
          severity: 'warning',
          category: 'profitability',
          headline: `Operating profit fell by ${this.formatINRShort(Math.abs(profitGrowth.delta))}`,
          detail: `Profit moved from ${this.formatINRShort(previousPnl.operatingProfitLoss)} to ${this.formatINRShort(currentPnl.operatingProfitLoss)} (${profitGrowth.displayPercent}).`,
          metricValue: profitGrowth.displayPercent
        });
      }

      // Expense velocity vs revenue velocity
      const expRatio = currentPnl.expensePercentage ?? null;
      if (
        expenseGrowth.percent !== null &&
        revenueGrowth.percent !== null &&
        expenseGrowth.percent > revenueGrowth.percent + 2 &&
        currExp > 0
      ) {
        insights.push({
          id: 'ins_exp_outpacing',
          severity: 'warning',
          category: 'expenses',
          headline: 'Expenses are increasing faster than revenue',
          detail: `Expenses changed by ${expenseGrowth.displayPercent} while revenue changed by ${revenueGrowth.displayPercent}, compressing margins.`,
          metricValue: `${expenseGrowth.displayPercent} exp`
        });
        recommendations.push('Audit recent expense increases to keep expense growth below revenue growth.');
      } else if (currExp > 0 && expRatio !== null) {
        insights.push({
          id: 'ins_exp_ratio',
          severity: expRatio <= 65 ? 'positive' : expRatio <= 80 ? 'neutral' : 'warning',
          category: 'expenses',
          headline: `Operating expenses absorb ${expRatio.toFixed(1)}% of net revenue`,
          detail: `Total expenses of ${this.formatINRShort(currExp)} against ${this.formatINRShort(currentPnl.netRevenue)} net revenue (${expenseGrowth.displayPercent} vs previous period).`,
          metricValue: `${expRatio.toFixed(1)}%`
        });
      }

      // Highest expense category & spikes
      if (highestExpenseCategory) {
        insights.push({
          id: 'ins_top_exp_cat',
          severity: highestExpenseCategory.sharePercent >= 40 ? 'warning' : 'neutral',
          category: 'expenses',
          headline: `${highestExpenseCategory.category} is the largest expense head (${highestExpenseCategory.sharePercent.toFixed(1)}%)`,
          detail: `Accounted for ${this.formatINRShort(highestExpenseCategory.amount)} out of ${this.formatINRShort(currExp)} total expenses.`,
          metricValue: this.formatINRShort(highestExpenseCategory.amount)
        });
      }

      if (fastestGrowingExpense && fastestGrowingExpense.previousAmount > 0) {
        const diffAmt = Math.round((fastestGrowingExpense.currentAmount - fastestGrowingExpense.previousAmount) * 100) / 100;
        insights.push({
          id: 'ins_exp_spike',
          severity: 'warning',
          category: 'expenses',
          headline: `${fastestGrowingExpense.category} increased by ${fastestGrowingExpense.growthLabel}`,
          detail: `Rose from ${this.formatINRShort(fastestGrowingExpense.previousAmount)} to ${this.formatINRShort(fastestGrowingExpense.currentAmount)} (+${this.formatINRShort(diffAmt)} vs previous period).`,
          metricValue: fastestGrowingExpense.growthLabel
        });
        recommendations.push(`Review vendor bills and usage for ${fastestGrowingExpense.category} (+${this.formatINRShort(diffAmt)} increase).`);
      }

      // Top revenue experience
      if (topRevenueExperience) {
        insights.push({
          id: 'ins_top_exp',
          severity: 'positive',
          category: 'experience',
          headline: `${topRevenueExperience.label} generated the highest revenue (${topRevenueExperience.sharePercent.toFixed(1)}%)`,
          detail: `Contributed ${this.formatINRShort(topRevenueExperience.amount)} during this period.`,
          metricValue: this.formatINRShort(topRevenueExperience.amount)
        });
      }

      // Best & worst month over last 12 months
      if (bestMonth && worstMonth && bestMonth.month !== worstMonth.month) {
        insights.push({
          id: 'ins_best_worst_month',
          severity: 'neutral',
          category: 'period',
          headline: `Best month: ${bestMonth.label} (${this.formatINRShort(bestMonth.netProfit)}) · Weakest: ${worstMonth.label} (${this.formatINRShort(worstMonth.netProfit)})`,
          detail: `Evaluated across ${activeMonths.length} active months in the trailing 12-month ledger.`
        });
      }

      // Outstanding receivables & pending bills callout
      if (currentPnl.outstandingReceivables > 0) {
        insights.push({
          id: 'ins_receivables',
          severity: 'warning',
          category: 'revenue',
          headline: `${this.formatINRShort(currentPnl.outstandingReceivables)} in unpaid booking receivables`,
          detail: `Total booked value is ${this.formatINRShort(currentPnl.bookingValue || 0)} while actual verified collections are ${this.formatINRShort(currentPnl.actualCollections || 0)}.`,
          metricValue: this.formatINRShort(currentPnl.outstandingReceivables)
        });
        recommendations.push(`Follow up on ${this.formatINRShort(currentPnl.outstandingReceivables)} in pending booking settlements at the counter.`);
      }

      if ((currentPnl.pendingBillsTotal || 0) > 0) {
        recommendations.push(`Track ${this.formatINRShort(currentPnl.pendingBillsTotal || 0)} in unpaid/pending expense bills before month-end closing.`);
      }

      if (recommendations.length === 0) {
        recommendations.push('Maintain current operating discipline and continue verifying Daily Closing cash/UPI reconciliations.');
      }
    }

    // 8. Automatic Historical Financial Snapshot Storage (Non-destructive: auto-save v1 if absent, never silently overwrite)
    this.data.financialPeriodSnapshots = this.data.financialPeriodSnapshots || [];
    const identity = this.getPeriodIdentityForPreset(resolved.preset, resolved.startDate, resolved.endDate);
    let latestSnapshot: FinancialPeriodSnapshot | null = null;
    let hasUnderlyingChanges = false;

    if (identity) {
      const existingLatest = this.data.financialPeriodSnapshots.find(
        (s) => s.periodType === identity.periodType && s.periodKey === identity.periodKey && s.isLatest
      );
      const currentTrace = this.computePeriodSourceTrace(resolved.startDate, resolved.endDate);

      if (!existingLatest) {
        // First time this period is calculated: persist immutable v1 snapshot automatically
        const created = this.buildFinancialSnapshot(
          identity.periodType,
          identity.periodKey,
          identity.periodLabel,
          resolved.startDate,
          resolved.endDate,
          prevRange.startDate,
          prevRange.endDate,
          currentPnl,
          previousPnl,
          actorName,
          'auto',
          1
        );
        this.data.financialPeriodSnapshots.unshift(created);
        if (this.data.financialPeriodSnapshots.length > 500) {
          this.data.financialPeriodSnapshots = this.data.financialPeriodSnapshots.slice(0, 500);
        }
        this.persist();
        latestSnapshot = created;
        hasUnderlyingChanges = false;
      } else {
        latestSnapshot = existingLatest;
        hasUnderlyingChanges = existingLatest.sourceTrace.sourceHash !== currentTrace.sourceHash;
      }
    }

    return {
      preset: resolved.preset,
      startDate: resolved.startDate,
      endDate: resolved.endDate,
      previousStartDate: prevRange.startDate,
      previousEndDate: prevRange.endDate,
      periodLabel: `${resolved.label} (${this.formatIndiaDateDisplay(resolved.startDate)} to ${this.formatIndiaDateDisplay(resolved.endDate)})`,
      previousPeriodLabel: `${prevRange.label} (${this.formatIndiaDateDisplay(prevRange.startDate)} to ${this.formatIndiaDateDisplay(prevRange.endDate)})`,
      generatedAt: new Date().toISOString(),
      currentPnl,
      previousPnl,
      summary: {
        bookingValue: currentPnl.bookingValue ?? 0,
        actualCollections: currentPnl.actualCollections ?? (currentPnl.cashCollections + currentPnl.upiCollections + (currentPnl.bankCollections || 0)),
        outstandingPayments: currentPnl.outstandingReceivables,
        recognisedNetRevenue: currentPnl.netRevenue,
        totalGrossIncome: currentPnl.grossRevenue,
        totalDiscounts: currentPnl.discounts,
        totalRefunds: currentPnl.refunds,
        totalExpenses: currExp,
        operatingProfit: currentPnl.operatingProfitLoss > 0 ? currentPnl.operatingProfitLoss : 0,
        operatingLoss: currentPnl.operatingProfitLoss < 0 ? Math.abs(currentPnl.operatingProfitLoss) : 0,
        netProfitOrLoss: currentPnl.operatingProfitLoss,
        profitMarginPercent: currentPnl.operatingMarginPercent,
        expensePercentage: currentPnl.expensePercentage ?? null,
        revenueGrowth,
        expenseGrowth,
        profitGrowth
      },
      healthStatus,
      multiPeriodPnl,
      insights,
      recommendations,
      highlights: {
        highestExpenseCategory,
        fastestGrowingExpense,
        topRevenueExperience,
        bestMonth,
        worstMonth
      },
      graphs: {
        incomeVsExpenses,
        monthlyGrowthTrends,
        categoryExpenses,
        experienceRevenue
      },
      snapshotStatus: {
        latestSnapshot,
        hasUnderlyingChanges,
        activeSnapshotsCount: (this.data.financialPeriodSnapshots || []).filter((s) => s.isLatest).length
      }
    };
  }

  public adminGetFinancialPeriodSnapshots(
    periodType: FinancialPeriodType | 'all' = 'all',
    includeSuperseded = false
  ): FinancialPeriodSnapshot[] {
    const all = this.data.financialPeriodSnapshots || [];
    return all
      .filter((s) => (periodType === 'all' ? true : s.periodType === periodType))
      .filter((s) => (includeSuperseded ? true : s.isLatest))
      .sort((a, b) => {
        const dCmp = b.endDate.localeCompare(a.endDate);
        if (dCmp !== 0) return dCmp;
        return b.version - a.version;
      });
  }

  public async adminRecalculateFinancialSnapshot(
    payload: {
      preset?: FinanceDatePreset;
      startDate?: string;
      endDate?: string;
      periodType?: FinancialPeriodType;
      periodKey?: string;
      reason: string;
    },
    staffUser: User,
    meta?: { ipAddress?: string; deviceInfo?: string }
  ): Promise<FinancialPeriodSnapshot> {
    return await this.mutex.run(async () => {
      const reason = (payload.reason || '').trim();
      if (reason.length < 4) {
        throw new Error('A clear recalculation reason (minimum 4 characters) is required for audit compliance.');
      }

      const presetToUse: FinanceDatePreset = payload.preset || 'this_month';
      const resolved = this.resolveFinanceDateRange(presetToUse, payload.startDate, payload.endDate);
      const prevRange = this.getPreviousEquivalentRangeForPreset(resolved.preset, resolved.startDate, resolved.endDate);

      const inferred = this.getPeriodIdentityForPreset(resolved.preset, resolved.startDate, resolved.endDate);
      const periodType: FinancialPeriodType = payload.periodType || inferred?.periodType || 'monthly';
      const periodKey = payload.periodKey || inferred?.periodKey || `${resolved.startDate}_to_${resolved.endDate}`;
      const periodLabel = inferred?.periodLabel || `${resolved.label} (${this.formatIndiaDateDisplay(resolved.startDate)} to ${this.formatIndiaDateDisplay(resolved.endDate)})`;

      const currentPnl = this.adminGetProfitLossStatement('custom', resolved.startDate, resolved.endDate, true);
      const previousPnl = this.adminGetProfitLossStatement('custom', prevRange.startDate, prevRange.endDate, true);

      this.data.financialPeriodSnapshots = this.data.financialPeriodSnapshots || [];
      const existingLatest = this.data.financialPeriodSnapshots.find(
        (s) => s.periodType === periodType && s.periodKey === periodKey && s.isLatest
      );

      const nextVersion = existingLatest ? existingLatest.version + 1 : 1;
      const actorName = staffUser.fullName || staffUser.name || staffUser.username || 'Admin';

      const newSnap = this.buildFinancialSnapshot(
        periodType,
        periodKey,
        periodLabel,
        resolved.startDate,
        resolved.endDate,
        prevRange.startDate,
        prevRange.endDate,
        currentPnl,
        previousPnl,
        actorName,
        existingLatest ? 'recalculation' : 'manual',
        nextVersion,
        existingLatest?.id,
        reason
      );

      if (existingLatest) {
        existingLatest.isLatest = false;
        existingLatest.supersededById = newSnap.id;
        existingLatest.supersededAt = newSnap.calculatedAt;
      }

      this.data.financialPeriodSnapshots.unshift(newSnap);
      if (this.data.financialPeriodSnapshots.length > 500) {
        this.data.financialPeriodSnapshots = this.data.financialPeriodSnapshots.slice(0, 500);
      }

      this.recordAudit({
        userId: staffUser.id,
        userName: actorName,
        action: existingLatest ? 'RECALCULATE_FINANCIAL_SNAPSHOT' : 'CAPTURE_FINANCIAL_SNAPSHOT',
        recordType: 'financial_snapshot',
        recordId: newSnap.id,
        oldValue: existingLatest
          ? {
              version: existingLatest.version,
              netRevenue: existingLatest.netRevenue,
              totalExpenses: existingLatest.totalExpenses,
              operatingProfitLoss: existingLatest.operatingProfitLoss,
              sourceHash: existingLatest.sourceTrace.sourceHash
            }
          : null,
        newValue: {
          version: newSnap.version,
          periodType: newSnap.periodType,
          periodKey: newSnap.periodKey,
          netRevenue: newSnap.netRevenue,
          totalExpenses: newSnap.totalExpenses,
          operatingProfitLoss: newSnap.operatingProfitLoss,
          sourceHash: newSnap.sourceTrace.sourceHash
        },
        ipAddress: meta?.ipAddress,
        reason,
        deviceInfo: meta?.deviceInfo
      });

      this.persist();
      return newSnap;
    });
  }

  public adminGetUnifiedTransactions(filters: {
    preset?: string;
    fromDate?: string;
    toDate?: string;
    type?: string; // 'Income' | 'Expense' | 'Refund' | 'all'
    category?: string;
    paymentMethod?: string;
    staff?: string;
    status?: string;
    search?: string;
  }): UnifiedTransaction[] {
    const range = filters.preset && filters.preset !== 'all'
      ? this.resolveFinanceDateRange(filters.preset, filters.fromDate, filters.toDate)
      : filters.fromDate && filters.toDate
      ? { startDate: filters.fromDate, endDate: filters.toDate }
      : null;

    const inRange = (d: string) => (!range ? true : d >= range.startDate && d <= range.endDate);
    const normalizeMethod = (m?: string): 'Cash' | 'UPI' | 'Bank Transfer' | 'Other' => {
      const low = (m || '').toLowerCase();
      if (low === 'cash') return 'Cash';
      if (low === 'upi') return 'UPI';
      if (low.includes('bank') || low.includes('neft') || low.includes('imps') || low.includes('card')) return 'Bank Transfer';
      return 'Other';
    };

    const list: UnifiedTransaction[] = [];

    // 1. Payment records (booking payments, other income, refunds)
    (this.data.paymentRecords || []).forEach((p) => {
      const date = this.toIndiaDateStr(p.recordedAt);
      if (!inRange(date)) return;
      const isRefund = p.paymentStatus === 'refunded' || p.entryType === 'refund';
      const isOther = p.entryType === 'other_income';
      list.push({
        id: p.id,
        transactionCode: p.bookingCode || p.id.slice(-8).toUpperCase(),
        type: isRefund ? 'Refund' : 'Income',
        category: isRefund
          ? 'Booking Refund'
          : isOther
          ? p.category || 'Other Income'
          : (p.bookingSource || '').toLowerCase().includes('walk')
          ? 'Walk-In Revenue'
          : 'Gaming Booking',
        amount: p.amount || 0,
        signedAmount: isRefund ? -(p.amount || 0) : p.amount || 0,
        paymentMethod: normalizeMethod(p.paymentMethod),
        status: isRefund ? 'Refunded' : p.paymentStatus === 'unpaid' ? 'Unpaid' : 'Paid',
        date,
        time: this.toIndiaTime24Str(p.recordedAt),
        timestamp: p.recordedAt,
        createdBy: p.recordedBy || 'Admin',
        description: p.notes || (isOther ? p.category || 'Other Income' : `Booking ${p.bookingCode || ''}`).trim(),
        partyName: p.customerName,
        referenceId: p.referenceNumber || p.bookingCode,
        sourceModule: isRefund ? 'refund' : isOther ? 'other_income' : 'booking_payment'
      });
    });

    // 2. Offline daily revenues
    (this.data.offlineDailyRevenues || []).forEach((e) => {
      if (!inRange(e.date)) return;
      list.push({
        id: e.id,
        transactionCode: `OFF-${e.date.replace(/-/g, '')}`,
        type: 'Income',
        category: 'Walk-In Counter',
        amount: e.amount || 0,
        signedAmount: e.amount || 0,
        paymentMethod: normalizeMethod(e.paymentMethod),
        status: 'Paid',
        date: e.date,
        time: this.toIndiaTime24Str(e.createdAt),
        timestamp: e.createdAt,
        createdBy: e.recordedBy || 'Admin',
        updatedAt: e.updatedAt,
        description: e.note || 'Offline daily counter revenue',
        referenceId: e.id,
        sourceModule: 'offline_revenue'
      });
    });

    // 3. Membership transactions
    (this.data.membershipTransactions || []).forEach((m) => {
      const date = this.toIndiaDateStr(m.createdAt);
      if (!inRange(date) || m.action === 'Cancellation') return;
      list.push({
        id: m.id,
        transactionCode: `MEM-${m.id.slice(-6).toUpperCase()}`,
        type: 'Income',
        category: 'Membership Revenue',
        amount: m.amount || 0,
        signedAmount: m.amount || 0,
        paymentMethod: normalizeMethod(m.paymentMethod || 'upi'),
        status: 'Paid',
        date,
        time: this.toIndiaTime24Str(m.createdAt),
        timestamp: m.createdAt,
        createdBy: m.recordedBy || 'System',
        description: `${m.planName} (${m.action})`,
        partyName: m.customerPhone,
        referenceId: m.membershipId,
        sourceModule: 'membership'
      });
    });

    // 4. Expense records
    (this.data.expenseRecords || []).forEach((e) => {
      if (!inRange(e.date)) return;
      const ps = this.normalizeExpensePaymentStatus(e);
      const txStatus: UnifiedTransaction['status'] =
        e.status === 'voided'
          ? 'Voided'
          : ps === 'pending'
          ? 'Pending'
          : ps === 'unpaid'
          ? 'Unpaid'
          : 'Paid';

      list.push({
        id: e.id,
        transactionCode: e.expenseCode || `EXP-${e.id.slice(-6).toUpperCase()}`,
        type: 'Expense',
        category: e.category,
        amount: e.amount,
        signedAmount: e.status === 'voided' ? 0 : -e.amount,
        paymentMethod: e.paymentMethod,
        status: txStatus,
        date: e.date,
        time: e.time || this.toIndiaTime24Str(e.createdAt),
        timestamp: e.createdAt,
        createdBy: e.addedBy,
        updatedBy: e.updatedBy,
        updatedAt: e.updatedAt,
        description: e.title ? `${e.title}${e.description && e.description !== e.title ? ` — ${e.description}` : ''}` : e.description,
        partyName: e.vendorName,
        referenceId: e.invoiceNumber || e.referenceNumber || e.expenseCode,
        sourceModule: 'expense'
      });
    });

    let filtered = list;
    if (filters.type && filters.type !== 'all') {
      filtered = filtered.filter((t) => t.type.toLowerCase() === filters.type!.toLowerCase());
    }
    if (filters.category && filters.category !== 'all') {
      filtered = filtered.filter((t) => t.category.toLowerCase() === filters.category!.toLowerCase());
    }
    if (filters.paymentMethod && filters.paymentMethod !== 'all') {
      filtered = filtered.filter((t) => t.paymentMethod.toLowerCase() === filters.paymentMethod!.toLowerCase());
    }
    if (filters.staff && filters.staff !== 'all') {
      filtered = filtered.filter((t) => t.createdBy.toLowerCase() === filters.staff!.toLowerCase());
    }
    if (filters.status && filters.status !== 'all') {
      filtered = filtered.filter((t) => t.status.toLowerCase() === filters.status!.toLowerCase());
    }
    if (filters.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      filtered = filtered.filter(
        (t) =>
          t.transactionCode.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          (t.partyName && t.partyName.toLowerCase().includes(q)) ||
          (t.referenceId && t.referenceId.toLowerCase().includes(q)) ||
          t.createdBy.toLowerCase().includes(q)
      );
    }

    return filtered.sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
    });
  }

  // =========================================================================
  // OFFERS & DISCOUNTS MANAGEMENT
  // =========================================================================

  private ensureOffers(): OfferDiscount[] {
    if (!Array.isArray(this.data.offers)) {
      const today = this.getIndiaDateStr();
      const nextYear = `${Number(today.slice(0, 4)) + 1}-12-31`;
      this.data.offers = [
        {
          id: 'offer_welcome10',
          code: 'NITRO10',
          title: '10% Welcome Squad Discount',
          description: 'Save 10% on bookings of ₹300 or more across PS5, Racing Sim, and VR.',
          discountType: 'percentage',
          discountValue: 10,
          minBookingAmount: 300,
          maxDiscountAmount: 200,
          validFrom: '2025-01-01',
          validUntil: nextYear,
          usageLimit: 500,
          usedCount: 0,
          isActive: true,
          createdBy: 'System',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }
      ];
    }
    return this.data.offers;
  }

  public adminGetOffers(): OfferDiscount[] {
    return [...this.ensureOffers()].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  public getPublicOffers(): PublicOffer[] {
    const today = this.getIndiaDateStr();
    return this.ensureOffers()
      .filter((o) => {
        if (!o.isActive || o.isArchived) return false;
        if (o.validFrom && today < o.validFrom) return false;
        if (o.validUntil && today > o.validUntil) return false;
        if (o.usageLimit && o.usedCount >= o.usageLimit) return false;
        return true;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((o) => ({
        id: o.id,
        code: o.code,
        title: o.title,
        description: o.description,
        discountType: o.discountType,
        discountValue: o.discountValue,
        minBookingAmount: o.minBookingAmount,
        maxDiscountAmount: o.maxDiscountAmount,
        applicableExperienceIds: o.applicableExperienceIds,
        validFrom: o.validFrom,
        validUntil: o.validUntil
      }));
  }

  public validateOfferCodeInternal(
    code: string,
    bookingAmount: number,
    experienceId?: string
  ): { valid: boolean; discountAmount: number; offer?: OfferDiscount; message?: string } {
    const clean = code.trim().toUpperCase();
    const offers = this.ensureOffers();
    const offer = offers.find((o) => o.code.toUpperCase() === clean);
    if (!offer || !offer.isActive || offer.isArchived) {
      return { valid: false, discountAmount: 0, message: 'Offer code is invalid or inactive.' };
    }
    const today = this.getIndiaDateStr();
    if (offer.validFrom && today < offer.validFrom) {
      return { valid: false, discountAmount: 0, message: `Offer starts on ${this.formatIndiaDateDisplay(offer.validFrom)}.` };
    }
    if (offer.validUntil && today > offer.validUntil) {
      return { valid: false, discountAmount: 0, message: 'This offer code has expired.' };
    }
    if (offer.usageLimit && offer.usedCount >= offer.usageLimit) {
      return { valid: false, discountAmount: 0, message: 'This offer has reached its usage limit.' };
    }
    if (bookingAmount < (offer.minBookingAmount || 0)) {
      return {
        valid: false,
        discountAmount: 0,
        message: `Minimum booking amount of ₹${offer.minBookingAmount} required for ${offer.code}.`
      };
    }
    if (
      experienceId &&
      offer.applicableExperienceIds &&
      offer.applicableExperienceIds.length > 0 &&
      !offer.applicableExperienceIds.includes(experienceId)
    ) {
      return { valid: false, discountAmount: 0, message: 'Offer does not apply to the selected experience.' };
    }

    let discountAmount = 0;
    if (offer.discountType === 'percentage') {
      discountAmount = Math.round((bookingAmount * offer.discountValue) / 100);
      if (offer.maxDiscountAmount && discountAmount > offer.maxDiscountAmount) {
        discountAmount = offer.maxDiscountAmount;
      }
    } else {
      discountAmount = Math.min(bookingAmount, Math.round(offer.discountValue));
    }

    return { valid: true, discountAmount, offer };
  }

  public async adminCreateOffer(
    payload: {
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
      isActive?: boolean;
    },
    staffUser: User
  ): Promise<OfferDiscount> {
    return await this.mutex.run(async () => {
      const offers = this.ensureOffers();
      const code = payload.code.trim().toUpperCase().replace(/\s+/g, '');
      if (!code || code.length < 3) throw new Error('Offer code must be at least 3 characters.');
      if (offers.some((o) => o.code.toUpperCase() === code)) {
        throw new Error(`Offer code "${code}" already exists.`);
      }
      if (!Number.isFinite(payload.discountValue) || payload.discountValue <= 0) {
        throw new Error('Discount value must be greater than zero.');
      }
      if (payload.discountType === 'percentage' && payload.discountValue > 100) {
        throw new Error('Percentage discount cannot exceed 100%.');
      }

      const cleanExperienceIds = Array.isArray(payload.applicableExperienceIds)
        ? Array.from(new Set(payload.applicableExperienceIds.map((id) => String(id).trim()).filter(Boolean)))
        : [];
      const now = new Date().toISOString();
      const offer: OfferDiscount = {
        id: `offer_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        code,
        title: payload.title.trim(),
        description: payload.description?.trim(),
        discountType: payload.discountType,
        discountValue: payload.discountValue,
        minBookingAmount: Math.max(0, Number(payload.minBookingAmount || 0)),
        maxDiscountAmount: payload.maxDiscountAmount ? Math.max(0, Number(payload.maxDiscountAmount)) : undefined,
        applicableExperienceIds: cleanExperienceIds.length > 0 ? cleanExperienceIds : undefined,
        validFrom: payload.validFrom || this.getIndiaDateStr(),
        validUntil: payload.validUntil,
        usageLimit: payload.usageLimit ? Math.max(1, Number(payload.usageLimit)) : undefined,
        usedCount: 0,
        isActive: payload.isActive !== false,
        createdBy: staffUser.name,
        createdAt: now,
        updatedAt: now
      };

      offers.push(offer);
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'CREATE_OFFER',
        recordType: 'pricing',
        recordId: offer.id,
        newValue: { code: offer.code, discountType: offer.discountType, discountValue: offer.discountValue }
      });

      realtimeHub.broadcast({ type: 'OFFER_UPDATED', timestamp: now, meta: { offerId: offer.id } });
      return offer;
    });
  }

  public async adminToggleOffer(id: string, isActive: boolean, staffUser: User): Promise<OfferDiscount> {
    return await this.mutex.run(async () => {
      const offers = this.ensureOffers();
      const offer = offers.find((o) => o.id === id);
      if (!offer) throw new Error('Offer not found');
      offer.isActive = isActive;
      offer.updatedAt = new Date().toISOString();
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'TOGGLE_OFFER',
        recordType: 'pricing',
        recordId: offer.id,
        newValue: { code: offer.code, isActive }
      });

      realtimeHub.broadcast({ type: 'OFFER_UPDATED', timestamp: offer.updatedAt, meta: { offerId: offer.id } });
      return offer;
    });
  }

  public async adminUpdateOffer(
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
    },
    staffUser: User
  ): Promise<OfferDiscount> {
    return await this.mutex.run(async () => {
      const offers = this.ensureOffers();
      const offer = offers.find((o) => o.id === id);
      if (!offer) throw new Error('Offer not found');

      const oldValue = { ...offer };
      if (typeof payload.code === 'string' && payload.code.trim()) {
        const nextCode = payload.code.trim().toUpperCase().replace(/\s+/g, '');
        if (nextCode.length < 3) throw new Error('Offer code must be at least 3 characters.');
        if (offers.some((o) => o.id !== id && o.code.toUpperCase() === nextCode)) {
          throw new Error(`Offer code "${nextCode}" already exists.`);
        }
        offer.code = nextCode;
      }
      if (typeof payload.title === 'string' && payload.title.trim()) offer.title = payload.title.trim();
      if (payload.description !== undefined) offer.description = payload.description?.trim() || undefined;
      if (payload.discountType === 'percentage' || payload.discountType === 'flat') offer.discountType = payload.discountType;
      if (payload.discountValue !== undefined) {
        const val = Number(payload.discountValue);
        if (!Number.isFinite(val) || val <= 0) throw new Error('Discount value must be greater than zero.');
        if (offer.discountType === 'percentage' && val > 100) throw new Error('Percentage discount cannot exceed 100%.');
        offer.discountValue = val;
      }
      if (payload.minBookingAmount !== undefined) offer.minBookingAmount = Math.max(0, Number(payload.minBookingAmount || 0));
      if (payload.maxDiscountAmount !== undefined) {
        offer.maxDiscountAmount = payload.maxDiscountAmount ? Math.max(0, Number(payload.maxDiscountAmount)) : undefined;
      }
      if (payload.applicableExperienceIds !== undefined) {
        const cleanIds = Array.isArray(payload.applicableExperienceIds)
          ? Array.from(new Set(payload.applicableExperienceIds.map((item) => String(item).trim()).filter(Boolean)))
          : [];
        offer.applicableExperienceIds = cleanIds.length > 0 ? cleanIds : undefined;
      }
      if (typeof payload.validFrom === 'string' && payload.validFrom) offer.validFrom = payload.validFrom;
      if (typeof payload.validUntil === 'string' && payload.validUntil) offer.validUntil = payload.validUntil;
      if (payload.usageLimit !== undefined) {
        offer.usageLimit = payload.usageLimit ? Math.max(1, Number(payload.usageLimit)) : undefined;
      }
      if (typeof payload.isActive === 'boolean') offer.isActive = payload.isActive;
      if (typeof payload.isArchived === 'boolean') {
        offer.isArchived = payload.isArchived;
        if (payload.isArchived) {
          offer.isActive = false;
          offer.archivedAt = new Date().toISOString();
          offer.archivedBy = staffUser.name;
        } else {
          offer.archivedAt = undefined;
          offer.archivedBy = undefined;
        }
      }
      offer.updatedAt = new Date().toISOString();
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'UPDATE_OFFER',
        recordType: 'pricing',
        recordId: offer.id,
        oldValue: { code: oldValue.code, discountValue: oldValue.discountValue, validUntil: oldValue.validUntil, isActive: oldValue.isActive },
        newValue: { code: offer.code, discountValue: offer.discountValue, validUntil: offer.validUntil, isActive: offer.isActive, isArchived: offer.isArchived }
      });

      realtimeHub.broadcast({ type: 'OFFER_UPDATED', timestamp: offer.updatedAt, meta: { offerId: offer.id } });
      return offer;
    });
  }

  public async adminDeleteOffer(id: string, staffUser: User): Promise<boolean> {
    return await this.mutex.run(async () => {
      const offers = this.ensureOffers();
      const offer = offers.find((o) => o.id === id);
      if (!offer) throw new Error('Offer not found');

      // Soft-archive to preserve offer history & completed booking references
      const now = new Date().toISOString();
      offer.isArchived = true;
      offer.isActive = false;
      offer.archivedAt = now;
      offer.archivedBy = staffUser.name;
      offer.updatedAt = now;
      await this.persist();

      await this.recordAudit({
        userId: staffUser.id,
        userName: staffUser.name,
        action: 'ARCHIVE_OFFER',
        recordType: 'pricing',
        recordId: id,
        oldValue: { code: offer.code, isActive: true },
        newValue: { isArchived: true, archivedAt: now }
      });

      realtimeHub.broadcast({ type: 'OFFER_UPDATED', timestamp: now, meta: { offerId: id } });
      return true;
    });
  }

  // =========================================================================
  // ENTERPRISE SECURITY MONITORING, TOTP MFA & BACKUP ENGINE
  // =========================================================================

  private redactSensitive(obj?: Record<string, any>): Record<string, any> | undefined {
    if (!obj || typeof obj !== 'object') return undefined;
    const redacted: Record<string, any> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (/pass|secret|token|cookie|authorization|key/i.test(k)) {
        redacted[k] = '[REDACTED]';
      } else {
        redacted[k] = v;
      }
    }
    return redacted;
  }

  public recordSecurityEvent(
    event: Omit<SecurityEvent, 'id' | 'timestamp' | 'prevHash' | 'integrityHash'>
  ): SecurityEvent {
    this.data.securityEvents = this.data.securityEvents || [];
    const prevHash = this.data.securityEvents[0]?.integrityHash || 'GENESIS';
    const timestamp = new Date().toISOString();
    const id = `sec_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const safeDetails = this.redactSensitive(event.details);
    const chainPayload = JSON.stringify({
      prevHash,
      id,
      timestamp,
      severity: event.severity,
      category: event.category,
      action: event.action,
      actorId: event.actorId || '',
      actorName: event.actorName || '',
      ipAddress: event.ipAddress || '',
      path: event.path || '',
      requestId: event.requestId || '',
      summary: event.summary
    });
    const integrityHash = crypto.createHash('sha256').update(chainPayload).digest('hex');

    const entry: SecurityEvent = {
      id,
      severity: event.severity,
      category: event.category,
      action: event.action,
      actorId: event.actorId,
      actorName: event.actorName,
      ipAddress: event.ipAddress,
      userAgent: event.userAgent ? String(event.userAgent).slice(0, 160) : undefined,
      path: event.path,
      requestId: event.requestId,
      summary: event.summary,
      details: safeDetails,
      prevHash,
      integrityHash,
      timestamp
    };
    this.data.securityEvents.unshift(entry);
    if (this.data.securityEvents.length > 500) {
      this.data.securityEvents = this.data.securityEvents.slice(0, 500);
    }
    this.persist().catch(() => {});
    return entry;
  }

  public async adminStartMfaEnrollment(userId: string): Promise<{
    secret: string;
    otpauthUri: string;
    accountLabel: string;
  }> {
    return await this.mutex.run(async () => {
      const user = this.data.users.find((u) => u.id === userId);
      if (!user) throw new Error('User not found');
      const secret = generateBase32Secret(20);
      user.mfaPendingSecret = encryptSecret(secret);
      user.updatedAt = new Date().toISOString();
      await this.persist();
      const accountLabel = user.email || user.username;
      return {
        secret,
        otpauthUri: buildOtpAuthUri(accountLabel, secret, 'The Nitro Station'),
        accountLabel
      };
    });
  }

  public async adminConfirmMfaEnrollment(
    userId: string,
    totpCode: string
  ): Promise<{ recoveryCodes: string[] }> {
    return await this.mutex.run(async () => {
      const user = this.data.users.find((u) => u.id === userId);
      if (!user || !user.mfaPendingSecret) {
        throw new Error('No pending MFA setup found. Start MFA setup first.');
      }
      const pendingPlain = decryptSecret(user.mfaPendingSecret);
      if (!pendingPlain || !verifyTotpCode(pendingPlain, totpCode, 1)) {
        throw new Error('Invalid 6-digit verification code. Check your authenticator app time and try again.');
      }

      if (!user.salt) user.salt = crypto.randomBytes(16).toString('hex');
      const recoveryCodes = generateRecoveryCodes(8);
      user.mfaSecret = encryptSecret(pendingPlain);
      user.mfaPendingSecret = undefined;
      user.mfaEnabled = true;
      user.mfaEnabledAt = new Date().toISOString();
      user.mfaRecoveryCodeHashes = recoveryCodes.map((c) => hashSecretCode(c, user.salt!));
      user.updatedAt = user.mfaEnabledAt;
      await this.persist();

      this.recordSecurityEvent({
        severity: 'info',
        category: 'mfa',
        action: 'MFA_ENABLED',
        actorId: user.id,
        actorName: user.name,
        summary: `${user.name} enabled TOTP Multi-Factor Authentication.`
      });

      return { recoveryCodes };
    });
  }

  public async adminDisableMfa(
    userId: string,
    currentPassword: string,
    totpOrRecoveryCode: string
  ): Promise<boolean> {
    return await this.mutex.run(async () => {
      const user = this.data.users.find((u) => u.id === userId);
      if (!user || !user.mfaEnabled || !user.mfaSecret) {
        throw new Error('MFA is not currently enabled on this account.');
      }
      if (!user.passwordHash) {
        throw new Error('Password verification unavailable.');
      }
      const pwCheck = await verifyPasswordWithUpgrade(currentPassword, user.passwordHash, user.salt);
      if (!pwCheck.matches) {
        throw new Error('Current password is incorrect.');
      }

      const plainMfaSecret = decryptSecret(user.mfaSecret);
      let codeValid = plainMfaSecret ? verifyTotpCode(plainMfaSecret, totpOrRecoveryCode, 1) : false;
      if (!codeValid && Array.isArray(user.mfaRecoveryCodeHashes) && user.salt) {
        const candidateHash = hashSecretCode(totpOrRecoveryCode, user.salt);
        codeValid = user.mfaRecoveryCodeHashes.some((h) => timingSafeHashEquals(h, candidateHash));
      }
      if (!codeValid) {
        throw new Error('Valid 6-digit authenticator code or recovery code is required to disable MFA.');
      }

      user.mfaEnabled = false;
      user.mfaSecret = undefined;
      user.mfaPendingSecret = undefined;
      user.mfaRecoveryCodeHashes = undefined;
      user.updatedAt = new Date().toISOString();
      await this.persist();

      this.recordSecurityEvent({
        severity: 'warning',
        category: 'mfa',
        action: 'MFA_DISABLED',
        actorId: user.id,
        actorName: user.name,
        summary: `${user.name} disabled TOTP Multi-Factor Authentication.`
      });

      return true;
    });
  }

  public adminRevokeSessionById(sessionId: string, staffUser: User): boolean {
    for (const [token, sess] of this.activeSessions.entries()) {
      if (sess.sessionId === sessionId) {
        this.activeSessions.delete(token);
        this.recordSecurityEvent({
          severity: 'warning',
          category: 'session',
          action: 'SESSION_REVOKED',
          actorId: staffUser.id,
          actorName: staffUser.name,
          summary: `${staffUser.name} remotely revoked active session for ${sess.user.name} (${sess.deviceLabel}).`
        });
        return true;
      }
    }
    return false;
  }

  public adminGetSecurityMonitoringOverview(currentToken?: string): SecurityMonitoringOverview {
    const nowMs = Date.now();
    const last24hMs = nowMs - 24 * 60 * 60 * 1000;
    const events = this.data.securityEvents || [];
    const recent24h = events.filter((e) => new Date(e.timestamp).getTime() >= last24hMs);

    const failedLogins24h = recent24h.filter(
      (e) => e.action === 'FAILED_LOGIN_ATTEMPT' || e.action === 'ACCOUNT_LOCKOUT' || e.action === 'MFA_VERIFICATION_FAILED'
    ).length;
    const rateLimitBlocks24h = recent24h.filter((e) => e.category === 'rate_limit').length;
    const suspiciousEvents24h = recent24h.filter(
      (e) => e.severity === 'high' || e.severity === 'critical' || e.action === 'SUSPICIOUS_NEW_DEVICE_LOGIN'
    ).length;
    const criticalAlertsCount = recent24h.filter((e) => e.severity === 'critical').length;

    const activeSessions: AdminSessionInfo[] = [];
    for (const [token, sess] of this.activeSessions.entries()) {
      if (sess.expiresAt > nowMs) {
        activeSessions.push({
          sessionId: sess.sessionId,
          userId: sess.user.id,
          userName: sess.user.name,
          role: sess.user.role || sess.user.roleId,
          ipAddress: sess.ipAddress,
          deviceLabel: sess.deviceLabel,
          createdAt: new Date(sess.createdAt).toISOString(),
          lastActivityAt: new Date(sess.lastActivityAt).toISOString(),
          expiresAt: new Date(sess.expiresAt).toISOString(),
          isCurrent: Boolean(currentToken && token === currentToken)
        });
      }
    }

    const activeAdmins = (this.data.users || []).filter((u) => u.isActive && u.status !== 'inactive' && u.status !== 'suspended');
    const mfaEnabledCount = activeAdmins.filter((u) => Boolean(u.mfaEnabled)).length;
    const backups = backupManager.listBackups();
    const bootstrapStatus = this.getAdminBootstrapStatus();

    const checks: SecurityMonitoringOverview['checks'] = [
      {
        id: 'admin_credentials',
        label: 'Unique Admin Credentials Claimed',
        status: bootstrapStatus.needsSetup ? 'warn' : 'pass',
        detail: bootstrapStatus.needsSetup
          ? 'First-run admin password setup is pending.'
          : 'Admin passwords are protected with Argon2id (64 MiB, unique random salt) and transparent legacy upgrade.'
      },
      {
        id: 'mfa_adoption',
        label: 'Administrator MFA (TOTP)',
        status: mfaEnabledCount > 0 ? 'pass' : 'warn',
        detail:
          mfaEnabledCount > 0
            ? `${mfaEnabledCount} of ${activeAdmins.length} active staff accounts have TOTP MFA enabled.`
            : 'No administrator has enabled authenticator MFA yet.'
      },
      {
        id: 'rbac_backend',
        label: 'Backend RBAC Enforcement',
        status: 'pass',
        detail: 'All admin, finance, inventory, upload, and booking mutation routes enforce server-side role permissions.'
      },
      {
        id: 'session_hardening',
        label: 'HttpOnly Sessions & Inactivity Expiry',
        status: 'pass',
        detail: `Tokens are held in memory + HttpOnly cookies with ${this.data.securitySettings?.inactivityTimeoutMinutes || 5}-min idle expiry.`
      },
      {
        id: 'rate_limiting',
        label: 'API & Login Rate Limiting',
        status: 'pass',
        detail: 'Sliding-window limits active on auth, booking, lookup, cancellation, and admin APIs.'
      },
      {
        id: 'security_headers',
        label: 'CSP & HTTP Security Headers',
        status: 'pass',
        detail: 'Content-Security-Policy, X-Content-Type-Options, Referrer-Policy, and HSTS active.'
      },
      {
        id: 'backups',
        label: 'Verified Database Backups',
        status: backups.some((b) => b.integrityStatus === 'verified') ? 'pass' : 'warn',
        detail:
          backups.length > 0
            ? `${backups.length} SHA-256 verified snapshot(s) stored in data/backups/.`
            : 'No snapshots recorded yet.'
      }
    ];

    const passedCount = checks.filter((c) => c.status === 'pass').length;
    const postureScore = Math.round((passedCount / checks.length) * 100);
    const status: SecurityMonitoringOverview['status'] =
      criticalAlertsCount > 0 ? 'critical' : postureScore >= 85 ? 'healthy' : 'attention';

    return {
      status,
      postureScore,
      lastAuditAt: new Date().toISOString(),
      activeSessionsCount: activeSessions.length,
      failedLogins24h,
      rateLimitBlocks24h,
      suspiciousEvents24h,
      criticalAlertsCount,
      mfaAdoption: {
        enabledCount: mfaEnabledCount,
        totalActiveAdmins: activeAdmins.length
      },
      activeSessions,
      recentEvents: events.slice(0, 80),
      backupsCount: backups.length,
      latestBackupAt: backups[0]?.createdAt,
      checks
    };
  }

  public adminListBackups(): DatabaseBackupEntry[] {
    return backupManager.listBackups();
  }

  public async adminCreateBackup(reason: string, staffUser: User): Promise<DatabaseBackupEntry> {
    await this.persist();
    const entry = backupManager.createBackup(reason || 'Manual Admin Snapshot', staffUser.name);
    await this.recordAudit({
      userId: staffUser.id,
      userName: staffUser.name,
      action: 'CREATE_DATABASE_BACKUP',
      recordType: 'settings',
      recordId: entry.id,
      newValue: { fileName: entry.fileName, sha256: entry.sha256, sizeBytes: entry.sizeBytes }
    });
    this.recordSecurityEvent({
      severity: 'info',
      category: 'backup',
      action: 'BACKUP_CREATED',
      actorId: staffUser.id,
      actorName: staffUser.name,
      summary: `${staffUser.name} created SHA-256 verified backup (${entry.fileName}).`
    });
    return entry;
  }

  public adminVerifyBackup(backupId: string, staffUser: User) {
    const result = backupManager.verifyBackupIntegrity(backupId);
    this.recordSecurityEvent({
      severity: result.checksumMatch && result.schemaValid ? 'info' : 'critical',
      category: 'backup',
      action: 'BACKUP_INTEGRITY_VERIFIED',
      actorId: staffUser.id,
      actorName: staffUser.name,
      summary: `Backup ${backupId} integrity check: ${result.checksumMatch && result.schemaValid ? 'PASSED' : 'FAILED'}.`
    });
    return result;
  }

  public adminTestRestoreBackup(backupId: string, staffUser: User) {
    const result = backupManager.testRestoreDryRun(backupId);
    this.recordSecurityEvent({
      severity: result.passed ? 'info' : 'critical',
      category: 'backup',
      action: 'BACKUP_DRY_RUN_RESTORE',
      actorId: staffUser.id,
      actorName: staffUser.name,
      summary: `Non-destructive restore test for ${backupId}: ${result.passed ? 'PASSED' : 'FAILED'}.`
    });
    return result;
  }

  public async adminExportAllData(
    startDate: string,
    endDate: string,
    staffUser: User,
    periodLabel?: string
  ) {
    const toISTDateStr = (iso?: string): string => {
      if (!iso) return '';
      if (/^\d{4}-\d{2}-\d{2}$/.test(iso.trim())) return iso.trim();
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return '';
      try {
        return new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Kolkata',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit'
        }).format(d);
      } catch {
        return d.toISOString().slice(0, 10);
      }
    };

    const inRange = (dateOrIso?: string): boolean => {
      const d = toISTDateStr(dateOrIso);
      if (!d) return false;
      return d >= startDate && d <= endDate;
    };

    const redactSensitive = (obj: any, depth = 0): any => {
      if (obj === null || obj === undefined || depth > 4) return obj;
      if (Array.isArray(obj)) return obj.slice(0, 20).map((item) => redactSensitive(item, depth + 1));
      if (typeof obj !== 'object') return obj;
      const sensitiveKey = /password|hash|salt|secret|token|otp|key|cookie|credential|mfa|signature/i;
      const out: Record<string, any> = {};
      for (const [k, v] of Object.entries(obj)) {
        out[k] = sensitiveKey.test(k) ? '[REDACTED]' : redactSensitive(v, depth + 1);
      }
      return out;
    };

    const bookingsRaw = (this.data.bookings || []).filter((b) => inRange(b.date));
    const bookings = bookingsRaw.map((b) => ({
      id: b.id,
      bookingCode: b.bookingCode || '',
      date: b.date,
      startTime: b.startTime || '',
      endTime: b.endTime || '',
      durationMinutes: b.durationMinutes || 0,
      customerName: b.customerName || '',
      customerPhone: b.customerPhone || '',
      customerEmail: b.customerEmail || '',
      experienceName: b.experienceName || '',
      gameName: b.gameName || '',
      stationName: b.stationName || '',
      playersCount: b.playersCount || 1,
      bookingSource: b.bookingSource || b.bookingMethod || 'website',
      status: b.status,
      paymentStatus: b.paymentStatus || '',
      paymentMethod: b.paymentMethod || '',
      gamingTotal: b.pricing?.gamingTotal || 0,
      snacksTotal: b.pricing?.snacksTotal || 0,
      discountAmount: b.pricing?.discountAmount || 0,
      grandTotal: b.pricing?.grandTotal || 0,
      amountPaid: b.amountPaid ?? 0,
      balanceDue: Math.max(0, (b.pricing?.grandTotal || 0) - (b.amountPaid ?? 0)),
      notes: [b.customerNotes, b.staffNotes].filter(Boolean).join(' | '),
      createdAt: b.createdAt || ''
    }));

    const cancellations = bookingsRaw
      .filter((b) => b.status === 'Cancelled' || b.status === 'Rejected' || b.status === 'No-show')
      .map((b) => ({
        bookingCode: b.bookingCode || b.id,
        date: b.date,
        startTime: b.startTime || '',
        customerName: b.customerName || '',
        customerPhone: b.customerPhone || '',
        experienceName: b.experienceName || '',
        status: b.status,
        grandTotal: b.pricing?.grandTotal || 0,
        amountPaid: b.amountPaid ?? 0,
        reason: b.cancellationReason || b.rejectionReason || b.staffNotes || b.customerNotes || '',
        updatedAt: b.updatedAt || b.createdAt || ''
      }));

    const bookingById = new Map((this.data.bookings || []).map((b) => [b.id, b]));
    const payments = (this.data.paymentRecords || [])
      .filter((p) => {
        if (inRange(p.recordedAt)) return true;
        const bk = p.bookingId ? bookingById.get(p.bookingId) : undefined;
        return bk ? inRange(bk.date) : false;
      })
      .map((p) => ({
        id: p.id,
        bookingCode: p.bookingCode || '',
        entryType: p.entryType || 'booking_payment',
        category: p.category || '',
        customerName: p.customerName || '',
        customerPhone: p.customerPhone || '',
        bookingSource: p.bookingSource || '',
        amount: p.amount || 0,
        gamingAmount: p.gamingAmount || 0,
        snacksAmount: p.snacksAmount || 0,
        paymentMethod: p.paymentMethod || '',
        paymentStatus: p.paymentStatus || '',
        referenceNumber: p.referenceNumber || '',
        recordedBy: p.recordedBy || '',
        recordedAt: p.recordedAt || '',
        notes: p.notes || ''
      }));

    const offlineRevenues = (this.data.offlineDailyRevenues || [])
      .filter((e) => inRange(e.date))
      .map((e) => ({
        id: e.id,
        date: e.date,
        amount: e.amount || 0,
        paymentMethod: e.paymentMethod || '',
        note: e.note || '',
        recordedBy: e.recordedBy || '',
        createdAt: e.createdAt || ''
      }));

    const expenses = (this.data.expenseRecords || [])
      .filter((e) => inRange(e.date))
      .map((e) => ({
        id: e.id,
        expenseCode: e.expenseCode || '',
        date: e.date,
        time: e.time || '',
        category: e.category || '',
        title: e.title || '',
        description: e.description || '',
        vendorName: e.vendorName || '',
        invoiceNumber: e.invoiceNumber || '',
        amount: e.amount || 0,
        paymentMethod: e.paymentMethod || '',
        paymentStatus: e.paymentStatus || 'paid',
        referenceNumber: e.referenceNumber || '',
        status: e.status || 'active',
        addedBy: e.addedBy || '',
        notes: e.notes || '',
        createdAt: e.createdAt || ''
      }));

    const recurringExpenses = (this.data.recurringExpenses || []).map((r) => ({
      id: r.id,
      title: r.title || '',
      category: r.category || '',
      vendorName: r.vendorName || '',
      expectedAmount: r.expectedAmount || 0,
      dueDayOfMonth: r.dueDayOfMonth || 1,
      paymentMethod: r.paymentMethod || '',
      isActive: r.isActive !== false,
      lastPaidMonth: r.lastPaidMonth || '',
      lastPaidAmount: r.lastPaidAmount || 0,
      notes: r.notes || ''
    }));

    const dailyClosings = (this.data.dailyClosingRecords || [])
      .filter((c) => inRange(c.closingDate))
      .map((c) => ({
        closingDate: c.closingDate,
        status: c.status,
        totalBookings: c.totalBookings || 0,
        completedBookings: c.completedBookings || 0,
        cancelledBookings: c.cancelledBookings || 0,
        gamingRevenue: c.gamingRevenue || 0,
        snackRevenue: c.snackRevenue || 0,
        offlineRevenue: c.offlineRevenue || 0,
        grossRevenue: c.grossRevenue || 0,
        refunds: c.refunds || 0,
        netRevenue: c.netRevenue || 0,
        cashCollected: c.cashCollected || 0,
        upiCollected: c.upiCollected || 0,
        totalExpenses: c.totalExpenses || 0,
        expectedCash: c.expectedCash || 0,
        actualCash: c.actualCash || 0,
        cashDifference: c.cashDifference || 0,
        expectedUpi: c.expectedUpi || 0,
        recordedUpi: c.recordedUpi || 0,
        upiDifference: c.upiDifference || 0,
        closedBy: c.closedBy || '',
        closedAt: c.closedAt || ''
      }));

    // Explicit allowlist: NEVER include passwordHash, passwordSalt, securityQuestion, securityAnswerHash, securityAnswerSalt
    const customers = (this.data.customers || []).map((c) => ({
      id: c.id,
      name: c.name || '',
      phone: c.phone || '',
      email: c.email || '',
      membershipPlanName: c.membershipPlanName || '',
      membershipExpiryDate: c.membershipExpiryDate || '',
      nitroCredits: c.nitroCredits || 0,
      lifetimeCredits: c.lifetimeCredits || 0,
      totalBookings: c.totalBookings || 0,
      completedBookings: c.completedBookings || 0,
      cancelledBookings: c.cancelledBookings || 0,
      totalSpent: c.totalSpent || 0,
      referralCode: c.referralCode || '',
      firstVisit: c.firstVisit || '',
      lastVisit: c.lastVisit || '',
      createdAt: c.createdAt || ''
    }));

    const waitlist = (this.data.waitlistEntries || [])
      .filter((w) => inRange(w.date) || inRange(w.createdAt))
      .map((w) => ({
        id: w.id,
        date: w.date,
        preferredTime: w.preferredTime || '',
        durationMinutes: w.durationMinutes || 0,
        playersCount: w.playersCount || 1,
        customerName: w.customerName || '',
        customerPhone: w.customerPhone || '',
        experienceName: w.experienceName || '',
        gameName: w.gameName || '',
        status: w.status,
        notes: w.notes || '',
        createdAt: w.createdAt || ''
      }));

    const stockMovements = (this.data.stockMovements || [])
      .filter((m) => inRange(m.timestamp))
      .map((m) => ({
        id: m.id,
        timestamp: m.timestamp,
        productName: m.productName || '',
        movementType: m.movementType,
        quantity: m.quantity || 0,
        previousStock: m.previousStock ?? 0,
        newStock: m.newStock ?? 0,
        bookingCode: m.bookingCode || '',
        reason: m.reason || '',
        recordedBy: m.recordedBy || ''
      }));

    const inventory = (this.data.snacksAndBeverages || []).map((s) => ({
      id: s.id,
      name: s.name || '',
      category: s.category || '',
      price: s.price || 0,
      stockQuantity: (s as any).stockQuantity ?? (s as any).stock ?? 0,
      lowStockThreshold: (s as any).lowStockThreshold ?? 0,
      isAvailable: s.isAvailable !== false
    }));

    const referrals = (this.data.referrals || [])
      .filter((r) => inRange(r.registeredAt) || inRange(r.rewardedAt))
      .map((r) => ({
        id: r.id,
        registeredAt: r.registeredAt || '',
        referrerName: r.referrerName || '',
        referrerPhone: r.referrerPhone || '',
        referrerCode: r.referrerCode || '',
        referredName: r.referredName || '',
        referredPhone: r.referredPhone || '',
        status: r.status,
        referrerCreditsEarned: r.referrerCreditsEarned || 0,
        referredCreditsEarned: r.referredCreditsEarned || 0,
        rewardedAt: r.rewardedAt || ''
      }));

    const maintenanceTickets = (this.data.maintenanceTickets || [])
      .filter((t) => inRange(t.reportedAt) || inRange(t.resolvedAt))
      .map((t) => ({
        id: t.id,
        stationName: t.stationName || '',
        experienceName: t.experienceName || '',
        problem: t.problem || '',
        description: t.description || '',
        priority: t.priority,
        status: t.status,
        reportedBy: t.reportedBy || '',
        reportedAt: t.reportedAt || '',
        resolvedBy: t.resolvedBy || '',
        resolvedAt: t.resolvedAt || '',
        resolutionNotes: t.resolutionNotes || ''
      }));

    const auditLogs = (this.data.auditLogs || [])
      .filter((l) => inRange(l.timestamp))
      .map((l) => ({
        id: l.id,
        timestamp: l.timestamp,
        userName: l.userName || '',
        action: l.action || '',
        recordType: l.recordType || l.entityType || '',
        recordId: l.recordId || l.entityId || '',
        reason: l.reason || '',
        details: l.details ? redactSensitive(l.details) : ''
      }));

    const validBookings = bookings.filter((b) => b.status !== 'Cancelled' && b.status !== 'Rejected');
    const activeExpenses = expenses.filter((e) => e.status !== 'voided');
    const gamingRevenue = validBookings.reduce((s, b) => s + (b.gamingTotal || 0), 0);
    const snacksRevenue = validBookings.reduce((s, b) => s + (b.snacksTotal || 0), 0);
    const discountsTotal = validBookings.reduce((s, b) => s + (b.discountAmount || 0), 0);
    const offlineRevenueTotal = offlineRevenues.reduce((s, e) => s + (e.amount || 0), 0);
    const grossPaymentsCollected = payments
      .filter((p) => p.entryType !== 'refund' && p.paymentStatus !== 'refunded')
      .reduce((s, p) => s + (p.amount || 0), 0);
    const refundsTotal = payments
      .filter((p) => p.entryType === 'refund' || p.paymentStatus === 'refunded')
      .reduce((s, p) => s + (p.amount || 0), 0);
    const expensesTotal = activeExpenses.reduce((s, e) => s + (e.amount || 0), 0);
    const grossRevenue = gamingRevenue + snacksRevenue + offlineRevenueTotal;
    const netRevenue = grossRevenue - discountsTotal - refundsTotal;
    const netProfitLoss = netRevenue - expensesTotal;

    const summary = {
      periodLabel: periodLabel || `${startDate} to ${endDate}`,
      startDate,
      endDate,
      generatedAt: new Date().toISOString(),
      generatedBy: staffUser.name,
      timezone: 'Asia/Kolkata (IST)',
      totalBookings: bookings.length,
      completedBookings: bookings.filter((b) => b.status === 'Completed').length,
      cancelledBookings: bookings.filter((b) => b.status === 'Cancelled' || b.status === 'Rejected').length,
      noShowBookings: bookings.filter((b) => b.status === 'No-show').length,
      gamingRevenue,
      snacksRevenue,
      offlineRevenueTotal,
      grossRevenue,
      discountsTotal,
      refundsTotal,
      netRevenue,
      grossPaymentsCollected,
      expensesTotal,
      netProfitLoss,
      totalCustomers: customers.length,
      newCustomersInRange: customers.filter((c) => inRange(c.createdAt) || inRange(c.firstVisit)).length,
      paymentsCount: payments.length,
      offlineEntriesCount: offlineRevenues.length,
      expensesCount: expenses.length,
      recurringBillsCount: recurringExpenses.length,
      dailyClosingsCount: dailyClosings.length,
      cancellationsCount: cancellations.length,
      waitlistCount: waitlist.length,
      stockMovementsCount: stockMovements.length,
      inventoryItemsCount: inventory.length,
      referralsCount: referrals.length,
      maintenanceTicketsCount: maintenanceTickets.length,
      auditLogsCount: auditLogs.length
    };

    await this.recordAudit({
      userId: staffUser.id,
      userName: staffUser.name,
      action: 'ADMIN_EXPORT_ALL_DATA',
      recordType: 'settings',
      newValue: {
        startDate,
        endDate,
        periodLabel: summary.periodLabel,
        bookings: summary.totalBookings,
        payments: summary.paymentsCount,
        expenses: summary.expensesCount
      }
    });

    return {
      summary,
      bookings,
      payments,
      offlineRevenues,
      expenses,
      recurringExpenses,
      dailyClosings,
      customers,
      cancellations,
      waitlist,
      stockMovements,
      inventory,
      referrals,
      maintenanceTickets,
      auditLogs
    };
  }
}

export const db = new CentralDatabase();


