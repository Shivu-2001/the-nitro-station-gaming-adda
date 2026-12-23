import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Handshake, ShieldCheck } from 'lucide-react';
import { PublicAdItem, PublicAdsPayload } from '../../../shared/types';
import { api } from '../../services/api';
import { getAdVisitorKey, isSafeExternalUrl } from '../../utils/adConsent';

interface FeaturedPartnersSectionProps {
  publicAds: PublicAdsPayload | null;
  whatsappPhone?: string;
}

const PartnerCard: React.FC<{
  partner: PublicAdItem;
  featuredLayout?: boolean;
}> = ({ partner, featuredLayout = false }) => {
  const cardRef = useRef<HTMLElement | null>(null);
  const trackedRef = useRef(false);
  const [bannerError, setBannerError] = useState(false);
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    const el = cardRef.current;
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
                adId: partner.id,
                eventType: 'impression',
                placement: 'featured_partners',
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
  }, [partner.id]);

  const safeHref = isSafeExternalUrl(partner.destinationUrl) ? partner.destinationUrl : undefined;
  const tierLabel =
    partner.tier === 'title'
      ? 'Title Sponsor'
      : partner.tier === 'featured'
        ? 'Featured Partner'
        : 'Arena Partner';

  const handleClick = () => {
    api.trackAdEvent({
      adId: partner.id,
      eventType: 'click',
      placement: 'featured_partners',
      visitorKey: getAdVisitorKey()
    });
  };

  if (featuredLayout) {
    return (
      <article
        ref={cardRef}
        className="group grid grid-cols-1 overflow-hidden border border-[#D6A845]/35 bg-[#0A1021] transition-colors duration-300 hover:border-[#FACC15]/70 lg:grid-cols-12"
      >
        <div className="relative aspect-[16/9] min-w-0 overflow-hidden border-0 bg-transparent lg:col-span-7 lg:aspect-auto lg:min-h-[300px]">
          {partner.bannerUrl && !bannerError ? (
            <img
              src={partner.bannerUrl}
              alt={partner.title}
              loading="eager"
              onError={() => setBannerError(true)}
              className="h-full w-full border-0 bg-transparent object-contain transition-transform duration-700 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-[radial-gradient(circle_at_30%_30%,rgba(250,204,21,0.16),transparent_60%),linear-gradient(135deg,#060A15_0%,#0F1B38_100%)] p-6 text-center sm:p-8">
              <span className="max-w-full break-words font-display text-2xl font-extrabold uppercase tracking-[0.16em] text-[#FACC15] sm:text-3xl sm:tracking-[0.18em]">
                {partner.sponsorName}
              </span>
              <span className="mt-2 font-mono text-[11px] uppercase tracking-[0.22em] text-[#D6A845]">
                {tierLabel}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-5">
          <div>
            <div className="flex items-center gap-3">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-[#FACC15]">
                Sponsored
              </span>
              <span className="h-3 w-px bg-[#D6A845]/40" aria-hidden="true" />
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#D6A845]">
                {tierLabel}
              </span>
            </div>

            <div className="mt-5 flex items-center gap-3.5">
              {partner.logoUrl && !logoError ? (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden border-0 bg-transparent">
                  <img
                    src={partner.logoUrl}
                    alt={`${partner.sponsorName} logo`}
                    loading="eager"
                    onError={() => setLogoError(true)}
                    className="h-full w-full border-0 bg-transparent object-contain"
                  />
                </div>
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center border border-[#D6A845]/35 bg-[#050811] font-display text-base font-bold text-[#FACC15]">
                  {partner.sponsorName.slice(0, 2).toUpperCase()}
                </div>
              )}

              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-slate-400">
                  {partner.sponsorName}
                </p>
                <h3 className="font-display text-xl font-bold leading-snug text-white sm:text-2xl">
                  {partner.title}
                </h3>
              </div>
            </div>

            {partner.tagline && (
              <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.15em] text-[#D6A845]">
                {partner.tagline}
              </p>
            )}

            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              {partner.description}
            </p>
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-slate-800/80 pt-5">
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">
              Verified Brand Partner
            </span>
            {safeHref && (
              <a
                href={safeHref}
                target="_blank"
                rel="noopener noreferrer sponsored"
                onClick={handleClick}
                className="inline-flex items-center gap-2 bg-[#FACC15] px-4 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-[#050811] transition-colors hover:bg-[#FDE047]"
              >
                {partner.ctaLabel || 'Explore Partner'}
                <ArrowUpRight className="h-4 w-4" />
              </a>
            )}
          </div>
        </div>
      </article>
    );
  }

  return (
    <article
      ref={cardRef}
      className="group flex flex-col overflow-hidden border border-[#D6A845]/25 bg-[#090F20] transition-colors duration-300 hover:border-[#FACC15]/60"
    >
      <div className="relative aspect-[16/9] overflow-hidden border-0 bg-transparent">
        {partner.bannerUrl && !bannerError ? (
          <img
            src={partner.bannerUrl}
            alt={partner.title}
            loading="eager"
            onError={() => setBannerError(true)}
            className="h-full w-full border-0 bg-transparent object-contain transition-transform duration-500 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-[radial-gradient(circle_at_70%_25%,rgba(214,168,69,0.16),transparent_60%),linear-gradient(145deg,#070C1A_0%,#0E1933_100%)] p-5 text-center">
            <span className="font-display text-xl font-bold uppercase tracking-[0.16em] text-[#FACC15]">
              {partner.sponsorName}
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#FACC15]">
                Sponsored
              </span>
              <span className="h-2.5 w-px bg-[#D6A845]/40" aria-hidden="true" />
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#D6A845]">
                {tierLabel}
              </span>
            </div>
          </div>

          <div className="mt-3.5 flex items-center gap-3">
            {partner.logoUrl && !logoError ? (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden border-0 bg-transparent">
                <img
                  src={partner.logoUrl}
                  alt={`${partner.sponsorName} logo`}
                  loading="eager"
                  onError={() => setLogoError(true)}
                  className="h-full w-full border-0 bg-transparent object-contain"
                />
              </div>
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center border border-[#D6A845]/30 bg-[#050811] font-display text-xs font-bold text-[#FACC15]">
                {partner.sponsorName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">
                {partner.sponsorName}
              </p>
              <h3 className="truncate font-display text-base font-bold text-white">
                {partner.title}
              </h3>
            </div>
          </div>

          <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-slate-300">
            {partner.description}
          </p>
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-slate-800/80 pt-3.5">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-500">
            External Partner Link
          </span>
          {safeHref && (
            <a
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer sponsored"
              onClick={handleClick}
              className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#FACC15] transition-colors hover:text-[#FDE047]"
            >
              {partner.ctaLabel || 'Visit Site'}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>
    </article>
  );
};

export const FeaturedPartnersSection: React.FC<FeaturedPartnersSectionProps> = ({
  publicAds,
  whatsappPhone = '8088147099'
}) => {
  const partners = (publicAds?.campaigns || []).filter(
    (c) => c.channel === 'direct_sponsor' && c.placement === 'featured_partners'
  );

  const titlePartner = partners.find((p) => p.tier === 'title');
  const gridPartners = titlePartner
    ? partners.filter((p) => p.id !== titlePartner.id)
    : partners;

  const cleanWaPhone = whatsappPhone.replace(/\D/g, '');
  const partnerWaHref = `https://wa.me/91${cleanWaPhone.slice(-10)}?text=${encodeURIComponent(
    'Hi The Nitro Station team! We are interested in a Direct Brand Sponsorship / Featured Partner placement.'
  )}`;

  return (
    <section
      id="partners"
      aria-labelledby="featured-partners-heading"
      className="relative w-full overflow-x-clip border-y border-[#D6A845]/18 bg-[#060A14] py-12 sm:py-16 lg:py-20"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-10">
        {/* Editorial section header */}
        <div className="flex flex-col gap-5 border-b border-slate-800/80 pb-8 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.26em] text-[#D6A845]">
              Direct Brand Sponsorships · Sponsored Showcase
            </p>
            <h2
              id="featured-partners-heading"
              className="mt-2 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl"
            >
              Featured <span className="text-[#FACC15]">Partners</span>
            </h2>
            <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-slate-400">
              Curated gaming hardware, esports, and local lifestyle brands partnering with The
              Nitro Station. Every placement is transparently labeled and never interrupts gameplay
              or slot bookings.
            </p>
          </div>

          <a
            href={partnerWaHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-2 border border-[#D6A845]/45 bg-[#0C1428] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.15em] text-[#FACC15] transition-colors hover:border-[#FACC15] hover:bg-[#131F3D]"
          >
            <Handshake className="h-4 w-4" />
            Sponsor With Us
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>

        {partners.length > 0 ? (
          <div className="mt-9 space-y-6">
            {titlePartner && <PartnerCard partner={titlePartner} featuredLayout />}

            {gridPartners.length > 0 && (
              <div
                className={`grid grid-cols-1 gap-6 ${
                  gridPartners.length === 1
                    ? 'md:grid-cols-1'
                    : gridPartners.length === 2
                      ? 'md:grid-cols-2'
                      : 'md:grid-cols-2 lg:grid-cols-3'
                }`}
              >
                {gridPartners.map((partner) => (
                  <PartnerCard
                    key={partner.id}
                    partner={partner}
                    featuredLayout={gridPartners.length === 1 && !titlePartner}
                  />
                ))}
              </div>
            )}
          </div>
        ) : (
          /* Clean architectural sponsorship invitation when no active sponsors are published yet — zero fake ads */
          <div className="mt-8 grid grid-cols-1 items-center gap-6 border border-[#D6A845]/25 bg-[#090F20] p-6 sm:p-8 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <div className="flex items-center gap-2 text-[#D6A845]">
                <ShieldCheck className="h-4 w-4 text-[#FACC15]" />
                <span className="font-mono text-[10px] uppercase tracking-[0.22em]">
                  Partner Slots Open · Curated Dark-Theme Integration
                </span>
              </div>
              <h3 className="mt-3 font-display text-xl font-bold text-white sm:text-2xl">
                {publicAds?.partnerInquiryCta ||
                  'Partner with The Nitro Station — Reach Hubli’s Premier Gaming Audience'}
              </h3>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-400">
                Showcase your gaming peripherals, beverages, esports tournaments, or local brand
                directly inside our Featured Partners showcase with dedicated creative banners,
                transparent click analytics, and scheduled campaigns.
              </p>
            </div>

            <div className="flex flex-col items-start gap-3 lg:col-span-4 lg:items-end">
              <a
                href={partnerWaHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 bg-[#FACC15] px-5 py-3 text-xs font-bold uppercase tracking-[0.16em] text-[#050811] transition-colors hover:bg-[#FDE047]"
              >
                Book Brand Sponsorship
                <ArrowUpRight className="h-4 w-4" />
              </a>
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">
                Managed via Nitro Admin Dashboard
              </span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
