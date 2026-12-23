import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { api } from '../services/api';
import { useRealtimeAvailability } from '../services/realtime';
import { DrawnArrow } from './DrawnArrow';

interface LeaderboardEntry {
  rank: number;
  customerName: string;
  lifetimeCredits: number;
  monthlyCredits: number;
  displayCredits: number;
  isChampion: boolean;
}

interface RankingsSectionProps {
  onBookSession: () => void;
}

export const RankingsSection: React.FC<RankingsSectionProps> = ({
  onBookSession,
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

  return (
    <section
      id="rankings"
      aria-labelledby="rankings-heading"
      className="taste-section ground-surface"
      style={{ '--h': 1 } as React.CSSProperties}
    >
      <div className="taste-wrap gap-10">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
          {/* Left column: Heading, period tabs & action */}
          <div className="grid gap-6 lg:col-span-5">
            <div className="grid gap-3">
              <h2 id="rankings-heading">Live player rankings</h2>
              <p className="t-lead text-[var(--muted)]">
                Every completed session adds Nitro Credits to Hubballi&apos;s monthly and all-time standings.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <div
                role="tablist"
                aria-label="Ranking period"
                className="flex items-center gap-2"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={boardType === 'lifetime'}
                  onClick={() => setBoardType('lifetime')}
                  className={`h-10 rounded-full border px-4 text-[14px] font-medium transition-colors cursor-pointer ${
                    boardType === 'lifetime'
                      ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)]'
                      : 'border-[var(--line-strong)] bg-transparent text-[var(--muted)] hover:border-[var(--ink)] hover:text-[var(--ink)]'
                  }`}
                >
                  All time
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={boardType === 'monthly'}
                  onClick={() => setBoardType('monthly')}
                  className={`h-10 rounded-full border px-4 text-[14px] font-medium transition-colors cursor-pointer ${
                    boardType === 'monthly'
                      ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)]'
                      : 'border-[var(--line-strong)] bg-transparent text-[var(--muted)] hover:border-[var(--ink)] hover:text-[var(--ink)]'
                  }`}
                >
                  This month
                </button>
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

            <div className="pt-2">
              <button
                type="button"
                onClick={onBookSession}
                className="t-btn t-btn--primary"
              >
                <span>Book a session</span>
                <DrawnArrow />
              </button>
            </div>
          </div>

          {/* Right column: Ruled live standings table */}
          <div className="lg:col-span-7">
            <div className="flex items-center justify-between pb-3 text-[13px] font-medium text-[var(--muted)]">
              <span>Player</span>
              <span>Nitro Credits</span>
            </div>

            {isLoading ? (
              <ul className="t-rows">
                {[1, 2, 3, 4, 5].map((row) => (
                  <li key={row} className="flex items-center justify-between py-5">
                    <div className="h-5 w-44 rounded bg-[var(--p-bg)]" />
                    <div className="h-5 w-16 rounded bg-[var(--p-bg)]" />
                  </li>
                ))}
              </ul>
            ) : error ? (
              <div className="border-t border-[var(--line)] py-8">
                <p className="text-[16px] text-[var(--ink)]">{error}</p>
                <button
                  type="button"
                  onClick={loadLeaderboards}
                  className="t-link mt-3 text-[15px] cursor-pointer"
                >
                  Reload standings
                </button>
              </div>
            ) : activeList.length === 0 ? (
              <div className="border-t border-[var(--line)] py-8">
                <p className="text-[18px] font-medium text-[var(--ink)]">
                  No ranked sessions recorded for this period yet.
                </p>
                <p className="mt-2 text-[15px] text-[var(--muted)]">
                  Complete a session at Channamma Arcade to take first place on this board.
                </p>
              </div>
            ) : (
              <ul className="t-rows">
                {activeList.map((player) => {
                  const isFirst = player.rank === 1;
                  return (
                    <li
                      key={`${boardType}-${player.rank}-${player.customerName}`}
                      className="flex items-center justify-between gap-4 py-5"
                    >
                      <div className="flex min-w-0 items-baseline gap-5">
                        <span
                          className={`font-mono-tabular w-9 shrink-0 text-[15px] font-medium ${
                            isFirst ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
                          }`}
                        >
                          {String(player.rank).padStart(2, '0')}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[18px] font-medium text-[var(--ink)]">
                            {player.customerName}
                          </p>
                          <p className="text-[13px] text-[var(--muted)]">
                            {isFirst
                              ? 'Current first place'
                              : boardType === 'lifetime'
                              ? 'All-time standing'
                              : 'Monthly standing'}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`font-mono-tabular shrink-0 text-[22px] font-medium ${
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
      </div>
    </section>
  );
};
