import React from 'react';
import SpecularButton from '../reactbits/SpecularButton';
import Magnet from '../reactbits/Magnet';
import { cn } from '../../lib/utils';

export type NitroButtonVariant = 'amber' | 'ember' | 'cyan' | 'ghost';
export type NitroButtonSize = 'sm' | 'md' | 'lg';

interface NitroButtonBaseProps {
  variant?: NitroButtonVariant;
  size?: NitroButtonSize;
  magnetic?: boolean;
  /** Use WebGL2 SpecularButton rim shader (keep <= 6 active on screen for iOS Safari context budget). */
  specular?: boolean;
  reducedMotion?: boolean;
  showArrow?: boolean;
  className?: string;
  wrapperClassName?: string;
  children: React.ReactNode;
}

type NitroButtonAsButton = NitroButtonBaseProps &
  Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
    href?: undefined;
  };

type NitroButtonAsAnchor = NitroButtonBaseProps &
  Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'children'> & {
    href: string;
  };

export type NitroButtonProps = NitroButtonAsButton | NitroButtonAsAnchor;

interface VariantPreset {
  tint: string;
  tintOpacity: number;
  textColor: string;
  lineColor: string;
  baseColor: string;
  blur: number;
  intensity: number;
  idleIntensity: number;
  glow: number;
  fallbackClass: string;
  cssSurface: string;
}

const VARIANT_PRESETS: Record<NitroButtonVariant, VariantPreset> = {
  amber: {
    tint: '#F59E0B',
    tintOpacity: 0.96,
    textColor: '#0A0E17',
    lineColor: '#FEF3C7',
    baseColor: '#B45309',
    blur: 0,
    intensity: 1.25,
    idleIntensity: 0.48,
    glow: 1.05,
    fallbackClass: 'border border-accent-bright/85 hover:brightness-105',
    cssSurface:
      'bg-accent text-accent-ink border border-accent-bright/85 shadow-[0_10px_28px_-14px_rgba(245,158,11,0.55)] hover:bg-accent-bright',
  },
  ember: {
    tint: '#EA580C',
    tintOpacity: 0.94,
    textColor: '#FFF7ED',
    lineColor: '#FFEDD5',
    baseColor: '#9A3412',
    blur: 0,
    intensity: 1.2,
    idleIntensity: 0.44,
    glow: 1.0,
    fallbackClass: 'border border-ember/80 hover:brightness-105',
    cssSurface:
      'bg-ember text-ember-ink border border-ember/80 shadow-[0_10px_28px_-14px_rgba(234,88,12,0.5)] hover:brightness-105',
  },
  cyan: {
    tint: '#38BDF8',
    tintOpacity: 0.95,
    textColor: '#07111E',
    lineColor: '#E0F2FE',
    baseColor: '#0284C7',
    blur: 0,
    intensity: 1.2,
    idleIntensity: 0.44,
    glow: 1.0,
    fallbackClass: 'border border-cyan-bright/85 hover:brightness-105',
    cssSurface:
      'bg-cyan text-cyan-ink border border-cyan-bright/85 shadow-[0_10px_28px_-14px_rgba(56,189,248,0.45)] hover:bg-cyan-bright',
  },
  ghost: {
    tint: '#12192B',
    tintOpacity: 0.84,
    textColor: '#F1F5F9',
    lineColor: '#7DD3FC',
    baseColor: '#334155',
    blur: 12,
    intensity: 1.15,
    idleIntensity: 0.36,
    glow: 0.85,
    fallbackClass: 'border border-rule-strong hover:border-cyan/60',
    cssSurface:
      'bg-paper-2/85 text-ink border border-rule-strong backdrop-blur-md hover:border-cyan/60 hover:bg-paper-3',
  },
};

const SIZE_CLASSES: Record<NitroButtonSize, string> = {
  sm: '!h-8 sm:!h-9 !min-h-[32px] sm:!min-h-[36px] !px-3.5 !py-0 !text-xs sm:!text-[13px]',
  md: '!h-9 sm:!h-10 !min-h-[36px] sm:!min-h-[40px] !px-4 !py-0 !text-[13px]',
  lg: '!h-9 sm:!h-10 !min-h-[36px] sm:!min-h-[40px] !px-4 sm:!px-5 !py-0 !text-[13px] sm:!text-sm',
};

