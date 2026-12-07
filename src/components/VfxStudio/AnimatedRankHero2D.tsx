import React from 'react';
import { AnimatedPhoenix2D } from './AnimeSealArt';

export interface AnimatedRankHero2DProps {
  rankOrder: number;
  cfSkinId?: string | null;
}

type HeroVariant =
  | 'phoenix'
  | 'emerald_lotus'
  | 'synthwave'
  | 'dragon_crimson'
  | 'dragon_gold'
  | 'frost_wings'
  | 'eclipse_aurora'
  | 'crystal_blades'
  | 'spirit_butterfly';

function resolveHeroVariant(rankOrder: number, cfSkinId?: string | null): HeroVariant {
  if (cfSkinId === 'ac_master_phoenix') return 'phoenix';
  if (cfSkinId === 'ac_master_emerald_lotus') return 'emerald_lotus';
  if (cfSkinId === 'ac_master_neon_synthwave') return 'synthwave';
  if (cfSkinId === 'ac_gm_abyssal_frost') return 'frost_wings';
  if (cfSkinId === 'ac_gm_solaris_gold') return 'dragon_gold';
  if (cfSkinId === 'ac_gm_crimson_warp') return 'dragon_crimson';
  if (rankOrder >= 7) return 'dragon_crimson';
  if (rankOrder === 6) return 'phoenix';
  if (rankOrder === 5) return 'eclipse_aurora';
  if (rankOrder === 4) return 'crystal_blades';
  return 'spirit_butterfly';
}

function getHeroPalette(variant: HeroVariant, cfSkinId?: string | null) {
  if (variant === 'dragon_gold') {
    return { a: '#b45309', b: '#f59e0b', c: '#fef08a', glow: 'rgba(251, 191, 36, 0.85)' };
  }
  if (variant === 'dragon_crimson') {
    return { a: '#991b1b', b: '#ef4444', c: '#fca5a5', glow: 'rgba(239, 68, 68, 0.85)' };
  }
  if (variant === 'frost_wings') {
    return { a: '#0284c7', b: '#38bdf8', c: '#e0f2fe', glow: 'rgba(56, 189, 248, 0.85)' };
  }
  if (variant === 'eclipse_aurora') {
    if (cfSkinId === 'ac_cm_coral_sunset') {
      return { a: '#be123c', b: '#fb7185', c: '#fde68a', glow: 'rgba(251, 113, 133, 0.82)' };
    }
    if (cfSkinId === 'ac_cm_midnight_aurora') {
      return { a: '#0f766e', b: '#2dd4bf', c: '#a78bfa', glow: 'rgba(45, 212, 191, 0.82)' };
    }
    return { a: '#581c87', b: '#a855f7', c: '#e879f9', glow: 'rgba(168, 85, 247, 0.85)' };
  }
  if (variant === 'crystal_blades') {
    if (cfSkinId === 'ac_expert_amber_forge') {
      return { a: '#b45309', b: '#f59e0b', c: '#fef08a', glow: 'rgba(245, 158, 11, 0.82)' };
    }
    return { a: '#1d4ed8', b: '#38bdf8', c: '#bae6fd', glow: 'rgba(56, 189, 248, 0.82)' };
  }
  if (variant === 'spirit_butterfly') {
    if (cfSkinId === 'ac_pupil_sakura_mint') {
      return { a: '#db2777', b: '#f472b6', c: '#a7f3d0', glow: 'rgba(244, 114, 182, 0.8)' };
    }
    if (cfSkinId === 'ac_pupil_leaf') {
      return { a: '#047857', b: '#10b981', c: '#a7f3d0', glow: 'rgba(16, 185, 129, 0.8)' };
    }
    if (cfSkinId === 'ac_specialist_lavender_mist') {
      return { a: '#6d28d9', b: '#a78bfa', c: '#e0e7ff', glow: 'rgba(167, 139, 250, 0.8)' };
    }
    return { a: '#0284c7', b: '#22d3ee', c: '#e0f2fe', glow: 'rgba(34, 211, 238, 0.8)' };
  }
  return { a: '#047857', b: '#10b981', c: '#fef08a', glow: 'rgba(16, 185, 129, 0.85)' };
}

