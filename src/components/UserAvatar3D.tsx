import React, { useState, useEffect, useId } from 'react';
import '../styles/cosmetics-codeforces.css';
import {
  resolveCosmeticRarityById,
  getCosmeticPalette,
  COSMETIC_LIGHT_TEXT_BY_STYLE,
  CodeforcesRarity,
  CosmeticPalette,
} from '../types/cosmetics';

function buildPaletteVars(palette: CosmeticPalette | null): React.CSSProperties {
  if (!palette) return {};
  const lightPair = COSMETIC_LIGHT_TEXT_BY_STYLE[palette.style] || {
    primary: palette.primary,
    secondary: palette.secondary,
  };
  return {
    '--cf-p1': palette.primary,
    '--cf-p2': palette.secondary,
    '--cf-accent': palette.accent,
    '--cf-glow': palette.glow,
    '--cf-light-p1': lightPair.primary,
    '--cf-light-p2': lightPair.secondary,
  } as React.CSSProperties;
}

export type Avatar3DSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface UserAvatar3DProps {
  avatarUrl?: string | null;
  frameId?: string | null;
  name?: string;
  serverUrl?: string;
  size?: Avatar3DSize;
  onClick?: () => void;
  className?: string;
  title?: string;
}

export interface CodeforcesNameplateProps {
  name: string;
  nameplateId?: string | null;
  className?: string;
  style?: React.CSSProperties;
}

export interface ProfileAuraWrapperProps {
  auraId?: string | null;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}

