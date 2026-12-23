import React from 'react';
import { cn } from '../../lib/utils';

type ShimmerVariant = 'amber' | 'ember' | 'cobalt';

interface BaseProps {
  variant?: ShimmerVariant;
  className?: string;
  children: React.ReactNode;
}

type ShimmerButtonAsButton = BaseProps &
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    href?: undefined;
  };

type ShimmerButtonAsAnchor = BaseProps &
  React.AnchorHTMLAttributes<HTMLAnchorElement> & {
    href: string;
  };

export type ShimmerButtonProps = ShimmerButtonAsButton | ShimmerButtonAsAnchor;

const VARIANT_CLASSES: Record<ShimmerVariant, string> = {
  amber:
    'bg-accent text-accent-ink border border-accent-bright/80 hover:bg-accent-bright',
  ember:
    'bg-ember text-ember-ink border border-ember/80 hover:brightness-105',
  cobalt:
    'bg-cyan text-cyan-ink border border-cyan-bright/80 hover:bg-cyan-bright',
};

/**
 * Hallmark-aligned primary action control using solid OKLCH fills, GPU-safe transitions,
 * and a restrained shimmer pass that pauses on hover/focus and disables under reduced motion.
 */
export const ShimmerButton: React.FC<ShimmerButtonProps> = ({
  variant = 'amber',
  className,
  children,
  ...props
}) => {
  const sharedClasses = cn(
    'nitro-shimmer-host group relative inline-flex min-h-[48px] items-center justify-center gap-2 overflow-hidden rounded-full px-6 font-body text-sm font-semibold whitespace-nowrap cursor-pointer transition-[transform,background-color,border-color,color] duration-200 active:translate-y-px disabled:opacity-55 disabled:cursor-not-allowed disabled:translate-y-0',
    VARIANT_CLASSES[variant],
    className
  );

  const shimmerLayer = (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-full"
    >
      <span className="nitro-shimmer-beam absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-ink/25 to-transparent" />
    </span>
  );

  if ('href' in props && props.href) {
    const { href, ...anchorProps } = props as ShimmerButtonAsAnchor;
    return (
      <a href={href} className={sharedClasses} {...anchorProps}>
        {shimmerLayer}
        <span className="relative z-10 inline-flex items-center gap-2">
          {children}
        </span>
      </a>
    );
  }

  const buttonProps = props as ShimmerButtonAsButton;
  return (
    <button type={buttonProps.type || 'button'} className={sharedClasses} {...buttonProps}>
      {shimmerLayer}
      <span className="relative z-10 inline-flex items-center gap-2">
        {children}
      </span>
    </button>
  );
};