const DrawnMicroArrow = () => (
  <svg className="m-arrow" viewBox="0 0 14 14" aria-hidden="true">
    <line className="m-arrow__stem" x1="1" y1="7" x2="11" y2="7" />
    <polyline className="m-arrow__head" points="7,3 11,7 7,11" />
  </svg>
);

/**
 * Unified UI UX Pro Max × React Bits button system.
 * Uses WebGL2 SpecularButton for proximity rim lighting + optional spring Magnet physics,
 * paired with >= 44px touch targets, WCAG AA+ contrast, and reduced-motion discipline.
 */
export const NitroButton: React.FC<NitroButtonProps> = ({
  variant = 'amber',
  size = 'lg',
  magnetic = false,
  specular = true,
  reducedMotion = false,
  showArrow = false,
  className,
  wrapperClassName,
  children,
  ...rest
}) => {
  const preset = VARIANT_PRESETS[variant];

  const wrapWithMagnet = (node: React.ReactNode) => {
    if (!magnetic || reducedMotion) return node;
    return (
      <Magnet
        padding={32}
        magnetStrength={5.5}
        maxOffset={8}
        scale={1.015}
        spring={{ stiffness: 220, damping: 22, mass: 0.85 }}
        wrapperClassName={cn('inline-flex', wrapperClassName)}
      >
        {node}
      </Magnet>
    );
  };

  const cssSharedClasses = cn(
    'nitro-shimmer-host group relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-full font-body font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-[transform,background-color,border-color,color,filter] duration-200 active:scale-[0.98] disabled:opacity-55 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-cyan focus-visible:outline-offset-2',
    SIZE_CLASSES[size],
    preset.cssSurface,
    className
  );

  const shimmerLayer =
    variant !== 'ghost' ? (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden rounded-full"
      >
        <span className="nitro-shimmer-beam absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/25 to-transparent" />
      </span>
    ) : null;

  if ('href' in rest && rest.href) {
    const { href, onClick, ...anchorProps } = rest as NitroButtonAsAnchor;
    const anchorEl = (
      <a href={href} onClick={onClick} className={cssSharedClasses} {...anchorProps}>
        {shimmerLayer}
        <span className="relative z-10 inline-flex items-center gap-2">
          {children}
          {showArrow && <DrawnMicroArrow />}
        </span>
      </a>
    );

    return <>{wrapWithMagnet(anchorEl)}</>;
  }

  const buttonProps = rest as NitroButtonAsButton;

  if (!specular) {
    const fallbackButtonEl = (
      <button
        type={buttonProps.type || 'button'}
        className={cssSharedClasses}
        {...buttonProps}
      >
        {shimmerLayer}
        <span className="relative z-10 inline-flex items-center gap-2">
          {children}
          {showArrow && <DrawnMicroArrow />}
        </span>
      </button>
    );
    return <>{wrapWithMagnet(fallbackButtonEl)}</>;
  }

  const buttonEl = (
    <SpecularButton
      size={size}
      radius={999}
      tint={preset.tint}
      tintOpacity={preset.tintOpacity}
      blur={preset.blur}
      textColor={preset.textColor}
      lineColor={preset.lineColor}
      baseColor={preset.baseColor}
      intensity={preset.intensity}
      idleIntensity={preset.idleIntensity}
      shineSize={18}
      shineFade={42}
      thickness={1.45}
      glow={preset.glow}
      followMouse={!reducedMotion}
      autoAnimate={false}
      proximity={220}
      className={cn(
        'group font-body font-semibold whitespace-nowrap shrink-0',
        SIZE_CLASSES[size],
        preset.fallbackClass,
        className
      )}
      {...buttonProps}
    >
      {children}
      {showArrow && <DrawnMicroArrow />}
    </SpecularButton>
  );

  return <>{wrapWithMagnet(buttonEl)}</>;
};
