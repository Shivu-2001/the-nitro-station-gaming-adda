import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Clock, ExternalLink, MapPin, Phone } from 'lucide-react';
import { BusinessSettings } from '../../shared/types';
import { NitroButton } from '../components/ui/nitro-button';
import BorderGlow from '../components/reactbits/BorderGlow';
import { computePanFromElement, soundSystem } from '../utils/soundEffects';
import { hapticSystem } from '../utils/haptics';
import { STORE_INFO } from './catalog';

gsap.registerPlugin(ScrollTrigger);

interface LocationSectionProps {
  settings: BusinessSettings | null;
  reducedMotion: boolean;
  onNavigateTo: (sectionId: string) => void;
  onOpenMyBookings: () => void;
  onOpenAdmin: () => void;
  onOpenAdPreferences?: () => void;
  onOpenInfoPage?: (page: 'about' | 'contact' | 'privacy' | 'terms' | 'refund' | 'cookies' | 'data-deletion') => void;
}

export const LocationSection: React.FC<LocationSectionProps> = ({
  settings,
  reducedMotion,
  onNavigateTo,
  onOpenMyBookings,
  onOpenAdmin,
  onOpenAdPreferences,
  onOpenInfoPage,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLDivElement>(null);
  const infoListRef = useRef<HTMLDivElement>(null);
  const mapFrameRef = useRef<HTMLDivElement>(null);
  const [mapInteractive, setMapInteractive] = useState(false);

  const brandName = settings?.businessName?.trim() || STORE_INFO.brandName;
  const phone = settings?.phone || STORE_INFO.defaultPhone;
  const whatsappClean = phone.replace(/[^\d]/g, '');
  const phoneDigits = whatsappClean.slice(-10);
  const whatsappHref = `https://wa.me/${
    whatsappClean.length === 10 ? `91${whatsappClean}` : whatsappClean
  }?text=${encodeURIComponent(`Hi! I would like to inquire about a gaming session at ${brandName}.`)}`;

  const fullAddress = settings?.address?.fullFormatted || STORE_INFO.fullAddress;
  const openingHours =
    settings?.openingTimeFormatted || STORE_INFO.openingHours;
  const openDays = settings?.openDays?.trim() || '';
  const googleMapsUrl =
    settings?.googleMapsUrl ||
    settings?.address?.googleMapsUrl ||
    STORE_INFO.googleMapsUrl;
  const defaultEmbedQuery = 'Channamma Arcade Prashant Layout Vidyanagar Hubli 580031';
  const customEmbedQuery = (settings?.googleMapsEmbedQuery || '').trim();
  const googleMapsEmbedUrl =
    customEmbedQuery &&
    customEmbedQuery.toLowerCase() !== defaultEmbedQuery.toLowerCase()
      ? `https://maps.google.com/maps?q=${encodeURIComponent(customEmbedQuery)}&t=&z=16&ie=UTF8&iwloc=&output=embed`
      : STORE_INFO.googleMapsEmbedUrl;
  const instagramHandle = settings?.instagram || STORE_INFO.instagramHandle;
  const instagramUrl = settings?.instagramUrl || STORE_INFO.instagramUrl;
  const localityParts = [settings?.address?.locality, settings?.address?.city].filter(Boolean);
  const cityLine = localityParts.length > 0 ? localityParts.join(', ') : STORE_INFO.cityLine;
  const venueHeading = settings?.address?.building?.trim()
    ? `Visit ${settings.address.building.trim()}.`
    : `Visit ${brandName.split(/[–—]/)[0].trim()}.`;

  // Preserve Map / Location GPS Pin-Drop spatial audio cue + architectural reveals
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    if (reducedMotion) {
      const audioTrigger = ScrollTrigger.create({
        trigger: section,
        start: 'top 76%',
        end: 'bottom 20%',
        onEnter: () => soundSystem.playSectionCue('location'),
        onEnterBack: () => soundSystem.playSectionCue('location'),
      });
      return () => audioTrigger.kill();
    }

    const ctx = gsap.context(() => {
      if (headingRef.current) {
        gsap.fromTo(
          headingRef.current,
          { y: 18, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.72,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: headingRef.current,
              start: 'top 86%',
              end: 'bottom 8%',
              toggleActions: 'restart none restart reset',
              onEnter: () => soundSystem.playSectionCue('location'),
              onEnterBack: () => soundSystem.playSectionCue('location'),
            },
          }
        );
      }

      const rules = infoListRef.current?.querySelectorAll('[data-hairline-rule]');
      if (infoListRef.current && rules && rules.length > 0) {
        gsap.fromTo(
          rules,
          { scaleX: 0, transformOrigin: 'left center' },
          {
            scaleX: 1,
            duration: 0.72,
            stagger: 0.1,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: infoListRef.current,
              start: 'top 88%',
              end: 'bottom 8%',
              toggleActions: 'restart none restart reset',
            },
          }
        );
      }

      const infoRows = infoListRef.current?.querySelectorAll('[data-info-row]');
      if (infoListRef.current && infoRows && infoRows.length > 0) {
        gsap.fromTo(
          infoRows,
          { y: 14, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.62,
            stagger: 0.1,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: infoListRef.current,
              start: 'top 88%',
              end: 'bottom 8%',
              toggleActions: 'restart none restart reset',
            },
          }
        );
      }

      if (mapFrameRef.current) {
        gsap.fromTo(
          mapFrameRef.current,
          { clipPath: 'inset(0% 10% 0% 10% round 20px)', opacity: 0.45 },
          {
            clipPath: 'inset(0% 0% 0% 0% round 20px)',
            opacity: 1,
            duration: 0.92,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: mapFrameRef.current,
              start: 'top 88%',
              end: 'bottom 8%',
              toggleActions: 'restart none restart reset',
            },
          }
        );
      }
    }, section);

    return () => ctx.revert();
  }, [reducedMotion]);

  return (
    <>
      <section
        id="location"
        ref={sectionRef}
        aria-label="Store location and directions"
        className="relative overflow-x-clip bg-paper-2 py-12 text-ink sm:py-16 md:py-24 lg:py-28"
      >
        <div className="nitro-wrap relative z-10">
          <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Address & contact details column */}
            <div className="flex min-w-0 flex-col gap-6 lg:col-span-5">
              <div ref={headingRef} className="flex flex-col gap-2">
                <h2 className="font-syne text-[clamp(1.85rem,3.6vw,3rem)] font-bold leading-[1.08] tracking-[-0.025em] text-ink">
                  {venueHeading}
                </h2>
                <p className="font-space text-sm text-muted">
                  {cityLine}
                </p>
              </div>

              <div ref={infoListRef} className="flex flex-col">
                <span
                  data-hairline-rule
                  aria-hidden="true"
                  className="block h-[1px] w-full bg-rule"
                />

                <div
                  data-info-row
                  onClick={(e) => {
                    soundSystem.playMapInteract(
                      computePanFromElement(e.currentTarget)
                    );
                    hapticSystem.storeFrame(e.currentTarget);
                  }}
                  className="flex cursor-pointer items-start gap-3.5 py-4"
                >
                  <MapPin
                    className="mt-0.5 h-4 w-4 shrink-0 text-ember"
                    aria-hidden="true"
                  />
                  <div className="flex flex-col gap-0.5">
                    <span className="font-space text-xs font-medium text-muted">
                      Address
                    </span>
                    <address className="not-italic font-space text-[13.5px] leading-relaxed text-ink-2 sm:text-sm">
                      {fullAddress}
                    </address>
                  </div>
                </div>

                <span
                  data-hairline-rule
                  aria-hidden="true"
                  className="block h-[1px] w-full bg-rule"
                />

                <div data-info-row className="flex items-start gap-3.5 py-4">
                  <Clock
                    className="mt-0.5 h-4 w-4 shrink-0 text-accent"
                    aria-hidden="true"
                  />
                  <div className="flex flex-col gap-0.5">
                    <span className="font-space text-xs font-medium text-muted">
                      Opening hours
                    </span>
                    <p className="font-space text-[13.5px] font-medium text-ink sm:text-sm">
                      {openingHours}
                    </p>
                    {openDays && (
                      <p className="font-space text-xs text-muted">
                        {openDays}
                      </p>
                    )}
                  </div>
                </div>

                <span
                  data-hairline-rule
                  aria-hidden="true"
                  className="block h-[1px] w-full bg-rule"
                />

                <div data-info-row className="flex items-start gap-3.5 py-4">
                  <Phone
                    className="mt-0.5 h-4 w-4 shrink-0 text-cyan"
                    aria-hidden="true"
                  />
                  <div className="flex flex-col gap-1">
                    <span className="font-space text-xs font-medium text-muted">
                      Store desk
                    </span>
                    <div className="flex flex-wrap items-center gap-3.5">
                      <a
                        href={`tel:+91${phoneDigits}`}
                        onClick={(e) => {
                          soundSystem.playContactChime(
                            'phone',
                            computePanFromElement(e.currentTarget)
                          );
                          hapticSystem.navTap(e.currentTarget);
                        }}
                        className="font-mono-tabular text-[13.5px] font-semibold text-ink transition-colors hover:text-cyan sm:text-sm"
                      >
                        +91 {phoneDigits}
                      </a>
                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => {
                          soundSystem.playContactChime(
                            'whatsapp',
                            computePanFromElement(e.currentTarget)
                          );
                          hapticSystem.navTap(e.currentTarget);
                        }}
                        className="font-space text-[13px] font-medium text-accent-bright underline decoration-accent-bright/40 underline-offset-4 transition-colors hover:text-ink"
                      >
                        WhatsApp us
                      </a>
                    </div>
                  </div>
                </div>

                <span
                  data-hairline-rule
                  aria-hidden="true"
                  className="block h-[1px] w-full bg-rule"
                />
              </div>

              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
                <NitroButton
                  variant="amber"
                  size="md"
                  magnetic
                  reducedMotion={reducedMotion}
                  data-haptic="adaptiveTrigger"
                  href={googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    soundSystem.playDirectionsLock(
                      computePanFromElement(e.currentTarget)
                    );
                    hapticSystem.adaptiveTrigger(e.currentTarget, 'amber');
                  }}
                  className="w-full sm:w-auto"
                >
                  <span>Get directions</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </NitroButton>

                <NitroButton
                  variant="ghost"
                  size="md"
                  magnetic
                  reducedMotion={reducedMotion}
                  href={instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    soundSystem.playNavClick(
                      computePanFromElement(e.currentTarget)
                    );
                    hapticSystem.navTap(e.currentTarget);
                  }}
                  className="w-full sm:w-auto"
                >
                  {instagramHandle}
                </NitroButton>
              </div>
            </div>

            {/* Interactive Google Map frame wrapped in React Bits BorderGlow */}
            <div className="min-w-0 lg:col-span-7">
              <div
                ref={mapFrameRef}
                onPointerEnter={(e) =>
                  soundSystem.playMapInteract(computePanFromElement(e.currentTarget))
                }
                onPointerLeave={() => setMapInteractive(false)}
                onPointerDown={(e) => {
                  soundSystem.playMapInteract(computePanFromElement(e.currentTarget));
                  hapticSystem.storeFrame(e.currentTarget);
                }}
              >
                <BorderGlow
                  backgroundColor="#0C1220"
                  borderRadius={20}
                  glowColor="198 85 58"
                  glowRadius={26}
                  glowIntensity={0.6}
                  fillOpacity={0.18}
                  colors={['#38BDF8', '#F59E0B', '#F97316']}
                  className="w-full"
                >
                  <div className="relative overflow-hidden rounded-[19px]">
                    <iframe
                      title={`${brandName} — ${cityLine} map`}
                      src={googleMapsEmbedUrl}
                      loading="eager"
                      referrerPolicy="no-referrer-when-downgrade"
                      className={`block h-[240px] w-full border-0 sm:h-[320px] md:h-[380px] lg:h-[440px] ${
                        mapInteractive ? 'pointer-events-auto' : 'pointer-events-none'
                      }`}
                    />
                    {!mapInteractive && (
                      <button
                        type="button"
                        onClick={() => setMapInteractive(true)}
                        aria-label="Enable interactive map pan and zoom"
                        className="absolute inset-0 flex items-end justify-end p-3 sm:p-4 cursor-pointer bg-transparent focus-visible:outline-2 focus-visible:outline-cyan focus-visible:outline-offset-[-3px]"
                      >
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-rule-strong bg-paper px-3 py-1.5 text-xs font-medium text-ink shadow-md">
                          <MapPin className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                          Explore map
                        </span>
                      </button>
                    )}
                  </div>
                </BorderGlow>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet colophon footer with clickable brand top return */}
      <footer className="border-t border-rule bg-paper py-8 text-muted">
        <div className="nitro-wrap flex flex-col items-start justify-between gap-5 md:flex-row md:items-center">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
            <button
              type="button"
              onClick={(e) => {
                soundSystem.setObservedWorld('hero');
                soundSystem.playNavClick(computePanFromElement(e.currentTarget));
                hapticSystem.navTap(e.currentTarget);
                onNavigateTo('hero');
              }}
              aria-label={`${brandName} — scroll back to top`}
              title="Back to top"
              className="inline-flex min-h-[40px] items-center text-left font-syne font-bold text-ink transition-colors hover:text-cyan active:scale-[0.98] cursor-pointer whitespace-normal sm:whitespace-nowrap shrink-0"
            >
              {brandName}
            </button>
            <span className="font-space text-muted">
              © {new Date().getFullYear()} {brandName}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-space text-[13px] font-medium">
            <button
              type="button"
              onClick={(e) => {
                soundSystem.playNavClick(computePanFromElement(e.currentTarget));
                hapticSystem.navTap(e.currentTarget);
                onNavigateTo('experiences');
              }}
              className="transition-colors hover:text-cyan cursor-pointer"
            >
              Experiences
            </button>
            <button
              type="button"
              onClick={(e) => {
                soundSystem.playNavClick(computePanFromElement(e.currentTarget));
                hapticSystem.navTap(e.currentTarget);
                onNavigateTo('games');
              }}
              className="transition-colors hover:text-cyan cursor-pointer"
            >
              Games
            </button>
            <button
              type="button"
              onClick={(e) => {
                soundSystem.playNavClick(computePanFromElement(e.currentTarget));
                hapticSystem.navTap(e.currentTarget);
                onNavigateTo('store');
              }}
              className="transition-colors hover:text-cyan cursor-pointer"
            >
              The Store
            </button>
            <button
              type="button"
              onClick={(e) => {
                soundSystem.playNavClick(computePanFromElement(e.currentTarget));
                hapticSystem.navTap(e.currentTarget);
                onNavigateTo('partners');
              }}
              className="transition-colors hover:text-cyan cursor-pointer"
            >
              Partners
            </button>
            <button
              type="button"
              onClick={(e) => {
                soundSystem.playNavClick(computePanFromElement(e.currentTarget));
                hapticSystem.navTap(e.currentTarget);
                onNavigateTo('book');
              }}
              className="transition-colors hover:text-cyan cursor-pointer"
            >
              Pricing
            </button>
            <button
              type="button"
              onClick={(e) => {
                soundSystem.playNavClick(computePanFromElement(e.currentTarget));
                hapticSystem.navTap(e.currentTarget);
                onOpenMyBookings();
              }}
              className="transition-colors hover:text-cyan cursor-pointer"
            >
              My Bookings
            </button>
            {onOpenAdPreferences && (
              <button
                type="button"
                onClick={(e) => {
                  soundSystem.playNavClick(computePanFromElement(e.currentTarget));
                  hapticSystem.navTap(e.currentTarget);
                  onOpenAdPreferences();
                }}
                className="text-muted transition-colors hover:text-cyan cursor-pointer"
              >
                Ad Preferences
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                soundSystem.playNavClick(computePanFromElement(e.currentTarget));
                hapticSystem.navTap(e.currentTarget);
                onOpenAdmin();
              }}
              className="text-muted transition-colors hover:text-cyan cursor-pointer"
            >
              Staff Portal
            </button>
          </div>
        </div>

        {onOpenInfoPage && (
          <div className="nitro-wrap mt-5 border-t border-rule pt-4">
            <nav
              aria-label="Company and legal information"
              className="flex flex-wrap items-center gap-x-5 gap-y-2 font-space text-xs text-muted"
            >
              <button type="button" onClick={() => onOpenInfoPage('about')} className="transition-colors hover:text-ink cursor-pointer">
                About us
              </button>
              <button type="button" onClick={() => onOpenInfoPage('contact')} className="transition-colors hover:text-ink cursor-pointer">
                Contact
              </button>
              <button type="button" onClick={() => onOpenInfoPage('privacy')} className="transition-colors hover:text-ink cursor-pointer">
                Privacy policy
              </button>
              <button type="button" onClick={() => onOpenInfoPage('terms')} className="transition-colors hover:text-ink cursor-pointer">
                Terms &amp; conditions
              </button>
              <button type="button" onClick={() => onOpenInfoPage('refund')} className="transition-colors hover:text-ink cursor-pointer">
                Refund policy
              </button>
              <button type="button" onClick={() => onOpenInfoPage('cookies')} className="transition-colors hover:text-ink cursor-pointer">
                Cookie policy
              </button>
              <button type="button" onClick={() => onOpenInfoPage('data-deletion')} className="transition-colors hover:text-ink cursor-pointer">
                Data deletion request
              </button>
            </nav>
          </div>
        )}
      </footer>
    </>
  );
};
