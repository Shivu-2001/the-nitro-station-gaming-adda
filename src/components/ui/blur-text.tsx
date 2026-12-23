import React from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

interface BlurTextProps {
  text: string;
  as?: 'h1' | 'h2' | 'h3' | 'span';
  className?: string;
  reducedMotion?: boolean;
  delayStep?: number;
  baseDelay?: number;
}

/**
 * React Bits / 21st.dev BlurText scroll-triggered word reveal.
 * Renders cleanly and immediately when prefers-reduced-motion is enabled.
 */
export const BlurText: React.FC<BlurTextProps> = ({
  text,
  as = 'h2',
  className,
  reducedMotion = false,
  delayStep = 0.065,
  baseDelay = 0,
}) => {
  const Tag = as;

  if (reducedMotion) {
    return <Tag className={className}>{text}</Tag>;
  }

  const words = text.split(' ');

  return (
    <Tag className={cn('inline-block', className)}>
      {words.map((word, idx) => (
        <motion.span
          key={`${word}-${idx}`}
          initial={{ opacity: 0, y: 16, filter: 'blur(9px)' }}
          whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          viewport={{ once: false, amount: 0.35 }}
          transition={{
            duration: 0.62,
            delay: baseDelay + idx * delayStep,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="inline-block will-change-[transform,opacity,filter]"
        >
          {word}
          {idx < words.length - 1 ? '\u00A0' : ''}
        </motion.span>
      ))}
    </Tag>
  );
};
