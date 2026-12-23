import React, { useState, useEffect, useCallback } from 'react';
import { Trophy, RefreshCw, Award, Calendar, Crown } from 'lucide-react';
import { api } from '../services/api';
import { useRealtimeAvailability } from '../services/realtime';

interface LeaderboardItem {
  rank: number;
  customerName: string;
  lifetimeCredits: number;
  monthlyCredits: number;
  displayCredits: number;
  isChampion: boolean;
}

export const MainLeaderboardSection: React.FC = () => {
  const [lifetimeLeaderboard, setLifetimeLeaderboard] = useState<LeaderboardItem[]>([]);
  const [monthlyLeaderboard, setMonthlyLeaderboard] = useState<LeaderboardItem[]>([]);
  const [mobileBoard, setMobileBoard] = useState<'lifetime' | 'monthly'>('lifetime');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAllLeaderboards = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [lifetimeData, monthlyData] = await Promise.all([
        api.getLeaderboard('lifetime'),
        api.getLeaderboard('monthly')
      ]);
      setLifetimeLeaderboard(lifetimeData || []);
      setMonthlyLeaderboard(monthlyData || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load leaderboards');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAllLeaderboards();
  }, [fetchAllLeaderboards]);

  useRealtimeAvailability((msg) => {
    if (
      msg.type === 'CREDIT_EARNED' ||
      msg.type === 'SESSION_COMPLETED' ||
      msg.type === 'REFERRAL_REWARDED' ||
      msg.type === 'NOTIFICATION_NEW'
    ) {
      fetchAllLeaderboards();
    }
  });

  const topLifetime = lifetimeLeaderboard.slice(0, 5);
  const topMonthly = monthlyLeaderboard.slice(0, 5);

  const renderScoreboardRows = (items: LeaderboardItem[], emptyLabel: string) => {
    if (items.length === 0) {
      return (
        <div className="py-12 px-5 text-center text-sm text-[#C2C4C8] bg-[#202020] rounded-2xl border border-white/[0.08]">
          {emptyLabel}
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {items.map((item) => {
          const isFirst = item.rank === 1;
          const isSecond = item.rank === 2;
          const isThird = item.rank === 3;

          return (
            <div
              key={`${item.rank}-${item.customerName}`}
              className={`flex items-center justify-between gap-3 px-4 sm:px-5 py-4 rounded-xl transition-all duration-200 ${
                isFirst
                  ? 'bg-[#1D130E] border border-[#F15419]/65 shadow-[0_14px_30px_-16px_rgba(241,84,25,0.38)]'
                  : isSecond
                  ? 'bg-[#141D20] border border-[#77E7FE]/40 hover:border-[#77E7FE]/65'
                  : isThird
                  ? 'bg-[#202020] border border-[#77E7FE]/25 hover:border-[#77E7FE]/45'
                  : 'bg-[#181816] border border-white/[0.06] hover:border-white/[0.14]'
              }`}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                {/* Scoreboard Rank Medallion */}
                <span
                  className={`w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold font-mono shrink-0 ${
                    isFirst
                      ? 'bg-[#F15419] text-[#FFFFFF] shadow-[0_8px_18px_-6px_rgba(241,84,25,0.58)]'
                      : isSecond
                      ? 'bg-[#77E7FE] text-[#0C0C0A]'
                      : isThird
                      ? 'bg-[#202020] text-[#77E7FE] border border-[#77E7FE]/40'
                      : 'bg-[#202020] text-[#C2C4C8] border border-white/[0.08]'
                  }`}
                >
                  {isFirst ? <Crown className="w-5 h-5 stroke-[2.25]" /> : `#${item.rank}`}
                </span>

                {/* Player Name */}
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-base sm:text-[17px] font-bold text-[#FFFFFF] capitalize truncate">
                      {item.customerName}
                    </p>
                    {isFirst && (
                      <span className="hidden sm:inline-block text-[10px] font-semibold uppercase tracking-wider text-[#F15419] shrink-0">
                        · Champion
                      </span>
                    )}
                  </div>
                  <p
                    className={`text-xs font-medium ${
                      isFirst
                        ? 'text-[#F15419]'
                        : isSecond || isThird
                        ? 'text-[#77E7FE]'
                        : 'text-[#84878D]'
                    }`}
                  >
                    {isFirst ? 'Rank #1 · Lounge Leader' : `Rank #${item.rank}`}
                  </p>
                </div>
              </div>

              {/* Scoreboard Tabular Points */}
              <div className="text-right shrink-0">
                <span
                  className={`text-base sm:text-xl font-bold font-mono tabular-nums ${
                    isFirst
                      ? 'text-[#F15419]'
                      : isSecond || isThird
                      ? 'text-[#77E7FE]'
                      : 'text-[#FFFFFF]'
                  }`}
                >
                  +{item.displayCredits.toLocaleString()}
                </span>
                <span
                  className={`block text-[10px] font-semibold tracking-[0.18em] uppercase ${
                    isFirst
                      ? 'text-[#F15419]/90'
                      : isSecond || isThird
                      ? 'text-[#77E7FE]/80'
                      : 'text-[#84878D]'
                  }`}
                >
                  PTS
                </span>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <section className="relative w-full bg-[#0C0C0A]/35 text-[#FFFFFF] py-16 sm:py-20 lg:py-24 border-y border-white/[0.07]">
      {/* Subtle Dual-Tone Orange & Glacier Blue Top Studio Wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72"
        style={{
          background:
            'radial-gradient(ellipse 45% 55% at 28% 0%, rgba(241,84,25,0.08) 0%, transparent 70%), radial-gradient(ellipse 45% 55% at 72% 0%, rgba(119,231,254,0.07) 0%, transparent 70%)'
        }}
      />

      <div className="relative z-10 max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 space-y-8 sm:space-y-10">

        {/* Scoreboard Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/[0.08] text-left">
          <div className="space-y-2.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#F15419] uppercase tracking-[0.2em]">
              <Trophy className="w-4 h-4 text-[#F15419]" />
              <span>The Nitro Station Hall of Fame</span>
            </div>
            <h2 className="font-display text-3xl sm:text-5xl font-bold text-[#FFFFFF] tracking-tight leading-none">
              Nitro Credits Scoreboard
            </h2>
          </div>

          <span className="text-xs sm:text-sm font-medium text-[#77E7FE] tracking-wide">
            Live Rankings · Auto-Updated
          </span>
        </div>

        {/* Mobile & Tablet Switcher */}
        {!isLoading && !error && (
          <div
            role="tablist"
            aria-label="Leaderboard timeframe"
            className="grid grid-cols-2 gap-1.5 p-1.5 rounded-xl bg-[#141412] border border-white/[0.08] lg:hidden"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mobileBoard === 'lifetime'}
              onClick={() => setMobileBoard('lifetime')}
              className={`min-h-[46px] px-4 rounded-lg text-sm font-semibold transition-all cursor-pointer flex items-center justify-center gap-2 touch-manipulation ${
                mobileBoard === 'lifetime'
                  ? 'bg-[#F15419] text-[#FFFFFF] shadow-sm'
                  : 'text-[#C2C4C8] hover:text-[#FFFFFF]'
              }`}
            >
              <Award className="w-4 h-4 shrink-0" />
              <span>All-Time</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobileBoard === 'monthly'}
              onClick={() => setMobileBoard('monthly')}
              className={`min-h-[46px] px-4 rounded-lg text-sm font-semibold transition-all cursor-pointer flex items-center justify-center gap-2 touch-manipulation ${
                mobileBoard === 'monthly'
                  ? 'bg-[#77E7FE] text-[#0C0C0A] shadow-sm'
                  : 'text-[#C2C4C8] hover:text-[#FFFFFF]'
              }`}
            >
              <Calendar className="w-4 h-4 shrink-0" />
              <span>This Month</span>
            </button>
          </div>
        )}

        {/* Loading / Error / Scoreboard Columns */}
        {isLoading ? (
          <div className="flex items-center justify-center py-16 text-[#C2C4C8] text-base font-medium gap-3">
            <RefreshCw className="w-5 h-5 animate-spin text-[#77E7FE]" />
            <span>Updating Nitro Scoreboard...</span>
          </div>
        ) : error ? (
          <div className="text-center py-10 text-[#FFFFFF] text-sm bg-[#202020] rounded-2xl border border-[#F15419]/45 p-6 max-w-md mx-auto">
            <p className="font-medium text-[#C2C4C8]">{error}</p>
            <button
              type="button"
              onClick={fetchAllLeaderboards}
              className="mt-4 min-h-[44px] px-6 py-2.5 rounded-xl bg-[#F15419] hover:bg-[#D8450E] text-[#FFFFFF] font-semibold text-xs uppercase tracking-wider transition-colors cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : (
          <>
            {/* Mobile & Tablet Active Board */}
            <div className="lg:hidden text-left">
              {mobileBoard === 'lifetime'
                ? renderScoreboardRows(topLifetime, 'No all-time records yet.')
                : renderScoreboardRows(topMonthly, 'No monthly records yet.')}
            </div>

            {/* Desktop Dual Dark Charcoal Scoreboard Panels */}
            <div className="hidden lg:grid lg:grid-cols-2 lg:gap-8 text-left">
              <div className="rounded-2xl bg-[#141412] border border-white/[0.08] p-7 space-y-5">
                <div className="flex items-center justify-between pb-4 border-b border-white/[0.08]">
                  <div className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-xl bg-[#202020] border border-[#F15419]/35 text-[#F15419] flex items-center justify-center">
                      <Award className="w-4.5 h-4.5" />
                    </span>
                    <h3 className="font-display text-xl font-bold text-[#FFFFFF] tracking-tight">
                      All-Time Hall of Fame
                    </h3>
                  </div>
                  <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#F15419]">
                    Lifetime
                  </span>
                </div>
                {renderScoreboardRows(topLifetime, 'No all-time records yet.')}
              </div>

              <div className="rounded-2xl bg-[#141412] border border-white/[0.08] p-7 space-y-5">
                <div className="flex items-center justify-between pb-4 border-b border-white/[0.08]">
                  <div className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-xl bg-[#202020] border border-[#77E7FE]/35 text-[#77E7FE] flex items-center justify-center">
                      <Calendar className="w-4.5 h-4.5" />
                    </span>
                    <h3 className="font-display text-xl font-bold text-[#FFFFFF] tracking-tight">
                      Monthly Leaderboard
                    </h3>
                  </div>
                  <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#77E7FE]">
                    This Month
                  </span>
                </div>
                {renderScoreboardRows(topMonthly, 'No monthly records yet.')}
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
};
