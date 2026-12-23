import React from 'react';
import { CHAPTERS } from '../types';

interface ChapterProgressRailProps {
  activeChapterId: string;
  scrollProgress: number;
  onNavigateTo: (sectionId: string) => void;
}

export const ChapterProgressRail: React.FC<ChapterProgressRailProps> = ({
  activeChapterId,
  scrollProgress,
  onNavigateTo,
}) => {
  return (
    <aside
      aria-label="Story chapter navigation"
      className="fixed right-5 top-1/2 z-30 hidden -translate-y-1/2 xl:flex flex-col items-end gap-3"
    >
      <div className="mb-1 font-mono-tabular text-[11px] tracking-wider text-[#A0A0A0]">
        {String(Math.round(scrollProgress * 100)).padStart(3, '0')}%
      </div>
      <div className="flex flex-col items-end gap-2.5">
        {CHAPTERS.map((chapter) => {
          const isActive = chapter.id === activeChapterId;
          return (
            <button
              key={chapter.id}
              type="button"
              onClick={() => onNavigateTo(chapter.id)}
              className="group flex items-center gap-3 py-0.5 text-right cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00A8FF]"
            >
              <span
                className={`text-xs font-medium transition-opacity duration-200 whitespace-nowrap ${
                  isActive
                    ? 'opacity-100 text-white'
                    : 'opacity-0 group-hover:opacity-100 text-[#A0A0A0]'
                }`}
              >
                {chapter.label}
              </span>
              <span
                aria-hidden="true"
                className={`block h-[2px] transition-all duration-200 ${
                  isActive
                    ? 'w-7 bg-[#00A8FF]'
                    : 'w-3 bg-white/25 group-hover:w-5 group-hover:bg-white/60'
                }`}
              />
            </button>
          );
        })}
      </div>
    </aside>
  );
};
