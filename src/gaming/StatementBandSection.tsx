import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

interface StatementBandSectionProps {
  reducedMotion: boolean;
}

interface StatementWord {
  text: string;
  accent?: boolean;
}

const STATEMENT_WORDS: StatementWord[] = [
  { text: 'Dedicated' },
  { text: 'PlayStation', accent: true },
  { text: '5', accent: true },
  { text: 'bays,' },
  { text: 'a' },
  { text: 'direct-drive' },
  { text: 'racing', accent: true },
  { text: 'simulator,', accent: true },
  { text: 'and' },
  { text: 'a' },
  { text: 'room-scale' },
  { text: 'VR', accent: true },
  { text: 'arena', accent: true },
  { text: 'set' },
  { text: 'up' },
  { text: 'for' },
  { text: 'local' },
  { text: 'matches,' },
  { text: 'solo' },
  { text: 'campaigns,' },
  { text: 'and' },
  { text: 'late-evening' },
  { text: 'sessions' },
  { text: 'in' },
  { text: 'Vidya' },
  { text: 'Nagar.' },
];

const VENUE_FACTS = [
  { label: 'PS5 gaming', value: '₹120 / hour' },
  { label: 'Racing simulator', value: '₹199 / hour' },
  { label: 'VR arena', value: '₹150 / 30 min' },
  { label: 'Daily hours', value: 'From 11:00 AM' },
] as const;

export const StatementBandSection: React.FC<StatementBandSectionProps> = ({
  reducedMotion,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const textRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const textEl = textRef.current;
    if (!textEl) return;
    const wordNodes = Array.from(textEl.querySelectorAll<HTMLElement>('.mo-w'));

    if (reducedMotion) {
      wordNodes.forEach((w) => w.classList.add('is-on'));
      return;
    }

    let lastActiveCount = -1;

    const trigger = ScrollTrigger.create({
      trigger: textEl,
      start: 'top 86%',
      end: 'bottom 44%',
      scrub: true,
      onUpdate: (self) => {
        const atBottom =
          window.innerHeight + window.scrollY >=
          document.documentElement.scrollHeight - 4;
        const count = atBottom
          ? wordNodes.length
          : Math.round(self.progress * wordNodes.length);

        if (count === lastActiveCount) return;
        lastActiveCount = count;

        wordNodes.forEach((node, idx) => {
          node.classList.toggle('is-on', idx < count);
        });
      },
    });

    return () => {
      trigger.kill();
    };
  }, [reducedMotion]);

  return (
    <section
      ref={sectionRef}
      aria-label="About The Nitro Station"
      className="taste-section ground-surface mo-wh"
      style={{ '--h': 1 } as React.CSSProperties}
    >
      <div className="taste-wrap justify-between gap-12">
        <div className="max-w-[980px]">
          <p className="t-label text-[var(--muted)]">Vidya Nagar, Hubballi</p>
          <p ref={textRef} className="mo-wh__text mt-6">
            {STATEMENT_WORDS.map((word, idx) => (
              <React.Fragment key={`${word.text}-${idx}`}>
                <span
                  className={`mo-w ${word.accent ? 'mo-w--accent' : ''} ${
                    reducedMotion ? 'is-on' : ''
                  }`}
                >
                  {word.text}
                </span>
                {idx < STATEMENT_WORDS.length - 1 ? ' ' : ''}
              </React.Fragment>
            ))}
          </p>
        </div>

        <dl className="grid grid-cols-2 gap-x-6 gap-y-6 border-t border-[var(--line)] pt-6 lg:grid-cols-4">
          {VENUE_FACTS.map((fact) => (
            <div key={fact.label} className="grid gap-1">
              <dt className="t-small text-[var(--muted)]">{fact.label}</dt>
              <dd className="t-stat text-[var(--ink)]">{fact.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
};
