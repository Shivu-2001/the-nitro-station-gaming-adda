import React from 'react';

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  surface?: 'dark' | 'light';
}

export const Skeleton: React.FC<SkeletonProps> = ({
  surface = 'dark',
  className = '',
  ...props
}) => (
  <div
    aria-hidden="true"
    className={`nitro-skeleton ${surface === 'light' ? 'nitro-skeleton--light' : ''} ${className}`}
    {...props}
  />
);

/** Storefront: Live Hubballi Standings table skeleton matching RealStoreShowcase */
export const LeaderboardSkeleton: React.FC = () => (
  <div
    role="status"
    aria-label="Loading live Hubballi standings"
    className="mt-20 rounded-2xl border border-rule bg-paper-3 p-6 sm:p-10"
  >
    <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-40 rounded-md" />
        <Skeleton className="h-7 w-60 rounded-lg" />
      </div>
      <div className="inline-flex items-center gap-2">
        <Skeleton className="h-9 w-24 rounded-full" />
        <Skeleton className="h-9 w-28 rounded-full" />
      </div>
    </div>

    <div className="mt-7 overflow-x-auto">
      <div className="min-w-[460px] divide-y divide-rule">
        <div className="grid grid-cols-12 gap-4 pb-3.5">
          <Skeleton className="col-span-2 h-3.5 w-10 rounded" />
          <Skeleton className="col-span-4 h-3.5 w-16 rounded" />
          <Skeleton className="col-span-3 h-3.5 w-14 rounded" />
          <Skeleton className="col-span-3 ml-auto h-3.5 w-14 rounded" />
        </div>
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="grid grid-cols-12 items-center gap-4 py-4">
            <div className="col-span-2">
              <Skeleton className="h-4 w-8 rounded" />
            </div>
            <div className="col-span-4">
              <Skeleton className={`h-4 rounded ${row % 2 === 0 ? 'w-32' : 'w-24'}`} />
            </div>
            <div className="col-span-3">
              <Skeleton className="h-4 w-24 rounded" />
            </div>
            <div className="col-span-3 flex justify-end">
              <Skeleton className="h-4 w-16 rounded" />
            </div>
          </div>
        ))}
      </div>
    </div>
    <span className="sr-only">Loading leaderboard standings…</span>
  </div>
);

/** Full Games Catalogue grid skeleton matching AvailableGamesPage cards */
export const GamesCatalogueSkeleton: React.FC<{ count?: number }> = ({ count = 8 }) => (
  <div
    role="status"
    aria-label="Loading games library"
    className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6 md:grid-cols-3 lg:grid-cols-4"
  >
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#202020] p-3.5 sm:p-4"
      >
        <div>
          <Skeleton className="mb-3.5 aspect-video w-full rounded-xl" />
          <div className="mb-2 flex items-center justify-between gap-2">
            <Skeleton className="h-3 w-20 rounded" />
            <Skeleton className="h-3 w-10 rounded" />
          </div>
          <Skeleton className="h-5 w-4/5 rounded-md" />
          <div className="mt-2 space-y-1.5">
            <Skeleton className="h-3 w-full rounded" />
            <Skeleton className="h-3 w-3/4 rounded" />
          </div>
        </div>
        <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-white/[0.08] pt-3.5">
          <Skeleton className="h-3 w-12 rounded" />
          <Skeleton className="h-[38px] w-20 rounded-lg" />
        </div>
      </div>
    ))}
    <span className="sr-only">Loading games…</span>
  </div>
);

/** Time slot picker skeleton for BookSlotModal & CustomerBookingsModal reschedule */
export const TimeSlotsSkeleton: React.FC<{ variant?: 'booking' | 'reschedule' }> = ({
  variant = 'booking',
}) => {
  if (variant === 'reschedule') {
    return (
      <div
        role="status"
        aria-label="Loading available reschedule time slots"
        className="grid grid-cols-3 gap-2 py-1 sm:grid-cols-4"
      >
        {Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="flex h-[46px] flex-col items-center justify-center gap-1 rounded-xl border border-white/[0.08] bg-[#202020] px-2"
          >
            <Skeleton className="h-3.5 w-14 rounded" />
          </div>
        ))}
        <span className="sr-only">Checking floor availability…</span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-label="Loading available time slots"
      className="grid grid-cols-2 gap-2 pb-2 sm:grid-cols-3 sm:gap-2.5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
    >
      {Array.from({ length: 12 }).map((_, i) => (
        <div
          key={i}
          className="flex min-h-[76px] flex-col justify-between rounded-xl border border-white/[0.08] bg-[#202020] p-2.5"
        >
          <Skeleton className="h-4 w-16 rounded" />
          <Skeleton className="mt-2 h-5 w-20 rounded-md" />
        </div>
      ))}
      <span className="sr-only">Loading available time slots…</span>
    </div>
  );
};

