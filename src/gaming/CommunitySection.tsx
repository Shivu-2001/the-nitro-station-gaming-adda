import React, { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, Crown, RefreshCw, Trophy } from 'lucide-react';
import { api } from '../services/api';
import { useRealtimeAvailability } from '../services/realtime';

interface LeaderboardEntry {
  rank: number;
  customerName: string;
  lifetimeCredits: number;
  monthlyCredits: number;
  displayCredits: number;
  isChampion: boolean;
}

interface CommunitySectionProps {
  onBookSquadSession: () => void;
}

export const CommunitySection: React.FC<CommunitySectionProps> = ({
  onBookSquadSession,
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
      setError(err?.message || 'Unable to load live leaderboard rankings.');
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
      id="leaderboard"
      aria-label="Live player leaderboard"
      className="relative z-20 border-t border-[#F4EFE4]/10 bg-[#070709] py-24 text-[#F4EFE4] lg:py-32"
    >
      <div className="nitro-wrap">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-start">
          {/* Left Narrative & Period Selector */}
          <div className="lg:col-span-5">
            <p className="font-mono-tabular text-xs tracking-[0.24em] text-[#D6A845] uppercase">
              ACT 06 · HALL OF FAME
            </p>
            <h2 className="mt-4 font-display text-[clamp(2rem,4.4vw,3.65rem)] font-black leading-[0.98] tracking-[-0.025em] text-[#F4EFE4]">
              LIVE FLOOR
              <span className="mt-1 block text-[#F5C518]">LEADERBOARD.</span>
            </h2>
            <p className="mt-5 max-w-md text-base leading-relaxed text-[#F4EFE4]/75">
              Every completed session at The Nitro Station earns Nitro Credits toward Hubballi&apos;s monthly and all-time standings—updated straight from the gaming floor.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-6 border-t border-[#F4EFE4]/12 pt-6">
              <div role="tablist" aria-label="Leaderboard period" className="flex items-center gap-6">
                <button
                  type="button"
                  role="tab"
                  aria-selected={boardType === 'lifetime'}
                  onClick={() => setBoardType('lifetime')}
                  className={`border-b-2 pb-1.5 font-mono-tabular text-xs tracking-[0.14em] uppercase transition-colors cursor-pointer ${
                    boardType === 'lifetime'
                      ? 'border-[#F5C518] text-[#F5C518]'
                      : 'border-transparent text-[#F4EFE4]/55 hover:text-[#F4EFE4]'
                  }`}
                >
                  All-Time Top 5
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={boardType === 'monthly'}
                  onClick={() => setBoardType('monthly')}
                  className={`border-b-2 pb-1.5 font-mono-tabular text-xs tracking-[0.14em] uppercase transition-colors cursor-pointer ${
                    boardType === 'monthly'
                      ? 'border-[#F5C518] text-[#F5C518]'
                      : 'border-transparent text-[#F4EFE4]/55 hover:text-[#F4EFE4]'
                  }`}
                >
                  This Month
                </button>
              </div>

              <button
                type="button"
                onClick={loadLeaderboards}
                aria-label="Refresh leaderboard"
                className="inline-flex h-10 w-10 items-center justify-center rounded-sm border border-[#F4EFE4]/16 bg-[#111116] text-[#F4EFE4]/75 transition-colors hover:border-[#F5C518] hover:text-[#F5C518] cursor-pointer"
              >
                <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            <div className="mt-8">
              <button
                type="button"
                onClick={onBookSquadSession}
                className="nitro-btn inline-flex min-h-[48px] items-center gap-2 rounded-sm border border-[#F4EFE4]/22 bg-[#111116] px-6 py-3 text-xs font-extrabold tracking-[0.1em] text-[#F4EFE4] uppercase hover:border-[#F5C518] hover:text-[#F5C518] cursor-pointer"
              >
                <span>Join the Rankings</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Right Live Standings Board */}
          <div className="lg:col-span-7">
            <div className="border border-[#F4EFE4]/12 bg-[#111116]">
              {/* Column header strip */}
              <div className="flex items-center justify-between border-b border-[#F4EFE4]/10 px-6 py-3.5 font-mono-tabular text-[10px] tracking-[0.22em] text-[#F4EFE4]/50 uppercase">
                <span>RANK · CONTENDER</span>
                <span>NITRO CREDITS</span>
              </div>

              {isLoading ? (
                <div className="space-y-3 p-6">
                  {[1, 2, 3, 4, 5].map((row) => (
                    <div
                      key={row}
                      className="h-16 w-full bg-[#181820]"
                      aria-hidden="true"
                    />
                  ))}
                </div>
              ) : error ? (
                <div className="p-8 text-sm text-[#FF5412]">
                  <p>{error}</p>
                  <button
                    type="button"
                    onClick={loadLeaderboards}
                    className="mt-3 font-mono-tabular text-xs font-bold tracking-[0.14em] text-[#F5C518] uppercase underline cursor-pointer"
                  >
                    Try Again
                  </button>
                </div>
              ) : activeList.length === 0 ? (
                <div className="p-10">
                  <Trophy className="h-6 w-6 text-[#D6A845]" aria-hidden="true" />
                  <p className="mt-4 font-display text-lg font-bold text-[#F4EFE4]">
                    No ranked sessions recorded for this period yet.
                  </p>
                  <p className="mt-2 text-sm text-[#F4EFE4]/68">
                    Book a session at Channamma Arcade to claim the #01 spot on Hubballi&apos;s board.
                  </p>
                </div>
              ) : (
                activeList.map((player, idx) => {
                  const isFirst = player.rank === 1;
                  const isPodium = player.rank <= 3;
                  const rankColor = isFirst
                    ? '#F5C518'
                    : player.rank === 2
                    ? '#F4EFE4'
                    : player.rank === 3
                    ? '#D6A845'
                    : 'rgba(244,239,228,0.48)';

                  return (
                    <div
                      key={`${boardType}-${player.rank}-${player.customerName}`}
                      className={`flex items-center justify-between gap-4 px-6 py-5 transition-colors ${
                        idx < activeList.length - 1 ? 'border-b border-[#F4EFE4]/10' : ''
                      } ${isFirst ? 'bg-[#F5C518]/[0.07]' : 'hover:bg-[#181820]'}`}
                    >
                      <div className="flex min-w-0 items-center gap-5">
                        <span
                          className="font-mono-tabular w-10 text-xl font-bold"
                          style={{ color: rankColor }}
                        >
                          #{String(player.rank).padStart(2, '0')}
                        </span>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2.5">
                            <span className="truncate font-display text-base font-bold tracking-[0.02em] text-[#F4EFE4] sm:text-lg">
                              {player.customerName}
                            </span>
                            {isFirst && (
                              <Crown
                                className="h-4 w-4 shrink-0 text-[#F5C518]"
                                aria-label="Current rank 1 champion"
                              />
                            )}
                          </div>
                          <div className="mt-0.5 font-mono-tabular text-[11px] tracking-[0.12em] text-[#F4EFE4]/52 uppercase">
                            {isFirst
                              ? 'Reigning Arena Champion'
                              : isPodium
                              ? 'Podium Contender'
                              : boardType === 'lifetime'
                              ? 'All-Time Floor Standing'
                              : 'Monthly Floor Standing'}
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <div
                          className="font-mono-tabular text-2xl font-bold"
                          style={{ color: isFirst ? '#F5C518' : '#F4EFE4' }}
                        >
                          {player.displayCredits}
                        </div>
                        <div className="font-mono-tabular text-[10px] tracking-[0.18em] text-[#D6A845] uppercase">
                          CREDITS
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
