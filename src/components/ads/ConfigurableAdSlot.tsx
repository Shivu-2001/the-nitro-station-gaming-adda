import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { AdPlacementId, PublicAdItem, PublicAdsPayload } from '../../../shared/types';
import { api } from '../../services/api';
import {
  canRenderAdSenseWithConsent,
  getAdVisitorKey,
  isSafeExternalUrl,
  loadGoogleAdSenseScript,
  useAdConsent
} from '../../utils/adConsent';

interface ConfigurableAdSlotProps {
  placement: AdPlacementId;
  publicAds: PublicAdsPayload | null;
  className?: string;
}

const AdSenseUnit: React.FC<{
  publisherId: string;
  adSlotId: string;
  adFormat: string;
  placement: AdPlacementId;
}> = ({ publisherId, adSlotId, adFormat, placement }) => {
  const insRef = useRef<HTMLModElement | null>(null);
  const pushedRef = useRef(false);
  const [scriptLoaded, setScriptLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    loadGoogleAdSenseScript(publisherId).then((loaded) => {
      if (active && loaded) {
        setScriptLoaded(true);
      }
    });
    return () => {
      active = false;
    };
  }, [publisherId]);

  useEffect(() => {
    if (!scriptLoaded || pushedRef.current || !insRef.current) return;
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
      pushedRef.current = true;
    } catch {
      // AdSense gracefully handles duplicate or blocked pushes
    }
  }, [scriptLoaded, adSlotId]);

  const googleFormat =
    adFormat === 'horizontal'
      ? 'horizontal'
      : adFormat === 'in_feed'
        ? 'fluid'
        : 'auto';

  return (
    <div
      data-ad-placement={placement}
      className="mx-auto w-full max-w-[1280px] border border-[#D6A845]/20 bg-[#080D1B] p-4 sm:p-5"
    >
      <div className="mb-2.5 flex items-center justify-between border-b border-slate-800/80 pb-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#D6A845]">
          Advertisement
        </span>
        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">
          Google AdSense · Policy Verified
        </span>
      </div>
      <div className="min-h-[96px] w-full overflow-hidden bg-[#060A14]">
        <ins
          ref={insRef}
          className="adsbygoogle block w-full"
          data-ad-client={publisherId}
          data-ad-slot={adSlotId}
          data-ad-format={googleFormat}
          data-full-width-responsive="true"
        />
      </div>
    </div>
  );
};