/**
 * Full-screen articulated 2D vector animated centerpiece for every non-LGM rarity (rankOrder 1..7).
 * Each tier/skin renders an unmistakable animated 2D silhouette behind `.celebration3d-stage`:
 *   - Grandmaster: Coiling 2D Imperial Celestial Dragon (Crimson / Gold) or Abyssal Frost Wings
 *   - Master: Flapping 2D Solar Phoenix, Blooming Emerald Lotus, or Synthwave Cyber Wings
 *   - Candidate Master: Sweeping 2D Eclipse Aurora Seraph Wings
 *   - Expert: Fanning 2D Astral Crystal Blade Wings
 *   - Specialist / Pupil / Newbie: Fluttering 2D Luminous Spirit Butterfly Wings
 */
export const AnimatedRankHero2D: React.FC<AnimatedRankHero2DProps> = ({
  rankOrder,
  cfSkinId,
}) => {
  const variant = resolveHeroVariant(rankOrder, cfSkinId);
  if (variant === 'phoenix') {
    return <AnimatedPhoenix2D />;
  }

  const pal = getHeroPalette(variant, cfSkinId);

  return (
    <div
      className={`c3d-rank-hero2d-stage is-hero-${variant}`}
      style={{ '--c3d-hero2d-glow': pal.glow } as React.CSSProperties}
      aria-hidden="true"
    >
      <svg
        className="c3d-rank-hero2d-svg"
        viewBox="-210 -155 420 320"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <linearGradient id={`c3d-h2d-main-${variant}`} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={pal.a} />
            <stop offset="55%" stopColor={pal.b} />
            <stop offset="100%" stopColor={pal.c} />
          </linearGradient>
          <linearGradient id={`c3d-h2d-bright-${variant}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.92" />
            <stop offset="55%" stopColor={pal.c} />
            <stop offset="100%" stopColor={pal.b} />
          </linearGradient>
        </defs>

        {(variant === 'dragon_crimson' || variant === 'dragon_gold') && (
          <g className="c3d-h2d-wings-root">
            {/* Sleek 2D Imperial Winged Dragon silhouette: sweeping bat-flame wyvern wings + twin imperial horns + waving tail */}
            <g className="c3d-h2d-dragon-tail">
              <path
                d="M 0 38 C 28 66, 44 104, 14 134 C -8 152, -40 144, -22 158 C 6 170, 52 154, 60 116 C 66 84, 34 52, 8 30 Z"
                fill={`url(#c3d-h2d-main-${variant})`}
              />
              <path
                d="M 2 44 C 22 68, 28 98, 4 122 C -10 134, -18 136, -6 140 C 18 144, 38 122, 42 96 C 46 72, 24 52, 2 44 Z"
                fill={`url(#c3d-h2d-bright-${variant})`}
                opacity="0.88"
              />
            </g>
            {/* Left sweeping serrated dragon wing */}
            <g className="c3d-h2d-wing-left">
              <path
                d="M -14 -12 C -52 -44, -108 -108, -168 -140 C -172 -106, -158 -72, -138 -48 C -166 -66, -188 -88, -200 -114 C -198 -68, -172 -26, -128 -2 C -158 6, -180 2, -196 -10 C -174 28, -134 46, -86 34 C -110 52, -138 58, -158 52 C -114 74, -56 62, -14 22 Z"
                fill={`url(#c3d-h2d-main-${variant})`}
              />
              <path
                d="M -20 -10 C -58 -38, -110 -94, -156 -122 C -156 -84, -136 -50, -102 -26 C -132 -32, -158 -48, -174 -68 C -158 -30, -124 2, -78 14 C -46 22, -28 14, -20 -10 Z"
                fill={`url(#c3d-h2d-bright-${variant})`}
                opacity="0.82"
              />
              {/* Sharp dragon wing claw */}
              <path d="M -166 -138 L -184 -152 L -160 -122 Z" fill="#fef08a" />
            </g>
            {/* Right sweeping serrated dragon wing */}
            <g className="c3d-h2d-wing-right">
              <path
                d="M 14 -12 C 52 -44, 108 -108, 168 -140 C 172 -106, 158 -72, 138 -48 C 166 -66, 188 -88, 200 -114 C 198 -68, 172 -26, 128 -2 C 158 6, 180 2, 196 -10 C 174 28, 134 46, 86 34 C 110 52, 138 58, 158 52 C 114 74, 56 62, 14 22 Z"
                fill={`url(#c3d-h2d-main-${variant})`}
              />
              <path
                d="M 20 -10 C 58 -38, 110 -94, 156 -122 C 156 -84, 136 -50, 102 -26 C 132 -32, 158 -48, 174 -68 C 158 -30, 124 2, 78 14 C 46 22, 28 14, 20 -10 Z"
                fill={`url(#c3d-h2d-bright-${variant})`}
                opacity="0.82"
              />
              <path d="M 166 -138 L 184 -152 L 160 -122 Z" fill="#fef08a" />
            </g>
            {/* Twin curving imperial dragon horns crowning the top */}
            <g className="c3d-h2d-dragon-head">
              <path
                d="M -18 -56 C -34 -88, -48 -116, -24 -146 C -26 -116, -16 -94, -4 -66 Z"
                fill={`url(#c3d-h2d-bright-${variant})`}
              />
              <path
                d="M 18 -56 C 34 -88, 48 -116, 24 -146 C 26 -116, 16 -94, 4 -66 Z"
                fill={`url(#c3d-h2d-bright-${variant})`}
              />
            </g>
          </g>
        )}

        {variant === 'frost_wings' && (
          <g className="c3d-h2d-wings-root">
            {/* Rotating 6-branch glacial ice crystal corona behind the frost wings */}
            <g className="c3d-h2d-frost-corona" fill="none" stroke={pal.c} strokeWidth="2.2" opacity="0.72">
              {[0, 60, 120, 180, 240, 300].map((deg) => (
                <g key={`fr-${deg}`} transform={`rotate(${deg})`}>
                  <line x1="0" y1="-34" x2="0" y2="-142" />
                  <path d="M -18 -94 L 0 -116 L 18 -94 M -12 -64 L 0 -80 L 12 -64" />
                </g>
              ))}
            </g>
            {/* Left & Right crystalline ice wings */}
            <g className="c3d-h2d-wing-left">
              <path
                d="M -18 -6 L -144 -122 L -124 -52 L -190 -72 L -132 -14 L -178 16 L -108 18 L -136 60 L -64 36 L -20 14 Z"
                fill={`url(#c3d-h2d-main-${variant})`}
                stroke="#ffffff"
                strokeWidth="1.6"
              />
              <path
                d="M -28 -4 L -120 -92 L -96 -28 L -150 -40 L -94 4 L -26 6 Z"
                fill={`url(#c3d-h2d-bright-${variant})`}
                opacity="0.88"
              />
            </g>
            <g className="c3d-h2d-wing-right">
              <path
                d="M 18 -6 L 144 -122 L 124 -52 L 190 -72 L 132 -14 L 178 16 L 108 18 L 136 60 L 64 36 L 20 14 Z"
                fill={`url(#c3d-h2d-main-${variant})`}
                stroke="#ffffff"
                strokeWidth="1.6"
              />
              <path
                d="M 28 -4 L 120 -92 L 96 -28 L 150 -40 L 94 4 L 26 6 Z"
                fill={`url(#c3d-h2d-bright-${variant})`}
                opacity="0.88"
              />
            </g>
          </g>
        )}

        {variant === 'emerald_lotus' && (
          <g className="c3d-h2d-lotus-root">
            {/* Outer blooming lotus petals (8 wide sculpted jade petals) */}
            <g className="c3d-h2d-lotus-outer">
              {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                <path
                  key={`lo-${deg}`}
                  d="M 0 -22 C -34 -64, -40 -116, 0 -148 C 40 -116, 34 -64, 0 -22 Z"
                  fill={`url(#c3d-h2d-main-${variant})`}
                  stroke="#fde047"
                  strokeWidth="1.6"
                  opacity="0.86"
                  transform={`rotate(${deg})`}
                />
              ))}
            </g>
            {/* Inner blooming golden-jade petals */}
            <g className="c3d-h2d-lotus-inner">
              {[22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5].map((deg) => (
                <path
                  key={`li-${deg}`}
                  d="M 0 -18 C -24 -52, -26 -88, 0 -116 C 26 -88, 24 -52, 0 -18 Z"
                  fill={`url(#c3d-h2d-bright-${variant})`}
                  stroke="#ffffff"
                  strokeWidth="1.3"
                  opacity="0.92"
                  transform={`rotate(${deg})`}
                />
              ))}
            </g>
          </g>
        )}

        {variant === 'synthwave' && (
          <g className="c3d-h2d-wings-root">
            {/* Retro sliced outrun sun */}
            <g className="c3d-h2d-synth-sun">
              <circle cx="0" cy="-6" r="106" fill="url(#c3d-h2d-main-synthwave)" opacity="0.72" />
              {[-24, 0, 22, 42, 60, 76].map((y, idx) => (
                <rect key={`sl-${y}`} x="-112" y={y} width="224" height={3.5 + idx * 1.6} fill="#060312" opacity="0.85" />
              ))}
            </g>
            {/* Segmented cyber falcon wings */}
            <g className="c3d-h2d-wing-left">
              <path
                d="M -24 -12 L -184 -92 L -162 -56 L -196 -42 L -150 -14 L -180 12 L -116 24 L -136 52 L -46 28 Z"
                fill="none"
                stroke="#22d3ee"
                strokeWidth="3.2"
              />
              <path
                d="M -24 -12 L -184 -92 L -162 -56 L -196 -42 L -150 -14 L -180 12 L -116 24 L -136 52 L -46 28 Z"
                fill="rgba(236, 72, 153, 0.34)"
              />
            </g>
            <g className="c3d-h2d-wing-right">
              <path
                d="M 24 -12 L 184 -92 L 162 -56 L 196 -42 L 150 -14 L 180 12 L 116 24 L 136 52 L 46 28 Z"
                fill="none"
                stroke="#22d3ee"
                strokeWidth="3.2"
              />
              <path
                d="M 24 -12 L 184 -92 L 162 -56 L 196 -42 L 150 -14 L 180 12 L 116 24 L 136 52 L 46 28 Z"
                fill="rgba(236, 72, 153, 0.34)"
              />
            </g>
          </g>
        )}

        {variant === 'eclipse_aurora' && (
          <g className="c3d-h2d-wings-root">
            {/* Sweeping celestial eclipse seraph wings */}
            <g className="c3d-h2d-wing-left">
              <path
                d="M -18 0 C -62 -24, -124 -84, -172 -132 C -174 -92, -152 -56, -124 -30 C -156 -44, -184 -68, -198 -96 C -192 -52, -162 -16, -118 6 C -148 10, -174 4, -192 -8 C -166 26, -124 44, -76 34 C -104 48, -132 52, -154 46 C -114 68, -62 60, -18 24 Z"
                fill={`url(#c3d-h2d-main-${variant})`}
                opacity="0.92"
              />
              <path
                d="M -26 2 C -68 -18, -118 -66, -154 -106 C -150 -70, -130 -40, -98 -18 C -126 -24, -152 -40, -166 -58 C -152 -24, -118 4, -74 14 C -48 20, -34 14, -26 2 Z"
                fill={`url(#c3d-h2d-bright-${variant})`}
                opacity="0.84"
              />
            </g>
            <g className="c3d-h2d-wing-right">
              <path
                d="M 18 0 C 62 -24, 124 -84, 172 -132 C 174 -92, 152 -56, 124 -30 C 156 -44, 184 -68, 198 -96 C 192 -52, 162 -16, 118 6 C 148 10, 174 4, 192 -8 C 166 26, 124 44, 76 34 C 104 48, 132 52, 154 46 C 114 68, 62 60, 18 24 Z"
                fill={`url(#c3d-h2d-main-${variant})`}
                opacity="0.92"
              />
              <path
                d="M 26 2 C 68 -18, 118 -66, 154 -106 C 150 -70, 130 -40, 98 -18 C 126 -24, 152 -40, 166 -58 C 152 -24, 118 4, 74 14 C 48 20, 34 14, 26 2 Z"
                fill={`url(#c3d-h2d-bright-${variant})`}
                opacity="0.84"
              />
            </g>
          </g>
        )}

        {variant === 'crystal_blades' && (
          <g className="c3d-h2d-wings-root">
            {/* Faceted Astral Crystal Blade-Wings fanning outward */}
            <g className="c3d-h2d-wing-left">
              <polygon points="-22,-18 -164,-128 -114,-34 -26,-2" fill={`url(#c3d-h2d-main-${variant})`} stroke="#ffffff" strokeWidth="1.5" />
              <polygon points="-24,0 -196,-54 -128,8 -28,12" fill={`url(#c3d-h2d-bright-${variant})`} stroke="#ffffff" strokeWidth="1.4" />
              <polygon points="-24,14 -176,34 -106,52 -26,24" fill={`url(#c3d-h2d-main-${variant})`} stroke={pal.c} strokeWidth="1.4" />
              <polygon points="-20,26 -128,96 -74,76 -16,32" fill={`url(#c3d-h2d-main-${variant})`} opacity="0.84" />
            </g>
            <g className="c3d-h2d-wing-right">
              <polygon points="22,-18 164,-128 114,-34 26,-2" fill={`url(#c3d-h2d-main-${variant})`} stroke="#ffffff" strokeWidth="1.5" />
              <polygon points="24,0 196,-54 128,8 28,12" fill={`url(#c3d-h2d-bright-${variant})`} stroke="#ffffff" strokeWidth="1.4" />
              <polygon points="24,14 176,34 106,52 26,24" fill={`url(#c3d-h2d-main-${variant})`} stroke={pal.c} strokeWidth="1.4" />
              <polygon points="20,26 128,96 74,76 16,32" fill={`url(#c3d-h2d-main-${variant})`} opacity="0.84" />
            </g>
          </g>
        )}

        {variant === 'spirit_butterfly' && (
          <g className="c3d-h2d-wings-root">
            {/* Ornate anime swallowtail spirit butterfly wings with luminous filigree veins */}
            <g className="c3d-h2d-wing-left">
              <path
                d="M -14 -8 C -54 -64, -128 -138, -190 -110 C -204 -74, -172 -18, -144 4 C -166 12, -162 28, -124 26 C -80 24, -36 10, -14 -8 Z"
                fill={`url(#c3d-h2d-main-${variant})`}
                stroke="#ffffff"
                strokeWidth="1.6"
                opacity="0.82"
              />
              <path
                d="M -16 8 C -66 20, -138 38, -142 84 C -144 106, -124 128, -108 144 C -100 116, -84 102, -56 96 C -30 90, -18 46, -16 8 Z"
                fill={`url(#c3d-h2d-bright-${variant})`}
                stroke={pal.c}
                strokeWidth="1.4"
                opacity="0.78"
              />
              <path
                d="M -26 -6 C -76 -48, -126 -88, -168 -94 M -28 2 C -84 -16, -128 -30, -158 -24 M -26 16 C -74 36, -108 64, -118 104"
                fill="none"
                stroke="#ffffff"
                strokeWidth="1.2"
                opacity="0.65"
              />
            </g>
            <g className="c3d-h2d-wing-right">
              <path
                d="M 14 -8 C 54 -64, 128 -138, 190 -110 C 204 -74, 172 -18, 144 4 C 166 12, 162 28, 124 26 C 80 24, 36 10, 14 -8 Z"
                fill={`url(#c3d-h2d-main-${variant})`}
                stroke="#ffffff"
                strokeWidth="1.6"
                opacity="0.82"
              />
              <path
                d="M 16 8 C 66 20, 138 38, 142 84 C 144 106, 124 128, 108 144 C 100 116, 84 102, 56 96 C 30 90, 18 46, 16 8 Z"
                fill={`url(#c3d-h2d-bright-${variant})`}
                stroke={pal.c}
                strokeWidth="1.4"
                opacity="0.78"
              />
              <path
                d="M 26 -6 C 76 -48, 126 -88, 168 -94 M 28 2 C 84 -16, 128 -30, 158 -24 M 26 16 C 74 36, 108 64, 118 104"
                fill="none"
                stroke="#ffffff"
                strokeWidth="1.2"
                opacity="0.65"
              />
            </g>
          </g>
        )}
      </svg>
    </div>
  );
};
