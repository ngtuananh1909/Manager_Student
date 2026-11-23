import React from 'react';
import { useTheme } from '../context/ThemeContext';

/**
 * Ambient pastel stationery backdrop strictly rendered in Cozy Pastel Bento mode.
 * Pure CSS drifting clouds & bobbing geometric sparkles; pointer-events disabled,
 * sits cleanly behind app surfaces (z-index: 0), and pauses under prefers-reduced-motion.
 */
export const CozyAmbientBackdrop: React.FC = () => {
  const { isCozy } = useTheme();

  if (!isCozy) return null;

  return (
    <div className="cozy-ambient-backdrop" aria-hidden="true">
      {/* Drifting Pastel Cloud Pills */}
      <div className="cozy-cloud cozy-cloud-1" />
      <div className="cozy-cloud cozy-cloud-2" />
      <div className="cozy-cloud cozy-cloud-3" />
      <div className="cozy-cloud cozy-cloud-4" />

      {/* Bobbing Geometric Four-Point Sparkle Stars */}
      <svg className="cozy-star cozy-star-1" viewBox="0 0 32 32" fill="none">
        <path
          d="M16 2C17.2 10.6 21.4 14.8 30 16C21.4 17.2 17.2 21.4 16 30C14.8 21.4 10.6 17.2 2 16C10.6 14.8 14.8 10.6 16 2Z"
          fill="currentColor"
        />
      </svg>

      <svg className="cozy-star cozy-star-2" viewBox="0 0 32 32" fill="none">
        <path
          d="M16 2C17.2 10.6 21.4 14.8 30 16C21.4 17.2 17.2 21.4 16 30C14.8 21.4 10.6 17.2 2 16C10.6 14.8 14.8 10.6 16 2Z"
          fill="currentColor"
        />
      </svg>

      <svg className="cozy-star cozy-star-3" viewBox="0 0 32 32" fill="none">
        <path
          d="M16 3C17.3 10.9 21.1 14.7 29 16C21.1 17.3 17.3 21.1 16 29C14.7 21.1 10.9 17.3 3 16C10.9 14.7 14.7 10.9 16 3Z"
          fill="currentColor"
        />
      </svg>

      <svg className="cozy-star cozy-star-4" viewBox="0 0 32 32" fill="none">
        <path
          d="M16 3C17.3 10.9 21.1 14.7 29 16C21.1 17.3 17.3 21.1 16 29C14.7 21.1 10.9 17.3 3 16C10.9 14.7 14.7 10.9 16 3Z"
          fill="currentColor"
        />
      </svg>

      <svg className="cozy-star cozy-star-5" viewBox="0 0 32 32" fill="none">
        <circle cx="16" cy="16" r="7" fill="currentColor" />
      </svg>

      <svg className="cozy-star cozy-star-6" viewBox="0 0 32 32" fill="none">
        <circle cx="16" cy="16" r="5" fill="currentColor" />
      </svg>
    </div>
  );
};

export default CozyAmbientBackdrop;