const DirectSponsorBanner: React.FC<{
  ad: PublicAdItem;
  placement: AdPlacementId;
}> = ({ ad, placement }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const trackedRef = useRef(false);
  const [bannerError, setBannerError] = useState(false);
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || trackedRef.current) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.45);
        if (visible && !trackedRef.current) {
          timer = setTimeout(() => {
            if (!trackedRef.current) {
              trackedRef.current = true;
              api.trackAdEvent({
                adId: ad.id,
                eventType: 'impression',
                placement,
                visitorKey: getAdVisitorKey()
              });
            }
          }, 900);
        } else if (!visible && timer) {
          clearTimeout(timer);
          timer = null;
        }
      },
      { threshold: [0.45] }
    );

    observer.observe(el);
    return () => {
      if (timer) clearTimeout(timer);
      observer.disconnect();
    };
  }, [ad.id, placement]);

  const safeHref = isSafeExternalUrl(ad.destinationUrl) ? ad.destinationUrl : undefined;

  const handleClick = () => {
    api.trackAdEvent({
      adId: ad.id,
      eventType: 'click',
      placement,
      visitorKey: getAdVisitorKey()
    });
  };

  return (
    <div
      ref={containerRef}
      data-ad-placement={placement}
      className="group relative mx-auto w-full max-w-[1280px] overflow-hidden border border-[#D6A845]/28 bg-[#080E1E] transition-colors duration-300 hover:border-[#FACC15]/55"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div className="flex flex-col justify-between p-5 sm:p-7 lg:col-span-7">
          <div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[#FACC15]">
                Sponsored
              </span>
              <span className="h-3 w-px bg-[#D6A845]/40" aria-hidden="true" />
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#D6A845]">
                {ad.sponsorName}
              </span>
            </div>

            <div className="mt-3.5 flex items-center gap-3.5">
              {ad.logoUrl && !logoError ? (
                <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden border-0 bg-transparent">
                  <img
                    src={ad.logoUrl}
                    alt={`${ad.sponsorName} logo`}
                    loading="eager"
                    onError={() => setLogoError(true)}
                    className="h-full w-full border-0 bg-transparent object-contain"
                  />
                </div>
              ) : (
                <div className="flex h-11 w-11 shrink-0 items-center justify-center border border-[#D6A845]/30 bg-[#050811] font-display text-sm font-bold text-[#FACC15]">
                  {ad.sponsorName.slice(0, 2).toUpperCase()}
                </div>
              )}

              <div className="min-w-0">
                <h3 className="font-display text-lg font-bold leading-snug tracking-tight text-white sm:text-xl">
                  {ad.title}
                </h3>
                {ad.tagline && (
                  <p className="mt-0.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[#D6A845]/90">
                    {ad.tagline}
                  </p>
                )}
              </div>
            </div>

            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300">
              {ad.description}
            </p>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-800/80 pt-4">
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500">
              Official Nitro Partner Placement
            </span>

            {safeHref && (
              <a
                href={safeHref}
                target="_blank"
                rel="noopener noreferrer sponsored"
                onClick={handleClick}
                className="inline-flex items-center gap-2 bg-[#FACC15] px-4 py-2 text-xs font-bold uppercase tracking-[0.14em] text-[#050811] transition-colors hover:bg-[#FDE047]"
              >
                {ad.ctaLabel || 'Visit Partner'}
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </div>

        <div className="relative min-h-[180px] overflow-hidden border-0 bg-transparent lg:col-span-5 lg:min-h-[220px]">
          {ad.bannerUrl && !bannerError ? (
            <img
              src={ad.bannerUrl}
              alt={ad.title}
              loading="eager"
              onError={() => setBannerError(true)}
              className="h-full w-full border-0 bg-transparent object-contain transition-transform duration-500 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-[radial-gradient(circle_at_70%_30%,rgba(250,204,21,0.14),transparent_60%),linear-gradient(135deg,#070C1A_0%,#0E1933_100%)] p-6 text-center">
              <span className="font-display text-2xl font-extrabold uppercase tracking-[0.16em] text-[#FACC15]/90">
                {ad.sponsorName}
              </span>
              <span className="mt-2 font-mono text-[10px] uppercase tracking-[0.22em] text-[#D6A845]/80">
                Verified Direct Sponsorship
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const ConfigurableAdSlot: React.FC<ConfigurableAdSlotProps> = ({
  placement,
  publicAds,
  className = ''
}) => {
  const { consent } = useAdConsent();

  if (!publicAds) return null;

  // 1. Direct brand sponsorship configured for this placement takes priority
  const directSponsor = publicAds.campaigns.find(
    (c) => c.channel === 'direct_sponsor' && c.placement === placement
  );

  if (directSponsor) {
    return (
      <section
        aria-label={`Sponsored partner placement: ${directSponsor.sponsorName}`}
        className={`w-full bg-[#050811] px-4 py-8 sm:px-6 lg:px-10 ${className}`}
      >
        <DirectSponsorBanner ad={directSponsor} placement={placement} />
      </section>
    );
  }

  // 2. Approved & enabled Google AdSense unit for this placement (strictly consent-checked)
  const adsensePlacement = publicAds.adsensePlacements[placement];
  const adsenseCampaign = publicAds.campaigns.find(
    (c) => c.channel === 'google_adsense' && c.placement === placement && c.adSlotId
  );

  const effectiveSlotId = adsenseCampaign?.adSlotId || adsensePlacement?.adSlotId;
  const effectiveFormat = adsenseCampaign?.adFormat || adsensePlacement?.adFormat || 'responsive';

  if (
    publicAds.adsenseReady &&
    publicAds.publisherId &&
    effectiveSlotId &&
    canRenderAdSenseWithConsent(consent, publicAds.requireConsent)
  ) {
    return (
      <section
        aria-label="Advertisement"
        className={`w-full bg-[#050811] px-4 py-8 sm:px-6 lg:px-10 ${className}`}
      >
        <AdSenseUnit
          publisherId={publicAds.publisherId}
          adSlotId={effectiveSlotId}
          adFormat={effectiveFormat}
          placement={placement}
        />
      </section>
    );
  }

  // 3. Nothing approved or active — render nothing (zero unapproved scripts, zero blank placeholder boxes)
  return null;
};
