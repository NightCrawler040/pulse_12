import React from 'react';

interface SantaHatProps {
  size?: number;
  style?: React.CSSProperties;
}

/**
 * Crisp tilted vector Santa Hat perched on top of circular user avatars.
 */
export const SantaHat: React.FC<SantaHatProps> = ({ size = 18, style }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="winter-santa-hat"
      style={{
        position: 'absolute',
        top: -Math.round(size * 0.46),
        right: -Math.round(size * 0.24),
        pointerEvents: 'none',
        zIndex: 8,
        filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.45))',
        transform: 'rotate(14deg)',
        ...style
      }}
    >
      {/* Red Velvet Hat Cone */}
      <path
        d="M6 25C8 14 15 6 25 8C29 9 31 14 31 19C28 16 24 16 21 19L6 25Z"
        fill="url(#santaRedGrad)"
      />
      {/* Highlight Fold */}
      <path
        d="M9 23C11 15 16 9 23 9.5"
        stroke="rgba(255,255,255,0.28)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      {/* Fluffy White Fur Brim */}
      <rect
        x="3"
        y="22"
        width="23"
        height="6.5"
        rx="3.25"
        fill="#F8FAFC"
        stroke="#E2E8F0"
        strokeWidth="0.8"
      />
      {/* Pom-Pom */}
      <circle
        cx="31"
        cy="19.5"
        r="3.8"
        fill="#FFFFFF"
        stroke="#E2E8F0"
        strokeWidth="0.8"
      />
      <defs>
        <linearGradient id="santaRedGrad" x1="6" y1="8" x2="29" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FB7185" />
          <stop offset="45%" stopColor="#E11D48" />
          <stop offset="100%" stopColor="#9F1239" />
        </linearGradient>
      </defs>
    </svg>
  );
};
