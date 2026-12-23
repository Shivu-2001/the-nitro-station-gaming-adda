import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { PRICING_CATALOG } from './catalog';

interface PricingEditorialSectionProps {
  onBookExperience: (experienceId: string) => void;
}

export const PricingEditorialSection: React.FC<PricingEditorialSectionProps> = ({
  onBookExperience,
}) => {
  return (
    <section
      id="pricing"
      aria-label="Session pricing"
      className="relative z-20 border-t border-[#F4EFE4]/10 bg-[#111116] py-24 text-[#F4EFE4] lg:py-32"
    >
      <div className="nitro-wrap">
        {/* Heading Row */}
        <div className="flex flex-col justify-between gap-6 border-b border-[#F4EFE4]/12 pb-10 lg:flex-row lg:items-end">
          <div>
            <p className="font-mono-tabular text-xs tracking-[0.24em] text-[#F5C518] uppercase">
              ACT 07 · SESSION RATES
            </p>
            <h2 className="mt-4 font-display text-[clamp(2rem,4.6vw,3.9rem)] font-black leading-[0.98] tracking-[-0.025em] text-[#F4EFE4]">
              YOUR GAME.
              <span className="mt-1 block text-[#D6A845]">YOUR EXPERIENCE.</span>
            </h2>
          </div>

          <p className="max-w-md text-sm leading-relaxed text-[#F4EFE4]/72 sm:text-base">
            Straightforward walk-in and reserved hourly rates across every bay—zero hidden charges, instant confirmation on WhatsApp.
          </p>
        </div>

        {/* Three Architectural Rate Columns */}
        <div className="grid grid-cols-1 divide-y divide-[#F4EFE4]/12 border-b border-[#F4EFE4]/12 lg:grid-cols-3 lg:divide-x lg:divide-y-0">
          {PRICING_CATALOG.map((tier) => (
            <div
              key={tier.id}
              className="group flex flex-col justify-between py-10 transition-colors hover:bg-[#181820]/65 lg:px-8 first:lg:pl-0 last:lg:pr-0"
            >
              <div>
                <div className="flex items-center justify-between font-mono-tabular text-xs tracking-[0.2em] uppercase">
                  <span style={{ color: tier.accent }}>{tier.index}</span>
                  <span className="text-[#F4EFE4]/55">{tier.name}</span>
                </div>

                <div className="mt-8 flex items-baseline gap-2.5">
                  <span className="font-display text-[clamp(2.8rem,4.4vw,4rem)] font-black leading-none tracking-[-0.03em] text-[#F4EFE4]">
                    {tier.rate}
                  </span>
                  <span
                    className="font-mono-tabular text-xs font-bold tracking-[0.16em] uppercase"
                    style={{ color: tier.accent }}
                  >
                    {tier.unit}
                  </span>
                </div>

                <p className="mt-5 text-sm leading-relaxed text-[#F4EFE4]/74">
                  {tier.note}
                </p>
              </div>

              <div className="mt-10">
                <button
                  type="button"
                  onClick={() => onBookExperience(tier.id)}
                  className="nitro-btn inline-flex min-h-[46px] w-full items-center justify-between rounded-sm border border-[#F4EFE4]/18 bg-[#070709] px-5 py-3 text-xs font-extrabold tracking-[0.12em] text-[#F4EFE4] uppercase hover:border-[#F5C518] hover:text-[#F5C518] cursor-pointer"
                >
                  <span>Book {tier.name}</span>
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Extra Player Policy Ledger */}
        <div className="mt-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <span className="font-mono-tabular text-xs font-bold tracking-[0.2em] text-[#F5C518] uppercase">
              EXTRA PLAYER
            </span>
            <span className="font-display text-lg font-bold text-[#F4EFE4]">
              ₹50
            </span>
            <span className="text-sm text-[#F4EFE4]/75">
              per additional player for PS5 and Racing Simulator.
            </span>
          </div>

          <span className="font-mono-tabular text-xs tracking-[0.14em] text-[#F4EFE4]/52 uppercase">
            OPEN DAILY · 11:00 AM ONWARDS
          </span>
        </div>
      </div>
    </section>
  );
};
