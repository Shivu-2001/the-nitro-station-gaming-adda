import React, { useState } from 'react';
import { BusinessSettings } from '../../shared/types';
import {
  MapPin,
  Phone,
  Clock,
  Instagram,
  Navigation,
  Copy,
  Check,
  ArrowLeft,
  ExternalLink,
  MessageCircle
} from 'lucide-react';
import { FadeInSection } from './FadeInSection';

interface StoreInfoPageProps {
  settings: BusinessSettings | null;
  onBackToHome: () => void;
}

export const StoreInfoPage: React.FC<StoreInfoPageProps> = ({
  settings,
  onBackToHome
}) => {
  const [copied, setCopied] = useState(false);

  const businessName = settings?.businessName || 'The Nitro Station – Gaming Adda';
  const address =
    settings?.address?.fullFormatted ||
    'Shop No. 6, Channamma Arcade, Prashant Layout, Vidyanagar, Hubli – 580031, Karnataka, India';
  const phone = settings?.phone || '8088147099';
  const instagram = settings?.instagram || '@the_nitro_station';
  const instagramUrl = settings?.instagramUrl || 'https://instagram.com/the_nitro_station';
  const openingTime = settings?.openingTime || '11:00 AM';
  const openDays = settings?.openDays || 'Monday to Sunday (All 7 Days)';

  const googleMapsUrl = 'https://maps.app.goo.gl/oNoAPxpcmVDkoER57';
  const whatsappUrl = `https://wa.me/91${phone}?text=${encodeURIComponent(
    'Hello The Nitro Station, I would like to inquire about gaming slots and station availability.'
  )}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="bg-[#131311]/45 text-[#FFFFFF] min-h-screen">
      {/* OBSIDIAN HEADER BAND */}
      <div className="relative bg-[#0C0C0A]/40 text-[#FFFFFF] border-b border-white/[0.08] overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 52% 60% at 15% 0%, rgba(241,84,25,0.10) 0%, transparent 64%), radial-gradient(ellipse 48% 55% at 85% 15%, rgba(119,231,254,0.08) 0%, transparent 66%)'
          }}
        />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <FadeInSection>
            <div className="text-left space-y-2">
              <button
                type="button"
                onClick={onBackToHome}
                className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#77E7FE] hover:text-[#FFFFFF] transition-colors mb-1 cursor-pointer touch-manipulation"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Home</span>
              </button>
              <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold text-[#FFFFFF] tracking-tight">
                Location &amp; Contact
              </h2>
              <p className="text-[#C2C4C8] text-sm sm:text-base pt-1 max-w-xl">
                Visit our flagship gaming lounge in Vidyanagar, Hubli or reach out directly.
              </p>
            </div>
          </FadeInSection>
        </div>
      </div>

      {/* DARK CHARCOAL INFO PANELS */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start text-left">

          {/* Left: Charcoal Info Panels */}
          <div className="lg:col-span-6 space-y-5">

            {/* Address Panel */}
            <FadeInSection delayMs={60}>
              <div className="rounded-2xl bg-[#202020] text-[#FFFFFF] border border-white/[0.08] p-6 sm:p-7">
                <div className="flex items-start gap-4">
                  <div className="w-11 h-11 rounded-xl bg-[#0C0C0A] border border-white/[0.10] flex items-center justify-center shrink-0 text-[#F15419]">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#77E7FE]">
                        Store Address
                      </span>
                      <button
                        type="button"
                        onClick={handleCopy}
                        className="text-xs font-medium text-[#C2C4C8] hover:text-[#77E7FE] flex items-center gap-1 cursor-pointer transition-colors touch-manipulation"
                      >
                        {copied ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#77E7FE]" />
                            <span className="text-[#77E7FE] font-semibold">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>

                    <h3 className="font-display text-lg font-bold text-[#FFFFFF] mt-1">
                      {businessName}
                    </h3>

                    <p className="text-[#C2C4C8] text-sm mt-2 leading-relaxed">
                      {address}
                    </p>

                    <div className="mt-5 pt-4 border-t border-white/[0.08]">
                      <a
                        href={googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] bg-[#F15419] hover:bg-[#D8450E] shadow-[0_8px_20px_-8px_rgba(241,84,25,0.5)] transition-all active:scale-[0.98] touch-manipulation"
                      >
                        <Navigation className="w-4 h-4 text-[#FFFFFF]" />
                        <span>Open Google Maps</span>
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </FadeInSection>

            {/* Timings Panel */}
            <FadeInSection delayMs={100}>
              <div className="rounded-2xl bg-[#202020] text-[#FFFFFF] border border-white/[0.08] p-6 sm:p-7">
                <div className="flex items-start gap-4">
                  <div className="w-11 h-11 rounded-xl bg-[#0C0C0A] border border-white/[0.10] flex items-center justify-center shrink-0 text-[#77E7FE]">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div className="flex-1">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#77E7FE]">
                      Opening Hours
                    </span>
                    <h3 className="font-display text-lg font-bold text-[#FFFFFF] mt-1">
                      Daily Schedule
                    </h3>
                    <p className="text-[#C2C4C8] text-sm mt-2 leading-relaxed">
                      {openDays}
                    </p>
                    <p className="text-[#F15419] text-base font-bold font-mono tabular-nums mt-1">
                      {openingTime} – 11:00 PM
                    </p>
                  </div>
                </div>
              </div>
            </FadeInSection>

            {/* Direct Contact Panel */}
            <FadeInSection delayMs={140}>
              <div className="rounded-2xl bg-[#202020] text-[#FFFFFF] border border-white/[0.08] p-6 sm:p-7">
                <div className="flex items-start gap-4">
                  <div className="w-11 h-11 rounded-xl bg-[#0C0C0A] border border-white/[0.10] flex items-center justify-center shrink-0 text-[#77E7FE]">
                    <Phone className="w-5 h-5" />
                  </div>
                  <div className="flex-1">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#77E7FE]">
                      Direct Contact
                    </span>
                    <h3 className="font-display text-lg font-bold text-[#FFFFFF] mt-1">
                      Phone &amp; Social
                    </h3>

                    <div className="mt-3 space-y-2.5 text-sm text-[#C2C4C8]">
                      <div className="flex items-center gap-2.5">
                        <Phone className="w-4 h-4 text-[#77E7FE] shrink-0" />
                        <a
                          href={`tel:${phone}`}
                          className="font-semibold text-[#FFFFFF] hover:text-[#77E7FE] font-mono tabular-nums transition-colors"
                        >
                          +91 {phone}
                        </a>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <Instagram className="w-4 h-4 text-[#77E7FE] shrink-0" />
                        <a
                          href={instagramUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-[#FFFFFF] hover:text-[#77E7FE] transition-colors"
                        >
                          {instagram}
                        </a>
                      </div>
                    </div>

                    <div className="mt-5 pt-4 border-t border-white/[0.08]">
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] bg-[#0C0C0A] hover:bg-[#141412] border border-white/[0.12] hover:border-[#77E7FE]/45 transition-all active:scale-[0.98] touch-manipulation"
                      >
                        <MessageCircle className="w-4 h-4 text-[#77E7FE]" />
                        <span>WhatsApp Support</span>
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </FadeInSection>

          </div>

          {/* Right: Embedded Google Map Frame */}
          <div className="lg:col-span-6">
            <FadeInSection delayMs={180}>
              <div className="rounded-2xl bg-[#202020] text-[#FFFFFF] border border-white/[0.10] p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#77E7FE]">
                    Live Location Map
                  </span>
                  <span className="text-xs font-medium text-[#84878D]">Vidyanagar, Hubli</span>
                </div>

                <div className="relative aspect-[16/11] w-full rounded-xl overflow-hidden bg-[#0C0C0A] border border-white/[0.08]">
                  <iframe
                    title="The Nitro Station Location Map"
                    src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3847.2471676673646!2d75.12328131536836!3d15.358249989326207!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3bb8d73b067f967f%3A0xa194a8f9f6b9bc10!2sThe%20Nitro%20Station!5e0!3m2!1sen!2sin!4v1680000000000!5m2!1sen!2sin"
                    width="100%"
                    height="100%"
                    style={{ border: 0 }}
                    allowFullScreen={false}
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                    className="w-full h-full"
                  />
                </div>

                <div className="pt-1 flex items-center justify-between text-xs text-[#C2C4C8]">
                  <span>Channamma Arcade · Prashant Layout</span>
                  <a
                    href={googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-[#77E7FE] hover:text-[#FFFFFF] flex items-center gap-1 transition-colors"
                  >
                    <span>Get Directions</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            </FadeInSection>
          </div>

        </div>
      </div>
    </div>
  );
};
