import React, { useState } from 'react';
import { motion } from 'motion/react';
import { WHY_FEATURES, WhyFeatureItem } from '../types';

interface WhyNitroChapterProps {
  reducedMotion: boolean;
}

const IsometricFeatureIcon: React.FC<{ index: number; accentHex: string; hovered: boolean }> = ({
  index,
  accentHex,
  hovered,
}) => {
  return (
    <div className="relative flex h-14 w-14 items-center justify-center rounded-lg border border-white/10 bg-[#0b0c10]">
      <svg
        viewBox="0 0 48 48"
        fill="none"
        className="h-9 w-9 transition-transform duration-300"
        style={{
          transform: hovered ? 'scale(1.08) rotateY(16deg)' : 'scale(1)',
        }}
        aria-hidden="true"
      >
        {index === 0 && (
          <>
            <polygon
              points="24,6 40,15 24,24 8,15"
              stroke={accentHex}
              strokeWidth="1.75"
              fill={`${accentHex}18`}
            />
            <polyline points="8,24 24,33 40,24" stroke="#FFFFFF" strokeWidth="1.5" strokeOpacity="0.8" />
            <polyline points="8,32 24,41 40,32" stroke={accentHex} strokeWidth="1.5" strokeOpacity="0.65" />
          </>
        )}
        {index === 1 && (
          <>
            <circle cx="24" cy="24" r="16" stroke="#FFFFFF" strokeOpacity="0.25" strokeWidth="1.5" />
            <path d="M12 31 A14 14 0 1 1 36 31" stroke={accentHex} strokeWidth="2" strokeLinecap="round" />
            <line x1="24" y1="24" x2="33" y2="15" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
            <circle cx="24" cy="24" r="3" fill={accentHex} />
          </>
        )}
        {index === 2 && (
          <>
            <rect x="12" y="12" width="24" height="24" rx="4" stroke={accentHex} strokeWidth="1.75" fill={`${accentHex}14`} />
            <rect x="19" y="19" width="10" height="10" rx="2" stroke="#FFFFFF" strokeWidth="1.5" />
            <line x1="24" y1="5" x2="24" y2="12" stroke={accentHex} strokeWidth="1.5" />
            <line x1="24" y1="36" x2="24" y2="43" stroke={accentHex} strokeWidth="1.5" />
            <line x1="5" y1="24" x2="12" y2="24" stroke={accentHex} strokeWidth="1.5" />
            <line x1="36" y1="24" x2="43" y2="24" stroke={accentHex} strokeWidth="1.5" />
          </>
        )}
        {index === 3 && (
          <>
            <path d="M10 24 L20 14 L20 20 L38 20 L38 28 L20 28 L20 34 Z" stroke={accentHex} strokeWidth="1.75" fill={`${accentHex}18`} />
            <line x1="10" y1="36" x2="38" y2="36" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1.5" />
          </>
        )}
      </svg>
    </div>
  );
};

const TiltFeatureCard: React.FC<{
  feature: WhyFeatureItem;
  index: number;
  reducedMotion: boolean;
}> = ({ feature, index, reducedMotion }) => {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, hovered: false });

  const accentHex = feature.accent === 'blue' ? '#00A8FF' : '#FF5A1F';
  const accentRgb = feature.accent === 'blue' ? '0, 168, 255' : '255, 90, 31';

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - py) * 10,
      ry: (px - 0.5) * 12,
      gx: px * 100,
      gy: py * 100,
      hovered: true,
    });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, hovered: false });
  };

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.55, delay: reducedMotion ? 0 : index * 0.1, ease: [0.16, 1, 0.3, 1] }}
      style={{ perspective: 900 }}
    >
      <div
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          transform: reducedMotion
            ? undefined
            : `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateZ(0)`,
          borderColor: tilt.hovered ? `rgba(${accentRgb}, 0.55)` : 'rgba(255,255,255,0.1)',
          background: tilt.hovered
            ? `radial-gradient(280px circle at ${tilt.gx}% ${tilt.gy}%, rgba(${accentRgb}, 0.13), rgba(13, 14, 18, 0.9) 70%)`
            : 'rgba(13, 14, 18, 0.88)',
        }}
        className="relative flex h-full flex-col justify-between rounded-xl border p-7 transition-transform duration-150 ease-out"
      >
        <div>
          <div className="flex items-start justify-between gap-4">
            <IsometricFeatureIcon index={index} accentHex={accentHex} hovered={tilt.hovered} />
            <span
              className="font-mono-tabular text-sm font-bold tracking-wider"
              style={{ color: accentHex }}
            >
              {feature.number}
            </span>
          </div>

          <div className="mt-6 text-xs font-medium text-[#A0A0A0]">{feature.subtitle}</div>
          <h3 className="mt-1 font-heading text-2xl font-bold text-white">
            {feature.title}
          </h3>
          <p className="mt-3 text-sm leading-relaxed text-[#A0A0A0]">
            {feature.description}
          </p>
        </div>

        <div className="mt-7 flex items-center justify-between border-t border-white/10 pt-4 text-xs">
          <span className="text-[#A0A0A0]">Standard</span>
          <span className="font-mono-tabular font-semibold text-white">{feature.metric}</span>
        </div>
      </div>
    </motion.div>
  );
};

export const WhyNitroChapter: React.FC<WhyNitroChapterProps> = ({ reducedMotion }) => {
  return (
    <section
      id="why"
      className="relative flex min-h-screen flex-col justify-center px-6 py-28 lg:px-12"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-[#050505]/55 to-transparent"
      />

      <div className="relative z-10 mx-auto w-full max-w-[1440px]">
        <div className="max-w-2xl">
          <div className="mb-4 flex items-center gap-3 text-xs font-medium tracking-[0.18em] text-[#A0A0A0]">
            <span className="text-[#00A8FF]">06</span>
            <span aria-hidden="true">/</span>
            <span>WHY NITRO STATION</span>
          </div>

          <h2 className="font-display text-[clamp(2.5rem,4.8vw,4.5rem)] font-extrabold leading-[0.96] text-white">
            BUILT AROUND{' '}
            <span className="text-[#FF5A1F]">EVERY DETAIL.</span>
          </h2>
          <p className="mt-4 text-base leading-relaxed text-[#C4C8D0]">
            Four pillars redefining what a modern performance fueling destination feels like.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {WHY_FEATURES.map((feature, index) => (
            <TiltFeatureCard
              key={feature.number}
              feature={feature}
              index={index}
              reducedMotion={reducedMotion}
            />
          ))}
        </div>
      </div>
    </section>
  );
};