/** Customer Bookings Modal reservation cards skeleton */
export const ReservationCardsSkeleton: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <div
    role="status"
    aria-label="Loading your reservations"
    className="grid grid-cols-1 gap-4 md:grid-cols-2"
  >
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="flex flex-col justify-between space-y-3.5 rounded-2xl border border-white/[0.10] bg-[#202020] p-4 sm:p-5"
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-2.5">
            <Skeleton className="h-4 w-24 rounded" />
            <Skeleton className="h-5 w-20 rounded-full" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-5 w-3/4 rounded-md" />
            <Skeleton className="h-3.5 w-1/2 rounded" />
          </div>
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/[0.06] bg-[#141412] p-3">
            <Skeleton className="h-3.5 w-24 rounded" />
            <Skeleton className="h-3.5 w-20 rounded" />
            <Skeleton className="h-3.5 w-16 rounded" />
            <Skeleton className="h-3.5 w-20 rounded" />
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-white/[0.08] pt-3">
          <Skeleton className="h-5 w-16 rounded" />
          <div className="flex gap-2">
            <Skeleton className="h-8 w-20 rounded-lg" />
            <Skeleton className="h-8 w-20 rounded-lg" />
          </div>
        </div>
      </div>
    ))}
    <span className="sr-only">Loading your reservations…</span>
  </div>
);

/** Customer Bookings Modal notifications inbox skeleton */
export const NotificationListSkeleton: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <div role="status" aria-label="Loading notifications" className="space-y-3">
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="flex items-start gap-3 rounded-2xl border border-white/[0.08] bg-[#202020] p-4"
      >
        <Skeleton className="mt-0.5 h-9 w-9 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-4 w-44 rounded" />
            <Skeleton className="h-3 w-16 rounded" />
          </div>
          <Skeleton className="h-3 w-full rounded" />
          <Skeleton className="h-3 w-4/5 rounded" />
        </div>
      </div>
    ))}
    <span className="sr-only">Loading notifications…</span>
  </div>
);

/** Admin Portal (Light Graphite): Overview Dashboard skeleton */
export const AdminDashboardSkeleton: React.FC = () => (
  <div role="status" aria-label="Loading dashboard overview" className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="space-y-1.5">
        <Skeleton surface="light" className="h-6 w-48 rounded-md" />
        <Skeleton surface="light" className="h-3.5 w-72 rounded" />
      </div>
      <Skeleton surface="light" className="h-9 w-32 rounded-lg" />
    </div>

    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className="rounded-xl border border-neutral-900/[0.08] bg-white p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <Skeleton surface="light" className="h-3.5 w-24 rounded" />
            <Skeleton surface="light" className="h-4 w-4 rounded" />
          </div>
          <Skeleton surface="light" className="h-7 w-28 rounded-md" />
          <Skeleton surface="light" className="h-3 w-36 rounded" />
        </div>
      ))}
    </div>

    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="rounded-xl border border-neutral-900/[0.08] bg-white p-5 space-y-4 lg:col-span-7">
        <div className="flex items-center justify-between">
          <Skeleton surface="light" className="h-5 w-40 rounded" />
          <Skeleton surface="light" className="h-7 w-20 rounded-md" />
        </div>
        <div className="divide-y divide-neutral-900/[0.06]">
          {[0, 1, 2, 3].map((r) => (
            <div key={r} className="flex items-center justify-between gap-4 py-3.5">
              <div className="space-y-1.5">
                <Skeleton surface="light" className="h-4 w-36 rounded" />
                <Skeleton surface="light" className="h-3 w-52 rounded" />
              </div>
              <div className="flex gap-2">
                <Skeleton surface="light" className="h-8 w-16 rounded-lg" />
                <Skeleton surface="light" className="h-8 w-16 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-neutral-900/[0.08] bg-white p-5 space-y-4 lg:col-span-5">
        <Skeleton surface="light" className="h-5 w-36 rounded" />
        <div className="space-y-3">
          {[0, 1, 2].map((r) => (
            <div
              key={r}
              className="flex items-center justify-between rounded-lg border border-neutral-900/[0.06] bg-[#fafafa] p-3.5"
            >
              <div className="space-y-1.5">
                <Skeleton surface="light" className="h-4 w-28 rounded" />
                <Skeleton surface="light" className="h-3 w-36 rounded" />
              </div>
              <Skeleton surface="light" className="h-6 w-16 rounded-md" />
            </div>
          ))}
        </div>
      </div>
    </div>
    <span className="sr-only">Loading dashboard overview…</span>
  </div>
);

/** Admin Portal (Light Graphite): Live Floor 6-bay console cards skeleton */
export const AdminLiveFloorSkeleton: React.FC = () => (
  <div
    role="status"
    aria-label="Loading live floor stations"
    className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3"
  >
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <div
        key={i}
        className="flex h-72 flex-col justify-between rounded-2xl border border-neutral-900/[0.08] bg-white p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2">
            <Skeleton surface="light" className="h-5 w-32 rounded-md" />
            <Skeleton surface="light" className="h-3.5 w-24 rounded" />
          </div>
          <Skeleton surface="light" className="h-6 w-20 rounded-full" />
        </div>

        <div className="rounded-xl border border-neutral-900/[0.06] bg-[#fafafa] p-4 space-y-2.5">
          <Skeleton surface="light" className="h-3 w-20 rounded" />
          <Skeleton surface="light" className="h-7 w-28 rounded-md" />
          <Skeleton surface="light" className="h-2 w-full rounded-full" />
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <Skeleton surface="light" className="h-9 flex-1 rounded-lg" />
          <Skeleton surface="light" className="h-9 w-24 rounded-lg" />
        </div>
      </div>
    ))}
    <span className="sr-only">Loading live floor stations…</span>
  </div>
);

