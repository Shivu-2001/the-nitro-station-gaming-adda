import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { RefreshCw } from 'lucide-react';
import { BusinessSettings } from '../../shared/types';
import { api } from '../services/api';
import { useRealtimeAvailability } from '../services/realtime';
import { STORE_INFO } from './catalog';
import { DrawnArrow } from './DrawnArrow';

interface LeaderboardEntry {
  rank: number;
  customerName: string;
  lifetimeCredits: number;
  monthlyCredits: number;
  displayCredits: number;
  isChampion: boolean;
}

interface RankingsAndRatesSectionProps {
  settings: BusinessSettings | null;
  onBookExperience: (experienceId?: string) => void;
}

const PRICE_ROWS = [
  {
    id: 'exp_ps5',
    name: 'PS5 gaming',
    detail: '4K HDR bay · DualSense controllers',
    price: '₹120 / hour',
    bookable: true,
  },
  {
    id: 'exp_racing_sim',
    name: 'Racing simulator',
    detail: 'Force-feedback wheel & 3-pedal cockpit',
    price: '₹199 / hour',
    bookable: true,
  },
  {
    id: 'exp_vr',
    name: 'VR arena',
    detail: 'Room-scale 360-degree tracking floor',
    price: '₹150 / 30 min',
    bookable: true,
  },
  {
    id: 'extra_player',
    name: 'Extra player',
    detail: 'PS5 gaming and racing simulator',
    price: '₹50 / player',
    bookable: false,
  },
] as const;

