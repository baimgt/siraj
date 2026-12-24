import React from 'react';

export const SirajStarLogo: React.FC<{ size?: number }> = ({ size = 38 }) => (
  <img
    src="/siraj-logo.png"
    alt="SIRAJ"
    width={size}
    height={size}
    style={{
      width: size,
      height: size,
      borderRadius: Math.round(size * 0.24),
      objectFit: 'cover',
      background: '#F7F7F5',
      border: '1.5px solid rgba(229, 193, 88, 0.65)',
      boxShadow: '0 3px 10px rgba(4, 47, 46, 0.16)',
      display: 'block',
      flexShrink: 0,
    }}
  />
);

export const GeometricOrnament: React.FC<{ size?: number; className?: string }> = ({
  size = 320,
  className,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 240 240"
    fill="none"
    className={className}
    xmlns="http://www.w3.org/2000/svg"
  >
    <g stroke="#F2D06B" strokeWidth="1.4">
      <rect x="40" y="40" width="160" height="160" />
      <rect x="40" y="40" width="160" height="160" transform="rotate(45 120 120)" />
      <circle cx="120" cy="120" r="96" />
      <circle cx="120" cy="120" r="64" />
      <rect x="78" y="78" width="84" height="84" transform="rotate(22.5 120 120)" />
      <rect x="78" y="78" width="84" height="84" transform="rotate(67.5 120 120)" />
    </g>
  </svg>
);
