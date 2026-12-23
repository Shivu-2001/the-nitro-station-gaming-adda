import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BarChart3,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  CheckSquare,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  Globe,
  Image as ImageIcon,
  IndianRupee,
  Lock,
  Megaphone,
  MousePointerClick,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Square,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import {
  AdCampaign,
  AdChannel,
  AdFormatType,
  AdMonetizationConfig,
  AdPlacementId,
  AdRevenueRecord,
  AdSenseApprovalStatus,
  AdminAdsOverview,
  SponsorTier
} from '../../../shared/types';
import { adminApi } from '../../services/api';
import { formatDateIN } from '../../utils/financeExport';
import { AdPreviewModal } from './AdPreviewModal';
import { AdDeleteConfirmModal, DeleteModalTarget } from './AdDeleteConfirmModal';
import { HoldToConfirmButton } from '../ui/hold-to-confirm-button';

type AdsSubTab = 'live' | 'analytics' | 'campaigns' | 'adsense' | 'revenue';

const PLACEMENT_OPTIONS: Array<{ id: AdPlacementId; label: string; hint: string }> = [
  {
    id: 'featured_partners',
    label: 'Featured Partners Showcase',
    hint: 'Primary sponsor showcase section between Arena Tour & Pricing'
  },
  {
    id: 'below_games_banner',
    label: 'Below Games Library Banner',
    hint: 'Horizontal editorial banner directly under Games Collection'
  },
  {
    id: 'between_store_and_pricing',
    label: 'Between Arena Tour & Pricing',
    hint: 'Divider placement positioned safely before Pricing & Plans'
  },
  {
    id: 'above_location_banner',
    label: 'Above Location & Footer Banner',
    hint: 'Low-distraction placement above the Hubli venue & map section'
  },
  {
    id: 'games_catalogue_footer',
    label: 'Full Games Catalogue Footer',
    hint: 'Bottom banner on the full searchable Games Library page'
  }
];

const PUBLISHER_ID_REGEX = /^ca-pub-\d{16}$/;
const AD_SLOT_ID_REGEX = /^\d{6,20}$/;

const MAX_REVENUE_AMOUNT = 100_000_000;

const CAMPAIGN_FIELD_LABELS: Record<string, string> = {
  sponsorName: 'Sponsor / Brand Name',
  title: 'Campaign Headline',
  description: 'Campaign Description',
  destinationUrl: 'Destination URL',
  adSlotId: 'AdSense Slot ID',
  logoUrl: 'Sponsor Logo',
  bannerUrl: 'Campaign Banner',
  startDate: 'Start Date',
  endDate: 'End Date',
  priority: 'Display Priority',
  revenueAmount: 'Contracted Revenue',
  isActive: 'Campaign Active'
};

const ADSENSE_FIELD_LABELS: Record<string, string> = {
  publisherId: 'Google AdSense Publisher ID',
  adsenseApprovalStatus: 'Approval Status',
  partnerInquiryCta: 'Sponsor Inquiry Headline',
  slot_featured_partners: 'Featured Partners Slot ID',
  slot_below_games_banner: 'Below Games Library Slot ID',
  slot_between_store_and_pricing: 'Between Arena Tour & Pricing Slot ID',
  slot_above_location_banner: 'Above Location Banner Slot ID',
  slot_games_catalogue_footer: 'Games Catalogue Footer Slot ID'
};

const REVENUE_FIELD_LABELS: Record<string, string> = {
  sponsorName: 'Sponsor / Brand Name',
  amount: 'Amount (INR)',
  receivedDate: 'Received Date'
};

function formatMissingFieldsSummary(
  errors: Record<string, string>,
  labels: Record<string, string>
): string {
  const keys = Object.keys(errors);
  if (keys.length === 0) return '';
  const names = keys.map((k) => labels[k] || k);
  const countLabel = keys.length === 1 ? '1 field needs attention' : `${keys.length} fields need attention`;
  return `Cannot submit yet — ${countLabel}: ${names.join(', ')}.`;
}

function isValidExternalHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'https://' || trimmed === 'http://') return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password) return false;
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

function isValidCreativeAssetUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/ad-creatives/')) return true;
  return isValidExternalHttpUrl(trimmed);
}

const INPUT_BASE_CLASS =
  'rounded-lg border bg-white text-[#0F172A] placeholder:text-slate-500 transition-colors focus:outline-none';
const INPUT_NORMAL_CLASS = 'border-slate-300 focus:border-[#EAB308] focus:ring-2 focus:ring-[#FACC15]/25';
const INPUT_ERROR_CLASS =
  'border-rose-500 bg-rose-50/70 ring-1 ring-rose-500/30 focus:border-rose-500';

const PLACEMENT_LABEL_MAP: Record<string, string> = PLACEMENT_OPTIONS.reduce(
  (acc, item) => {
    acc[item.id] = item.label;
    return acc;
  },
  {} as Record<string, string>
);

function getTodayIso(): string {
  const now = new Date();
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
  return new Date(istMs).toISOString().slice(0, 10);
}

function getDatePlusDaysIso(days: number): string {
  const now = new Date();
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000 + days * 86400000;
  return new Date(istMs).toISOString().slice(0, 10);
}

function addDaysToIso(baseIso: string, days: number): string {
  const parsed = Date.parse(`${baseIso}T00:00:00Z`);
  if (!Number.isFinite(parsed)) return getDatePlusDaysIso(days);
  return new Date(parsed + days * 86400000).toISOString().slice(0, 10);
}

function getDaysRemaining(endDate: string, todayIso: string): number {
  const endMs = Date.parse(`${endDate}T00:00:00Z`);
  const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
  if (!Number.isFinite(endMs) || !Number.isFinite(todayMs)) return 0;
  return Math.max(0, Math.round((endMs - todayMs) / 86400000));
}

function formatInr(amount: number): string {
  return `₹${Math.round(Number(amount || 0)).toLocaleString('en-IN')}`;
}

function getCampaignScheduleStatus(
  campaign: AdCampaign,
  todayIso: string
): 'live' | 'scheduled' | 'paused' | 'ended' {
  if (campaign.endDate < todayIso) return 'ended';
  if (!campaign.isActive) return 'paused';
  if (campaign.startDate > todayIso) return 'scheduled';
  return 'live';
}

function buildCampaignUpdatePayload(
  c: AdCampaign,
  overrides: Partial<AdCampaign> = {}
): Partial<AdCampaign> {
  const merged = { ...c, ...overrides };
  const rawDest = (merged.destinationUrl || '').trim();
  const normalizedDest =
    merged.channel === 'google_adsense' && (!rawDest || rawDest === 'https://' || rawDest === 'http://')
      ? undefined
      : rawDest || undefined;

  return {
    channel: merged.channel,
    placement: merged.placement,
    sponsorName: merged.sponsorName.trim(),
    title: merged.title.trim(),
    tagline: merged.tagline?.trim() || undefined,
    description: merged.description.trim(),
    ctaLabel: merged.ctaLabel?.trim() || 'Visit Partner',
    destinationUrl: normalizedDest,
    logoUrl: merged.logoUrl?.trim() || undefined,
    bannerUrl: merged.bannerUrl?.trim() || undefined,
    tier: merged.tier,
    adSlotId: merged.channel === 'google_adsense' ? merged.adSlotId?.trim() : undefined,
    adFormat: merged.adFormat || 'responsive',
    startDate: merged.startDate,
    endDate: merged.endDate,
    isActive: merged.isActive,
    priority: Number(merged.priority ?? 10),
    revenueAmount: Number(merged.revenueAmount ?? 0),
    billingStatus: merged.billingStatus || 'pending',
    contractNotes: merged.contractNotes?.trim() || undefined
  };
}

interface CampaignFormState {
  id?: string;
  channel: AdChannel;
  placement: AdPlacementId;
  sponsorName: string;
  title: string;
  tagline: string;
  description: string;
  ctaLabel: string;
  destinationUrl: string;
  logoUrl: string;
  bannerUrl: string;
  tier: SponsorTier;
  adSlotId: string;
  adFormat: AdFormatType;
  startDate: string;
  endDate: string;
  isActive: boolean;
  priority: number;
  revenueAmount: string;
  billingStatus: 'pending' | 'invoiced' | 'paid';
  contractNotes: string;
}

function createEmptyCampaignForm(): CampaignFormState {
  return {
    channel: 'direct_sponsor',
    placement: 'featured_partners',
    sponsorName: '',
    title: '',
    tagline: '',
    description: '',
    ctaLabel: 'Visit Partner',
    destinationUrl: 'https://',
    logoUrl: '',
    bannerUrl: '',
    tier: 'featured',
    adSlotId: '',
    adFormat: 'responsive',
    startDate: getTodayIso(),
    endDate: getDatePlusDaysIso(30),
    isActive: true,
    priority: 10,
    revenueAmount: '0',
    billingStatus: 'pending',
    contractNotes: ''
  };
}

