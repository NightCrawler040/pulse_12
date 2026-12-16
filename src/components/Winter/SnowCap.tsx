import React from 'react';
import { useTaskContext } from '../../context/TaskContext';

/**
 * Fluffy vector snowdrift cap sitting atop Kanban column headers in Winter Mode.
 */
export const SnowCap: React.FC = () => {
  const { globalSettings } = useTaskContext();
  const isWinterActive = globalSettings?.winterMode !== undefined ? !!globalSettings.winterMode : true;
  if (!isWinterActive) return null;

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        top: -7,
        left: 6,
        right: 6,
        height: 13,
        pointerEvents: 'none',
        zIndex: 4,
        filter: 'drop-shadow(0 2px 3px rgba(15, 23, 42, 0.32))'
      }}
    >
      <svg
        viewBox="0 0 320 18"
        preserveAspectRatio="none"
        style={{ width: '100%', height: '100%', display: 'block' }}
      >
        <defs>
          <linearGradient id="snowCapGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
            <stop offset="70%" stopColor="#E0F2FE" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#BAE6FD" stopOpacity="0.78" />
          </linearGradient>
        </defs>
        <path
          d="M2,11 C18,2 46,2 68,8 C94,14 118,1 152,5 C186,9 208,1 242,6 C272,11 298,2 318,9 L318,13 C296,17 266,12 238,15 C204,18 178,11 146,15 C112,18 82,12 52,15 C28,17 10,15 2,13 Z"
          fill="url(#snowCapGrad)"
        />
      </svg>
    </div>
  );
};
