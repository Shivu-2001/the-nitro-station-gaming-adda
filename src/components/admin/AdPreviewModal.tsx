import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Calendar,
  Edit3,
  ExternalLink,
  Eye,
  Globe,
  LayoutGrid,
  Monitor,
  RectangleHorizontal,
  ShieldCheck,
  X
} from 'lucide-react';
import { AdCampaign } from '../../../shared/types';
import { isSafeExternalUrl } from '../../utils/adConsent';
import { formatDateIN } from '../../utils/financeExport';

type PreviewLayoutMode = 'spotlight' | 'card' | 'banner';

interface AdPreviewModalProps {
  campaign: AdCampaign | null;
  placementLabel: string;
  scheduleStatus: 'live' | 'scheduled' | 'paused' | 'ended';
  daysRemaining: number;
  onClose: () => void;
  onEdit: (campaign: AdCampaign) => void;
}

export const AdPreviewModal: React.FC<AdPreviewModalProps> = ({
  campaign,
  placementLabel,
  scheduleStatus,
  daysRemaining,
  onClose,
  onEdit
}) => {
  const [layoutMode, setLayoutMode] = useState<PreviewLayoutMode>('spotlight');
  const [bannerError, setBannerError] = useState(false);
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    if (!campaign) return;
    setBannerError(false);
    setLogoError(false);
    if (campaign.placement === 'featured_partners') {
      setLayoutMode(campaign.tier === 'title' ? 'spotlight' : 'card');
    } else {
      setLayoutMode('banner');
    }
  }, [campaign]);

  useEffect(() => {
    if (!campaign) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [campaign, onClose]);

  if (!campaign) return null;

  const safeHref = isSafeExternalUrl(campaign.destinationUrl) ? campaign.destinationUrl : undefined;
  const tierLabel =
    campaign.tier === 'title'
      ? 'Title Sponsor'
      : campaign.tier === 'featured'
        ? 'Featured Partner'
        : 'Arena Partner';

  const statusTone =
    scheduleStatus === 'live'
      ? 'text-emerald-700'
      : scheduleStatus === 'scheduled'
        ? 'text-sky-700'
        : scheduleStatus === 'paused'
          ? 'text-amber-700'
          : 'text-slate-500';

  const scheduleSummary =
    scheduleStatus === 'live'
      ? daysRemaining === 0
        ? 'Ends today'
        : `${daysRemaining} day${daysRemaining === 1 ? '' : 's'} left`
      : scheduleStatus === 'scheduled'
        ? `Starts ${formatDateIN(campaign.startDate)}`
        : scheduleStatus === 'ended'
          ? `Ended ${formatDateIN(campaign.endDate)}`
          : 'Paused';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ad-preview-modal-title"
      className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-200 bg-white font-sans text-[#0F172A] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Clean Light Modal Header */}
        <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-500">
              <span className="font-semibold text-amber-700">Storefront Preview</span>
              <span aria-hidden="true">·</span>
              <span className={`font-semibold uppercase ${statusTone}`}>{scheduleStatus}</span>
              <span aria-hidden="true">·</span>
              <span>{placementLabel}</span>
            </div>
            <h3
              id="ad-preview-modal-title"
              className="mt-0.5 truncate font-display text-lg font-bold text-[#0F172A]"
            >
              {campaign.sponsorName} — {campaign.title}
            </h3>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(campaign);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#FACC15] px-3.5 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#EAB308] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit Ad
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
              aria-label="Close storefront preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="space-y-6 p-6">
          {/* Preview Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <Eye className="h-4 w-4 shrink-0 text-amber-600" />
              <span>Accurate dark-storefront render — impressions and clicks are not recorded here.</span>
            </div>

            {campaign.channel === 'direct_sponsor' && (
              <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
                {(
                  [
                    { id: 'spotlight', label: 'Spotlight', icon: Monitor },
                    { id: 'card', label: 'Partner Card', icon: LayoutGrid },
                    { id: 'banner', label: 'Banner', icon: RectangleHorizontal }
                  ] as Array<{
                    id: PreviewLayoutMode;
                    label: string;
                    icon: React.ComponentType<{ className?: string }>;
                  }>
                ).map((mode) => {
                  const Icon = mode.icon;
                  const active = layoutMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setLayoutMode(mode.id)}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#FACC15] text-[#0F172A] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {mode.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Inner Storefront Canvas (Intentionally dark so admins see exact public website contrast) */}
          <div className="rounded-xl border border-slate-800 bg-[#050811] p-5 sm:p-6">
            {campaign.channel === 'google_adsense' ? (
              <div className="border border-[#D6A845]/30 bg-[#0A1021] p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
                  <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.18em] text-[#D6A845]">
                    <Globe className="h-3.5 w-3.5 text-[#FACC15]" />
                    <span>Advertisement · Google AdSense Unit</span>
                  </div>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    Slot ID: {campaign.adSlotId || 'Not configured'} · Format: {campaign.adFormat || 'responsive'}
                  </span>
                </div>
                <div className="mt-5 flex min-h-[160px] flex-col items-center justify-center border border-dashed border-[#D6A845]/35 bg-[#060A15] p-6 text-center">
                  <p className="font-display text-lg font-bold text-white">
                    {campaign.sponsorName} — {campaign.title}
                  </p>
                  <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-slate-400">
                    {campaign.description}
                  </p>
                  <p className="mt-4 font-mono text-[11px] text-[#D6A845]">
                    Responsive AdSense creative will render asynchronously inside {placementLabel} once approved &amp; enabled.
                  </p>
                </div>
              </div>
            ) : layoutMode === 'spotlight' ? (
              <article className="grid grid-cols-1 overflow-hidden border border-[#D6A845]/35 bg-[#0A1021] lg:grid-cols-12">
                <div className="relative aspect-[16/9] overflow-hidden bg-[#050914] lg:col-span-7 lg:aspect-auto lg:min-h-[280px]">
                  {campaign.bannerUrl && !bannerError ? (
                    <>
                      <img
                        src={campaign.bannerUrl}
                        alt={campaign.title}
                        referrerPolicy="no-referrer"
                        onError={() => setBannerError(true)}
                        className="h-full w-full object-cover"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060A15] via-transparent to-transparent lg:bg-gradient-to-r lg:from-transparent lg:via-transparent lg:to-[#0A1021]/90" />
                    </>
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-[radial-gradient(circle_at_30%_30%,rgba(250,204,21,0.16),transparent_60%),linear-gradient(135deg,#060A15_0%,#0F1B38_100%)] p-8 text-center">
                      <span className="font-display text-3xl font-extrabold uppercase tracking-[0.18em] text-[#FACC15]">
                        {campaign.sponsorName}
                      </span>
                      <span className="mt-2 font-mono text-[11px] uppercase tracking-[0.22em] text-[#D6A845]">
                        {tierLabel}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-col justify-between p-6 lg:col-span-5">
                  <div>
                    <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em]">
                      <span className="font-bold text-[#FACC15]">Sponsored</span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="text-[#D6A845]">{tierLabel}</span>
                    </div>

                    <div className="mt-4 flex items-center gap-3.5">
                      {campaign.logoUrl && !logoError ? (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden border border-[#D6A845]/35 bg-[#050811] p-1.5">
                          <img
                            src={campaign.logoUrl}
                            alt={`${campaign.sponsorName} logo`}
                            referrerPolicy="no-referrer"
                            onError={() => setLogoError(true)}
                            className="h-full w-full object-contain"
                          />
                        </div>
                      ) : (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center border border-[#D6A845]/35 bg-[#050811] font-display text-base font-bold text-[#FACC15]">
                          {campaign.sponsorName.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate font-mono text-[11px] uppercase tracking-[0.16em] text-slate-400">
                          {campaign.sponsorName}
                        </p>
                        <h4 className="font-display text-xl font-bold leading-snug text-white">
                          {campaign.title}
                        </h4>
                      </div>
                    </div>

                    {campaign.tagline && (
                      <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.15em] text-[#D6A845]">
                        {campaign.tagline}
                      </p>
                    )}

                    <p className="mt-3 text-sm leading-relaxed text-slate-300">
                      {campaign.description}
                    </p>
                  </div>

                  <div className="mt-6 flex items-center justify-between border-t border-slate-800/80 pt-4">
                    <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">
                      Verified Brand Partner
                    </span>
                    <span className="inline-flex items-center gap-2 bg-[#FACC15] px-4 py-2 text-xs font-bold uppercase tracking-[0.14em] text-[#050811]">
                      {campaign.ctaLabel || 'Explore Partner'}
                      <ArrowUpRight className="h-4 w-4" />
                    </span>
                  </div>
                </div>
              </article>
            ) : layoutMode === 'card' ? (
              <div className="mx-auto max-w-sm">
                <article className="flex flex-col overflow-hidden border border-[#D6A845]/25 bg-[#090F20]">
                  <div className="relative aspect-[16/9] overflow-hidden border-b border-slate-800/80 bg-[#050813]">
                    {campaign.bannerUrl && !bannerError ? (
                      <>
                        <img
                          src={campaign.bannerUrl}
                          alt={campaign.title}
                          referrerPolicy="no-referrer"
                          onError={() => setBannerError(true)}
                          className="h-full w-full object-cover"
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090F20]/90 via-transparent to-transparent" />
                      </>
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center bg-[radial-gradient(circle_at_70%_25%,rgba(214,168,69,0.16),transparent_60%),linear-gradient(145deg,#070C1A_0%,#0E1933_100%)] p-5 text-center">
                        <span className="font-display text-xl font-bold uppercase tracking-[0.16em] text-[#FACC15]">
                          {campaign.sponsorName}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em]">
                        <span className="font-bold text-[#FACC15]">Sponsored</span>
                        <span className="text-slate-600" aria-hidden="true">·</span>
                        <span className="text-[#D6A845]">{tierLabel}</span>
                      </div>

                      <div className="mt-3.5 flex items-center gap-3">
                        {campaign.logoUrl && !logoError ? (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden border border-[#D6A845]/30 bg-[#050811] p-1">
                            <img
                              src={campaign.logoUrl}
                              alt={`${campaign.sponsorName} logo`}
                              referrerPolicy="no-referrer"
                              onError={() => setLogoError(true)}
                              className="h-full w-full object-contain"
                            />
                          </div>
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center border border-[#D6A845]/30 bg-[#050811] font-display text-xs font-bold text-[#FACC15]">
                            {campaign.sponsorName.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">
                            {campaign.sponsorName}
                          </p>
                          <h4 className="truncate font-display text-base font-bold text-white">
                            {campaign.title}
                          </h4>
                        </div>
                      </div>

                      <p className="mt-3 text-xs leading-relaxed text-slate-300">
                        {campaign.description}
                      </p>
                    </div>

                    <div className="mt-5 flex items-center justify-between border-t border-slate-800/80 pt-3.5">
                      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-500">
                        External Partner Link
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#FACC15]">
                        {campaign.ctaLabel || 'Visit Site'}
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </div>
                </article>
              </div>
            ) : (
              <article className="flex flex-col gap-5 border border-[#D6A845]/30 bg-[#0A1021] p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-4 min-w-0">
                  {campaign.logoUrl && !logoError ? (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden border border-[#D6A845]/30 bg-[#050811] p-1.5">
                      <img
                        src={campaign.logoUrl}
                        alt={`${campaign.sponsorName} logo`}
                        referrerPolicy="no-referrer"
                        onError={() => setLogoError(true)}
                        className="h-full w-full object-contain"
                      />
                    </div>
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center border border-[#D6A845]/30 bg-[#050811] font-display text-sm font-bold text-[#FACC15]">
                      {campaign.sponsorName.slice(0, 2).toUpperCase()}
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em]">
                      <span className="font-bold text-[#FACC15]">Sponsored</span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="text-[#D6A845]">{campaign.sponsorName}</span>
                      {campaign.tagline && (
                        <>
                          <span className="text-slate-600" aria-hidden="true">·</span>
                          <span className="text-slate-400">{campaign.tagline}</span>
                        </>
                      )}
                    </div>
                    <h4 className="mt-1 font-display text-lg font-bold text-white">
                      {campaign.title}
                    </h4>
                    <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-300">
                      {campaign.description}
                    </p>
                  </div>
                </div>

                <div className="shrink-0">
                  <span className="inline-flex items-center gap-2 bg-[#FACC15] px-4 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-[#050811] whitespace-nowrap">
                    {campaign.ctaLabel || 'Visit Partner'}
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                </div>
              </article>
            )}
          </div>

          {/* Clean Light Campaign Metadata Footer */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-[#F8F9FB] p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500">
                Schedule Window
              </p>
              <p className="mt-1 flex items-center gap-1.5 font-mono text-slate-800 tabular-nums">
                <Calendar className="h-3.5 w-3.5 text-amber-600" />
                {formatDateIN(campaign.startDate)} → {formatDateIN(campaign.endDate)}
              </p>
              <p className={`mt-0.5 font-mono text-[11px] font-medium ${statusTone}`}>{scheduleSummary}</p>
            </div>

            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500">
                Delivery Priority
              </p>
              <p className="mt-1 font-mono text-sm font-bold text-[#0F172A] tabular-nums">
                Priority {campaign.priority ?? 10} / 100
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">Higher priority displays first</p>
            </div>

            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500">
                Recorded Performance
              </p>
              <p className="mt-1 font-mono text-slate-800 tabular-nums">
                {campaign.impressions.toLocaleString('en-IN')} views ·{' '}
                {campaign.clicks.toLocaleString('en-IN')} clicks
              </p>
              <p className="mt-0.5 font-mono text-[11px] font-semibold text-amber-700 tabular-nums">
                CTR{' '}
                {campaign.impressions > 0
                  ? ((campaign.clicks / campaign.impressions) * 100).toFixed(2)
                  : '0.00'}
                %
              </p>
            </div>

            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500">
                Destination Link
              </p>
              {safeHref ? (
                <a
                  href={safeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-flex max-w-full items-center gap-1.5 truncate font-mono text-xs font-medium text-amber-700 hover:text-amber-800 hover:underline"
                >
                  <span className="truncate">{safeHref.replace(/^https?:\/\//, '')}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              ) : (
                <p className="mt-1 flex items-center gap-1 text-slate-500">
                  <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
                  Managed by AdSense
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
