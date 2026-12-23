import React, { useId } from 'react';
import { cn } from '../../lib/utils';

interface GridPatternProps {
  width?: number;
  height?: number;
  squares?: [number, number][];
  className?: string;
}

/**
 * 21st.dev / Magic UI architectural SVG GridPattern tuned for Abyssal Slate surfaces.
 */
export const GridPattern: React.FC<GridPatternProps> = ({
  width = 48,
  height = 48,
  squares = [
    [3, 2],
    [7, 1],
    [11, 3],
    [5, 5],
    [14, 4],
    [9, 6],
  ],
  className,
}) => {
  const patternId = useId();

  return (
    <svg
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute inset-0 h-full w-full stroke-[#38BDF8]/[0.07] fill-[#38BDF8]/[0.06]',
        className
      )}
    >
      <defs>
        <pattern
          id={patternId}
          width={width}
          height={height}
          patternUnits="userSpaceOnUse"
        >
          <path d={`M.5 ${height}V.5H${width}`} fill="none" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" strokeWidth={0} fill={`url(#${patternId})`} />
      <svg className="overflow-visible">
        {squares.map(([x, y]) => (
          <rect
            key={`${x}-${y}`}
            strokeWidth="0"
            width={width - 1}
            height={height - 1}
            x={x * width + 1}
            y={y * height + 1}
          />
        ))}
      </svg>
    </svg>
  );
};