export const AdminAdvertising: React.FC = () => {
  const [subTab, setSubTab] = useState<AdsSubTab>('analytics');
  const [overview, setOverview] = useState<AdminAdsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    id: number;
    type: 'success' | 'error';
    title: string;
    text: string;
  } | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [channelFilter, setChannelFilter] = useState<'all' | AdChannel>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'live' | 'scheduled' | 'paused' | 'ended'>('all');
  const [liveSearchQuery, setLiveSearchQuery] = useState('');
  const [livePlacementFilter, setLivePlacementFilter] = useState<'all' | AdPlacementId>('all');

  // Bulk selection, preview, and delete confirmation modals
  const [selectedCampaignIds, setSelectedCampaignIds] = useState<string[]>([]);
  const [previewCampaign, setPreviewCampaign] = useState<AdCampaign | null>(null);
  const [deleteModalTarget, setDeleteModalTarget] = useState<DeleteModalTarget | null>(null);
  const [quickActionBusyId, setQuickActionBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  // Campaign Modal
  const [campaignModalOpen, setCampaignModalOpen] = useState(false);
  const [campaignForm, setCampaignForm] = useState<CampaignFormState>(createEmptyCampaignForm);
  const [uploadingField, setUploadingField] = useState<'logo' | 'banner' | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);

  // Inline Revenue Delete Confirmation

  // AdSense Config Draft
  const [configDraft, setConfigDraft] = useState<AdMonetizationConfig | null>(null);

  // Per-column live form validation & submit error state
  const [campaignTouched, setCampaignTouched] = useState<Record<string, boolean>>({});
  const [campaignSubmitAttempted, setCampaignSubmitAttempted] = useState(false);
  const [campaignSubmitError, setCampaignSubmitError] = useState<string | null>(null);
  const [adsenseTouched, setAdsenseTouched] = useState<Record<string, boolean>>({});
  const [adsenseSubmitAttempted, setAdsenseSubmitAttempted] = useState(false);
  const [adsenseSubmitError, setAdsenseSubmitError] = useState<string | null>(null);
  const [revenueTouched, setRevenueTouched] = useState<Record<string, boolean>>({});
  const [revenueSubmitAttempted, setRevenueSubmitAttempted] = useState(false);
  const [revenueSubmitError, setRevenueSubmitError] = useState<string | null>(null);
  const campaignFormRef = useRef<HTMLFormElement | null>(null);
  const adsenseFormRef = useRef<HTMLFormElement | null>(null);
  const revenueFormRef = useRef<HTMLFormElement | null>(null);

  // Revenue Entry Form
  const [revenueForm, setRevenueForm] = useState<{
    campaignId: string;
    sponsorName: string;
    amount: string;
    paymentMethod: AdRevenueRecord['paymentMethod'];
    invoiceRef: string;
    receivedDate: string;
    status: AdRevenueRecord['status'];
    notes: string;
  }>({
    campaignId: '',
    sponsorName: '',
    amount: '',
    paymentMethod: 'UPI',
    invoiceRef: '',
    receivedDate: getTodayIso(),
    status: 'paid',
    notes: ''
  });

  const todayIso = useMemo(() => getTodayIso(), []);

  const showToast = useCallback(
    (type: 'success' | 'error', text: string, title?: string) => {
      setFeedback({
        id: Date.now(),
        type,
        title: title || (type === 'success' ? 'Action Confirmed' : 'Submission Problem'),
        text
      });
    },
    []
  );

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminApi.getAdsOverview();
      setOverview(data);
      setConfigDraft(data.config);
    } catch (err: any) {
      showToast('error', err.message || 'Failed to load advertising module', 'Load Failed');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 6500);
    return () => clearTimeout(t);
  }, [feedback]);

  const liveCampaigns = useMemo(() => {
    if (!overview) return [];
    return overview.campaigns
      .filter((c) => getCampaignScheduleStatus(c, todayIso) === 'live')
      .sort((a, b) => {
        const prioDiff = (b.priority ?? 10) - (a.priority ?? 10);
        if (prioDiff !== 0) return prioDiff;
        return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
      });
  }, [overview, todayIso]);

  const filteredLiveCampaigns = useMemo(() => {
    const q = liveSearchQuery.trim().toLowerCase();
    return liveCampaigns.filter((c) => {
      if (livePlacementFilter !== 'all' && c.placement !== livePlacementFilter) return false;
      if (q) {
        const hay = `${c.sponsorName} ${c.title} ${c.placement} ${c.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [liveCampaigns, livePlacementFilter, liveSearchQuery]);

  const liveInventoryStats = useMemo(() => {
    const directCount = liveCampaigns.filter((c) => c.channel === 'direct_sponsor').length;
    const adsenseCount = liveCampaigns.filter((c) => c.channel === 'google_adsense').length;
    const expiringSoonCount = liveCampaigns.filter(
      (c) => getDaysRemaining(c.endDate, todayIso) <= 7
    ).length;
    const coveredPlacementsCount = new Set(liveCampaigns.map((c) => c.placement)).size;
    return { directCount, adsenseCount, expiringSoonCount, coveredPlacementsCount };
  }, [liveCampaigns, todayIso]);

  const filteredCampaigns = useMemo(() => {
    if (!overview) return [];
    const q = searchQuery.trim().toLowerCase();
    return overview.campaigns
      .filter((c) => {
        if (channelFilter !== 'all' && c.channel !== channelFilter) return false;
        const sched = getCampaignScheduleStatus(c, todayIso);
        if (statusFilter !== 'all' && sched !== statusFilter) return false;
        if (q) {
          const hay = `${c.sponsorName} ${c.title} ${c.placement} ${c.description}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.priority ?? 10) - (a.priority ?? 10));
  }, [overview, searchQuery, channelFilter, statusFilter, todayIso]);

  useEffect(() => {
    if (!overview) return;
    const existingIds = new Set(overview.campaigns.map((c) => c.id));
    setSelectedCampaignIds((prev) => {
      const next = prev.filter((id) => existingIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [overview]);

  const focusFirstHighlightedField = useCallback((formEl: HTMLFormElement | null, fieldName: string) => {
    if (!formEl) return;
    window.requestAnimationFrame(() => {
      const target = formEl.querySelector<HTMLElement>(`[data-field="${fieldName}"]`);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target.focus();
      }
    });
  }, []);

  const isSavedAdSenseApprovedAndEnabled = useMemo(() => {
    const cfg = overview?.config;
    if (!cfg) return false;
    return (
      Boolean(cfg.adsenseEnabled) &&
      cfg.adsenseApprovalStatus === 'approved' &&
      PUBLISHER_ID_REGEX.test((cfg.publisherId || '').trim())
    );
  }, [overview]);

  const campaignFieldErrors = useMemo(() => {
    const errors: Record<string, string> = {};
    const sponsorTrimmed = campaignForm.sponsorName.trim();
    if (!sponsorTrimmed) {
      errors.sponsorName = 'Sponsor / brand name is required.';
    } else if (sponsorTrimmed.length < 2) {
      errors.sponsorName = 'Sponsor / brand name must be at least 2 characters.';
    } else if (sponsorTrimmed.length > 100) {
      errors.sponsorName = 'Sponsor / brand name must be 100 characters or fewer.';
    }

    const titleTrimmed = campaignForm.title.trim();
    if (!titleTrimmed) {
      errors.title = 'Campaign headline is required.';
    } else if (titleTrimmed.length < 3) {
      errors.title = 'Campaign headline must be at least 3 characters.';
    } else if (titleTrimmed.length > 120) {
      errors.title = 'Campaign headline must be 120 characters or fewer.';
    }

    const descTrimmed = campaignForm.description.trim();
    if (!descTrimmed) {
      errors.description = 'Campaign description is required.';
    } else if (descTrimmed.length < 8) {
      errors.description = 'Campaign description must be at least 8 characters.';
    } else if (descTrimmed.length > 360) {
      errors.description = 'Campaign description must be 360 characters or fewer.';
    }

    if (campaignForm.channel === 'direct_sponsor') {
      if (!isValidExternalHttpUrl(campaignForm.destinationUrl)) {
        errors.destinationUrl = 'Enter a valid https:// sponsor URL.';
      }
    } else {
      const destTrimmed = campaignForm.destinationUrl.trim();
      if (
        destTrimmed &&
        destTrimmed !== 'https://' &&
        destTrimmed !== 'http://' &&
        !isValidExternalHttpUrl(destTrimmed)
      ) {
        errors.destinationUrl = 'Enter a valid https:// URL or leave blank.';
      }
      if (!AD_SLOT_ID_REGEX.test(campaignForm.adSlotId.trim())) {
        errors.adSlotId = 'Enter a valid 6–20 digit AdSense Slot ID.';
      }
      if (campaignForm.isActive && !isSavedAdSenseApprovedAndEnabled) {
        errors.isActive =
          'Google AdSense must be Approved & Enabled with a valid Publisher ID before activating an AdSense campaign. Uncheck Campaign Active to save as Paused.';
      }
    }
    if (!isValidCreativeAssetUrl(campaignForm.logoUrl)) {
      errors.logoUrl = 'Enter a valid https:// image URL or upload a logo.';
    }
    if (!isValidCreativeAssetUrl(campaignForm.bannerUrl)) {
      errors.bannerUrl = 'Enter a valid https:// image URL or upload a banner.';
    }
    if (!campaignForm.startDate) {
      errors.startDate = 'Start date is required.';
    }
    if (!campaignForm.endDate) {
      errors.endDate = 'End date is required.';
    } else if (campaignForm.startDate && campaignForm.endDate < campaignForm.startDate) {
      errors.endDate = 'End date cannot be earlier than start date.';
    }
    if (
      !Number.isFinite(Number(campaignForm.priority)) ||
      Number(campaignForm.priority) < 0 ||
      Number(campaignForm.priority) > 100
    ) {
      errors.priority = 'Priority must be between 0 and 100.';
    }
    const revAmount = Number(campaignForm.revenueAmount);
    if (
      campaignForm.revenueAmount.trim() !== '' &&
      (!Number.isFinite(revAmount) || revAmount < 0 || revAmount > MAX_REVENUE_AMOUNT)
    ) {
      errors.revenueAmount =
        revAmount > MAX_REVENUE_AMOUNT
          ? 'Revenue amount exceeds the maximum allowed limit.'
          : 'Revenue amount cannot be negative.';
    }
    return errors;
  }, [campaignForm, isSavedAdSenseApprovedAndEnabled]);

  const adsenseFieldErrors = useMemo(() => {
    const errors: Record<string, string> = {};
    if (!configDraft) return errors;

    const pubTrimmed = (configDraft.publisherId || '').trim();
    const pubValid = PUBLISHER_ID_REGEX.test(pubTrimmed);

    if (pubTrimmed && !pubValid) {
      errors.publisherId = 'Must match ca-pub- followed by exactly 16 digits.';
    } else if (
      !pubTrimmed &&
      (configDraft.adsenseApprovalStatus === 'approved' || configDraft.adsenseEnabled)
    ) {
      errors.publisherId = 'Publisher ID (ca-pub-XXXXXXXXXXXXXXXX) is required when Approved.';
    }

    if (configDraft.adsenseEnabled && configDraft.adsenseApprovalStatus !== 'approved') {
      errors.adsenseApprovalStatus = 'Status must be Approved to enable live AdSense delivery.';
    }

    if (!configDraft.partnerInquiryCta.trim()) {
      errors.partnerInquiryCta = 'Inquiry headline cannot be empty.';
    }

    for (const p of PLACEMENT_OPTIONS) {
      const slot = configDraft.placements[p.id];
      if (!slot) continue;
      const trimmed = (slot.adSlotId || '').trim();
      const validSlot = AD_SLOT_ID_REGEX.test(trimmed);
      if (slot.enabled && !validSlot) {
        errors[`slot_${p.id}`] = 'Enter a valid 6–20 digit Ad Slot ID for this enabled placement.';
      } else if (!slot.enabled && trimmed && !validSlot) {
        errors[`slot_${p.id}`] = 'Ad Slot ID must be 6–20 digits only.';
      }
    }

    return errors;
  }, [configDraft]);

  const revenueFieldErrors = useMemo(() => {
    const errors: Record<string, string> = {};
    const sponsorTrimmed = revenueForm.sponsorName.trim();
    if (!sponsorTrimmed) {
      errors.sponsorName = 'Sponsor / brand name is required.';
    } else if (sponsorTrimmed.length < 2) {
      errors.sponsorName = 'Sponsor / brand name must be at least 2 characters.';
    } else if (sponsorTrimmed.length > 100) {
      errors.sponsorName = 'Sponsor / brand name must be 100 characters or fewer.';
    }

    const amt = Number(revenueForm.amount);
    if (!revenueForm.amount.trim() || !Number.isFinite(amt) || amt <= 0) {
      errors.amount = 'Enter a valid amount greater than ₹0.';
    } else if (amt > MAX_REVENUE_AMOUNT) {
      errors.amount = 'Amount exceeds the maximum allowed limit.';
    }
    if (!revenueForm.receivedDate) {
      errors.receivedDate = 'Received date is required.';
    }
    return errors;
  }, [revenueForm]);

  const getCampaignError = (field: string): string | undefined => {
    const err = campaignFieldErrors[field];
    if (!err) return undefined;
    if (field === 'isActive') return err;
    return campaignSubmitAttempted || campaignTouched[field] ? err : undefined;
  };

  const getAdsenseError = (field: string): string | undefined => {
    // Show format errors immediately while typing, and required errors on blur/toggle/submit
    const err = adsenseFieldErrors[field];
    if (!err) return undefined;
    if (adsenseSubmitAttempted || adsenseTouched[field]) return err;
    if (field === 'publisherId' && configDraft?.publisherId.trim()) return err;
    if (field.startsWith('slot_')) {
      const pid = field.replace('slot_', '') as AdPlacementId;
      const slot = configDraft?.placements[pid];
      if (slot?.enabled || slot?.adSlotId?.trim()) return err;
    }
    return undefined;
  };

  const getRevenueError = (field: string): string | undefined =>
    revenueSubmitAttempted || revenueTouched[field] ? revenueFieldErrors[field] : undefined;

  const markCampaignTouched = (field: string) => {
    setCampaignTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
    if (campaignSubmitError) setCampaignSubmitError(null);
  };

  const markAdsenseTouched = (field: string) => {
    setAdsenseTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
    if (adsenseSubmitError) setAdsenseSubmitError(null);
  };

  const markRevenueTouched = (field: string) => {
    setRevenueTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
    if (revenueSubmitError) setRevenueSubmitError(null);
  };

  const openCreateCampaign = () => {
    setCampaignForm(createEmptyCampaignForm());
    setCampaignTouched({});
    setCampaignSubmitAttempted(false);
    setCampaignSubmitError(null);
    setCampaignModalOpen(true);
  };

  const openEditCampaign = (c: AdCampaign) => {
    setCampaignForm({
      id: c.id,
      channel: c.channel,
      placement: c.placement,
      sponsorName: c.sponsorName,
      title: c.title,
      tagline: c.tagline || '',
      description: c.description,
      ctaLabel: c.ctaLabel || 'Visit Partner',
      destinationUrl: c.destinationUrl || (c.channel === 'direct_sponsor' ? 'https://' : ''),
      logoUrl: c.logoUrl || '',
      bannerUrl: c.bannerUrl || '',
      tier: c.tier,
      adSlotId: c.adSlotId || '',
      adFormat: c.adFormat || 'responsive',
      startDate: c.startDate,
      endDate: c.endDate,
      isActive: c.isActive,
      priority: c.priority ?? 10,
      revenueAmount: String(c.revenueAmount ?? 0),
      billingStatus: c.billingStatus || 'pending',
      contractNotes: c.contractNotes || ''
    });
    setCampaignTouched({});
    setCampaignSubmitAttempted(false);
    setCampaignSubmitError(null);
    setCampaignModalOpen(true);
  };

  const handleCreativeUpload = async (field: 'logo' | 'banner', file?: File | null) => {
    if (!file) return;
    setUploadingField(field);
    setCampaignSubmitError(null);
    try {
      const uploaded = await adminApi.uploadAdCreative(file);
      setCampaignForm((prev) => ({
        ...prev,
        ...(field === 'logo' ? { logoUrl: uploaded.url } : { bannerUrl: uploaded.url })
      }));
      const savedInfo =
        typeof uploaded.savingsPercent === 'number' && uploaded.savingsPercent > 0
          ? ` (${uploaded.outputFormat?.toUpperCase() || ''} · ${uploaded.savingsPercent}% smaller, 100% lossless)`
          : ' (100% lossless verified)';
      showToast(
        'success',
        `${field === 'logo' ? 'Sponsor logo' : 'Campaign banner'} uploaded${savedInfo}.`,
        'Upload Confirmed'
      );
    } catch (err: any) {
      const msg = err.message || 'Creative upload failed. Please upload a valid image file (PNG, JPG, WebP, GIF, BMP, TIFF, or AVIF).';
      setCampaignSubmitError(msg);
      showToast('error', msg, 'Upload Problem');
    } finally {
      setUploadingField(null);
    }
  };

  const handleSaveCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setCampaignSubmitAttempted(true);
    const errorKeys = Object.keys(campaignFieldErrors);
    if (errorKeys.length > 0) {
      const summary = formatMissingFieldsSummary(campaignFieldErrors, CAMPAIGN_FIELD_LABELS);
      setCampaignSubmitError(summary);
      showToast('error', summary, 'Missing or Invalid Fields');
      focusFirstHighlightedField(campaignFormRef.current, errorKeys[0]);
      return;
    }

    setCampaignSubmitError(null);
    setSaving(true);
    try {
      const rawDest = campaignForm.destinationUrl.trim();
      const normalizedDest =
        campaignForm.channel === 'google_adsense' &&
        (!rawDest || rawDest === 'https://' || rawDest === 'http://')
          ? undefined
          : rawDest;

      const payload: Partial<AdCampaign> = {
        channel: campaignForm.channel,
        placement: campaignForm.placement,
        sponsorName: campaignForm.sponsorName.trim(),
        title: campaignForm.title.trim(),
        tagline: campaignForm.tagline.trim() || undefined,
        description: campaignForm.description.trim(),
        ctaLabel: campaignForm.ctaLabel.trim() || 'Visit Partner',
        destinationUrl: normalizedDest,
        logoUrl: campaignForm.logoUrl.trim() || undefined,
        bannerUrl: campaignForm.bannerUrl.trim() || undefined,
        tier: campaignForm.tier,
        adSlotId: campaignForm.channel === 'google_adsense' ? campaignForm.adSlotId.trim() : undefined,
        adFormat: campaignForm.adFormat,
        startDate: campaignForm.startDate,
        endDate: campaignForm.endDate,
        isActive: campaignForm.isActive,
        priority: Number(campaignForm.priority || 10),
        revenueAmount: Number(campaignForm.revenueAmount || 0),
        billingStatus: campaignForm.billingStatus,
        contractNotes: campaignForm.contractNotes.trim() || undefined
      };

      const displayName = campaignForm.sponsorName.trim();
      if (campaignForm.id) {
        await adminApi.updateAdCampaign(campaignForm.id, payload);
        showToast(
          'success',
          `Changes to "${displayName}" have been saved and synced.`,
          'Campaign Updated'
        );
      } else {
        await adminApi.createAdCampaign(payload);
        showToast(
          'success',
          `"${displayName}" has been created and ${campaignForm.isActive ? 'activated' : 'saved as paused'}.`,
          'Campaign Published'
        );
      }

      setCampaignModalOpen(false);
      await loadOverview();
    } catch (err: any) {
      const msg = err.message || 'Failed to save campaign. Please review your details and try again.';
      setCampaignSubmitError(msg);
      showToast('error', msg, 'Campaign Save Failed');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCampaign = async (c: AdCampaign) => {
    setQuickActionBusyId(c.id);
    setSaving(true);
    try {
      await adminApi.toggleAdCampaign(c.id, !c.isActive);
      showToast(
        'success',
        !c.isActive
          ? `"${c.sponsorName}" is now active and eligible for delivery.`
          : `"${c.sponsorName}" has been paused.`,
        !c.isActive ? 'Campaign Activated' : 'Campaign Paused'
      );
      await loadOverview();
    } catch (err: any) {
      showToast(
        'error',
        err.message || 'Failed to update campaign status.',
        'Status Update Problem'
      );
    } finally {
      setQuickActionBusyId(null);
      setSaving(false);
    }
  };

  const handleQuickExtend = async (c: AdCampaign, days: number) => {
    const anchorDate = c.endDate >= todayIso ? c.endDate : todayIso;
    const nextEndDate = addDaysToIso(anchorDate, days);
    setQuickActionBusyId(c.id);
    setSaving(true);
    try {
      await adminApi.updateAdCampaign(c.id, buildCampaignUpdatePayload(c, { endDate: nextEndDate }));
      showToast(
        'success',
        `Extended "${c.sponsorName}" by +${days} days through ${nextEndDate}.`,
        'Schedule Extended'
      );
      await loadOverview();
    } catch (err: any) {
      showToast(
        'error',
        err.message || `Failed to extend "${c.sponsorName}" schedule.`,
        'Schedule Update Failed'
      );
    } finally {
      setQuickActionBusyId(null);
      setSaving(false);
    }
  };

  const handleAdjustPriority = async (c: AdCampaign, delta: number) => {
    const current = Number(c.priority ?? 10);
    const nextPriority = Math.max(0, Math.min(100, current + delta));
    if (nextPriority === current) return;
    setQuickActionBusyId(c.id);
    setSaving(true);
    try {
      await adminApi.updateAdCampaign(
        c.id,
        buildCampaignUpdatePayload(c, { priority: nextPriority })
      );
      showToast(
        'success',
        `Updated "${c.sponsorName}" display priority to ${nextPriority} / 100.`,
        'Priority Updated'
      );
      await loadOverview();
    } catch (err: any) {
      showToast(
        'error',
        err.message || `Failed to adjust priority for "${c.sponsorName}".`,
        'Priority Update Failed'
      );
    } finally {
      setQuickActionBusyId(null);
      setSaving(false);
    }
  };

  const handleQuickMovePlacement = async (c: AdCampaign, nextPlacement: AdPlacementId) => {
    if (nextPlacement === c.placement) return;
    setQuickActionBusyId(c.id);
    setSaving(true);
    try {
      await adminApi.updateAdCampaign(
        c.id,
        buildCampaignUpdatePayload(c, { placement: nextPlacement })
      );
      showToast(
        'success',
        `Moved "${c.sponsorName}" to ${PLACEMENT_LABEL_MAP[nextPlacement] || nextPlacement}.`,
        'Placement Updated'
      );
      await loadOverview();
    } catch (err: any) {
      showToast(
        'error',
        err.message || `Failed to move "${c.sponsorName}" placement.`,
        'Placement Move Failed'
      );
    } finally {
      setQuickActionBusyId(null);
      setSaving(false);
    }
  };

  const handleDuplicateCampaign = (c: AdCampaign) => {
    const copyTitle = c.title.endsWith('(Copy)') ? c.title : `${c.title} (Copy)`.slice(0, 120);
    setCampaignForm({
      channel: c.channel,
      placement: c.placement,
      sponsorName: c.sponsorName,
      title: copyTitle,
      tagline: c.tagline || '',
      description: c.description,
      ctaLabel: c.ctaLabel || 'Visit Partner',
      destinationUrl: c.destinationUrl || (c.channel === 'direct_sponsor' ? 'https://' : ''),
      logoUrl: c.logoUrl || '',
      bannerUrl: c.bannerUrl || '',
      tier: c.tier,
      adSlotId: c.adSlotId || '',
      adFormat: c.adFormat || 'responsive',
      startDate: getTodayIso(),
      endDate: getDatePlusDaysIso(30),
      isActive: false,
      priority: c.priority ?? 10,
      revenueAmount: String(c.revenueAmount ?? 0),
      billingStatus: 'pending',
      contractNotes: c.contractNotes || ''
    });
    setCampaignTouched({});
    setCampaignSubmitAttempted(false);
    setCampaignSubmitError(null);
    setCampaignModalOpen(true);
    showToast(
      'success',
      `Duplicated "${c.sponsorName}" as a paused draft — review details and click Publish Campaign.`,
      'Draft Cloned'
    );
  };

  const handleQuickLogPayment = (c: AdCampaign) => {
    setRevenueForm({
      campaignId: c.id,
      sponsorName: c.sponsorName,
      amount: c.revenueAmount > 0 ? String(c.revenueAmount) : '',
      paymentMethod: 'UPI',
      invoiceRef: '',
      receivedDate: getTodayIso(),
      status: 'paid',
      notes: `${c.title} sponsorship`
    });
    setRevenueTouched({});
    setRevenueSubmitAttempted(false);
    setRevenueSubmitError(null);
    setSubTab('revenue');
    showToast(
      'success',
      `Payment form pre-filled for "${c.sponsorName}" — confirm amount and click Record Revenue Entry.`,
      'Ready to Log Payment'
    );
    window.requestAnimationFrame(() => {
      revenueFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const toggleSelectCampaign = (id: string) => {
    setSelectedCampaignIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllVisible = (visibleCampaigns: AdCampaign[]) => {
    const visibleIds = visibleCampaigns.map((c) => c.id);
    const allSelected =
      visibleIds.length > 0 && visibleIds.every((id) => selectedCampaignIds.includes(id));
    if (allSelected) {
      setSelectedCampaignIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedCampaignIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleBulkToggle = async (nextActive: boolean, visibleCampaigns: AdCampaign[]) => {
    const targets = visibleCampaigns.filter((c) => selectedCampaignIds.includes(c.id));
    if (targets.length === 0) return;

    setBulkBusy(true);
    setSaving(true);
    let succeeded = 0;
    const failures: string[] = [];
    for (const c of targets) {
      try {
        await adminApi.toggleAdCampaign(c.id, nextActive);
        succeeded += 1;
      } catch (err: any) {
        failures.push(`${c.sponsorName}: ${err.message || 'failed'}`);
      }
    }

    setSelectedCampaignIds((prev) =>
      prev.filter((id) => !targets.some((t) => t.id === id))
    );
    await loadOverview();
    setBulkBusy(false);
    setSaving(false);

    if (failures.length === 0) {
      showToast(
        'success',
        `${nextActive ? 'Activated' : 'Paused'} ${succeeded} selected campaign${succeeded === 1 ? '' : 's'}.`,
        nextActive ? 'Bulk Activation Confirmed' : 'Bulk Pause Confirmed'
      );
    } else if (succeeded > 0) {
      showToast(
        'error',
        `Updated ${succeeded} of ${targets.length} campaigns. Issues: ${failures[0]}`,
        'Partial Bulk Update'
      );
    } else {
      showToast('error', failures[0] || 'Bulk status update failed.', 'Bulk Action Failed');
    }
  };

  const handleConfirmDeleteTarget = async () => {
    if (!deleteModalTarget) return;
    const targets =
      deleteModalTarget.mode === 'single'
        ? [deleteModalTarget.campaign]
        : deleteModalTarget.campaigns;

    setBulkBusy(true);
    setSaving(true);
    let succeeded = 0;
    const failures: string[] = [];
    for (const c of targets) {
      try {
        await adminApi.deleteAdCampaign(c.id);
        succeeded += 1;
      } catch (err: any) {
        failures.push(`${c.sponsorName}: ${err.message || 'failed'}`);
      }
    }

    setDeleteModalTarget(null);
    setSelectedCampaignIds((prev) =>
      prev.filter((id) => !targets.some((t) => t.id === id))
    );
    await loadOverview();
    setBulkBusy(false);
    setSaving(false);

    if (failures.length === 0) {
      showToast(
        'success',
        targets.length === 1
          ? `"${targets[0].sponsorName}" has been permanently deleted.`
          : `Permanently deleted ${succeeded} selected campaigns.`,
        'Deletion Confirmed'
      );
    } else {
      showToast(
        'error',
        `Deleted ${succeeded} of ${targets.length}. Problem: ${failures[0]}`,
        'Delete Problem'
      );
    }
  };

  const handlePauseInsteadOfDelete = async (liveList: AdCampaign[]) => {
    if (liveList.length === 0) return;
    setBulkBusy(true);
    setSaving(true);
    let pausedCount = 0;
    const failures: string[] = [];
    for (const c of liveList) {
      try {
        await adminApi.toggleAdCampaign(c.id, false);
        pausedCount += 1;
      } catch (err: any) {
        failures.push(`${c.sponsorName}: ${err.message || 'failed'}`);
      }
    }

    setDeleteModalTarget(null);
    setSelectedCampaignIds((prev) =>
      prev.filter((id) => !liveList.some((t) => t.id === id))
    );
    await loadOverview();
    setBulkBusy(false);
    setSaving(false);

    if (failures.length === 0) {
      showToast(
        'success',
        pausedCount === 1
          ? `Paused "${liveList[0].sponsorName}" instead of deleting — analytics history preserved.`
          : `Paused ${pausedCount} live campaigns instead of deleting — analytics history preserved.`,
        'Campaigns Paused Safely'
      );
    } else {
      showToast('error', failures[0] || 'Could not pause selected live ads.', 'Pause Failed');
    }
  };

  const handleSaveAdSenseConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configDraft) return;
    setAdsenseSubmitAttempted(true);
    const errorKeys = Object.keys(adsenseFieldErrors);
    if (errorKeys.length > 0) {
      const summary = formatMissingFieldsSummary(adsenseFieldErrors, ADSENSE_FIELD_LABELS);
      setAdsenseSubmitError(summary);
      showToast('error', summary, 'Missing or Invalid AdSense Settings');
      focusFirstHighlightedField(adsenseFormRef.current, errorKeys[0]);
      return;
    }

    setAdsenseSubmitError(null);
    setSaving(true);
    try {
      const updated = await adminApi.updateAdConfig(configDraft);
      setConfigDraft(updated);
      setAdsenseSubmitAttempted(false);
      setAdsenseTouched({});
      showToast(
        'success',
        updated.adsenseEnabled
          ? 'Google AdSense & consent settings saved — live AdSense delivery is enabled.'
          : 'Google AdSense & consent settings saved successfully.',
        'Settings Confirmed'
      );
      await loadOverview();
    } catch (err: any) {
      const msg = err.message || 'Failed to save Google AdSense settings.';
      setAdsenseSubmitError(msg);
      showToast('error', msg, 'AdSense Save Failed');
    } finally {
      setSaving(false);
    }
  };

  const handleRecordRevenue = async (e: React.FormEvent) => {
    e.preventDefault();
    setRevenueSubmitAttempted(true);
    const errorKeys = Object.keys(revenueFieldErrors);
    if (errorKeys.length > 0) {
      const summary = formatMissingFieldsSummary(revenueFieldErrors, REVENUE_FIELD_LABELS);
      setRevenueSubmitError(summary);
      showToast('error', summary, 'Missing or Invalid Revenue Fields');
      focusFirstHighlightedField(revenueFormRef.current, errorKeys[0]);
      return;
    }

    setRevenueSubmitError(null);
    setSaving(true);
    try {
      const sponsorName = revenueForm.sponsorName.trim();
      const amountNum = Number(revenueForm.amount);
      await adminApi.recordAdRevenue({
        campaignId: revenueForm.campaignId || undefined,
        sponsorName,
        amount: amountNum,
        paymentMethod: revenueForm.paymentMethod,
        invoiceRef: revenueForm.invoiceRef.trim() || undefined,
        receivedDate: revenueForm.receivedDate,
        status: revenueForm.status,
        notes: revenueForm.notes.trim() || undefined
      });
      setRevenueForm({
        campaignId: '',
        sponsorName: '',
        amount: '',
        paymentMethod: 'UPI',
        invoiceRef: '',
        receivedDate: getTodayIso(),
        status: 'paid',
        notes: ''
      });
      setRevenueTouched({});
      setRevenueSubmitAttempted(false);
      showToast(
        'success',
        `Recorded ${formatInr(amountNum)} sponsorship revenue for "${sponsorName}".`,
        'Revenue Recorded'
      );
      await loadOverview();
    } catch (err: any) {
      const msg = err.message || 'Failed to record sponsorship revenue.';
      setRevenueSubmitError(msg);
      showToast('error', msg, 'Revenue Submit Failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRevenue = async (id: string) => {
    const target = overview?.revenueRecords.find((r) => r.id === id);
    setSaving(true);
    try {
      await adminApi.deleteAdRevenue(id);
      showToast(
        'success',
        target
          ? `Deleted ${formatInr(target.amount)} revenue entry for "${target.sponsorName}".`
          : 'Revenue record permanently deleted.',
        'Deletion Confirmed'
      );
      await loadOverview();
    } catch (err: any) {
      showToast('error', err.message || 'Failed to delete revenue entry.', 'Delete Failed');
    } finally {
      setSaving(false);
    }
  };

  const analytics = overview?.analytics;
  const maxTrendImpressions = useMemo(() => {
    if (!analytics?.dailyTrend?.length) return 10;
    return Math.max(10, ...analytics.dailyTrend.map((d) => d.impressions));
  }, [analytics]);

  const publisherIdValid = configDraft ? PUBLISHER_ID_REGEX.test(configDraft.publisherId.trim()) : false;
  const canEnableAdSense = Boolean(
    configDraft && configDraft.adsenseApprovalStatus === 'approved' && publisherIdValid
  );

  return (
    <div className="min-h-[75vh] rounded-2xl border border-slate-200 bg-white p-4 text-[#0F172A] shadow-xs sm:p-6">
      {/* Module Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2 text-amber-700">
            <Megaphone className="h-4 w-4 text-amber-700" />
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.24em]">
              Nitro Monetisation Engine · AdSense &amp; Direct Sponsorships
            </span>
          </div>
          <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#0F172A]">
            Advertising &amp; Partner <span className="text-amber-600">Management</span>
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Manage Google AdSense approvals, direct brand sponsorships, creative uploads, campaign
            schedules, and sponsorship revenue. Hero &amp; booking screens remain permanently ad-free.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={loadOverview}
            disabled={loading}
            className="inline-flex items-center gap-1.5 border border-amber-200 bg-white px-3.5 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-700 transition-colors hover:border-[#EAB308] hover:text-amber-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={openCreateCampaign}
            className="rounded-lg inline-flex items-center gap-1.5 bg-[#FACC15] px-4 py-2 text-xs font-bold uppercase tracking-[0.14em] text-[#0F172A] transition-colors hover:bg-[#EAB308] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            New Campaign
          </button>
        </div>
      </div>

      {/* Inline Feedback Banner */}
      {feedback && (
        <div
          className={`mt-4 flex items-center justify-between border px-4 py-3 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-amber-300 bg-emerald-50 text-emerald-800'
              : 'border-rose-300 bg-rose-50 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-amber-700" />
            ) : (
              <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-500 hover:text-[#0F172A]"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="mt-5 flex flex-wrap gap-2 border-b border-slate-200 pb-4">
        {(
          [
            { id: 'live', label: `Live Ads (${liveCampaigns.length})`, icon: Radio },
            { id: 'analytics', label: 'Analytics Overview', icon: BarChart3 },
            { id: 'campaigns', label: `Campaigns (${overview?.campaigns.length ?? 0})`, icon: Megaphone },
            { id: 'adsense', label: 'Google AdSense & Consent', icon: Globe },
            { id: 'revenue', label: 'Sponsorship Revenue', icon: IndianRupee }
          ] as Array<{ id: AdsSubTab; label: string; icon: React.ComponentType<{ className?: string }> }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-2 border px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'border-[#FACC15] bg-[#FEF9C3] text-amber-700'
                  : 'border-slate-200 bg-[#F8F9FB] text-slate-500 hover:border-amber-300 hover:text-slate-700'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading && !overview ? (
        <div className="py-16 text-center text-sm text-slate-500">
          Loading advertising analytics and campaign ledger…
        </div>
      ) : (
        <div className="mt-6">
          {/* ===================== TAB 0: DEDICATED LIVE ADS WORKSPACE ===================== */}
          {subTab === 'live' && (
            <div className="space-y-5">
              {/* Live Inventory Summary Strip */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="border border-emerald-200 bg-[#F8F9FB] p-4">
                  <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-emerald-700">
                    Live Direct Sponsors
                  </p>
                  <p className="mt-2 font-display text-3xl font-extrabold tabular-nums text-[#0F172A]">
                    {liveInventoryStats.directCount}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-slate-500">
                    Rendering on public storefront now
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-4">
                  <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-amber-700">
                    Live AdSense Units
                  </p>
                  <p className="mt-2 font-display text-3xl font-extrabold tabular-nums text-[#0F172A]">
                    {liveInventoryStats.adsenseCount}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-slate-500">
                    {isSavedAdSenseApprovedAndEnabled
                      ? 'AdSense delivery enabled'
                      : 'Locked until AdSense approved'}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-4">
                  <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-amber-700">
                    Expiring Within 7 Days
                  </p>
                  <p className="mt-2 font-display text-3xl font-extrabold tabular-nums text-amber-700">
                    {liveInventoryStats.expiringSoonCount}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-slate-500">
                    Use quick extend to renew smoothly
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-4">
                  <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-amber-700">
                    Covered Storefront Slots
                  </p>
                  <p className="mt-2 font-display text-3xl font-extrabold tabular-nums text-[#0F172A]">
                    {liveInventoryStats.coveredPlacementsCount} / {PLACEMENT_OPTIONS.length}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-slate-500">
                    Hero &amp; booking remain ad-free
                  </p>
                </div>
              </div>

              {/* Live Ads Filter + Select All Bar */}
              <div className="rounded-xl flex flex-col gap-3 border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-1 flex-wrap items-center gap-3">
                  <div className="relative min-w-[220px] flex-1 max-w-md">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      value={liveSearchQuery}
                      onChange={(e) => setLiveSearchQuery(e.target.value)}
                      placeholder="Filter live ads by sponsor or headline…"
                      className="rounded-lg w-full border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#EAB308] focus:outline-none"
                    />
                  </div>

                  <select
                    value={livePlacementFilter}
                    onChange={(e) => setLivePlacementFilter(e.target.value as 'all' | AdPlacementId)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-[#EAB308] focus:outline-none"
                  >
                    <option value="all">All Storefront Placements</option>
                    {PLACEMENT_OPTIONS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>

                {filteredLiveCampaigns.length > 0 && (
                  <button
                    type="button"
                    onClick={() => toggleSelectAllVisible(filteredLiveCampaigns)}
                    className="rounded-lg inline-flex items-center gap-2 border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-[#EAB308] hover:text-amber-700 whitespace-nowrap shrink-0"
                  >
                    {filteredLiveCampaigns.every((c) => selectedCampaignIds.includes(c.id)) ? (
                      <CheckSquare className="h-4 w-4 text-amber-700" />
                    ) : (
                      <Square className="h-4 w-4 text-slate-500" />
                    )}
                    {filteredLiveCampaigns.every((c) => selectedCampaignIds.includes(c.id))
                      ? 'Unselect All'
                      : `Select All (${filteredLiveCampaigns.length})`}
                  </button>
                )}
              </div>

              {/* Bulk Action Toolbar for Live Ads */}
              {(() => {
                const selectedVisible = filteredLiveCampaigns.filter((c) =>
                  selectedCampaignIds.includes(c.id)
                );
                if (selectedVisible.length === 0) return null;
                return (
                  <div className="flex flex-wrap items-center justify-between gap-3 border border-amber-300 bg-amber-50 px-4 py-3">
                    <span className="font-mono text-xs font-semibold text-amber-700 tabular-nums">
                      {selectedVisible.length} live ad{selectedVisible.length === 1 ? '' : 's'} selected
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={bulkBusy || saving}
                        onClick={() => handleBulkToggle(false, filteredLiveCampaigns)}
                        className="inline-flex items-center gap-1.5 border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-amber-700 hover:border-[#EAB308] disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        <Pause className="h-3.5 w-3.5" />
                        Pause Selected
                      </button>
                      <button
                        type="button"
                        disabled={bulkBusy || saving}
                        onClick={() =>
                          setDeleteModalTarget({ mode: 'bulk', campaigns: selectedVisible })
                        }
                        className="inline-flex items-center gap-1.5 border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-rose-800 hover:bg-rose-600 hover:text-white disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete Selected
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedCampaignIds([])}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-[#0F172A] whitespace-nowrap shrink-0"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                );
              })()}

              {filteredLiveCampaigns.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
                  <Radio className="mx-auto h-8 w-8 text-amber-700" />
                  <h3 className="mt-3 font-display text-lg font-bold text-[#0F172A]">
                    {liveCampaigns.length === 0
                      ? 'No Advertisements Currently Live'
                      : 'No Live Ads Match Your Filter'}
                  </h3>
                  <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                    {liveCampaigns.length === 0
                      ? 'Publish a new Direct Brand Sponsorship or activate an existing scheduled or paused campaign to display it on the website.'
                      : 'Try clearing the placement filter or search query to inspect all currently active ads.'}
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={openCreateCampaign}
                      className="rounded-lg inline-flex items-center gap-2 bg-[#FACC15] px-4 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-[#0F172A] hover:bg-[#EAB308] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      Create Live Campaign
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubTab('campaigns')}
                      className="rounded-lg inline-flex items-center gap-2 border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-slate-700 hover:border-[#EAB308] hover:text-amber-700 whitespace-nowrap shrink-0"
                    >
                      View All Campaigns ({overview?.campaigns.length ?? 0})
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredLiveCampaigns.map((c) => {
                    const schedStatus = getCampaignScheduleStatus(c, todayIso);
                    const daysLeft = getDaysRemaining(c.endDate, todayIso);
                    const ctr = c.impressions > 0 ? ((c.clicks / c.impressions) * 100).toFixed(2) : '0.00';
                    const isSelected = selectedCampaignIds.includes(c.id);
                    const isBusy = quickActionBusyId === c.id;

                    return (
                      <div
                        key={c.id}
                        className={`border bg-white p-4 transition-colors ${
                          isSelected
                            ? 'border-[#EAB308] bg-amber-50/70'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                          <div className="flex items-start gap-3.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => toggleSelectCampaign(c.id)}
                              className="mt-1 shrink-0 text-slate-500 hover:text-amber-700"
                              aria-label={isSelected ? `Unselect ${c.sponsorName}` : `Select ${c.sponsorName}`}
                            >
                              {isSelected ? (
                                <CheckSquare className="h-4 w-4 text-amber-700" />
                              ) : (
                                <Square className="h-4 w-4" />
                              )}
                            </button>

                            {c.logoUrl || c.bannerUrl ? (
                              <img
                                src={c.logoUrl || c.bannerUrl}
                                alt={c.sponsorName}
                                referrerPolicy="no-referrer"
                                className="h-14 w-14 shrink-0 border border-slate-200 bg-slate-100 object-cover"
                              />
                            ) : (
                              <div className="flex h-14 w-14 shrink-0 items-center justify-center border border-slate-200 bg-slate-100 font-display text-sm font-bold text-amber-700">
                                {c.sponsorName.slice(0, 2).toUpperCase()}
                              </div>
                            )}

                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                                <span className="font-bold uppercase text-emerald-700">Live</span>
                                <span className="text-slate-400" aria-hidden="true">·</span>
                                <span className="uppercase text-amber-700">
                                  {c.channel === 'direct_sponsor' ? `Direct · ${c.tier}` : 'Google AdSense'}
                                </span>
                                <span className="text-slate-400" aria-hidden="true">·</span>
                                <span className="text-slate-400">
                                  {PLACEMENT_LABEL_MAP[c.placement] || c.placement}
                                </span>
                                <span className="text-slate-400" aria-hidden="true">·</span>
                                <span
                                  className={`tabular-nums ${
                                    daysLeft <= 7 ? 'font-semibold text-amber-700' : 'text-slate-500'
                                  }`}
                                >
                                  {daysLeft === 0 ? 'Ends today' : `${daysLeft}d left`}
                                </span>
                              </div>

                              <h4 className="mt-1 font-display text-base font-bold text-[#0F172A]">
                                {c.sponsorName} — <span className="text-slate-700">{c.title}</span>
                              </h4>

                              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-slate-500 tabular-nums">
                                <span className="inline-flex items-center gap-1">
                                  <Calendar className="h-3 w-3 text-amber-700" />
                                  {formatDateIN(c.startDate)} → {formatDateIN(c.endDate)}
                                </span>
                                <span>
                                  {c.impressions.toLocaleString('en-IN')} views ·{' '}
                                  {c.clicks.toLocaleString('en-IN')} clicks ({ctr}%)
                                </span>
                                <span className="font-semibold text-amber-700">
                                  {formatInr(c.revenueAmount)} ({c.billingStatus})
                                </span>
                                {c.destinationUrl && (
                                  <a
                                    href={c.destinationUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-slate-400 hover:text-amber-700"
                                  >
                                    Link <ExternalLink className="h-3 w-3" />
                                  </a>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Primary Action Row */}
                          <div className="flex shrink-0 flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setPreviewCampaign(c)}
                              className="rounded-lg inline-flex items-center gap-1.5 border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-700 transition-colors hover:border-[#EAB308] hover:text-amber-700 whitespace-nowrap shrink-0"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Preview
                            </button>

                            <button
                              type="button"
                              onClick={() => openEditCampaign(c)}
                              className="rounded-lg inline-flex items-center gap-1.5 border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-700 transition-colors hover:border-[#EAB308] hover:text-amber-700 whitespace-nowrap shrink-0"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </button>

                            <button
                              type="button"
                              disabled={saving || isBusy}
                              onClick={() => handleToggleCampaign(c)}
                              className="inline-flex items-center gap-1.5 border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-amber-700 transition-colors hover:border-[#EAB308] disabled:opacity-50 whitespace-nowrap shrink-0"
                            >
                              <Pause className="h-3.5 w-3.5" />
                              {isBusy ? 'Working…' : 'Pause'}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleQuickLogPayment(c)}
                              className="rounded-lg inline-flex items-center gap-1.5 border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-amber-700 transition-colors hover:border-[#EAB308] hover:text-amber-700 whitespace-nowrap shrink-0"
                            >
                              <IndianRupee className="h-3.5 w-3.5" />
                              Log Payment
                            </button>

                            <button
                              type="button"
                              disabled={saving || isBusy}
                              onClick={() => setDeleteModalTarget({ mode: 'single', campaign: c })}
                              className="inline-flex items-center gap-1.5 border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-rose-700 transition-colors hover:border-rose-400 hover:bg-rose-600 hover:text-white disabled:opacity-50 whitespace-nowrap shrink-0"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </button>
                          </div>
                        </div>

                        {/* Quick Operations Toolbar */}
                        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
                          <div className="flex flex-wrap items-center gap-2">
                            {/* Priority Stepper */}
                            <div className="rounded-lg inline-flex items-center border border-slate-200 bg-white">
                              <span className="px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500 tabular-nums">
                                Priority {c.priority ?? 10}
                              </span>
                              <button
                                type="button"
                                disabled={saving || isBusy || (c.priority ?? 10) >= 100}
                                onClick={() => handleAdjustPriority(c, 5)}
                                title="Increase display priority (+5)"
                                className="border-l border-slate-200 px-2 py-1 text-slate-400 hover:bg-[#FEF9C3] hover:text-amber-700 disabled:opacity-40"
                                aria-label={`Increase priority for ${c.sponsorName}`}
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={saving || isBusy || (c.priority ?? 10) <= 0}
                                onClick={() => handleAdjustPriority(c, -5)}
                                title="Decrease display priority (-5)"
                                className="border-l border-slate-200 px-2 py-1 text-slate-400 hover:bg-[#FEF9C3] hover:text-amber-700 disabled:opacity-40"
                                aria-label={`Decrease priority for ${c.sponsorName}`}
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            {/* Quick Placement Switch */}
                            <select
                              value={c.placement}
                              disabled={saving || isBusy}
                              onChange={(e) =>
                                handleQuickMovePlacement(c, e.target.value as AdPlacementId)
                              }
                              aria-label={`Change placement for ${c.sponsorName}`}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-700 focus:border-[#EAB308] focus:outline-none disabled:opacity-50"
                            >
                              {PLACEMENT_OPTIONS.map((p) => (
                                <option key={p.id} value={p.id}>
                                  Slot: {p.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500">
                              <CalendarPlus className="h-3 w-3 text-amber-700" />
                              Extend:
                            </span>
                            {[7, 15, 30].map((d) => (
                              <button
                                key={d}
                                type="button"
                                disabled={saving || isBusy}
                                onClick={() => handleQuickExtend(c, d)}
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-[11px] text-slate-400 transition-colors hover:border-[#EAB308] hover:text-amber-700 disabled:opacity-50 whitespace-nowrap shrink-0"
                              >
                                +{d}d
                              </button>
                            ))}

                            <button
                              type="button"
                              disabled={saving || isBusy}
                              onClick={() => handleDuplicateCampaign(c)}
                              className="rounded-lg ml-1 inline-flex items-center gap-1 border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-400 transition-colors hover:border-[#EAB308] hover:text-amber-700 disabled:opacity-50 whitespace-nowrap shrink-0"
                            >
                              <Copy className="h-3 w-3" />
                              Duplicate
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ===================== TAB 1: ANALYTICS ===================== */}
          {subTab === 'analytics' && analytics && (
            <div className="space-y-6">
              {/* 4 KPI Cards */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-4">
                  <div className="flex items-center justify-between text-amber-700">
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em]">
                      Active Campaigns
                    </span>
                    <Megaphone className="h-4 w-4 text-amber-700" />
                  </div>
                  <p className="mt-2 font-display text-3xl font-extrabold tabular-nums text-[#0F172A]">
                    {analytics.activeCampaignsCount}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-slate-500">
                    {analytics.scheduledCampaignsCount} scheduled · {analytics.pausedCampaignsCount} paused
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-4">
                  <div className="flex items-center justify-between text-amber-700">
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em]">
                      Total Impressions
                    </span>
                    <Eye className="h-4 w-4 text-amber-700" />
                  </div>
                  <p className="mt-2 font-display text-3xl font-extrabold tabular-nums text-[#0F172A]">
                    {analytics.totalImpressions.toLocaleString('en-IN')}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-slate-500">
                    Viewability-verified &amp; deduplicated
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-4">
                  <div className="flex items-center justify-between text-amber-700">
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em]">
                      Clicks &amp; Avg CTR
                    </span>
                    <MousePointerClick className="h-4 w-4 text-amber-700" />
                  </div>
                  <p className="mt-2 font-display text-3xl font-extrabold tabular-nums text-[#0F172A]">
                    {analytics.totalClicks.toLocaleString('en-IN')}{' '}
                    <span className="text-base font-semibold text-amber-700">
                      ({analytics.averageCtr.toFixed(2)}%)
                    </span>
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-slate-500">
                    Verified outbound sponsor clicks
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-4">
                  <div className="flex items-center justify-between text-amber-700">
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em]">
                      Sponsorship Revenue
                    </span>
                    <IndianRupee className="h-4 w-4 text-amber-700" />
                  </div>
                  <p className="mt-2 font-display text-3xl font-extrabold tabular-nums text-amber-700">
                    {formatInr(analytics.totalCollectedRevenue)}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-slate-500">
                    Contracted: {formatInr(analytics.totalContractedRevenue)} · Pending:{' '}
                    {formatInr(analytics.pendingRevenue)}
                  </p>
                </div>
              </div>

              {/* Live Ads Quick Control Panel inside Analytics */}
              <div className="rounded-lg border border-slate-200 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
                  <div>
                    <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-emerald-700">
                      <Radio className="h-3.5 w-3.5" />
                      <span>Currently Live on Storefront · {liveCampaigns.length} Active</span>
                    </div>
                    <h3 className="mt-0.5 font-display text-sm font-bold uppercase tracking-[0.12em] text-[#0F172A]">
                      Live Ads Quick Controls
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSubTab('live')}
                      className="border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-amber-700 transition-colors hover:border-[#EAB308] hover:bg-amber-100 whitespace-nowrap shrink-0"
                    >
                      Open Live Ads Workspace
                    </button>
                  </div>
                </div>

                {liveCampaigns.length === 0 ? (
                  <div className="flex flex-col items-center justify-between gap-3 px-5 py-6 sm:flex-row">
                    <p className="text-xs text-slate-500">
                      No ads are currently live on the website. Create a sponsor campaign or
                      activate a paused campaign to begin delivery.
                    </p>
                    <button
                      type="button"
                      onClick={openCreateCampaign}
                      className="rounded-lg inline-flex items-center gap-1.5 bg-[#FACC15] px-3.5 py-2 text-xs font-bold uppercase tracking-[0.12em] text-[#0F172A] hover:bg-[#EAB308] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      New Live Campaign
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {liveCampaigns.slice(0, 6).map((c) => {
                      const daysLeft = getDaysRemaining(c.endDate, todayIso);
                      const ctr =
                        c.impressions > 0 ? ((c.clicks / c.impressions) * 100).toFixed(2) : '0.00';
                      const isBusy = quickActionBusyId === c.id;
                      return (
                        <div
                          key={c.id}
                          className="flex flex-col gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50 lg:flex-row lg:items-center lg:justify-between"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {c.logoUrl || c.bannerUrl ? (
                              <img
                                src={c.logoUrl || c.bannerUrl}
                                alt={c.sponsorName}
                                referrerPolicy="no-referrer"
                                className="h-10 w-10 shrink-0 border border-slate-200 bg-slate-100 object-cover"
                              />
                            ) : (
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center border border-slate-200 bg-slate-100 font-display text-xs font-bold text-amber-700">
                                {c.sponsorName.slice(0, 2).toUpperCase()}
                              </div>
                            )}

                            <div className="min-w-0">
                              <p className="truncate font-display text-sm font-bold text-[#0F172A]">
                                {c.sponsorName}{' '}
                                <span className="font-normal text-slate-400">— {c.title}</span>
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-500 tabular-nums">
                                <span className="text-amber-700">
                                  {PLACEMENT_LABEL_MAP[c.placement] || c.placement}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className={daysLeft <= 7 ? 'text-amber-700' : ''}>
                                  {daysLeft === 0 ? 'Ends today' : `${daysLeft}d left`}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {c.impressions.toLocaleString('en-IN')} views ·{' '}
                                  {c.clicks.toLocaleString('en-IN')} clicks ({ctr}%)
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPreviewCampaign(c)}
                              className="rounded-lg inline-flex items-center gap-1 border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-700 hover:border-[#EAB308] hover:text-amber-700 whitespace-nowrap shrink-0"
                            >
                              <Eye className="h-3 w-3" />
                              Preview
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditCampaign(c)}
                              className="rounded-lg inline-flex items-center gap-1 border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-700 hover:border-[#EAB308] hover:text-amber-700 whitespace-nowrap shrink-0"
                            >
                              <Edit3 className="h-3 w-3" />
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={saving || isBusy}
                              onClick={() => handleToggleCampaign(c)}
                              className="inline-flex items-center gap-1 border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-amber-700 hover:border-[#EAB308] disabled:opacity-50 whitespace-nowrap shrink-0"
                            >
                              <Pause className="h-3 w-3" />
                              Pause
                            </button>
                            <button
                              type="button"
                              disabled={saving || isBusy}
                              onClick={() => setDeleteModalTarget({ mode: 'single', campaign: c })}
                              className="inline-flex items-center gap-1 border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-rose-700 hover:bg-rose-600 hover:text-white disabled:opacity-50 whitespace-nowrap shrink-0"
                            >
                              <Trash2 className="h-3 w-3" />
                              Delete
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {liveCampaigns.length > 6 && (
                      <div className="flex items-center justify-between bg-[#F8F9FB] px-5 py-2.5 text-xs text-slate-500">
                        <span>
                          Showing 6 of {liveCampaigns.length} live ads ordered by display priority.
                        </span>
                        <button
                          type="button"
                          onClick={() => setSubTab('live')}
                          className="font-semibold text-amber-700 hover:underline"
                        >
                          Manage all {liveCampaigns.length} live ads →
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 14-Day Trend + AdSense Gate Summary */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-8">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <div>
                      <h3 className="font-display text-sm font-bold uppercase tracking-[0.12em] text-[#0F172A]">
                        14-Day Engagement Telemetry
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Daily recorded impressions and clicks across all active sponsor placements
                      </p>
                    </div>
                    <div className="flex items-center gap-4 font-mono text-[10px] uppercase tracking-[0.14em]">
                      <span className="flex items-center gap-1.5 text-amber-700">
                        <span className="rounded-lg inline-block h-2 w-2 bg-[#FACC15] cursor-pointer" />
                        Impressions
                      </span>
                      <span className="flex items-center gap-1.5 text-amber-700">
                        <span className="inline-block h-2 w-2 bg-amber-600" />
                        Clicks
                      </span>
                    </div>
                  </div>

                  <div className="mt-5 grid h-44 grid-cols-14 items-end gap-1.5 pt-4">
                    {analytics.dailyTrend.map((day) => {
                      const impHeight = Math.max(
                        4,
                        Math.round((day.impressions / maxTrendImpressions) * 100)
                      );
                      const clickHeight = Math.max(
                        day.clicks > 0 ? 6 : 0,
                        Math.round((day.clicks / maxTrendImpressions) * 100)
                      );
                      return (
                        <div
                          key={day.date}
                          title={`${formatDateIN(day.date)}: ${day.impressions} impressions, ${day.clicks} clicks`}
                          className="group flex h-full flex-col items-center justify-end gap-1"
                        >
                          <div className="flex h-32 w-full items-end justify-center gap-0.5 bg-white px-0.5 py-1">
                            <div
                              style={{ height: `${impHeight}%` }}
                              className="w-1/2 rounded-t-xs bg-[#FACC15] transition-all group-hover:bg-[#EAB308] cursor-pointer"
                            />
                            {clickHeight > 0 && (
                              <div
                                style={{ height: `${clickHeight}%` }}
                                className="w-1/2 bg-amber-600"
                              />
                            )}
                          </div>
                          <span className="font-mono text-[9px] text-slate-500">
                            {day.date.slice(8)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl flex flex-col justify-between border border-slate-200 bg-white p-5 lg:col-span-4">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-amber-700">
                      Channel Readiness
                    </p>
                    <h3 className="mt-1 font-display text-base font-bold text-[#0F172A]">
                      Google AdSense Approval Gate
                    </h3>
                    <div className="mt-4 space-y-2.5 text-xs">
                      <div className="rounded-lg flex items-center justify-between border border-slate-200 bg-[#F8F9FB] px-3 py-2">
                        <span className="text-slate-500">Account Status</span>
                        <span className="font-mono text-[11px] font-bold uppercase text-amber-700">
                          {overview?.config.adsenseApprovalStatus.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="rounded-lg flex items-center justify-between border border-slate-200 bg-[#F8F9FB] px-3 py-2">
                        <span className="text-slate-500">Live Script Delivery</span>
                        <span className="font-mono text-[11px] font-bold uppercase text-slate-700">
                          {overview?.config.adsenseEnabled ? 'ACTIVE' : 'LOCKED / OFF'}
                        </span>
                      </div>
                      <div className="rounded-lg flex items-center justify-between border border-slate-200 bg-[#F8F9FB] px-3 py-2">
                        <span className="text-slate-500">Hero &amp; Booking Flow</span>
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold uppercase text-emerald-700">
                          <Lock className="h-3 w-3" />
                          AD-FREE
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSubTab('adsense')}
                    className="mt-5 w-full border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-amber-700 transition-colors hover:border-[#EAB308] hover:bg-amber-100"
                  >
                    Configure AdSense &amp; Consent
                  </button>
                </div>
              </div>

              {/* Placement Performance Table */}
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-white">
                <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
                  <h3 className="font-display text-sm font-bold uppercase tracking-[0.12em] text-[#0F172A]">
                    Placement Performance Breakdown
                  </h3>
                  <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-amber-700">
                    5 Policy-Approved Slots Only
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-[#F8F9FB] font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">
                        <th className="px-5 py-3">Placement</th>
                        <th className="px-4 py-3 text-right">Active Sponsors</th>
                        <th className="px-4 py-3 text-center">AdSense</th>
                        <th className="px-4 py-3 text-right">Impressions</th>
                        <th className="px-4 py-3 text-right">Clicks</th>
                        <th className="px-4 py-3 text-right">CTR</th>
                        <th className="px-5 py-3 text-right">Contracted</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 tabular-nums">
                      {analytics.byPlacement.map((row) => (
                        <tr key={row.placement} className="hover:bg-slate-50">
                          <td className="px-5 py-3.5">
                            <p className="font-semibold text-[#0F172A]">{row.label}</p>
                            <p className="font-mono text-[10px] text-slate-500">{row.placement}</p>
                          </td>
                          <td className="px-4 py-3.5 text-right font-semibold text-amber-700">
                            {row.activeSponsors}
                          </td>
                          <td className="px-4 py-3.5 text-center">
                            <span
                              className={`inline-block border px-2 py-0.5 font-mono text-[10px] uppercase ${
                                row.adsenseEnabled
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                                  : 'border-slate-300 bg-white text-slate-500'
                              }`}
                            >
                              {row.adsenseEnabled ? 'Live' : 'Off'}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right text-slate-700">
                            {row.impressions.toLocaleString('en-IN')}
                          </td>
                          <td className="px-4 py-3.5 text-right text-slate-700">
                            {row.clicks.toLocaleString('en-IN')}
                          </td>
                          <td className="px-4 py-3.5 text-right text-amber-700">
                            {row.ctr.toFixed(2)}%
                          </td>
                          <td className="px-5 py-3.5 text-right font-semibold text-[#0F172A]">
                            {formatInr(row.revenue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ===================== TAB 2: CAMPAIGNS & SPONSORS ===================== */}
          {subTab === 'campaigns' && (
            <div className="space-y-4">
              {/* Filter Bar */}
              <div className="rounded-xl flex flex-col gap-3 border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="relative flex-1 max-w-md">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search sponsor, title, or placement…"
                    className="rounded-lg w-full border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#EAB308] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={channelFilter}
                    onChange={(e) => setChannelFilter(e.target.value as any)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-[#EAB308] focus:outline-none"
                  >
                    <option value="all">All Channels</option>
                    <option value="direct_sponsor">Direct Sponsor</option>
                    <option value="google_adsense">Google AdSense</option>
                  </select>

                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as any)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-[#EAB308] focus:outline-none"
                  >
                    <option value="all">All Statuses</option>
                    <option value="live">Live Now</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="paused">Paused</option>
                    <option value="ended">Ended</option>
                  </select>

                  {filteredCampaigns.length > 0 && (
                    <button
                      type="button"
                      onClick={() => toggleSelectAllVisible(filteredCampaigns)}
                      className="rounded-lg inline-flex items-center gap-1.5 border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-[#EAB308] hover:text-amber-700 whitespace-nowrap shrink-0"
                    >
                      {filteredCampaigns.every((c) => selectedCampaignIds.includes(c.id)) ? (
                        <CheckSquare className="h-3.5 w-3.5 text-amber-700" />
                      ) : (
                        <Square className="h-3.5 w-3.5 text-slate-500" />
                      )}
                      {filteredCampaigns.every((c) => selectedCampaignIds.includes(c.id))
                        ? 'Unselect All'
                        : 'Select All'}
                    </button>
                  )}
                </div>
              </div>

              {/* Bulk Action Toolbar */}
              {(() => {
                const selectedVisible = filteredCampaigns.filter((c) =>
                  selectedCampaignIds.includes(c.id)
                );
                if (selectedVisible.length === 0) return null;
                return (
                  <div className="flex flex-wrap items-center justify-between gap-3 border border-amber-300 bg-amber-50 px-4 py-3">
                    <span className="font-mono text-xs font-semibold text-amber-700 tabular-nums">
                      {selectedVisible.length} campaign{selectedVisible.length === 1 ? '' : 's'} selected
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={bulkBusy || saving}
                        onClick={() => handleBulkToggle(true, filteredCampaigns)}
                        className="inline-flex items-center gap-1.5 border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-emerald-700 hover:border-emerald-400 disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Activate Selected
                      </button>
                      <button
                        type="button"
                        disabled={bulkBusy || saving}
                        onClick={() => handleBulkToggle(false, filteredCampaigns)}
                        className="inline-flex items-center gap-1.5 border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-amber-700 hover:border-[#EAB308] disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        <Pause className="h-3.5 w-3.5" />
                        Pause Selected
                      </button>
                      <button
                        type="button"
                        disabled={bulkBusy || saving}
                        onClick={() =>
                          setDeleteModalTarget({ mode: 'bulk', campaigns: selectedVisible })
                        }
                        className="inline-flex items-center gap-1.5 border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-rose-800 hover:bg-rose-600 hover:text-white disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete Selected
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedCampaignIds([])}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-[#0F172A] whitespace-nowrap shrink-0"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                );
              })()}

              {filteredCampaigns.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
                  <Megaphone className="mx-auto h-8 w-8 text-amber-700" />
                  <h3 className="mt-3 font-display text-lg font-bold text-[#0F172A]">
                    No Advertising Campaigns Found
                  </h3>
                  <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                    Create your first Direct Brand Sponsorship for the Featured Partners showcase or
                    schedule a campaign across approved storefront placements.
                  </p>
                  <button
                    type="button"
                    onClick={openCreateCampaign}
                    className="rounded-lg mt-5 inline-flex items-center gap-2 bg-[#FACC15] px-4 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-[#0F172A] hover:bg-[#EAB308] cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    Create First Campaign
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredCampaigns.map((c) => {
                    const schedStatus = getCampaignScheduleStatus(c, todayIso);
                    const daysLeft = getDaysRemaining(c.endDate, todayIso);
                    const ctr = c.impressions > 0 ? ((c.clicks / c.impressions) * 100).toFixed(2) : '0.00';
                    const isSelected = selectedCampaignIds.includes(c.id);
                    const isBusy = quickActionBusyId === c.id;
                    const statusTone =
                      schedStatus === 'live'
                        ? 'text-emerald-700'
                        : schedStatus === 'scheduled'
                          ? 'text-sky-700'
                          : schedStatus === 'paused'
                            ? 'text-amber-700'
                            : 'text-slate-500';

                    return (
                      <div
                        key={c.id}
                        className={`border bg-white p-4 transition-colors ${
                          isSelected
                            ? 'border-[#EAB308] bg-amber-50/70'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                          <div className="flex items-start gap-3.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => toggleSelectCampaign(c.id)}
                              className="mt-1 shrink-0 text-slate-500 hover:text-amber-700"
                              aria-label={isSelected ? `Unselect ${c.sponsorName}` : `Select ${c.sponsorName}`}
                            >
                              {isSelected ? (
                                <CheckSquare className="h-4 w-4 text-amber-700" />
                              ) : (
                                <Square className="h-4 w-4" />
                              )}
                            </button>

                            {c.logoUrl || c.bannerUrl ? (
                              <img
                                src={c.logoUrl || c.bannerUrl}
                                alt={c.sponsorName}
                                referrerPolicy="no-referrer"
                                className="h-14 w-14 shrink-0 border border-slate-200 bg-slate-100 object-cover"
                              />
                            ) : (
                              <div className="flex h-14 w-14 shrink-0 items-center justify-center border border-slate-200 bg-slate-100 font-display text-sm font-bold text-amber-700">
                                {c.sponsorName.slice(0, 2).toUpperCase()}
                              </div>
                            )}

                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                                <span className={`font-bold uppercase ${statusTone}`}>
                                  {schedStatus}
                                </span>
                                <span className="text-slate-400" aria-hidden="true">·</span>
                                <span className="uppercase text-amber-700">
                                  {c.channel === 'direct_sponsor' ? `Direct · ${c.tier}` : 'Google AdSense'}
                                </span>
                                <span className="text-slate-400" aria-hidden="true">·</span>
                                <span className="text-slate-400">
                                  {PLACEMENT_LABEL_MAP[c.placement] || c.placement}
                                </span>
                                {schedStatus === 'live' && (
                                  <>
                                    <span className="text-slate-400" aria-hidden="true">·</span>
                                    <span
                                      className={`tabular-nums ${
                                        daysLeft <= 7 ? 'font-semibold text-amber-700' : 'text-slate-500'
                                      }`}
                                    >
                                      {daysLeft === 0 ? 'Ends today' : `${daysLeft}d left`}
                                    </span>
                                  </>
                                )}
                              </div>

                              <h4 className="mt-1 font-display text-base font-bold text-[#0F172A]">
                                {c.sponsorName} — <span className="text-slate-700">{c.title}</span>
                              </h4>

                              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-slate-500 tabular-nums">
                                <span className="inline-flex items-center gap-1">
                                  <Calendar className="h-3 w-3 text-amber-700" />
                                  {formatDateIN(c.startDate)} → {formatDateIN(c.endDate)}
                                </span>
                                <span>
                                  {c.impressions.toLocaleString('en-IN')} views ·{' '}
                                  {c.clicks.toLocaleString('en-IN')} clicks ({ctr}%)
                                </span>
                                <span className="font-semibold text-amber-700">
                                  {formatInr(c.revenueAmount)} ({c.billingStatus})
                                </span>
                                {c.destinationUrl && (
                                  <a
                                    href={c.destinationUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-slate-400 hover:text-amber-700"
                                  >
                                    Link <ExternalLink className="h-3 w-3" />
                                  </a>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setPreviewCampaign(c)}
                              className="rounded-lg inline-flex items-center gap-1.5 border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-700 transition-colors hover:border-[#EAB308] hover:text-amber-700 whitespace-nowrap shrink-0"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Preview
                            </button>

                            <button
                              type="button"
                              onClick={() => openEditCampaign(c)}
                              className="rounded-lg inline-flex items-center gap-1.5 border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-700 transition-colors hover:border-[#EAB308] hover:text-amber-700 whitespace-nowrap shrink-0"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </button>

                            <button
                              type="button"
                              disabled={saving || isBusy}
                              onClick={() => handleToggleCampaign(c)}
                              className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 ${
                                c.isActive
                                  ? 'border-amber-300 bg-amber-50 text-amber-700 hover:border-[#EAB308]'
                                  : 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:border-emerald-400'
                              }`}
                            >
                              {c.isActive ? (
                                <>
                                  <Pause className="h-3.5 w-3.5" />
                                  Pause
                                </>
                              ) : (
                                <>
                                  <Play className="h-3.5 w-3.5" />
                                  Activate
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleQuickLogPayment(c)}
                              className="rounded-lg inline-flex items-center gap-1.5 border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-amber-700 transition-colors hover:border-[#EAB308] hover:text-amber-700 whitespace-nowrap shrink-0"
                            >
                              <IndianRupee className="h-3.5 w-3.5" />
                              Log Payment
                            </button>

                            <button
                              type="button"
                              disabled={saving || isBusy}
                              onClick={() => setDeleteModalTarget({ mode: 'single', campaign: c })}
                              className="inline-flex items-center gap-1.5 border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-rose-700 transition-colors hover:border-rose-400 hover:bg-rose-600 hover:text-white disabled:opacity-50 whitespace-nowrap shrink-0"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </button>
                          </div>
                        </div>

                        {/* Quick Operations Toolbar */}
                        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="rounded-lg inline-flex items-center border border-slate-200 bg-white">
                              <span className="px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500 tabular-nums">
                                Priority {c.priority ?? 10}
                              </span>
                              <button
                                type="button"
                                disabled={saving || isBusy || (c.priority ?? 10) >= 100}
                                onClick={() => handleAdjustPriority(c, 5)}
                                title="Increase display priority (+5)"
                                className="border-l border-slate-200 px-2 py-1 text-slate-400 hover:bg-[#FEF9C3] hover:text-amber-700 disabled:opacity-40"
                                aria-label={`Increase priority for ${c.sponsorName}`}
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={saving || isBusy || (c.priority ?? 10) <= 0}
                                onClick={() => handleAdjustPriority(c, -5)}
                                title="Decrease display priority (-5)"
                                className="border-l border-slate-200 px-2 py-1 text-slate-400 hover:bg-[#FEF9C3] hover:text-amber-700 disabled:opacity-40"
                                aria-label={`Decrease priority for ${c.sponsorName}`}
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <select
                              value={c.placement}
                              disabled={saving || isBusy}
                              onChange={(e) =>
                                handleQuickMovePlacement(c, e.target.value as AdPlacementId)
                              }
                              aria-label={`Change placement for ${c.sponsorName}`}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-700 focus:border-[#EAB308] focus:outline-none disabled:opacity-50"
                            >
                              {PLACEMENT_OPTIONS.map((p) => (
                                <option key={p.id} value={p.id}>
                                  Slot: {p.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500">
                              <CalendarPlus className="h-3 w-3 text-amber-700" />
                              Extend:
                            </span>
                            {[7, 15, 30].map((d) => (
                              <button
                                key={d}
                                type="button"
                                disabled={saving || isBusy}
                                onClick={() => handleQuickExtend(c, d)}
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-[11px] text-slate-400 transition-colors hover:border-[#EAB308] hover:text-amber-700 disabled:opacity-50 whitespace-nowrap shrink-0"
                              >
                                +{d}d
                              </button>
                            ))}

                            <button
                              type="button"
                              disabled={saving || isBusy}
                              onClick={() => handleDuplicateCampaign(c)}
                              className="rounded-lg ml-1 inline-flex items-center gap-1 border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-400 transition-colors hover:border-[#EAB308] hover:text-amber-700 disabled:opacity-50 whitespace-nowrap shrink-0"
                            >
                              <Copy className="h-3 w-3" />
                              Duplicate
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ===================== TAB 3: GOOGLE ADSENSE & CONSENT ===================== */}
          {subTab === 'adsense' && configDraft && (
            <form
              ref={adsenseFormRef}
              onSubmit={handleSaveAdSenseConfig}
              noValidate
              className="space-y-6"
            >
              {/* Compliance Policy Banner */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="border border-amber-200 bg-amber-50/60 p-5 lg:col-span-8">
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                    <div>
                      <h3 className="font-display text-base font-bold text-[#0F172A]">
                        Strict Google AdSense Approval &amp; Policy Gate
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-400">
                        No Google AdSense scripts or ad units are ever injected into the storefront
                        until your AdSense account is officially{' '}
                        <strong className="text-amber-700">Approved</strong>, a verified{' '}
                        <code className="font-mono text-amber-700">ca-pub-XXXXXXXXXXXXXXXX</code>{' '}
                        Publisher ID is supplied, and individual slot IDs are enabled below.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="border border-emerald-200 bg-emerald-50 p-5 lg:col-span-4">
                  <div className="flex items-center gap-2 text-emerald-700">
                    <Lock className="h-4 w-4" />
                    <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em]">
                      Hardcoded Policy Lock
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">
                    <strong className="text-[#0F172A]">Hero Section</strong> and{' '}
                    <strong className="text-[#0F172A]">Slot Booking Modal</strong> are permanently
                    excluded at both schema and UI levels.
                  </p>
                </div>
              </div>

              {/* Core AdSense & Consent Settings */}
              <div className="rounded-xl grid grid-cols-1 gap-5 border border-slate-200 bg-white p-5 md:grid-cols-2">
                <div>
                  <label
                    className={`block font-mono text-[10px] uppercase tracking-[0.18em] ${
                      getAdsenseError('adsenseApprovalStatus') ? 'text-rose-600' : 'text-amber-700'
                    }`}
                  >
                    AdSense Account Approval Status
                  </label>
                  <select
                    data-field="adsenseApprovalStatus"
                    value={configDraft.adsenseApprovalStatus}
                    onBlur={() => markAdsenseTouched('adsenseApprovalStatus')}
                    onChange={(e) => {
                      const nextStatus = e.target.value as AdSenseApprovalStatus;
                      markAdsenseTouched('adsenseApprovalStatus');
                      if (nextStatus === 'approved') markAdsenseTouched('publisherId');
                      setConfigDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              adsenseApprovalStatus: nextStatus,
                              adsenseEnabled: nextStatus === 'approved' ? prev.adsenseEnabled : false
                            }
                          : prev
                      );
                    }}
                    aria-invalid={Boolean(getAdsenseError('adsenseApprovalStatus'))}
                    className={`mt-2 w-full px-3 py-2.5 text-xs ${INPUT_BASE_CLASS} ${
                      getAdsenseError('adsenseApprovalStatus')
                        ? INPUT_ERROR_CLASS
                        : INPUT_NORMAL_CLASS
                    }`}
                  >
                    <option value="not_configured">Not Configured (No Ads Inserted)</option>
                    <option value="pending_review">Pending Google Review</option>
                    <option value="approved">Approved by Google AdSense</option>
                    <option value="paused">Paused Manually</option>
                  </select>
                  {getAdsenseError('adsenseApprovalStatus') && (
                    <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-rose-600">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>{getAdsenseError('adsenseApprovalStatus')}</span>
                    </p>
                  )}
                </div>

                <div>
                  <label
                    className={`block font-mono text-[10px] uppercase tracking-[0.18em] ${
                      getAdsenseError('publisherId') ? 'text-rose-600' : 'text-amber-700'
                    }`}
                  >
                    Google AdSense Publisher ID
                  </label>
                  <input
                    data-field="publisherId"
                    type="text"
                    value={configDraft.publisherId}
                    onBlur={() => markAdsenseTouched('publisherId')}
                    onChange={(e) => {
                      markAdsenseTouched('publisherId');
                      setConfigDraft((prev) =>
                        prev ? { ...prev, publisherId: e.target.value } : prev
                      );
                    }}
                    placeholder="ca-pub-1234567890123456"
                    aria-invalid={Boolean(getAdsenseError('publisherId'))}
                    className={`mt-2 w-full px-3 py-2.5 font-mono text-xs ${INPUT_BASE_CLASS} ${
                      getAdsenseError('publisherId') ? INPUT_ERROR_CLASS : INPUT_NORMAL_CLASS
                    }`}
                  />
                  {getAdsenseError('publisherId') && (
                    <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-rose-600">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>{getAdsenseError('publisherId')}</span>
                    </p>
                  )}
                </div>

                <div className="rounded-xl flex items-center justify-between border border-slate-200 bg-white p-4">
                  <div className="pr-4">
                    <p className="text-xs font-bold text-[#0F172A]">Enable Live Google AdSense Delivery</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {canEnableAdSense
                        ? 'Approved Publisher ID verified. Safe to toggle asynchronous loading.'
                        : 'Locked until status is Approved and a valid ca-pub- ID is provided.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!canEnableAdSense}
                    onClick={() =>
                      setConfigDraft((prev) =>
                        prev ? { ...prev, adsenseEnabled: !prev.adsenseEnabled } : prev
                      )
                    }
                    className={`h-7 w-13 shrink-0 border p-0.5 transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                      configDraft.adsenseEnabled
                        ? 'border-[#FACC15] bg-[#FACC15]'
                        : 'border-slate-300 bg-[#F8F9FB]'
                    }`}
                    aria-pressed={configDraft.adsenseEnabled}
                  >
                    <span
                      className={`block h-5 w-5 transition-transform ${
                        configDraft.adsenseEnabled
                          ? 'translate-x-6 bg-[#0F172A]'
                          : 'translate-x-0 bg-slate-400'
                      }`}
                    />
                  </button>
                </div>

                <div className="rounded-xl flex items-center justify-between border border-slate-200 bg-white p-4">
                  <div className="pr-4">
                    <p className="text-xs font-bold text-[#0F172A]">Require Legal Consent (Consent Mode v2)</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Blocks AdSense cookies/scripts until visitor chooses Accept All or Non-Personalized.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setConfigDraft((prev) =>
                        prev ? { ...prev, requireConsent: !prev.requireConsent } : prev
                      )
                    }
                    className={`h-7 w-13 shrink-0 border p-0.5 transition-colors ${
                      configDraft.requireConsent
                        ? 'border-[#FACC15] bg-[#FACC15]'
                        : 'border-slate-300 bg-[#F8F9FB]'
                    }`}
                    aria-pressed={configDraft.requireConsent}
                  >
                    <span
                      className={`block h-5 w-5 transition-transform ${
                        configDraft.requireConsent
                          ? 'translate-x-6 bg-[#0F172A]'
                          : 'translate-x-0 bg-slate-400'
                      }`}
                    />
                  </button>
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-[0.18em] text-amber-700">
                    Consent Enforcement Scope
                  </label>
                  <select
                    value={configDraft.consentRegionMode}
                    onChange={(e) =>
                      setConfigDraft((prev) =>
                        prev
                          ? { ...prev, consentRegionMode: e.target.value as 'global' | 'eea_uk_only' }
                          : prev
                      )
                    }
                    className="rounded-lg mt-2 w-full border border-slate-300 bg-white px-3 py-2.5 text-xs text-[#0F172A] focus:border-[#EAB308] focus:outline-none"
                  >
                    <option value="global">Global (Recommended — GDPR / ePrivacy / DPDP)</option>
                    <option value="eea_uk_only">EEA &amp; UK Visitors Only</option>
                  </select>
                </div>

                <div>
                  <label
                    className={`block font-mono text-[10px] uppercase tracking-[0.18em] ${
                      getAdsenseError('partnerInquiryCta') ? 'text-rose-600' : 'text-amber-700'
                    }`}
                  >
                    Featured Partners Inquiry Headline
                  </label>
                  <input
                    data-field="partnerInquiryCta"
                    type="text"
                    value={configDraft.partnerInquiryCta}
                    onBlur={() => markAdsenseTouched('partnerInquiryCta')}
                    onChange={(e) => {
                      markAdsenseTouched('partnerInquiryCta');
                      setConfigDraft((prev) =>
                        prev ? { ...prev, partnerInquiryCta: e.target.value } : prev
                      );
                    }}
                    aria-invalid={Boolean(getAdsenseError('partnerInquiryCta'))}
                    className={`mt-2 w-full px-3 py-2.5 text-xs ${INPUT_BASE_CLASS} ${
                      getAdsenseError('partnerInquiryCta') ? INPUT_ERROR_CLASS : INPUT_NORMAL_CLASS
                    }`}
                  />
                  {getAdsenseError('partnerInquiryCta') && (
                    <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-rose-600">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>{getAdsenseError('partnerInquiryCta')}</span>
                    </p>
                  )}
                </div>
              </div>

              {/* Configurable Placements Table */}
              <div className="rounded-lg border border-slate-200 bg-white">
                <div className="border-b border-slate-200 px-5 py-3.5">
                  <h3 className="font-display text-sm font-bold uppercase tracking-[0.12em] text-[#0F172A]">
                    Configurable AdSense Placements
                  </h3>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Supply your Google AdSense Slot IDs (6–20 digits) per placement. Direct brand
                    sponsorships assigned to a slot automatically take priority over programmatic ads.
                  </p>
                </div>

                <div className="divide-y divide-slate-200">
                  {PLACEMENT_OPTIONS.map((p) => {
                    const slot = configDraft.placements[p.id];
                    if (!slot) return null;
                    const slotFieldKey = `slot_${p.id}`;
                    const slotErr = getAdsenseError(slotFieldKey);
                    return (
                      <div
                        key={p.id}
                        className="grid grid-cols-1 items-start gap-3 px-5 py-4 lg:grid-cols-12 lg:items-center"
                      >
                        <div className="lg:col-span-5">
                          <p className="text-xs font-bold text-[#0F172A]">{slot.label}</p>
                          <p className="mt-0.5 text-[11px] text-slate-500">{slot.description}</p>
                        </div>

                        <div className="lg:col-span-3">
                          <input
                            data-field={slotFieldKey}
                            type="text"
                            value={slot.adSlotId}
                            onBlur={() => markAdsenseTouched(slotFieldKey)}
                            onChange={(e) => {
                              markAdsenseTouched(slotFieldKey);
                              setConfigDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      placements: {
                                        ...prev.placements,
                                        [p.id]: { ...slot, adSlotId: e.target.value }
                                      }
                                    }
                                  : prev
                              );
                            }}
                            placeholder="Ad Slot ID (e.g. 1234567890)"
                            aria-invalid={Boolean(slotErr)}
                            className={`w-full px-3 py-2 font-mono text-xs ${INPUT_BASE_CLASS} ${
                              slotErr ? INPUT_ERROR_CLASS : INPUT_NORMAL_CLASS
                            }`}
                          />
                          {slotErr && (
                            <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-600">
                              <AlertCircle className="h-3 w-3 shrink-0" />
                              <span>{slotErr}</span>
                            </p>
                          )}
                        </div>

                        <div className="lg:col-span-2">
                          <select
                            value={slot.adFormat}
                            onChange={(e) =>
                              setConfigDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      placements: {
                                        ...prev.placements,
                                        [p.id]: { ...slot, adFormat: e.target.value as AdFormatType }
                                      }
                                    }
                                  : prev
                              )
                            }
                            className="rounded-lg w-full border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-700 focus:border-[#EAB308] focus:outline-none"
                          >
                            <option value="responsive">Responsive</option>
                            <option value="horizontal">Horizontal</option>
                            <option value="in_feed">In-Feed</option>
                            <option value="card">Card</option>
                          </select>
                        </div>

                        <div className="flex items-center justify-end gap-2 lg:col-span-2">
                          <span className="font-mono text-[10px] uppercase text-slate-500">
                            {slot.enabled ? 'Enabled' : 'Disabled'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              markAdsenseTouched(slotFieldKey);
                              setConfigDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      placements: {
                                        ...prev.placements,
                                        [p.id]: { ...slot, enabled: !slot.enabled }
                                      }
                                    }
                                  : prev
                              );
                            }}
                            className={`h-6 w-11 border p-0.5 transition-colors ${
                              slot.enabled
                                ? 'border-[#FACC15] bg-[#FACC15]'
                                : 'border-slate-300 bg-white'
                            }`}
                            aria-pressed={slot.enabled}
                          >
                            <span
                              className={`block h-4 w-4 transition-transform ${
                                slot.enabled
                                  ? 'translate-x-5 bg-[#0F172A]'
                                  : 'translate-x-0 bg-slate-400'
                              }`}
                            />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {adsenseSubmitError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800"
                >
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <div>
                    <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-rose-600">
                      Action Required Before Saving
                    </p>
                    <p className="mt-0.5">{adsenseSubmitError}</p>
                  </div>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#FACC15] px-6 py-2.5 text-xs font-bold uppercase tracking-[0.16em] text-[#0F172A] transition-colors hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving Configuration…' : 'Save AdSense & Consent Settings'}
                </button>
              </div>
            </form>
          )}

          {/* ===================== TAB 4: SPONSORSHIP REVENUE ===================== */}
          {subTab === 'revenue' && overview && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-4">
                  <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-amber-700">
                    Total Contracted Value
                  </p>
                  <p className="mt-2 font-display text-2xl font-extrabold tabular-nums text-[#0F172A]">
                    {formatInr(overview.analytics.totalContractedRevenue)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-4">
                  <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-amber-700">
                    Collected Revenue (Paid)
                  </p>
                  <p className="mt-2 font-display text-2xl font-extrabold tabular-nums text-amber-700">
                    {formatInr(overview.analytics.totalCollectedRevenue)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-4">
                  <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-amber-700">
                    Pending Receivables
                  </p>
                  <p className="mt-2 font-display text-2xl font-extrabold tabular-nums text-slate-700">
                    {formatInr(overview.analytics.pendingRevenue)}
                  </p>
                </div>
              </div>

              {/* Record Revenue Form */}
              <form
                ref={revenueFormRef}
                onSubmit={handleRecordRevenue}
                noValidate
                className="rounded-xl border border-slate-200 bg-white p-5"
              >
                <h3 className="font-display text-sm font-bold uppercase tracking-[0.14em] text-[#0F172A]">
                  Record Sponsorship Revenue
                </h3>
                <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">
                      Link to Campaign (Optional)
                    </label>
                    <select
                      value={revenueForm.campaignId}
                      onChange={(e) => {
                        const cid = e.target.value;
                        const matched = overview.campaigns.find((c) => c.id === cid);
                        setRevenueForm((prev) => ({
                          ...prev,
                          campaignId: cid,
                          sponsorName: matched ? matched.sponsorName : prev.sponsorName,
                          amount:
                            matched && !prev.amount && matched.revenueAmount > 0
                              ? String(matched.revenueAmount)
                              : prev.amount
                        }));
                      }}
                      className="rounded-lg mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#EAB308] focus:outline-none"
                    >
                      <option value="">Standalone Sponsorship Payment</option>
                      {overview.campaigns.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.sponsorName} — {c.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      className={`block font-mono text-[10px] uppercase tracking-[0.16em] ${
                        getRevenueError('sponsorName') ? 'text-rose-600' : 'text-slate-500'
                      }`}
                    >
                      Sponsor / Brand Name *
                    </label>
                    <input
                      data-field="sponsorName"
                      type="text"
                      value={revenueForm.sponsorName}
                      onBlur={() => markRevenueTouched('sponsorName')}
                      onChange={(e) => {
                        markRevenueTouched('sponsorName');
                        setRevenueForm((prev) => ({ ...prev, sponsorName: e.target.value }));
                      }}
                      placeholder="e.g. HyperX India"
                      aria-invalid={Boolean(getRevenueError('sponsorName'))}
                      className={`mt-1.5 w-full px-3 py-2 text-xs ${INPUT_BASE_CLASS} ${
                        getRevenueError('sponsorName') ? INPUT_ERROR_CLASS : INPUT_NORMAL_CLASS
                      }`}
                    />
                    {getRevenueError('sponsorName') && (
                      <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-600">
                        <AlertCircle className="h-3 w-3 shrink-0" />
                        <span>{getRevenueError('sponsorName')}</span>
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      className={`block font-mono text-[10px] uppercase tracking-[0.16em] ${
                        getRevenueError('amount') ? 'text-rose-600' : 'text-slate-500'
                      }`}
                    >
                      Amount (INR ₹) *
                    </label>
                    <input
                      data-field="amount"
                      type="number"
                      min="1"
                      step="1"
                      value={revenueForm.amount}
                      onBlur={() => markRevenueTouched('amount')}
                      onChange={(e) => {
                        markRevenueTouched('amount');
                        setRevenueForm((prev) => ({ ...prev, amount: e.target.value }));
                      }}
                      placeholder="15000"
                      aria-invalid={Boolean(getRevenueError('amount'))}
                      className={`mt-1.5 w-full px-3 py-2 font-mono text-xs ${INPUT_BASE_CLASS} ${
                        getRevenueError('amount') ? INPUT_ERROR_CLASS : INPUT_NORMAL_CLASS
                      }`}
                    />
                    {getRevenueError('amount') && (
                      <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-600">
                        <AlertCircle className="h-3 w-3 shrink-0" />
                        <span>{getRevenueError('amount')}</span>
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      className={`block font-mono text-[10px] uppercase tracking-[0.16em] ${
                        getRevenueError('receivedDate') ? 'text-rose-600' : 'text-slate-500'
                      }`}
                    >
                      Received Date *
                    </label>
                    <input
                      data-field="receivedDate"
                      type="date"
                      value={revenueForm.receivedDate}
                      onBlur={() => markRevenueTouched('receivedDate')}
                      onChange={(e) => {
                        markRevenueTouched('receivedDate');
                        setRevenueForm((prev) => ({ ...prev, receivedDate: e.target.value }));
                      }}
                      aria-invalid={Boolean(getRevenueError('receivedDate'))}
                      className={`mt-1.5 w-full px-3 py-2 font-mono text-xs ${INPUT_BASE_CLASS} ${
                        getRevenueError('receivedDate') ? INPUT_ERROR_CLASS : INPUT_NORMAL_CLASS
                      }`}
                    />
                    {getRevenueError('receivedDate') && (
                      <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-600">
                        <AlertCircle className="h-3 w-3 shrink-0" />
                        <span>{getRevenueError('receivedDate')}</span>
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">
                      Payment Method
                    </label>
                    <select
                      value={revenueForm.paymentMethod}
                      onChange={(e) =>
                        setRevenueForm((prev) => ({
                          ...prev,
                          paymentMethod: e.target.value as AdRevenueRecord['paymentMethod']
                        }))
                      }
                      className="rounded-lg mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#EAB308] focus:outline-none"
                    >
                      <option value="UPI">UPI</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Cash">Cash</option>
                      <option value="Cheque">Cheque</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">
                      Payment Status
                    </label>
                    <select
                      value={revenueForm.status}
                      onChange={(e) =>
                        setRevenueForm((prev) => ({
                          ...prev,
                          status: e.target.value as AdRevenueRecord['status']
                        }))
                      }
                      className="rounded-lg mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#EAB308] focus:outline-none"
                    >
                      <option value="paid">Paid</option>
                      <option value="invoiced">Invoiced</option>
                      <option value="pending">Pending</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">
                      Invoice / UTR Ref
                    </label>
                    <input
                      type="text"
                      value={revenueForm.invoiceRef}
                      onChange={(e) =>
                        setRevenueForm((prev) => ({ ...prev, invoiceRef: e.target.value }))
                      }
                      placeholder="INV-2026-001"
                      className="rounded-lg mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#EAB308] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">
                      Notes
                    </label>
                    <input
                      type="text"
                      value={revenueForm.notes}
                      onChange={(e) =>
                        setRevenueForm((prev) => ({ ...prev, notes: e.target.value }))
                      }
                      placeholder="Q1 title sponsorship"
                      className="rounded-lg mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#EAB308] focus:outline-none"
                    />
                  </div>
                </div>

                {revenueSubmitError && (
                  <div
                    role="alert"
                    className="mt-4 flex items-start gap-2.5 border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800"
                  >
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <div>
                      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-rose-600">
                        Action Required Before Recording
                      </p>
                      <p className="mt-0.5">{revenueSubmitError}</p>
                    </div>
                  </div>
                )}

                <div className="mt-4 flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-lg bg-[#FACC15] px-5 py-2 text-xs font-bold uppercase tracking-[0.14em] text-[#0F172A] hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer"
                  >
                    {saving ? 'Recording…' : 'Record Revenue Entry'}
                  </button>
                </div>
              </form>

              {/* Revenue Ledger Table */}
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-white">
                <div className="border-b border-slate-200 px-5 py-3.5">
                  <h3 className="font-display text-sm font-bold uppercase tracking-[0.12em] text-[#0F172A]">
                    Sponsorship Revenue Ledger
                  </h3>
                </div>
                {overview.revenueRecords.length === 0 ? (
                  <div className="px-5 py-10 text-center text-xs text-slate-500">
                    No sponsorship revenue entries recorded yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-[#F8F9FB] font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">
                          <th className="px-5 py-3">Date</th>
                          <th className="px-4 py-3">Sponsor</th>
                          <th className="px-4 py-3">Method &amp; Ref</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Recorded By</th>
                          <th className="px-4 py-3 text-right">Amount</th>
                          <th className="px-5 py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 tabular-nums">
                        {overview.revenueRecords.map((rec) => (
                          <tr key={rec.id} className="hover:bg-slate-50">
                            <td className="px-5 py-3 font-mono text-slate-400">
                              {rec.receivedDate}
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-semibold text-[#0F172A]">{rec.sponsorName}</p>
                              {rec.notes && (
                                <p className="text-[11px] text-slate-500">{rec.notes}</p>
                              )}
                            </td>
                            <td className="px-4 py-3 text-slate-400">
                              {rec.paymentMethod}
                              {rec.invoiceRef && (
                                <span className="ml-2 font-mono text-[10px] text-slate-500">
                                  ({rec.invoiceRef})
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-block border px-2 py-0.5 font-mono text-[10px] uppercase ${
                                  rec.status === 'paid'
                                    ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                                    : rec.status === 'invoiced'
                                      ? 'border-sky-200 bg-sky-50 text-sky-700'
                                      : 'border-amber-300 bg-amber-50 text-amber-700'
                                }`}
                              >
                                {rec.status}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-slate-500">{rec.recordedBy}</td>
                            <td className="px-4 py-3 text-right font-bold text-amber-700">
                              {formatInr(rec.amount)}
                            </td>
                            <td className="px-5 py-3 text-right">
                              <HoldToConfirmButton
                                size="sm"
                                variant="danger"
                                durationMs={1150}
                                isSubmitting={saving}
                                submittingLabel="Deleting…"
                                label="Hold to delete"
                                holdingLabel="Keep holding…"
                                earlyReleaseLabel="Hold longer"
                                icon={<Trash2 className="h-3 w-3" aria-hidden="true" />}
                                onConfirm={() => handleDeleteRevenue(rec.id)}
                                className="shrink-0 whitespace-nowrap"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================== CREATE / EDIT CAMPAIGN MODAL ===================== */}
      {campaignModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ad-campaign-modal-title"
          className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
          onClick={() => setCampaignModalOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white text-[#0F172A] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-[#F8F9FB] px-6 py-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-amber-700">
                  {campaignForm.id ? 'Edit Campaign' : 'Create New Campaign'}
                </p>
                <h3
                  id="ad-campaign-modal-title"
                  className="font-display text-lg font-bold text-[#0F172A]"
                >
                  {campaignForm.id ? campaignForm.sponsorName : 'New Advertisement / Sponsor'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCampaignModalOpen(false)}
                className="rounded-lg flex h-8 w-8 items-center justify-center border border-slate-300 bg-[#F8F9FB] text-slate-500 hover:border-[#EAB308] hover:text-amber-700"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              ref={campaignFormRef}
              onSubmit={handleSaveCampaign}
              noValidate
              className="space-y-5 p-6"
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-amber-700">
                    Advertising Channel
                  </label>
                  <select
                    value={campaignForm.channel}
                    onChange={(e) => {
                      const nextChannel = e.target.value as AdChannel;
                      if (campaignSubmitError) setCampaignSubmitError(null);
                      setCampaignForm((prev) => ({
                        ...prev,
                        channel: nextChannel,
                        destinationUrl:
                          nextChannel === 'google_adsense' &&
                          (prev.destinationUrl === 'https://' || prev.destinationUrl === 'http://')
                            ? ''
                            : nextChannel === 'direct_sponsor' && !prev.destinationUrl.trim()
                              ? 'https://'
                              : prev.destinationUrl
                      }));
                    }}
                    className="rounded-lg mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#EAB308] focus:outline-none"
                  >
                    <option value="direct_sponsor">Direct Brand Sponsorship</option>
                    <option value="google_adsense">Google AdSense Unit</option>
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-amber-700">
                    Placement (Hero &amp; Booking Excluded)
                  </label>
                  <select
                    value={campaignForm.placement}
                    onChange={(e) =>
                      setCampaignForm((prev) => ({
                        ...prev,
                        placement: e.target.value as AdPlacementId
                      }))
                    }
                    className="rounded-lg mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#EAB308] focus:outline-none"
                  >
                    {PLACEMENT_OPTIONS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    className={`block font-mono text-[10px] uppercase tracking-[0.16em] ${
                      getCampaignError('sponsorName') ? 'text-rose-600' : 'text-amber-700'
                    }`}
                  >
                    Sponsor / Brand Name *
                  </label>
                  <input
                    data-field="sponsorName"
                    type="text"
                    value={campaignForm.sponsorName}
                    onBlur={() => markCampaignTouched('sponsorName')}
                    onChange={(e) => {
                      markCampaignTouched('sponsorName');
                      setCampaignForm((prev) => ({ ...prev, sponsorName: e.target.value }));
                    }}
                    placeholder="e.g. Logitech G"
                    aria-invalid={Boolean(getCampaignError('sponsorName'))}
                    className={`mt-1.5 w-full px-3 py-2 text-xs ${INPUT_BASE_CLASS} ${
                      getCampaignError('sponsorName') ? INPUT_ERROR_CLASS : INPUT_NORMAL_CLASS
                    }`}
                  />
                  {getCampaignError('sponsorName') && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-600">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      <span>{getCampaignError('sponsorName')}</span>
                    </p>
                  )}
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-amber-700">
                    Sponsor Tier
                  </label>
                  <select
                    value={campaignForm.tier}
                    onChange={(e) =>
                      setCampaignForm((prev) => ({
                        ...prev,
                        tier: e.target.value as SponsorTier
                      }))
                    }
                    className="rounded-lg mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#EAB308] focus:outline-none"
                  >
                    <option value="title">Title Sponsor (Hero Partner Spotlight)</option>
                    <option value="featured">Featured Partner</option>
                    <option value="community">Community Partner</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    className={`block font-mono text-[10px] uppercase tracking-[0.16em] ${
                      getCampaignError('title') ? 'text-rose-600' : 'text-amber-700'
                    }`}
                  >
                    Campaign Headline *
                  </label>
                  <input
                    data-field="title"
                    type="text"
                    value={campaignForm.title}
                    onBlur={() => markCampaignTouched('title')}
                    onChange={(e) => {
                      markCampaignTouched('title');
                      setCampaignForm((prev) => ({ ...prev, title: e.target.value }));
                    }}
                    placeholder="Official Pro Racing Gear Partner"
                    aria-invalid={Boolean(getCampaignError('title'))}
                    className={`mt-1.5 w-full px-3 py-2 text-xs ${INPUT_BASE_CLASS} ${
                      getCampaignError('title') ? INPUT_ERROR_CLASS : INPUT_NORMAL_CLASS
                    }`}
                  />
                  {getCampaignError('title') && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-600">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      <span>{getCampaignError('title')}</span>
                    </p>
                  )}
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-amber-700">
                    Short Tagline (Optional)
                  </label>
                  <input
                    type="text"
                    value={campaignForm.tagline}
                    onChange={(e) =>
                      setCampaignForm((prev) => ({ ...prev, tagline: e.target.value }))
                    }
                    placeholder="Precision Force Feedback"
                    className="rounded-lg mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#EAB308] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  className={`block font-mono text-[10px] uppercase tracking-[0.16em] ${
                    getCampaignError('description') ? 'text-rose-600' : 'text-amber-700'
                  }`}
                >
                  Campaign Description *
                </label>
                <textarea
                  data-field="description"
                  rows={3}
                  value={campaignForm.description}
                  onBlur={() => markCampaignTouched('description')}
                  onChange={(e) => {
                    markCampaignTouched('description');
                    setCampaignForm((prev) => ({ ...prev, description: e.target.value }));
                  }}
                  placeholder="Describe the sponsor offer, product highlight, or partnership story…"
                  aria-invalid={Boolean(getCampaignError('description'))}
                  className={`mt-1.5 w-full px-3 py-2 text-xs ${INPUT_BASE_CLASS} ${
                    getCampaignError('description') ? INPUT_ERROR_CLASS : INPUT_NORMAL_CLASS
                  }`}
                />
                {getCampaignError('description') && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-600">
                    <AlertCircle className="h-3 w-3 shrink-0" />
                    <span>{getCampaignError('description')}</span>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    className={`block font-mono text-[10px] uppercase tracking-[0.16em] ${
                      getCampaignError('destinationUrl') ? 'text-rose-600' : 'text-amber-700'
                    }`}
                  >
                    External Sponsor URL (https://){' '}
                    {campaignForm.channel === 'direct_sponsor' ? '*' : '(Optional)'}
                  </label>
                  <input
                    data-field="destinationUrl"
                    type="url"
                    value={campaignForm.destinationUrl}
                    onBlur={() => markCampaignTouched('destinationUrl')}
                    onChange={(e) => {
                      markCampaignTouched('destinationUrl');
                      setCampaignForm((prev) => ({ ...prev, destinationUrl: e.target.value }));
                    }}
                    placeholder="https://partner-brand.com"
                    aria-invalid={Boolean(getCampaignError('destinationUrl'))}
                    className={`mt-1.5 w-full px-3 py-2 font-mono text-xs ${INPUT_BASE_CLASS} ${
                      getCampaignError('destinationUrl') ? INPUT_ERROR_CLASS : INPUT_NORMAL_CLASS
                    }`}
                  />
                  {getCampaignError('destinationUrl') && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-600">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      <span>{getCampaignError('destinationUrl')}</span>
                    </p>
                  )}
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-amber-700">
                    CTA Button Label
                  </label>
                  <input
                    type="text"
                    value={campaignForm.ctaLabel}
                    onChange={(e) =>
                      setCampaignForm((prev) => ({ ...prev, ctaLabel: e.target.value }))
                    }
                    placeholder="Visit Partner"
                    className="rounded-lg mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#EAB308] focus:outline-none"
                  />
                </div>
              </div>

              {campaignForm.channel === 'google_adsense' && (
                <div className="rounded-xl grid grid-cols-1 gap-4 border border-slate-200 bg-[#F8F9FB] p-4 sm:grid-cols-2">
                  <div>
                    <label
                      className={`block font-mono text-[10px] uppercase tracking-[0.16em] ${
                        getCampaignError('adSlotId') ? 'text-rose-600' : 'text-amber-700'
                      }`}
                    >
                      Google AdSense Slot ID *
                    </label>
                    <input
                      data-field="adSlotId"
                      type="text"
                      value={campaignForm.adSlotId}
                      onBlur={() => markCampaignTouched('adSlotId')}
                      onChange={(e) => {
                        markCampaignTouched('adSlotId');
                        setCampaignForm((prev) => ({ ...prev, adSlotId: e.target.value }));
                      }}
                      placeholder="1234567890"
                      aria-invalid={Boolean(getCampaignError('adSlotId'))}
                      className={`mt-1.5 w-full px-3 py-2 font-mono text-xs ${INPUT_BASE_CLASS} ${
                        getCampaignError('adSlotId') ? INPUT_ERROR_CLASS : INPUT_NORMAL_CLASS
                      }`}
                    />
                    {getCampaignError('adSlotId') && (
                      <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-600">
                        <AlertCircle className="h-3 w-3 shrink-0" />
                        <span>{getCampaignError('adSlotId')}</span>
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-amber-700">
                      Ad Format
                    </label>
                    <select
                      value={campaignForm.adFormat}
                      onChange={(e) =>
                        setCampaignForm((prev) => ({
                          ...prev,
                          adFormat: e.target.value as AdFormatType
                        }))
                      }
                      className="rounded-lg mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#EAB308] focus:outline-none"
                    >
                      <option value="responsive">Responsive</option>
                      <option value="horizontal">Horizontal</option>
                      <option value="in_feed">In-Feed</option>
                      <option value="card">Card</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Creative Asset Uploaders */}
              <div className="rounded-xl grid grid-cols-1 gap-4 border border-slate-200 bg-white p-4 sm:grid-cols-2">
                <div>
                  <label
                    className={`block font-mono text-[10px] uppercase tracking-[0.16em] ${
                      getCampaignError('logoUrl') ? 'text-rose-600' : 'text-amber-700'
                    }`}
                  >
                    Sponsor Logo (PNG / JPG / WEBP / GIF / AVIF)
                  </label>
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/tiff,image/avif,.png,.jpg,.jpeg,.webp,.gif,.bmp,.tif,.tiff,.avif"
                      className="hidden"
                      onChange={(e) => handleCreativeUpload('logo', e.target.files?.[0])}
                    />
                    <button
                      type="button"
                      disabled={uploadingField === 'logo'}
                      onClick={() => logoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 border border-amber-300 bg-amber-50/70 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-amber-700 hover:border-[#EAB308]"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {uploadingField === 'logo' ? 'Uploading…' : 'Upload Logo'}
                    </button>
                    {campaignForm.logoUrl && !getCampaignError('logoUrl') && (
                      <img
                        src={campaignForm.logoUrl}
                        alt="Logo preview"
                        className="h-9 w-9 border border-amber-200 bg-slate-100 object-contain p-0.5"
                      />
                    )}
                  </div>
                  <input
                    data-field="logoUrl"
                    type="text"
                    value={campaignForm.logoUrl}
                    onBlur={() => markCampaignTouched('logoUrl')}
                    onChange={(e) => {
                      markCampaignTouched('logoUrl');
                      setCampaignForm((prev) => ({ ...prev, logoUrl: e.target.value }));
                    }}
                    placeholder="Or paste https:// logo URL"
                    aria-invalid={Boolean(getCampaignError('logoUrl'))}
                    className={`mt-2 w-full px-2.5 py-1.5 font-mono text-[11px] ${INPUT_BASE_CLASS} ${
                      getCampaignError('logoUrl') ? INPUT_ERROR_CLASS : 'border-slate-200 focus:border-[#EAB308]'
                    }`}
                  />
                  {getCampaignError('logoUrl') && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-600">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      <span>{getCampaignError('logoUrl')}</span>
                    </p>
                  )}
                </div>

                <div>
                  <label
                    className={`block font-mono text-[10px] uppercase tracking-[0.16em] ${
                      getCampaignError('bannerUrl') ? 'text-rose-600' : 'text-amber-700'
                    }`}
                  >
                    Campaign Banner (16:9 Recommended)
                  </label>
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      ref={bannerInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/tiff,image/avif,.png,.jpg,.jpeg,.webp,.gif,.bmp,.tif,.tiff,.avif"
                      className="hidden"
                      onChange={(e) => handleCreativeUpload('banner', e.target.files?.[0])}
                    />
                    <button
                      type="button"
                      disabled={uploadingField === 'banner'}
                      onClick={() => bannerInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 border border-amber-300 bg-amber-50/70 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-amber-700 hover:border-[#EAB308]"
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                      {uploadingField === 'banner' ? 'Uploading…' : 'Upload Banner'}
                    </button>
                    {campaignForm.bannerUrl && !getCampaignError('bannerUrl') && (
                      <img
                        src={campaignForm.bannerUrl}
                        alt="Banner preview"
                        className="h-9 w-16 border border-amber-200 bg-slate-100 object-cover"
                      />
                    )}
                  </div>
                  <input
                    data-field="bannerUrl"
                    type="text"
                    value={campaignForm.bannerUrl}
                    onBlur={() => markCampaignTouched('bannerUrl')}
                    onChange={(e) => {
                      markCampaignTouched('bannerUrl');
                      setCampaignForm((prev) => ({ ...prev, bannerUrl: e.target.value }));
                    }}
                    placeholder="Or paste https:// banner URL"
                    aria-invalid={Boolean(getCampaignError('bannerUrl'))}
                    className={`mt-2 w-full px-2.5 py-1.5 font-mono text-[11px] ${INPUT_BASE_CLASS} ${
                      getCampaignError('bannerUrl') ? INPUT_ERROR_CLASS : 'border-slate-200 focus:border-[#EAB308]'
                    }`}
                  />
                  {getCampaignError('bannerUrl') && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-600">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      <span>{getCampaignError('bannerUrl')}</span>
                    </p>
                  )}
                </div>
              </div>

              {/* Scheduling & Commercial Terms */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label
                    className={`block font-mono text-[10px] uppercase tracking-[0.16em] ${
                      getCampaignError('startDate') ? 'text-rose-600' : 'text-amber-700'
                    }`}
                  >
                    Start Date *
                  </label>
                  <input
                    data-field="startDate"
                    type="date"
                    value={campaignForm.startDate}
                    onBlur={() => markCampaignTouched('startDate')}
                    onChange={(e) => {
                      markCampaignTouched('startDate');
                      setCampaignForm((prev) => ({ ...prev, startDate: e.target.value }));
                    }}
                    aria-invalid={Boolean(getCampaignError('startDate'))}
                    className={`mt-1.5 w-full px-3 py-2 font-mono text-xs ${INPUT_BASE_CLASS} ${
                      getCampaignError('startDate') ? INPUT_ERROR_CLASS : INPUT_NORMAL_CLASS
                    }`}
                  />
                  {getCampaignError('startDate') && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-600">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      <span>{getCampaignError('startDate')}</span>
                    </p>
                  )}
                </div>

                <div>
                  <label
                    className={`block font-mono text-[10px] uppercase tracking-[0.16em] ${
                      getCampaignError('endDate') ? 'text-rose-600' : 'text-amber-700'
                    }`}
                  >
                    End Date *
                  </label>
                  <input
                    data-field="endDate"
                    type="date"
                    value={campaignForm.endDate}
                    onBlur={() => markCampaignTouched('endDate')}
                    onChange={(e) => {
                      markCampaignTouched('endDate');
                      setCampaignForm((prev) => ({ ...prev, endDate: e.target.value }));
                    }}
                    aria-invalid={Boolean(getCampaignError('endDate'))}
                    className={`mt-1.5 w-full px-3 py-2 font-mono text-xs ${INPUT_BASE_CLASS} ${
                      getCampaignError('endDate') ? INPUT_ERROR_CLASS : INPUT_NORMAL_CLASS
                    }`}
                  />
                  {getCampaignError('endDate') && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-600">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      <span>{getCampaignError('endDate')}</span>
                    </p>
                  )}
                </div>

                <div>
                  <label
                    className={`block font-mono text-[10px] uppercase tracking-[0.16em] ${
                      getCampaignError('priority') ? 'text-rose-600' : 'text-amber-700'
                    }`}
                  >
                    Priority (0–100)
                  </label>
                  <input
                    data-field="priority"
                    type="number"
                    min="0"
                    max="100"
                    value={campaignForm.priority}
                    onBlur={() => markCampaignTouched('priority')}
                    onChange={(e) => {
                      markCampaignTouched('priority');
                      setCampaignForm((prev) => ({
                        ...prev,
                        priority: Number(e.target.value)
                      }));
                    }}
                    aria-invalid={Boolean(getCampaignError('priority'))}
                    className={`mt-1.5 w-full px-3 py-2 font-mono text-xs ${INPUT_BASE_CLASS} ${
                      getCampaignError('priority') ? INPUT_ERROR_CLASS : INPUT_NORMAL_CLASS
                    }`}
                  />
                  {getCampaignError('priority') && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-600">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      <span>{getCampaignError('priority')}</span>
                    </p>
                  )}
                </div>

                <div>
                  <label
                    className={`block font-mono text-[10px] uppercase tracking-[0.16em] ${
                      getCampaignError('revenueAmount') ? 'text-rose-600' : 'text-amber-700'
                    }`}
                  >
                    Contracted Revenue (₹)
                  </label>
                  <input
                    data-field="revenueAmount"
                    type="number"
                    min="0"
                    step="1"
                    value={campaignForm.revenueAmount}
                    onBlur={() => markCampaignTouched('revenueAmount')}
                    onChange={(e) => {
                      markCampaignTouched('revenueAmount');
                      setCampaignForm((prev) => ({ ...prev, revenueAmount: e.target.value }));
                    }}
                    aria-invalid={Boolean(getCampaignError('revenueAmount'))}
                    className={`mt-1.5 w-full px-3 py-2 font-mono text-xs ${INPUT_BASE_CLASS} ${
                      getCampaignError('revenueAmount') ? INPUT_ERROR_CLASS : INPUT_NORMAL_CLASS
                    }`}
                  />
                  {getCampaignError('revenueAmount') && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-600">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      <span>{getCampaignError('revenueAmount')}</span>
                    </p>
                  )}
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-amber-700">
                    Billing Status
                  </label>
                  <select
                    value={campaignForm.billingStatus}
                    onChange={(e) =>
                      setCampaignForm((prev) => ({
                        ...prev,
                        billingStatus: e.target.value as 'pending' | 'invoiced' | 'paid'
                      }))
                    }
                    className="rounded-lg mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#EAB308] focus:outline-none"
                  >
                    <option value="pending">Pending</option>
                    <option value="invoiced">Invoiced</option>
                    <option value="paid">Paid</option>
                  </select>
                </div>

                <div className="flex flex-col justify-end">
                  <label
                    className={`flex w-full cursor-pointer items-center justify-between border px-3 py-2 transition-colors ${
                      getCampaignError('isActive')
                        ? 'border-rose-500 bg-rose-50 ring-1 ring-rose-500/45'
                        : 'border-slate-300 bg-white'
                    }`}
                  >
                    <span
                      className={`text-xs font-semibold ${
                        getCampaignError('isActive') ? 'text-rose-800' : 'text-[#0F172A]'
                      }`}
                    >
                      Campaign Active
                    </span>
                    <input
                      data-field="isActive"
                      type="checkbox"
                      checked={campaignForm.isActive}
                      onChange={(e) => {
                        markCampaignTouched('isActive');
                        setCampaignForm((prev) => ({ ...prev, isActive: e.target.checked }));
                      }}
                      aria-invalid={Boolean(getCampaignError('isActive'))}
                      className="h-4 w-4 accent-[#FACC15]"
                    />
                  </label>
                  {getCampaignError('isActive') && (
                    <p className="mt-1 flex items-start gap-1 text-[11px] text-rose-600">
                      <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
                      <span>{getCampaignError('isActive')}</span>
                    </p>
                  )}
                </div>
              </div>

              {campaignSubmitError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800"
                >
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <div>
                    <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-rose-600">
                      Submission Problem
                    </p>
                    <p className="mt-0.5">{campaignSubmitError}</p>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setCampaignModalOpen(false)}
                  className="rounded-lg border border-slate-300 bg-[#F8F9FB] px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-400 hover:text-[#0F172A]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#FACC15] px-5 py-2 text-xs font-bold uppercase tracking-[0.14em] text-[#0F172A] hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving…' : campaignForm.id ? 'Update Campaign' : 'Publish Campaign'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Live Storefront Ad Preview Modal */}
      <AdPreviewModal
        campaign={previewCampaign}
        placementLabel={
          previewCampaign
            ? PLACEMENT_LABEL_MAP[previewCampaign.placement] || previewCampaign.placement
            : ''
        }
        scheduleStatus={
          previewCampaign ? getCampaignScheduleStatus(previewCampaign, todayIso) : 'paused'
        }
        daysRemaining={
          previewCampaign ? getDaysRemaining(previewCampaign.endDate, todayIso) : 0
        }
        onClose={() => setPreviewCampaign(null)}
        onEdit={openEditCampaign}
      />

      {/* Impact-Aware Delete Confirmation Modal (Single & Bulk) */}
      <AdDeleteConfirmModal
        target={deleteModalTarget}
        todayIso={todayIso}
        placementLabels={PLACEMENT_LABEL_MAP}
        busy={bulkBusy || saving}
        onClose={() => setDeleteModalTarget(null)}
        onConfirmDelete={handleConfirmDeleteTarget}
        onPauseInstead={handlePauseInsteadOfDelete}
      />

      {/* Always-Visible Floating Confirmation & Error Notification Toast */}
      {feedback && (
        <div
          key={feedback.id}
          role="status"
          aria-live="assertive"
          className={`fixed bottom-5 right-5 z-[160] flex w-[calc(100vw-2.5rem)] max-w-md items-start gap-3 rounded-xl border px-4 py-3.5 shadow-xl backdrop-blur-md ${
            feedback.type === 'success'
              ? 'border-amber-300 bg-white text-[#0F172A]'
              : 'border-rose-300 bg-rose-50 text-rose-950'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          ) : (
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          )}
          <div className="min-w-0 flex-1">
            <p
              className={`font-mono text-[10px] font-bold uppercase tracking-[0.18em] ${
                feedback.type === 'success' ? 'text-amber-700' : 'text-rose-600'
              }`}
            >
              {feedback.title}
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-700">{feedback.text}</p>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-500 hover:text-[#0F172A]"
            aria-label="Close notification"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
};
