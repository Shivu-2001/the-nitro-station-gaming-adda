import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Crown, Trophy } from 'lucide-react';
import { api } from '../services/api';
import { useRealtimeAvailability } from '../services/realtime';
import CountUp from '../components/reactbits/CountUp';

interface ChampionEntry {
  rank: number;
  customerName: string;
  avatarUrl?: string;
  rewardTier?: string;
  winsCount?: number;
  lifetimeCredits: number;
  monthlyCredits: number;
  displayCredits: number;
  isChampion: boolean;
}

interface ChampionTributesSectionProps {
  reducedMotion?: boolean;
}

interface TributeCardProps {
  eyebrow: string;
  title: string;
  poeticLine: string;
  emptyLine: string;
  champion: ChampionEntry | null;
  creditsLabel: string;
  creditsValue: number;
  accent: 'amber' | 'cyan';
  icon: 'crown' | 'trophy';
  isLoading: boolean;
  reducedMotion: boolean;
}

const getInitials = (name: string): string => {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'NG';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

const TributeCard: React.FC<TributeCardProps> = ({
  eyebrow,
  title,
  poeticLine,
  emptyLine,
  champion,
  creditsLabel,
  creditsValue,
  accent,
  icon,
  isLoading,
  reducedMotion,
}) => {
  const cardRef = useRef<HTMLElement>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [champion?.avatarUrl]);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (reducedMotion || e.pointerType === 'touch') return;
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rx = (0.5 - py) * 7;
    const ry = (px - 0.5) * 7;
    el.style.setProperty('--tx', `${px * 100}%`);
    el.style.setProperty('--ty', `${py * 100}%`);
    el.style.transform = `perspective(1000px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
  };

  const handlePointerLeave = () => {
    const el = cardRef.current;
    if (!el) return;
    el.style.transform = 'perspective(1000px) rotateX(0deg) rotateY(0deg)';
  };

  const isAmber = accent === 'amber';
  const borderClass = isAmber
    ? 'border-amber-400/40 hover:border-amber-300/70'
    : 'border-cyan/30 hover:border-cyan/55';
  const accentTextClass = isAmber ? 'text-amber-300' : 'text-cyan';
  const iconWrapClass = isAmber
    ? 'border-amber-400/35 bg-amber-400/10 text-amber-300'
    : 'border-cyan/35 bg-cyan/10 text-cyan';
  const avatarFrameClass = isAmber
    ? 'border-amber-400/50 bg-[#0D0D10]'
    : 'border-cyan/45 bg-[#0D0D10]';
  const sheenColor = isAmber ? 'rgba(250, 204, 21, 0.14)' : 'rgba(119, 231, 254, 0.12)';

  const showAvatar = Boolean(champion?.avatarUrl) && !avatarFailed;
  const tierLabel = champion?.rewardTier || 'Rookie';
  const winsCount = Number.isFinite(Number(champion?.winsCount)) ? Number(champion?.winsCount) : 0;

  return (
    <article
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`group relative flex h-full flex-col justify-between overflow-hidden rounded-2xl border bg-paper-2 p-6 sm:p-8 transition-[transform,border-color] duration-200 ease-out will-change-transform ${borderClass}`}
      style={{ transform: 'perspective(1000px) rotateX(0deg) rotateY(0deg)' }}
    >
      {/* Pointer-reactive sheen layer */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
        style={{
          background: `radial-gradient(420px circle at var(--tx, 50%) var(--ty, 30%), ${sheenColor}, transparent 68%)`,
        }}
      />

      {/* Subtle framed inner border */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-2.5 rounded-xl border border-white/[0.06]"
      />

      <div className="relative z-10 flex flex-col gap-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <p className={`font-space text-xs font-medium ${accentTextClass}`}>
              {eyebrow}
            </p>
            <h3 className="font-syne text-xl sm:text-2xl font-bold tracking-[-0.02em] text-ink text-balance">
              {title}
            </h3>
          </div>
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${iconWrapClass}`}>
            {icon === 'crown' ? (
              <Crown className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Trophy className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            )}
          </div>
        </div>

        <div className="space-y-4 border-t border-white/[0.08] pt-5">
          {isLoading ? (
            <div className="flex items-center gap-4">
              <div className="h-16 w-16 shrink-0 rounded-xl bg-white/[0.06]" />
              <div className="min-w-0 flex-1 space-y-2.5">
                <div className="h-7 w-44 rounded-lg bg-white/[0.06]" />
                <div className="h-4 w-32 rounded bg-white/[0.05]" />
              </div>
            </div>
          ) : champion ? (
            <>
              <div className="flex items-center gap-4">
                <div className={`relative h-16 w-16 shrink-0 rounded-xl border p-0.5 ${avatarFrameClass}`}>
                  <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-[10px] bg-paper">
                    {showAvatar ? (
                      <img
                        src={champion.avatarUrl}
                        alt={`${champion.customerName} profile photo`}
                        referrerPolicy="no-referrer"
                        onError={() => setAvatarFailed(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className={`font-syne text-lg font-bold tracking-tight ${accentTextClass}`}>
                        {getInitials(champion.customerName)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-syne text-2xl sm:text-[1.75rem] font-extrabold leading-tight tracking-[-0.025em] text-ink break-words">
                    {champion.customerName}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-space text-xs text-ink-2">
                    <span className={`font-medium ${accentTextClass}`}>
                      {tierLabel} tier
                    </span>
                    <span aria-hidden="true" className="h-3 w-px bg-white/[0.16]" />
                    <span className="tabular-nums text-ink-2">
                      {winsCount} {winsCount === 1 ? 'win' : 'wins'}
                    </span>
                  </div>
                </div>
              </div>

              <p className="font-space text-sm leading-relaxed text-ink-2 max-w-[46ch]">
                {poeticLine}
              </p>
            </>
          ) : (
            <>
              <p className="font-syne text-xl sm:text-2xl font-bold text-ink-2">
                A new crown awaits
              </p>
              <p className="font-space text-sm leading-relaxed text-muted max-w-[44ch]">
                {emptyLine}
              </p>
            </>
          )}
        </div>
      </div>

      <div className="relative z-10 mt-6 flex items-baseline justify-between gap-3 border-t border-white/[0.08] pt-4">
        <span className="font-space text-xs text-muted">
          {creditsLabel}
        </span>
        <span className={`font-mono-tabular text-lg sm:text-xl font-bold tabular-nums ${accentTextClass}`}>
          {isLoading ? '—' : champion ? (
            reducedMotion ? (
              creditsValue.toLocaleString('en-IN')
            ) : (
              <CountUp to={creditsValue} duration={1.1} separator="," />
            )
          ) : (
            '0'
          )}
          <span className="ml-1.5 font-space text-xs font-normal text-muted">credits</span>
        </span>
      </div>
    </article>
  );
};

export const ChampionTributesSection: React.FC<ChampionTributesSectionProps> = ({
  reducedMotion = false,
}) => {
  const [monthlyChampion, setMonthlyChampion] = useState<ChampionEntry | null>(null);
  const [lifetimeChampion, setLifetimeChampion] = useState<ChampionEntry | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const monthLabel = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        month: 'long',
        year: 'numeric',
      }).format(new Date());
    } catch {
      return 'This month';
    }
  }, []);

  const loadChampions = useCallback(async () => {
    try {
      const [monthly, lifetime] = await Promise.all([
        api.getLeaderboard('monthly'),
        api.getLeaderboard('lifetime'),
      ]);
      setMonthlyChampion(Array.isArray(monthly) && monthly.length > 0 ? monthly[0] : null);
      setLifetimeChampion(Array.isArray(lifetime) && lifetime.length > 0 ? lifetime[0] : null);
    } catch {
      // Leave existing state quietly if temporarily unreachable
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadChampions();
  }, [loadChampions]);

  useEffect(() => {
    const refreshOnReturn = () => {
      if (document.visibilityState === 'visible') {
        void loadChampions();
      }
    };
    window.addEventListener('focus', refreshOnReturn);
    document.addEventListener('visibilitychange', refreshOnReturn);
    return () => {
      window.removeEventListener('focus', refreshOnReturn);
      document.removeEventListener('visibilitychange', refreshOnReturn);
    };
  }, [loadChampions]);

  useRealtimeAvailability((event) => {
    if (
      event.type === 'CREDIT_EARNED' ||
      event.type === 'REWARDS_UPDATED' ||
      event.type === 'REFERRAL_REWARDED' ||
      event.type === 'SESSION_COMPLETED' ||
      event.type === 'BOOKING_CREATED' ||
      event.type === 'BOOKING_STATUS_CHANGED' ||
      event.type === 'SETTINGS_UPDATED' ||
      event.type === 'AVAILABILITY_INVALIDATED'
    ) {
      void loadChampions();
    }
  });

  return (
    <section
      id="hall-of-legends"
      aria-label="Monthly and all-time champion tributes"
      className="relative overflow-x-clip border-y border-white/[0.06] bg-paper py-16 sm:py-20"
    >
      <div className="nitro-wrap space-y-8 sm:space-y-10">
        <div className="max-w-2xl space-y-2.5 text-left">
          <p className="font-space text-xs font-medium text-amber-300">
            Hall of Legends
          </p>
          <h2 className="font-syne text-[clamp(1.75rem,3.4vw,2.75rem)] font-bold leading-[1.08] tracking-[-0.025em] text-ink text-balance">
            Where echoes of victory become legend
          </h2>
          <p className="font-space text-sm sm:text-[15px] leading-relaxed text-ink-2">
            Two thrones stand beside the arena — one crowned by the current moon, the other carved forever in Nitro lore.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 items-stretch">
          <TributeCard
            eyebrow={monthLabel}
            title="Crown of the Month"
            poeticLine="Forged across the arenas of the current moon, this contender claimed the highest flame of victory. Every match echoed their resolve — tonight, the crown belongs to one."
            emptyLine="The arena is quiet for the new month. Step in, claim your session, and let your name be the first whispered across this season."
            champion={monthlyChampion}
            creditsLabel="Monthly Nitro Credits"
            creditsValue={monthlyChampion?.monthlyCredits ?? monthlyChampion?.displayCredits ?? 0}
            accent="amber"
            icon="crown"
            isLoading={isLoading}
            reducedMotion={reducedMotion}
          />

          <TributeCard
            eyebrow="Eternal Standing"
            title="Hall of Eternal Play"
            poeticLine="Time measures seasons, yet legends outlast them all. Through countless battles, tireless nights, and unforgettable triumphs, one name stands etched forever in Nitro lore."
            emptyLine="Every great dynasty begins with a single spark. Play, rise, and carve the very first chapter of eternal glory."
            champion={lifetimeChampion}
            creditsLabel="All-Time Nitro Credits"
            creditsValue={lifetimeChampion?.lifetimeCredits ?? lifetimeChampion?.displayCredits ?? 0}
            accent="cyan"
            icon="trophy"
            isLoading={isLoading}
            reducedMotion={reducedMotion}
          />
        </div>
      </div>
    </section>
  );
};