/** 12 100%-offline inline Coder & Cozy Pastel SVG Avatars (zero external URLs, zero CSP issues) */
export const AvatarPresetSvg: React.FC<{ presetId: string }> = ({ presetId }) => {
  switch (presetId) {
    case 'preset:coder_cat':
      return (
        <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
          <rect width="64" height="64" fill="#fce0e8" />
          <polygon points="14,26 20,10 30,22" fill="#f472b6" />
          <polygon points="50,26 44,10 34,22" fill="#f472b6" />
          <circle cx="32" cy="36" r="19" fill="#ffffff" stroke="#b4436c" strokeWidth="2.5" />
          <circle cx="25" cy="34" r="3" fill="#382c24" />
          <circle cx="39" cy="34" r="3" fill="#382c24" />
          <polygon points="32,38 29,42 35,42" fill="#f43f5e" />
          <path d="M27 45 Q32 49 37 45" stroke="#b4436c" strokeWidth="2" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'preset:coder_fox':
      return (
        <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
          <rect width="64" height="64" fill="#ffedd5" />
          <polygon points="12,28 18,9 30,22" fill="#ea580c" />
          <polygon points="52,28 46,9 34,22" fill="#ea580c" />
          <circle cx="32" cy="37" r="19" fill="#fb923c" />
          <path d="M16 40 Q32 54 48 40 Q32 45 16 40 Z" fill="#fff7ed" />
          <circle cx="25" cy="34" r="2.8" fill="#1e293b" />
          <circle cx="39" cy="34" r="2.8" fill="#1e293b" />
          <circle cx="32" cy="41" r="2.8" fill="#1e293b" />
        </svg>
      );
    case 'preset:coder_owl':
      return (
        <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
          <rect width="64" height="64" fill="#e0e7ff" />
          <circle cx="32" cy="36" r="20" fill="#4f46e5" />
          <circle cx="24" cy="33" r="7.5" fill="#ffffff" />
          <circle cx="40" cy="33" r="7.5" fill="#ffffff" />
          <circle cx="24" cy="33" r="3.5" fill="#1e1b4b" />
          <circle cx="40" cy="33" r="3.5" fill="#1e1b4b" />
          <polygon points="32,37 28,44 36,44" fill="#f59e0b" />
        </svg>
      );
    case 'preset:coder_panda':
      return (
        <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
          <rect width="64" height="64" fill="#dcfce7" />
          <circle cx="18" cy="20" r="8" fill="#1e293b" />
          <circle cx="46" cy="20" r="8" fill="#1e293b" />
          <circle cx="32" cy="36" r="19" fill="#ffffff" stroke="#15803d" strokeWidth="2" />
          <ellipse cx="24" cy="34" rx="5.5" ry="6.5" fill="#1e293b" />
          <ellipse cx="40" cy="34" rx="5.5" ry="6.5" fill="#1e293b" />
          <circle cx="24" cy="33" r="2" fill="#ffffff" />
          <circle cx="40" cy="33" r="2" fill="#ffffff" />
          <ellipse cx="32" cy="41" rx="3.2" ry="2.2" fill="#1e293b" />
        </svg>
      );
    case 'preset:coder_shiba':
      return (
        <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
          <rect width="64" height="64" fill="#fef3c7" />
          <polygon points="14,25 18,11 29,21" fill="#d97706" />
          <polygon points="50,25 46,11 35,21" fill="#d97706" />
          <circle cx="32" cy="36" r="19" fill="#f59e0b" />
          <ellipse cx="32" cy="42" rx="14" ry="11" fill="#fffbeb" />
          <circle cx="25" cy="33" r="2.8" fill="#292524" />
          <circle cx="39" cy="33" r="2.8" fill="#292524" />
          <ellipse cx="32" cy="39" rx="3" ry="2.2" fill="#292524" />
        </svg>
      );
    case 'preset:coder_bunny':
      return (
        <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
          <rect width="64" height="64" fill="#f3e8ff" />
          <ellipse cx="24" cy="17" rx="5" ry="13" fill="#ffffff" stroke="#9333ea" strokeWidth="2" />
          <ellipse cx="40" cy="17" rx="5" ry="13" fill="#ffffff" stroke="#9333ea" strokeWidth="2" />
          <circle cx="32" cy="39" r="17" fill="#ffffff" stroke="#9333ea" strokeWidth="2" />
          <circle cx="26" cy="37" r="2.6" fill="#3b0764" />
          <circle cx="38" cy="37" r="2.6" fill="#3b0764" />
          <circle cx="21" cy="42" r="3" fill="#f9a8d4" opacity="0.7" />
          <circle cx="43" cy="42" r="3" fill="#f9a8d4" opacity="0.7" />
          <path d="M29 43 Q32 46 35 43" stroke="#9333ea" strokeWidth="2" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'preset:pixel_bot':
      return (
        <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
          <rect width="64" height="64" fill="#cffafe" />
          <rect x="30" y="9" width="4" height="9" fill="#0e7490" />
          <circle cx="32" cy="9" r="4" fill="#06b6d4" />
          <rect x="14" y="18" width="36" height="32" rx="8" fill="#0e7490" />
          <rect x="20" y="26" width="8" height="8" rx="2" fill="#67e8f9" />
          <rect x="36" y="26" width="8" height="8" rx="2" fill="#67e8f9" />
          <rect x="24" y="40" width="16" height="4" rx="2" fill="#a5f3fc" />
        </svg>
      );
    case 'preset:astro_kid':
      return (
        <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
          <rect width="64" height="64" fill="#dbeafe" />
          <circle cx="32" cy="34" r="21" fill="#ffffff" stroke="#2563eb" strokeWidth="3" />
          <rect x="17" y="23" width="30" height="20" rx="10" fill="#1e3a8a" />
          <circle cx="26" cy="33" r="3" fill="#38bdf8" />
          <circle cx="38" cy="33" r="3" fill="#38bdf8" />
          <path d="M22 27 L27 27" stroke="#93c5fd" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'preset:matcha_mochi':
      return (
        <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
          <rect width="64" height="64" fill="#f0fdf4" />
          <ellipse cx="32" cy="38" rx="21" ry="16" fill="#86efac" stroke="#166534" strokeWidth="2.5" />
          <path d="M32 22 Q39 12 46 18 Q39 25 32 22 Z" fill="#16a34a" />
          <circle cx="25" cy="38" r="2.6" fill="#14532d" />
          <circle cx="39" cy="38" r="2.6" fill="#14532d" />
          <path d="M29 43 Q32 46 35 43" stroke="#14532d" strokeWidth="2" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'preset:berry_bear':
      return (
        <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
          <rect width="64" height="64" fill="#ffe4e6" />
          <circle cx="19" cy="20" r="7.5" fill="#fb7185" />
          <circle cx="45" cy="20" r="7.5" fill="#fb7185" />
          <circle cx="32" cy="36" r="19" fill="#fda4af" stroke="#be123c" strokeWidth="2" />
          <ellipse cx="32" cy="41" rx="9" ry="7" fill="#fff1f2" />
          <circle cx="25" cy="33" r="2.5" fill="#4c0519" />
          <circle cx="39" cy="33" r="2.5" fill="#4c0519" />
          <circle cx="32" cy="39" r="2.5" fill="#be123c" />
        </svg>
      );
    case 'preset:cyber_knight':
      return (
        <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
          <rect width="64" height="64" fill="#1e1b4b" />
          <path d="M16 48 L16 26 Q32 10 48 26 L48 48 Z" fill="#312e81" stroke="#38bdf8" strokeWidth="2.5" />
          <polygon points="20,30 44,30 40,37 24,37" fill="#38bdf8" />
          <line x1="32" y1="14" x2="32" y2="27" stroke="#818cf8" strokeWidth="3" />
        </svg>
      );
    case 'preset:lgm_crown':
    default:
      return (
        <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
          <rect width="64" height="64" fill="#111114" />
          <circle cx="32" cy="32" r="25" fill="none" stroke="#dc2626" strokeWidth="2.5" />
          <polygon points="14,43 18,22 27,31 32,17 37,31 46,22 50,43" fill="#ef4444" stroke="#ffffff" strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="32" cy="17" r="3" fill="#ffffff" />
          <rect x="15" y="44" width="34" height="5" rx="2" fill="#dc2626" />
        </svg>
      );
  }
};

function getInitials(name?: string): string {
  const clean = (name || '?').trim();
  if (!clean) return '?';
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

function resolveImageSrc(avatarUrl: string, serverUrl?: string): string {
  if (/^https?:\/\//i.test(avatarUrl) || avatarUrl.startsWith('data:image/')) {
    return avatarUrl;
  }
  if (avatarUrl.startsWith('/')) {
    const base = (serverUrl || '').replace(/\/+$/, '');
    return base ? `${base}${avatarUrl}` : avatarUrl;
  }
  return avatarUrl;
}

export const UserAvatar3D: React.FC<UserAvatar3DProps> = ({
  avatarUrl,
  frameId,
  name,
  serverUrl,
  size = 'md',
  onClick,
  className = '',
  title,
}) => {
  const [imgError, setImgError] = useState(false);
  const crownGradId = useId();

  useEffect(() => {
    setImgError(false);
  }, [avatarUrl]);

  const frameRarity: CodeforcesRarity | null = resolveCosmeticRarityById(frameId);
  const framePalette = getCosmeticPalette(frameId);
  const frameStyle = framePalette?.style || null;
  const frameClass = frameRarity ? `cf-frame-${frameRarity}` : '';
  const paletteStyleClass = frameStyle ? `cf-style-${frameStyle}` : '';
  const isPreset = typeof avatarUrl === 'string' && avatarUrl.startsWith('preset:');
  const isUploadedImg = typeof avatarUrl === 'string' && avatarUrl.length > 0 && !isPreset && !imgError;

  const hasOuterRingA =
    frameRarity === 'pupil' ||
    frameRarity === 'specialist' ||
    frameRarity === 'expert' ||
    frameRarity === 'candidate_master' ||
    frameRarity === 'master' ||
    frameRarity === 'grandmaster' ||
    frameRarity === 'legendary_grandmaster';

  const hasOuterRingB =
    frameRarity === 'candidate_master' ||
    frameRarity === 'master' ||
    frameRarity === 'grandmaster' ||
    frameRarity === 'legendary_grandmaster';

  const hasBezelOrnament =
    size !== 'xs' &&
    (frameRarity === 'specialist' ||
      frameRarity === 'expert' ||
      frameRarity === 'candidate_master' ||
      frameRarity === 'master' ||
      frameRarity === 'grandmaster' ||
      frameRarity === 'legendary_grandmaster');

  const renderFrameBezelSvg = () => {
    const bezelGradId = `${crownGradId}-bezel`;
    const isEclipse = frameStyle === 'eclipse_sever';
    const isPrism = frameStyle === 'celestial_prism';
    const isSakura = frameStyle === 'sakura_dragon';
    const isVoid = frameStyle === 'void_infinity';
    const isJade = frameStyle === 'jade_dragon';
    const isPhoenix = frameStyle === 'solar_phoenix';
    const isThunder = frameStyle === 'thunder_sovereign';
    const isSeraph = frameStyle === 'glacial_seraph';
    const isBloodRose = frameStyle === 'blood_moon_rose';

    if (frameRarity === 'legendary_grandmaster') {
      return (
        <svg className="cf-avatar-bezel-svg" viewBox="0 0 120 120" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={bezelGradId} x1="8" y1="8" x2="112" y2="112" gradientUnits="userSpaceOnUse">
              {isPrism ? (
                <>
                  <stop offset="0%" stopColor="#fde047" />
                  <stop offset="35%" stopColor="#38bdf8" />
                  <stop offset="70%" stopColor="#c084fc" />
                  <stop offset="100%" stopColor="#f472b6" />
                </>
              ) : isSakura ? (
                <>
                  <stop offset="0%" stopColor="#fff1f2" />
                  <stop offset="45%" stopColor="#fb7185" />
                  <stop offset="100%" stopColor="#fbbf24" />
                </>
              ) : isEclipse ? (
                <>
                  <stop offset="0%" stopColor="#ffd166" />
                  <stop offset="45%" stopColor="#ff1e42" />
                  <stop offset="80%" stopColor="#ffffff" />
                  <stop offset="100%" stopColor="#ffd166" />
                </>
              ) : isVoid ? (
                <>
                  <stop offset="0%" stopColor="#38bdf8" />
                  <stop offset="45%" stopColor="#c084fc" />
                  <stop offset="80%" stopColor="#e879f9" />
                  <stop offset="100%" stopColor="#38bdf8" />
                </>
              ) : isJade ? (
                <>
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="45%" stopColor="#34d399" />
                  <stop offset="80%" stopColor="#10b981" />
                  <stop offset="100%" stopColor="#fbbf24" />
                </>
              ) : isPhoenix ? (
                <>
                  <stop offset="0%" stopColor="#fffbeb" />
                  <stop offset="35%" stopColor="#fde047" />
                  <stop offset="70%" stopColor="#f97316" />
                  <stop offset="100%" stopColor="#ef4444" />
                </>
              ) : isThunder ? (
                <>
                  <stop offset="0%" stopColor="#e0e7ff" />
                  <stop offset="40%" stopColor="#22d3ee" />
                  <stop offset="75%" stopColor="#8b5cf6" />
                  <stop offset="100%" stopColor="#4f46e5" />
                </>
              ) : isSeraph ? (
                <>
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="40%" stopColor="#bae6fd" />
                  <stop offset="75%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#c4b5fd" />
                </>
              ) : isBloodRose ? (
                <>
                  <stop offset="0%" stopColor="#fda4af" />
                  <stop offset="45%" stopColor="#e11d48" />
                  <stop offset="80%" stopColor="#fbbf24" />
                  <stop offset="100%" stopColor="#9f1239" />
                </>
              ) : (
                <>
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="50%" stopColor="#ef4444" />
                  <stop offset="100%" stopColor="#f59e0b" />
                </>
              )}
            </linearGradient>
          </defs>
          {isVoid ? (
            <>
              {/* Interlocking singularity diamond arcs */}
              <circle cx="60" cy="60" r="52" stroke={`url(#${bezelGradId})`} strokeWidth="1.4" strokeDasharray="16 8 4 8" opacity="0.88" />
              <polygon points="10,60 18,52 22,60 18,68" fill={`url(#${bezelGradId})`} stroke="#ffffff" strokeWidth="0.7" />
              <polygon points="110,60 102,52 98,60 102,68" fill={`url(#${bezelGradId})`} stroke="#ffffff" strokeWidth="0.7" />
              <polygon points="60,114 66,106 60,101 54,106" fill="#38bdf8" stroke="#ffffff" strokeWidth="0.8" />
              <circle cx="22" cy="24" r="2.6" fill="#e879f9" stroke="#ffffff" strokeWidth="0.7" />
              <circle cx="98" cy="24" r="2.6" fill="#38bdf8" stroke="#ffffff" strokeWidth="0.7" />
              <circle cx="22" cy="96" r="2.2" fill="#38bdf8" />
              <circle cx="98" cy="96" r="2.2" fill="#e879f9" />
            </>
          ) : isJade ? (
            <>
              {/* Eastern jade-gold cloud scroll arcs */}
              <path d="M18 34 C8 46, 8 74, 18 86 C12 78, 12 68, 17 60 C12 52, 12 42, 18 34 Z" fill={`url(#${bezelGradId})`} stroke="#fef08a" strokeWidth="0.8" />
              <path d="M102 34 C112 46, 112 74, 102 86 C108 78, 108 68, 103 60 C108 52, 108 42, 102 34 Z" fill={`url(#${bezelGradId})`} stroke="#fef08a" strokeWidth="0.8" />
              <path d="M26 98 C38 112, 82 112, 94 98" stroke="#fbbf24" strokeWidth="2.1" strokeLinecap="round" />
              <circle cx="60" cy="110" r="4" fill="#34d399" stroke="#fef08a" strokeWidth="1.2" />
              <circle cx="26" cy="22" r="2.2" fill="#fef08a" />
              <circle cx="94" cy="22" r="2.2" fill="#fef08a" />
            </>
          ) : isPhoenix ? (
            <>
              {/* Swept multi-tiered phoenix fire wings */}
              <path d="M16 40 C4 48, 3 66, 14 82 L19 72 C13 64, 13 54, 19 46 Z" fill={`url(#${bezelGradId})`} stroke="#fffbeb" strokeWidth="0.8" />
              <path d="M104 40 C116 48, 117 66, 106 82 L101 72 C107 64, 107 54, 101 46 Z" fill={`url(#${bezelGradId})`} stroke="#fffbeb" strokeWidth="0.8" />
              <path d="M10 60 L2 52 L8 68 Z M110 60 L118 52 L112 68 Z" fill="#fde047" opacity="0.92" />
              <path d="M44 106 L60 116 L76 106 L60 109 Z" fill={`url(#${bezelGradId})`} stroke="#fffbeb" strokeWidth="0.8" />
              <circle cx="24" cy="24" r="2.3" fill="#fde047" />
              <circle cx="96" cy="24" r="2.3" fill="#fde047" />
            </>
          ) : isThunder ? (
            <>
              {/* Electro lightning bolt side crests */}
              <path d="M18 32 L7 52 L16 54 L6 78 L19 64 L13 62 Z" fill={`url(#${bezelGradId})`} stroke="#ffffff" strokeWidth="0.75" strokeLinejoin="round" />
              <path d="M102 32 L113 52 L104 54 L114 78 L101 64 L107 62 Z" fill={`url(#${bezelGradId})`} stroke="#ffffff" strokeWidth="0.75" strokeLinejoin="round" />
              <polygon points="60,115 65,107 60,102 55,107" fill="#22d3ee" stroke="#ffffff" strokeWidth="0.8" />
              <path d="M24 22 L30 28 M96 22 L90 28 M24 98 L30 92 M96 98 L90 92" stroke="#22d3ee" strokeWidth="1.6" strokeLinecap="round" />
            </>
          ) : isSeraph ? (
            <>
              {/* 6-tier crystal seraph wing feathers */}
              <path d="M16 38 L4 34 L12 49 L3 54 L12 64 L5 74 L17 78" stroke={`url(#${bezelGradId})`} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M104 38 L116 34 L108 49 L117 54 L108 64 L115 74 L103 78" stroke={`url(#${bezelGradId})`} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
              <polygon points="60,115 65,108 60,101 55,108" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="0.9" />
              <circle cx="24" cy="24" r="2.4" fill="#ffffff" />
              <circle cx="96" cy="24" r="2.4" fill="#ffffff" />
              <circle cx="22" cy="94" r="1.9" fill="#bae6fd" />
              <circle cx="98" cy="94" r="1.9" fill="#bae6fd" />
            </>
          ) : isBloodRose ? (
            <>
              {/* Baroque thorn vines & gilded crimson filigree */}
              <path d="M20 28 C8 44, 8 76, 20 92 M100 28 C112 44, 112 76, 100 92" stroke="#fbbf24" strokeWidth="1.9" strokeLinecap="round" />
              <path d="M13 48 L6 45 L11 54 M13 72 L6 75 L11 66 M107 48 L114 45 L109 54 M107 72 L114 75 L109 66" stroke="#fbbf24" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="13" cy="60" r="3.6" fill="#e11d48" stroke="#fda4af" strokeWidth="0.9" />
              <circle cx="107" cy="60" r="3.6" fill="#e11d48" stroke="#fda4af" strokeWidth="0.9" />
              <polygon points="60,115 66,108 60,102 54,108" fill="#e11d48" stroke="#fbbf24" strokeWidth="0.9" />
            </>
          ) : (
            <>
              {/* Outer sovereign filigree arcs */}
              <path
                d="M22 30 C11 45, 11 75, 22 90 M98 30 C109 45, 109 75, 98 90"
                stroke={`url(#${bezelGradId})`}
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              {/* Swept side astral wings */}
              <path
                d="M14 52 L4 44 L11 60 L4 76 L14 68 Z"
                fill={`url(#${bezelGradId})`}
                stroke="#ffffff"
                strokeWidth="0.7"
                strokeLinejoin="round"
                opacity="0.92"
              />
              <path
                d="M106 52 L116 44 L109 60 L116 76 L106 68 Z"
                fill={`url(#${bezelGradId})`}
                stroke="#ffffff"
                strokeWidth="0.7"
                strokeLinejoin="round"
                opacity="0.92"
              />
              {/* Bottom sovereign diamond keystone */}
              <polygon
                points="60,115 66,108 60,103 54,108"
                fill={`url(#${bezelGradId})`}
                stroke="#ffffff"
                strokeWidth="0.9"
              />
              {/* 4 diagonal star glints */}
              <circle cx="24" cy="24" r="2.2" fill="#ffffff" opacity="0.9" />
              <circle cx="96" cy="24" r="2.2" fill="#ffffff" opacity="0.9" />
              <circle cx="24" cy="96" r="2" fill={`url(#${bezelGradId})`} />
              <circle cx="96" cy="96" r="2" fill={`url(#${bezelGradId})`} />
              {isEclipse && (
                <line
                  x1="14"
                  y1="96"
                  x2="106"
                  y2="24"
                  stroke="#ffd166"
                  strokeWidth="1.2"
                  strokeDasharray="6 94"
                  strokeLinecap="round"
                  opacity="0.9"
                />
              )}
            </>
          )}
        </svg>
      );
    }

    if (frameRarity === 'grandmaster' || frameRarity === 'master') {
      const isGM = frameRarity === 'grandmaster';
      return (
        <svg className="cf-avatar-bezel-svg" viewBox="0 0 120 120" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={bezelGradId} x1="12" y1="12" x2="108" y2="108" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor={isGM ? '#fde68a' : '#fef08a'} />
              <stop offset="50%" stopColor={isGM ? '#ef4444' : '#f59e0b'} />
              <stop offset="100%" stopColor={isGM ? '#fca5a5' : '#ea580c'} />
            </linearGradient>
          </defs>
          {/* Side winged chevrons */}
          <path
            d="M15 48 L7 60 L15 72 M105 48 L113 60 L105 72"
            stroke={`url(#${bezelGradId})`}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Top & bottom faceted gem crests */}
          <polygon
            points="60,5 65,11 60,16 55,11"
            fill={`url(#${bezelGradId})`}
            stroke="#ffffff"
            strokeWidth="0.8"
          />
          <polygon
            points="60,115 64.5,109 60,104.5 55.5,109"
            fill={`url(#${bezelGradId})`}
            stroke="#ffffff"
            strokeWidth="0.7"
          />
          {/* Diagonal orbital ticks */}
          <path
            d="M24 24 L29 29 M96 24 L91 29 M24 96 L29 91 M96 96 L91 91"
            stroke="#ffffff"
            strokeWidth="1.4"
            strokeLinecap="round"
            opacity="0.78"
          />
        </svg>
      );
    }

    if (frameRarity === 'candidate_master') {
      return (
        <svg className="cf-avatar-bezel-svg" viewBox="0 0 120 120" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={bezelGradId} x1="12" y1="12" x2="108" y2="108" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#f5d0fe" />
              <stop offset="50%" stopColor="#c026d3" />
              <stop offset="100%" stopColor="#a855f7" />
            </linearGradient>
          </defs>
          <path
            d="M26 18 A48 48 0 0 0 18 94 M94 18 A48 48 0 0 1 102 94"
            stroke={`url(#${bezelGradId})`}
            strokeWidth="1.8"
            strokeLinecap="round"
            opacity="0.88"
          />
          <polygon points="60,7 64,12 60,16 56,12" fill="#f5d0fe" stroke="#c026d3" strokeWidth="0.7" />
          <polygon points="60,113 64,108 60,104 56,108" fill="#f5d0fe" stroke="#c026d3" strokeWidth="0.7" />
        </svg>
      );
    }

    // Specialist & Expert: crisp metallic compass bezel ticks
    const tickColor = frameRarity === 'expert' ? '#93c5fd' : '#67e8f9';
    return (
      <svg className="cf-avatar-bezel-svg" viewBox="0 0 120 120" fill="none" aria-hidden="true">
        <path
          d="M60 7 V13 M60 107 V113 M7 60 H13 M107 60 H113"
          stroke={tickColor}
          strokeWidth="2.1"
          strokeLinecap="round"
          opacity="0.9"
        />
        <circle cx="60" cy="10" r="1.8" fill="#ffffff" />
        <circle cx="60" cy="110" r="1.8" fill="#ffffff" />
      </svg>
    );
  };

  const renderLgmEmblem = () => {
    if (frameStyle === 'eclipse_sever') {
      return (
        <svg viewBox="0 0 36 24" width="1.32em" height="0.88em" fill="none">
          <defs>
            <linearGradient id={crownGradId} x1="4" y1="2" x2="32" y2="22" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ffd166" />
              <stop offset="50%" stopColor="#ff1e42" />
              <stop offset="100%" stopColor="#ffffff" />
            </linearGradient>
          </defs>
          <path
            d="M18 2.5 C12 5.5 9.5 11.5 12.5 17.5 C15.2 21.5 21.5 22 25.5 18 C21 19 16.5 16.5 16 11.5 C15.6 7.5 17.2 4.5 18 2.5 Z"
            fill={`url(#${crownGradId})`}
            stroke="#12040a"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <line x1="4" y1="18.5" x2="32" y2="5.5" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" />
          <line x1="6" y1="17.5" x2="30" y2="6.5" stroke="#ffd166" strokeWidth="0.9" strokeLinecap="round" />
          <circle cx="18" cy="12" r="2.2" fill="#ffffff" />
        </svg>
      );
    }
    if (frameStyle === 'void_infinity') {
      return (
        <svg viewBox="0 0 36 22" width="1.35em" height="0.85em" fill="none">
          <defs>
            <linearGradient id={crownGradId} x1="2" y1="4" x2="34" y2="18" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="50%" stopColor="#e879f9" />
              <stop offset="100%" stopColor="#7c3aed" />
            </linearGradient>
          </defs>
          <path
            d="M10 16 C5.5 16 3 13.5 3 11 C3 8.5 5.5 6 10 6 C14 6 16.5 9 18 11 C19.5 13 22 16 26 16 C30.5 16 33 13.5 33 11 C33 8.5 30.5 6 26 6 C22 6 19.5 9 18 11 C16.5 13 14 16 10 16 Z"
            stroke={`url(#${crownGradId})`}
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="18" cy="11" r="2.4" fill="#ffffff" />
        </svg>
      );
    }
    if (frameStyle === 'jade_dragon') {
      return (
        <svg viewBox="0 0 36 24" width="1.32em" height="0.88em" fill="none">
          <defs>
            <linearGradient id={crownGradId} x1="4" y1="4" x2="32" y2="20" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="55%" stopColor="#34d399" />
              <stop offset="100%" stopColor="#fbbf24" />
            </linearGradient>
          </defs>
          <path d="M5 17 C8 10 12 8 15 12 M31 17 C28 10 24 8 21 12" stroke={`url(#${crownGradId})`} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="18" cy="11" r="4.6" fill="#10b981" stroke="#fef08a" strokeWidth="1.5" />
          <circle cx="16.8" cy="9.6" r="1.4" fill="#ffffff" />
        </svg>
      );
    }
    if (frameStyle === 'solar_phoenix') {
      return (
        <svg viewBox="0 0 36 24" width="1.34em" height="0.9em" fill="none">
          <defs>
            <linearGradient id={crownGradId} x1="4" y1="2" x2="32" y2="22" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fffbeb" />
              <stop offset="45%" stopColor="#fde047" />
              <stop offset="100%" stopColor="#f97316" />
            </linearGradient>
          </defs>
          <path
            d="M18 2 L21 10 L31 6 L24 15 L30 19 L18 17 L6 19 L12 15 L5 6 L15 10 Z"
            fill={`url(#${crownGradId})`}
            stroke="#9a3412"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <circle cx="18" cy="12" r="2.2" fill="#ffffff" />
        </svg>
      );
    }
    if (frameStyle === 'thunder_sovereign') {
      return (
        <svg viewBox="0 0 36 24" width="1.32em" height="0.88em" fill="none">
          <defs>
            <linearGradient id={crownGradId} x1="6" y1="2" x2="30" y2="22" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="50%" stopColor="#22d3ee" />
              <stop offset="100%" stopColor="#8b5cf6" />
            </linearGradient>
          </defs>
          <polygon
            points="18,2 25,11 20,11 23,22 11,11 16,11"
            fill={`url(#${crownGradId})`}
            stroke="#1e1b4b"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <path d="M5 13 L10 9 M31 13 L26 9" stroke="#22d3ee" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    }
    if (frameStyle === 'glacial_seraph') {
      return (
        <svg viewBox="0 0 36 24" width="1.34em" height="0.9em" fill="none">
          <defs>
            <linearGradient id={crownGradId} x1="6" y1="2" x2="30" y2="22" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="55%" stopColor="#bae6fd" />
              <stop offset="100%" stopColor="#38bdf8" />
            </linearGradient>
          </defs>
          <polygon points="18,2 22,12 18,22 14,12" fill={`url(#${crownGradId})`} stroke="#ffffff" strokeWidth="1" />
          <path d="M5 14 L14 11 L9 18 Z M31 14 L22 11 L27 18 Z" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="0.9" strokeLinejoin="round" />
          <circle cx="18" cy="12" r="2" fill="#ffffff" />
        </svg>
      );
    }
    if (frameStyle === 'blood_moon_rose') {
      return (
        <svg viewBox="0 0 36 24" width="1.34em" height="0.9em" fill="none">
          <defs>
            <linearGradient id={crownGradId} x1="6" y1="3" x2="30" y2="21" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fda4af" />
              <stop offset="50%" stopColor="#e11d48" />
              <stop offset="100%" stopColor="#881337" />
            </linearGradient>
          </defs>
          <path d="M6 17 C10 13 13 14 18 14 C23 14 26 13 30 17" stroke="#fbbf24" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="18" cy="11" r="6" fill={`url(#${crownGradId})`} stroke="#fbbf24" strokeWidth="1.1" />
          <path d="M15 11 C15 8.5 21 8.5 21 11 C21 13.5 16.5 13.5 16.5 11.5 C16.5 10 19.5 10 19.5 11.5" stroke="#fff1f2" strokeWidth="1.1" strokeLinecap="round" />
        </svg>
      );
    }
    if (frameStyle === 'celestial_prism') {
      return (
        <svg viewBox="0 0 32 24" width="1.18em" height="0.88em" fill="none">
          <polygon
            points="16,1.5 27.5,9.5 16,22.5 4.5,9.5"
            fill={`url(#${crownGradId})`}
            stroke="#ffffff"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <polygon points="16,1.5 21,9.5 16,22.5 11,9.5" fill="rgba(255,255,255,0.34)" />
          <line x1="4.5" y1="9.5" x2="27.5" y2="9.5" stroke="#ffffff" strokeWidth="1.1" />
          <defs>
            <linearGradient id={crownGradId} x1="4" y1="2" x2="28" y2="22" gradientUnits="userSpaceOnUse">
              <stop stopColor="#fde047" />
              <stop offset="0.35" stopColor="#38bdf8" />
              <stop offset="0.7" stopColor="#a855f7" />
              <stop offset="1" stopColor="#ec4899" />
            </linearGradient>
          </defs>
        </svg>
      );
    }
    if (frameStyle === 'sakura_dragon') {
      return (
        <svg viewBox="0 0 32 24" width="1.22em" height="0.9em" fill="none">
          <path
            d="M16 2.5 C19.5 6 20 10.5 16 12.5 C12 10.5 12.5 6 16 2.5 Z"
            fill={`url(#${crownGradId})`}
            stroke="#fff1f2"
            strokeWidth="1"
          />
          <path
            d="M6.5 9.5 C11 8.5 14.5 10.5 15.5 13.5 C11.5 15.5 7.5 13.5 6.5 9.5 Z"
            fill={`url(#${crownGradId})`}
            stroke="#fff1f2"
            strokeWidth="1"
          />
          <path
            d="M25.5 9.5 C21 8.5 17.5 10.5 16.5 13.5 C20.5 15.5 24.5 13.5 25.5 9.5 Z"
            fill={`url(#${crownGradId})`}
            stroke="#fff1f2"
            strokeWidth="1"
          />
          <path
            d="M9.5 19.5 C10 15.5 13 13.5 16 14.5 C15 18.5 12.5 20.5 9.5 19.5 Z"
            fill="#f43f5e"
            stroke="#fde68a"
            strokeWidth="0.9"
          />
          <path
            d="M22.5 19.5 C22 15.5 19 13.5 16 14.5 C17 18.5 19.5 20.5 22.5 19.5 Z"
            fill="#f43f5e"
            stroke="#fde68a"
            strokeWidth="0.9"
          />
          <circle cx="16" cy="13.2" r="2.6" fill="#fbbf24" stroke="#ffffff" strokeWidth="0.9" />
          <defs>
            <linearGradient id={crownGradId} x1="6" y1="3" x2="26" y2="20" gradientUnits="userSpaceOnUse">
              <stop stopColor="#fbcfe8" />
              <stop offset="0.5" stopColor="#fb7185" />
              <stop offset="1" stopColor="#fbbf24" />
            </linearGradient>
          </defs>
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 32 22" width="1.18em" height="0.82em" fill="none">
        <path
          d="M3 18L5.5 6.5L11.5 11.5L16 3L20.5 11.5L26.5 6.5L29 18H3Z"
          fill={`url(#${crownGradId})`}
          stroke="#111114"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <rect x="4" y="18" width="24" height="3" rx="1.2" fill="#dc2626" stroke="#111114" strokeWidth="1" />
        <circle cx="16" cy="12.5" r="2.3" fill="#ef4444" stroke="#ffffff" strokeWidth="0.9" />
        <circle cx="16" cy="3" r="1.7" fill="#fef08a" />
        <defs>
          <linearGradient id={crownGradId} x1="3" y1="3" x2="29" y2="18" gradientUnits="userSpaceOnUse">
            <stop stopColor="#fef08a" />
            <stop offset="0.5" stopColor="#f59e0b" />
            <stop offset="1" stopColor="#ef4444" />
          </linearGradient>
        </defs>
      </svg>
    );
  };

  return (
    <div
      className={`cf-avatar-root cf-avatar-${size} ${frameClass} ${paletteStyleClass} ${onClick ? 'is-clickable' : ''} ${className}`.trim()}
      style={buildPaletteVars(framePalette)}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      title={title || name}
      data-frame-rarity={frameRarity || 'none'}
      data-cosmetic-style={frameStyle || 'none'}
    >
      {hasOuterRingA && <span className="cf-avatar-ring-a" aria-hidden="true" />}
      {hasOuterRingB && <span className="cf-avatar-ring-b" aria-hidden="true" />}
      {hasBezelOrnament && renderFrameBezelSvg()}
      {frameRarity === 'legendary_grandmaster' && size !== 'xs' && (
        <span className="cf-avatar-crown" aria-hidden="true">
          {renderLgmEmblem()}
        </span>
      )}

      <div className="cf-avatar-inner">
        {isPreset ? (
          <AvatarPresetSvg presetId={avatarUrl!} />
        ) : isUploadedImg ? (
          <img
            src={resolveImageSrc(avatarUrl!, serverUrl)}
            alt={name || 'Avatar'}
            className="cf-avatar-img"
            onError={() => setImgError(true)}
          />
        ) : (
          <span>{getInitials(name)}</span>
        )}
      </div>
    </div>
  );
};

export const CodeforcesNameplate: React.FC<CodeforcesNameplateProps> = ({
  name,
  nameplateId,
  className = '',
  style,
}) => {
  const rarity = resolveCosmeticRarityById(nameplateId);
  const palette = getCosmeticPalette(nameplateId);
  const paletteStyle = palette?.style || null;
  const paletteVars = buildPaletteVars(palette);
  const mergedStyle = { ...paletteVars, ...style };
  const styleClass = paletteStyle ? `cf-style-${paletteStyle}` : '';
  const display = name || '';

  // Iconic Black-Red split first-char reserved for classic LGM (`name_lgm`)
  if (rarity === 'legendary_grandmaster' && (!paletteStyle || paletteStyle === 'lgm_singularity') && display.length > 0) {
    const chars = Array.from(display);
    const first = chars[0];
    const rest = chars.slice(1).join('');
    return (
      <span
        className={`cf-nameplate cf-name-legendary_grandmaster cf-style-lgm_singularity ${className}`.trim()}
        style={mergedStyle}
        data-nameplate-rarity="legendary_grandmaster"
        data-cosmetic-style="lgm_singularity"
      >
        <span className="cf-lgm-first">{first}</span>
        <span className="cf-lgm-rest">{rest}</span>
      </span>
    );
  }

  return (
    <span
      className={`cf-nameplate ${rarity ? `cf-name-${rarity}` : ''} ${styleClass} ${className}`.trim()}
      style={mergedStyle}
      data-nameplate-rarity={rarity || 'none'}
      data-cosmetic-style={paletteStyle || 'none'}
    >
      {display}
    </span>
  );
};

export const ProfileAuraWrapper: React.FC<ProfileAuraWrapperProps> = ({
  auraId,
  className = '',
  style,
  children,
}) => {
  const rarity = resolveCosmeticRarityById(auraId);
  const palette = getCosmeticPalette(auraId);
  const paletteStyle = palette?.style || null;
  const mergedStyle = { ...buildPaletteVars(palette), ...style };
  const styleClass = paletteStyle ? `cf-style-${paletteStyle}` : '';
  return (
    <div
      className={`cf-aura-wrap ${rarity ? `cf-aura-${rarity}` : ''} ${styleClass} ${className}`.trim()}
      style={mergedStyle}
      data-aura-rarity={rarity || 'none'}
      data-cosmetic-style={paletteStyle || 'none'}
    >
      {children}
    </div>
  );
};

export default UserAvatar3D;
