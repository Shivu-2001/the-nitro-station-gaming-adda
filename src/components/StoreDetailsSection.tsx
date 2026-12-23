import React from 'react';
import {
  MapPin,
  Clock,
  Phone,
  Gamepad2,
  Gauge,
  Glasses,
  Navigation,
  MessageCircle,
  ArrowRight
} from 'lucide-react';
import { BusinessSettings } from '../../shared/types';
import { FadeInSection } from './FadeInSection';

interface StoreDetailsSectionProps {
  onOpenBooking?: (experienceId?: string) => void;
  whatsappUrl?: string;
  settings?: BusinessSettings | null;
}

export const StoreDetailsSection: React.FC<StoreDetailsSectionProps> = ({
  onOpenBooking,
  whatsappUrl,
  settings
}) => {
  const storePhone = settings?.phone || '8088147099';
  const storeAddress =
    settings?.address?.fullFormatted ||
    'Shop No. 6, Channamma Arcade, Prashant Layout, Vidyanagar, Hubli – 580031';
  const googleMapsUrl = 'https://maps.app.goo.gl/oNoAPxpcmVDkoER57';
  const resolvedWhatsappUrl =
    whatsappUrl ||
    `https://wa.me/91${storePhone}?text=${encodeURIComponent(
      'Hello The Nitro Station, I would like to book a gaming slot.'
    )}`;

  const bookingStations = [
    {
      id: 'exp_ps5',
      num: '01',
      name: 'PS5 Gaming Lounge',
      price: '₹100',
      unit: '/ hour',
      specLine: '4K HDR 120Hz · DualSense Haptics · 4 Bays',
      summary: 'Blockbuster multiplayer and cinematic single-player titles on large 4K OLED screens.',
      cta: 'Book PS5 Slot',
      icon: Gamepad2
    },
    {
      id: 'exp_racing',
      num: '02',
      name: 'Racing Simulator',
      price: '₹120',
      unit: '/ hour',
      specLine: 'Direct-Drive Wheel · Load-Cell Pedals · GT Seat',
      summary: 'Authentic motorsport force-feedback cockpit built for F1, Assetto Corsa, and GT racing.',
      cta: 'Book Sim Slot',
      icon: Gauge
    },
    {
      id: 'exp_vr',
      num: '03',
      name: 'VR Immersion Bay',
      price: '₹120',
      unit: '/ 30 min',
      specLine: 'OLED Optics · 3D Spatial Audio · 6DOF Tracking',
      summary: 'Full 360° room-scale virtual reality play zones with crisp tracking and spatial sound.',
      cta: 'Book VR Slot',
      icon: Glasses
    }
  ];

  return (
    <section className="relative w-full bg-[#131311]/45 text-[#FFFFFF] py-16 sm:py-20 lg:py-24 border-t border-white/[0.06]">
      <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8">
        <FadeInSection>
          <div className="space-y-10 sm:space-y-12">

            {/* Editorial Showroom Header */}
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-7 border-b border-white/[0.08] text-left">
              <div className="space-y-3 max-w-2xl">
                <p className="text-xs font-semibold tracking-[0.2em] uppercase text-[#F15419]">
                  Instant Booking &amp; Lounge Rates
                </p>
                <h2
                  className="font-display text-3xl sm:text-5xl font-bold text-[#FFFFFF] tracking-tight leading-[1.08]"
                  style={{ textWrap: 'balance' }}
                >
                  Book Your Station in Seconds
                </h2>
                <p className="text-base text-[#C2C4C8] leading-relaxed">
                  Transparent hourly rates with real-time seat holds across every flagship setup in Vidyanagar, Hubli.
                </p>
              </div>

              {/* Dark Charcoal Opening Hours Plaque */}
              <div className="flex items-center gap-4 px-5 py-3.5 rounded-2xl bg-[#202020] text-[#FFFFFF] border border-white/[0.08] self-start lg:self-auto shrink-0">
                <div className="w-10 h-10 rounded-xl bg-[#0C0C0A] border border-[#77E7FE]/25 flex items-center justify-center text-[#77E7FE] shrink-0">
                  <Clock className="w-4.5 h-4.5" />
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-[#77E7FE] uppercase tracking-[0.16em] block">
                    Open 7 Days
                  </span>
                  <p className="text-sm sm:text-base font-semibold text-[#FFFFFF] font-mono tabular-nums mt-0.5">
                    11:00 AM – 11:00 PM
                  </p>
                </div>
              </div>
            </div>

            {/* Black Cards with Bright Blaze Orange Prices & Glacier Blue Details */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-7">
              {bookingStations.map((station) => {
                const Icon = station.icon;
                return (
                  <article
                    key={station.id}
                    className="group relative rounded-2xl bg-[#0C0C0A] text-[#FFFFFF] border border-white/[0.09] hover:border-[#77E7FE]/45 overflow-hidden shadow-[0_22px_54px_-24px_rgba(0,0,0,0.88)] hover:-translate-y-1 transition-all duration-200 flex flex-col justify-between text-left"
                  >
                    {/* Restrained top rim gradient accent */}
                    <div
                      aria-hidden="true"
                      className="h-[2px] w-full bg-gradient-to-r from-[#F15419]/80 via-[#F15419]/20 to-[#77E7FE]/70 opacity-75 group-hover:opacity-100 transition-opacity"
                    />

                    <div className="p-6 sm:p-7 flex flex-col flex-1 justify-between gap-7">
                      <div className="space-y-5">
                        {/* Icon + Bright Blaze Orange Price */}
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex items-center gap-3">
                            <div className="w-11 h-11 rounded-xl bg-[#202020] border border-white/[0.09] group-hover:border-[#77E7FE]/45 flex items-center justify-center text-[#77E7FE] transition-colors shrink-0">
                              <Icon className="w-5 h-5" />
                            </div>
                            <span className="font-mono text-xs font-semibold tracking-[0.18em] text-[#77E7FE]">
                              {station.num}
                            </span>
                          </div>

                          <div className="text-right">
                            <span className="text-3xl sm:text-4xl font-bold text-[#F15419] font-mono tabular-nums leading-none">
                              {station.price}
                            </span>
                            <span className="block text-xs font-medium text-[#77E7FE]/90 mt-1">
                              {station.unit}
                            </span>
                          </div>
                        </div>

                        {/* Title & Glacier Blue Hardware Details */}
                        <div className="space-y-2.5">
                          <h3 className="font-display text-2xl font-bold text-[#FFFFFF] tracking-tight">
                            {station.name}
                          </h3>
                          <p className="text-xs sm:text-[13px] font-medium text-[#77E7FE]">
                            {station.specLine}
                          </p>
                          <p className="text-sm sm:text-[15px] text-[#C2C4C8] leading-relaxed">
                            {station.summary}
                          </p>
                        </div>
                      </div>

                      {/* Focused Blaze Orange Booking Action */}
                      <button
                        type="button"
                        onClick={() => onOpenBooking?.(station.id)}
                        className="w-full min-h-[50px] px-5 py-3.5 rounded-xl bg-[#F15419] hover:bg-[#D8450E] text-[#FFFFFF] text-sm font-semibold tracking-wide flex items-center justify-center gap-2 transition-all duration-200 cursor-pointer active:scale-[0.98] touch-manipulation shadow-[0_12px_28px_-10px_rgba(241,84,25,0.52)]"
                      >
                        <span>{station.cta}</span>
                        <ArrowRight className="w-4 h-4 text-[#FFFFFF] transition-transform duration-200 group-hover:translate-x-1" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Clean Architectural Location & Direct Contact Strip */}
            <div className="pt-7 border-t border-white/[0.08] flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5 text-left">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 sm:gap-7 text-sm sm:text-[15px] text-[#C2C4C8]">
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4.5 h-4.5 text-[#F15419] shrink-0 mt-0.5" />
                  <span className="leading-snug font-normal">{storeAddress}</span>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <Phone className="w-4.5 h-4.5 text-[#77E7FE] shrink-0" />
                  <a
                    href={`tel:${storePhone}`}
                    className="font-semibold text-[#FFFFFF] hover:text-[#F15419] font-mono tabular-nums transition-colors"
                  >
                    +91 {storePhone}
                  </a>
                </div>
              </div>

              <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 w-full lg:w-auto shrink-0">
                <a
                  href={googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 sm:flex-none min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-[#FFFFFF] bg-[#202020] hover:bg-[#282826] border border-white/[0.10] hover:border-[#77E7FE]/50 transition-colors whitespace-nowrap touch-manipulation"
                >
                  <Navigation className="w-4 h-4 text-[#77E7FE]" />
                  <span>Google Maps</span>
                </a>

                <a
                  href={resolvedWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 sm:flex-none min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-[#FFFFFF] bg-[#202020] hover:bg-[#282826] border border-white/[0.10] hover:border-[#77E7FE]/50 transition-colors whitespace-nowrap touch-manipulation"
                >
                  <MessageCircle className="w-4 h-4 text-[#77E7FE]" />
                  <span>WhatsApp</span>
                </a>
              </div>
            </div>

          </div>
        </FadeInSection>
      </div>
    </section>
  );
};
