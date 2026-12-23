import React, { useState } from 'react';
import { cn } from '../../lib/utils';

interface SpotlightCardProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  accentColor?: string;
  spotlightColor?: string;
  featuredBeam?: boolean;
  children: React.ReactNode;
}

/**
 * Interactive Spotlight Card tuned for Hallmark stepped dark elevation (paper-2 -> paper-3)
 * with tokenized hairlines, instant focus visibility, and pointer-tracking accent sheen.
 */
export const SpotlightCard: React.FC<SpotlightCardProps> = ({
  accentColor = 'var(--color-accent)',
  spotlightColor = 'color-mix(in oklch, var(--color-accent) 14%, transparent)',
  featuredBeam = false,
  className,
  children,
  onMouseMove,
  onMouseEnter,
  onMouseLeave,
  ...props
}) => {
  const [coords, setCoords] = useState({ x: 0, y: 0 });
  const [hovered, setHovered] = useState(false);

  const handleMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setCoords({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
    onMouseMove?.(e);
  };

  return (
    <button
      type="button"
      onMouseMove={handleMove}
      onMouseEnter={(e) => {
        setHovered(true);
        onMouseEnter?.(e);
      }}
      onMouseLeave={(e) => {
        setHovered(false);
        onMouseLeave?.(e);
      }}
      className={cn(
        'nitro-orbit-host group relative block rounded-2xl text-left cursor-pointer',
        className
      )}
      {...props}
    >
      {/* Stationary button hitbox above; inner visual frame lifts cleanly with zero bottom-edge hover jitter */}
      <div className="relative h-full w-full overflow-hidden rounded-2xl p-[1px] transition-transform duration-200 will-change-transform group-hover:-translate-y-1">
        {/* Hairline border + orbiting BorderBeam */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-2xl bg-rule"
        />
        <span
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-[-120%] transition-opacity duration-500 nitro-border-orbit',
            featuredBeam ? 'opacity-65 group-hover:opacity-100' : 'opacity-0 group-hover:opacity-90'
          )}
          style={{
            background: `conic-gradient(from 90deg at 50% 50%, transparent 0%, transparent 74%, ${accentColor} 88%, transparent 100%)`,
          }}
        />

        {/* Inner stepped dark surface (paper-2 -> paper-3) */}
        <div className="relative z-10 flex h-full w-full flex-col justify-between overflow-hidden rounded-[15px] bg-paper-2 p-8 transition-colors duration-200 group-hover:bg-paper-3">
          {/* Pointer-tracking radial sheen */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-opacity duration-200"
            style={{
              opacity: hovered ? 1 : 0,
              background: `radial-gradient(420px circle at ${coords.x}px ${coords.y}px, ${spotlightColor}, transparent 48%)`,
            }}
          />

          <div className="relative z-10 flex h-full flex-col justify-between gap-8">
            {children}
          </div>
        </div>
      </div>
    </button>
  );
};
