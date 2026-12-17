import React from 'react';

export function CartNestLogo({ compact = false }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <svg width={compact ? 26 : 30} height={compact ? 26 : 30} viewBox="0 0 36 36" aria-hidden="true">
        <rect x="2" y="2" width="32" height="32" rx="8" fill="#FF9900" />
        <path
          d="M8 11h4l2.8 11.2a2 2 0 0 0 2 1.5h9.2a2 2 0 0 0 1.9-1.4L30 14H13.5"
          fill="none"
          stroke="#131921"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="16.5" cy="27.5" r="2" fill="#131921" />
        <circle cx="25.5" cy="27.5" r="2" fill="#131921" />
        <path d="M16 18.5c2.2 2 6.8 2 9 0" fill="none" stroke="#131921" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <span style={{ display: 'inline-flex', alignItems: 'baseline', fontWeight: 800, letterSpacing: '-0.4px' }}>
        <span style={{ fontSize: compact ? 18 : 21, color: '#ffffff' }}>CartNest</span>
        <span style={{ fontSize: 12, color: '#ff9900', marginLeft: 1 }}>.in</span>
      </span>
    </span>
  );
}