/** Admin Portal (Light Graphite): Business Analytics & Daily Closing skeleton */
export const AdminAnalyticsSkeleton: React.FC<{ cardCount?: number }> = ({ cardCount = 5 }) => (
  <div role="status" aria-label="Loading analytics data" className="space-y-5">
    <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
      {Array.from({ length: cardCount }).map((_, i) => (
        <div
          key={i}
          className="rounded-xl border border-neutral-900/[0.08] bg-white p-4 space-y-2.5"
        >
          <Skeleton surface="light" className="h-3 w-24 rounded" />
          <Skeleton surface="light" className="h-6 w-20 rounded-md" />
          <Skeleton surface="light" className="h-2.5 w-16 rounded" />
        </div>
      ))}
    </div>

    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="rounded-xl border border-neutral-900/[0.08] bg-white p-5 space-y-4">
        <Skeleton surface="light" className="h-5 w-44 rounded" />
        <Skeleton surface="light" className="h-44 w-full rounded-xl" />
      </div>
      <div className="rounded-xl border border-neutral-900/[0.08] bg-white p-5 space-y-3">
        <Skeleton surface="light" className="h-5 w-40 rounded" />
        {[0, 1, 2, 3].map((r) => (
          <div key={r} className="flex items-center justify-between py-2">
            <Skeleton surface="light" className="h-4 w-36 rounded" />
            <Skeleton surface="light" className="h-4 w-20 rounded" />
          </div>
        ))}
      </div>
    </div>
    <span className="sr-only">Loading financial metrics…</span>
  </div>
);

/** Admin Portal (Light Graphite): Table view skeleton (Memberships / Referrals) */
export const AdminTableSkeleton: React.FC = () => (
  <div role="status" aria-label="Loading records" className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="space-y-1.5">
        <Skeleton surface="light" className="h-6 w-40 rounded-md" />
        <Skeleton surface="light" className="h-3.5 w-72 rounded" />
      </div>
      <Skeleton surface="light" className="h-9 w-28 rounded-lg" />
    </div>

    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="rounded-xl border border-neutral-900/[0.08] bg-white p-4 space-y-2.5"
        >
          <Skeleton surface="light" className="h-3 w-24 rounded" />
          <Skeleton surface="light" className="h-6 w-20 rounded-md" />
        </div>
      ))}
    </div>

    <div className="rounded-xl border border-neutral-900/[0.08] bg-white p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton surface="light" className="h-9 w-64 rounded-lg" />
        <Skeleton surface="light" className="h-9 w-32 rounded-lg" />
      </div>
      <div className="divide-y divide-neutral-900/[0.06]">
        {[0, 1, 2, 3, 4].map((r) => (
          <div key={r} className="flex items-center justify-between gap-4 py-3.5">
            <div className="flex items-center gap-3">
              <Skeleton surface="light" className="h-8 w-8 rounded-full" />
              <div className="space-y-1.5">
                <Skeleton surface="light" className="h-4 w-32 rounded" />
                <Skeleton surface="light" className="h-3 w-24 rounded" />
              </div>
            </div>
            <Skeleton surface="light" className="h-5 w-20 rounded-full" />
            <Skeleton surface="light" className="h-4 w-16 rounded" />
          </div>
        ))}
      </div>
    </div>
    <span className="sr-only">Loading table data…</span>
  </div>
);

/** Admin Portal (Light Graphite): Image Gallery mappings skeleton */
export const AdminGallerySkeleton: React.FC<{ count?: number }> = ({ count = 8 }) => (
  <div
    role="status"
    aria-label="Loading image mappings"
    className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
  >
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="flex flex-col justify-between gap-3 rounded-xl border border-neutral-900/[0.08] bg-white p-3.5"
      >
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <Skeleton surface="light" className="h-3.5 w-16 rounded" />
            <Skeleton surface="light" className="h-4 w-14 rounded-full" />
          </div>
          <Skeleton surface="light" className="aspect-video w-full rounded-lg" />
          <Skeleton surface="light" className="h-4 w-3/4 rounded" />
        </div>
        <div className="flex items-center gap-2 border-t border-neutral-900/[0.06] pt-2.5">
          <Skeleton surface="light" className="h-8 flex-1 rounded-lg" />
          <Skeleton surface="light" className="h-8 w-8 rounded-lg" />
        </div>
      </div>
    ))}
    <span className="sr-only">Loading image mappings…</span>
  </div>
);
