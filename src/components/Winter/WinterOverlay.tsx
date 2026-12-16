import React, { useMemo } from 'react';
import { useTaskContext } from '../../context/TaskContext';

const BULB_COLORS = [
  { bg: '#fbbf24', shadow: '0 2px 10px #fbbf24' }, // Warm Gold
  { bg: '#38bdf8', shadow: '0 2px 10px #38bdf8' }, // Ice Cyan
  { bg: '#10b981', shadow: '0 2px 10px #10b981' }, // Pine Emerald
  { bg: '#f43f5e', shadow: '0 2px 10px #f43f5e' }, // Festive Berry Red
  { bg: '#a855f7', shadow: '0 2px 10px #a855f7' }  // Aurora Violet
];

export const WinterOverlay: React.FC<{ localSnowPaused?: boolean }> = ({ localSnowPaused = false }) => {
  const { globalSettings } = useTaskContext();
  const isWinterActive = globalSettings?.winterMode !== undefined ? !!globalSettings.winterMode : true;

  const snowflakes = useMemo(() => {
    const symbols = ['❄', '❅', '❆', '•'];
    return Array.from({ length: 34 }).map((_, idx) => {
      const left = ((idx * 29) % 98) + 1;
      const duration = 11 + (idx % 9) * 1.8;
      const delay = -((idx * 2.3) % 16);
      const size = idx % 4 === 3 ? 8 : 11 + (idx % 5) * 2.5;
      const opacity = 0.22 + (idx % 5) * 0.1;
      const drift = (idx % 2 === 0 ? 1 : -1) * (14 + (idx % 4) * 6);
      return {
        id: idx,
        char: symbols[idx % symbols.length],
        left: `${left}%`,
        duration: `${duration}s`,
        delay: `${delay}s`,
        size: `${size}px`,
        opacity,
        drift: `${drift}px`
      };
    });
  }, []);

  const bulbs = useMemo(() => {
    return Array.from({ length: 28 }).map((_, idx) => {
      const c = BULB_COLORS[idx % BULB_COLORS.length];
      return {
        id: idx,
        bg: c.bg,
        shadow: c.shadow,
        delay: `${(idx * 0.27) % 2.4}s`
      };
    });
  }, []);

  if (!isWinterActive) return null;

  return (
    <>
      {/* Subtle Top Festive Garland */}
      <div className="winter-garland-bar" aria-hidden="true">
        <div className="winter-garland-wire" />
        {bulbs.map(b => (
          <div
            key={b.id}
            className="winter-garland-bulb"
            style={{
              backgroundColor: b.bg,
              boxShadow: b.shadow,
              animationDelay: b.delay
            }}
          />
        ))}
      </div>

      {/* Gentle Snowfall (pausable per user) */}
      {!localSnowPaused &&
        snowflakes.map(f => (
          <span
            key={f.id}
            className="winter-snowflake"
            aria-hidden="true"
            style={{
              left: f.left,
              fontSize: f.size,
              opacity: f.opacity,
              color: '#e0f2fe',
              textShadow: '0 0 6px rgba(56, 189, 248, 0.45)',
              animationDuration: f.duration,
              animationDelay: f.delay,
              ['--snow-drift' as any]: f.drift
            }}
          >
            {f.char}
          </span>
        ))}
    </>
  );
};