export const RankingsAndRatesSection: React.FC<RankingsAndRatesSectionProps> = ({
  settings,
  onBookExperience,
}) => {
  const [boardType, setBoardType] = useState<'lifetime' | 'monthly'>('lifetime');
  const [lifetimeTop, setLifetimeTop] = useState<LeaderboardEntry[]>([]);
  const [monthlyTop, setMonthlyTop] = useState<LeaderboardEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLeaderboards = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [life, month] = await Promise.all([
        api.getLeaderboard('lifetime'),
        api.getLeaderboard('monthly'),
      ]);
      setLifetimeTop((life || []).slice(0, 5));
      setMonthlyTop((month || []).slice(0, 5));
    } catch (err: any) {
      setError(err?.message || 'Unable to load player rankings right now.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLeaderboards();
  }, [loadLeaderboards]);

  useRealtimeAvailability((msg) => {
    if (
      msg.type === 'CREDIT_EARNED' ||
      msg.type === 'SESSION_COMPLETED' ||
      msg.type === 'REFERRAL_REWARDED'
    ) {
      loadLeaderboards();
    }
  });

  const activeList = boardType === 'lifetime' ? lifetimeTop : monthlyTop;
  const phone = (settings?.phone || STORE_INFO.defaultPhone).replace(/\D/g, '');
  const whatsappUrl = `https://wa.me/91${phone.slice(-10)}?text=${encodeURIComponent(
    'Hello The Nitro Station, I would like to book a gaming session.'
  )}`;

  return (
    <section
      id="rankings"
      aria-labelledby="rankings-rates-heading"
      className="taste-section ground-base"
      style={{ '--h': 1 } as React.CSSProperties}
    >
      <div className="taste-wrap gap-10">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-start lg:gap-12">
          {/* Left 6 columns: Live Floor Leaderboard */}
          <div className="grid gap-6 lg:col-span-6">
            <div className="grid gap-2.5">
              <h2 id="rankings-rates-heading">Live player rankings</h2>
              <p className="text-[16px] leading-[1.55] text-[var(--muted)]">
                Every completed session earns Nitro Credits on Hubballi&apos;s monthly and all-time boards.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Ranking period"
                className="inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--surface)] p-1"
              >
                {(['lifetime', 'monthly'] as const).map((period) => {
                  const active = boardType === period;
                  return (
                    <button
                      key={period}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setBoardType(period)}
                      className={`relative h-9 whitespace-nowrap rounded-full px-4 text-[14px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'text-[var(--p-bg)]'
                          : 'text-[var(--muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="ranking-period-pill"
                          transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                          className="absolute inset-0 rounded-full bg-[var(--ink)]"
                        />
                      )}
                      <span className="relative z-10">
                        {period === 'lifetime' ? 'All time' : 'This month'}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={loadLeaderboards}
                aria-label="Refresh player rankings"
                className="inline-grid h-10 w-10 place-items-center rounded-full border border-[var(--line-strong)] text-[var(--muted)] transition-colors hover:border-[var(--ink)] hover:text-[var(--ink)] cursor-pointer"
              >
                <RefreshCw
                  className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between pb-2.5 text-[13px] font-medium text-[var(--muted)]">
                <span>Player</span>
                <span>Nitro Credits</span>
              </div>

              {isLoading ? (
                <ul className="t-rows">
                  {[1, 2, 3, 4, 5].map((row) => (
                    <li key={row} className="flex items-center justify-between py-4">
                      <div className="h-5 w-40 rounded bg-[var(--surface)]" />
                      <div className="h-5 w-14 rounded bg-[var(--surface)]" />
                    </li>
                  ))}
                </ul>
              ) : error ? (
                <div className="border-t border-[var(--line)] py-6">
                  <p className="text-[15px] text-[var(--ink)]">{error}</p>
                  <button
                    type="button"
                    onClick={loadLeaderboards}
                    className="t-link mt-2 text-[14px] cursor-pointer"
                  >
                    Reload standings
                  </button>
                </div>
              ) : activeList.length === 0 ? (
                <div className="border-t border-[var(--line)] py-6">
                  <p className="text-[16px] font-medium text-[var(--ink)]">
                    No ranked sessions recorded for this period yet.
                  </p>
                  <p className="mt-1.5 text-[14px] text-[var(--muted)]">
                    Complete a session at Channamma Arcade to take first place.
                  </p>
                </div>
              ) : (
                <ul className="t-rows">
                  {activeList.map((player) => {
                    const isFirst = player.rank === 1;
                    return (
                      <li
                        key={`${boardType}-${player.rank}-${player.customerName}`}
                        className="flex items-center justify-between gap-4 py-4"
                      >
                        <div className="flex min-w-0 items-baseline gap-4">
                          <span
                            className={`font-mono-tabular w-8 shrink-0 text-[14px] font-medium ${
                              isFirst ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
                            }`}
                          >
                            {String(player.rank).padStart(2, '0')}
                          </span>
                          <span className="truncate text-[17px] font-medium text-[var(--ink)]">
                            {player.customerName}
                          </span>
                        </div>
                        <span
                          className={`font-mono-tabular shrink-0 text-[19px] font-medium ${
                            isFirst ? 'text-[var(--accent)]' : 'text-[var(--ink)]'
                          }`}
                        >
                          {player.displayCredits}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          {/* Right 6 columns: Session Prices & Hubballi Venue Visit */}
          <div id="visit" className="grid gap-6 lg:col-span-6">
            <div className="grid gap-2.5">
              <h2>Session prices &amp; visit</h2>
              <p className="text-[16px] leading-[1.55] text-[var(--muted)]">
                Walk in or book ahead at Channamma Arcade, Vidya Nagar. {STORE_INFO.openingHours}.
              </p>
            </div>

            <ul className="t-rows">
              {PRICE_ROWS.map((row) => (
                <li
                  key={row.id}
                  className="flex flex-wrap items-center justify-between gap-4 py-4"
                >
                  <div className="grid gap-0.5">
                    <span className="text-[18px] font-medium text-[var(--ink)]">
                      {row.name}
                    </span>
                    <span className="text-[14px] text-[var(--muted)]">
                      {row.detail}
                    </span>
                  </div>

                  <div className="flex items-center gap-4">
                    <span className="font-mono-tabular text-[17px] font-medium text-[var(--ink)]">
                      {row.price}
                    </span>
                    {row.bookable && (
                      <button
                        type="button"
                        onClick={() => onBookExperience(row.id)}
                        className="t-btn t-btn--secondary t-btn--sm"
                      >
                        Book
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>

            <div className="rounded-[var(--r-lg)] border border-[var(--line)] bg-[var(--surface)] p-6">
              <address className="not-italic text-[16px] leading-[1.55] text-[var(--ink)]">
                {settings?.address?.fullFormatted || STORE_INFO.fullAddress}
              </address>

              <div className="mt-5 flex flex-wrap items-center gap-5">
                <a
                  href={STORE_INFO.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="t-link text-[15px]"
                >
                  <span>Open in Google Maps</span>
                  <DrawnArrow />
                </a>
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="t-link text-[15px]"
                >
                  <span>Message on WhatsApp</span>
                  <DrawnArrow />
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
