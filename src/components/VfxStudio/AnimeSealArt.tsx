import React from 'react';
import type { CutsceneSceneTheme } from './cutsceneConfig';

export interface AnimeSealOrnamentProps {
  sceneTheme?: CutsceneSceneTheme | string;
  cfSkinId?: string | null;
}

type OrnamentKey =
  | 'anime_eclipse_sever'
  | 'anime_frieren'
  | 'anime_bluelock'
  | 'anime_sandevistan'
  | 'anime_sololeveling'
  | 'anime_demonslayer'
  | 'anime_sukuna'
  | 'anime_naruto'
  | 'anime_aot'
  | 'anime_onepiece'
  | 'anime_bleach'
  | 'anime_eva'
  | 'ac_lgm_singularity'
  | 'ac_lgm_celestial_prism'
  | 'ac_lgm_sakura_dragon'
  | 'ac_lgm_event_horizon_crownfall';

const LGM_SKIN_ORNAMENT_KEYS = new Set<OrnamentKey>([
  'ac_lgm_singularity',
  'ac_lgm_celestial_prism',
  'ac_lgm_sakura_dragon',
  'ac_lgm_event_horizon_crownfall',
]);

const ANIME_SCENE_ORNAMENT_KEYS = new Set<OrnamentKey>([
  'anime_eclipse_sever',
  'anime_frieren',
  'anime_bluelock',
  'anime_sandevistan',
  'anime_sololeveling',
  'anime_demonslayer',
  'anime_sukuna',
  'anime_naruto',
  'anime_aot',
  'anime_onepiece',
  'anime_bleach',
  'anime_eva',
]);

function resolveOrnamentKey(
  sceneTheme?: CutsceneSceneTheme | string,
  cfSkinId?: string | null
): OrnamentKey | null {
  if (sceneTheme === 'gojo_hollow_purple' || cfSkinId === 'ac_anime_gojo_purple') {
    return null;
  }
  if (sceneTheme === 'anime_eclipse_sever' || cfSkinId === 'ac_anime_eclipse_sever') {
    return 'anime_eclipse_sever';
  }
  if (cfSkinId && LGM_SKIN_ORNAMENT_KEYS.has(cfSkinId as OrnamentKey)) {
    return cfSkinId as OrnamentKey;
  }
  if (sceneTheme && ANIME_SCENE_ORNAMENT_KEYS.has(sceneTheme as OrnamentKey)) {
    return sceneTheme as OrnamentKey;
  }
  return null;
}

const ANGLES_4 = [0, 90, 180, 270] as const;
const ANGLES_4_DIAG = [45, 135, 225, 315] as const;
const ANGLES_8 = [0, 45, 90, 135, 180, 225, 270, 315] as const;
const ANGLES_12 = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330] as const;
const ANGLES_24 = Array.from({ length: 24 }, (_, idx) => idx * 15);

/**
 * Isolated hidden SVG filter definition for reality-warp shockwaves.
 * Driven via GSAP pulsing #c3d-shockwave-disp scale during climax impact.
 */
export const CutsceneShockwaveFilter: React.FC = () => (
  <svg
    className="c3d-shockwave-svg-defs"
    aria-hidden="true"
    focusable="false"
    width="0"
    height="0"
    style={{
      position: 'absolute',
      width: 0,
      height: 0,
      overflow: 'hidden',
      pointerEvents: 'none',
    }}
  >
    <defs>
      <filter id="c3d-shockwave-filter" x="-15%" y="-15%" width="130%" height="130%">
        <feTurbulence
          id="c3d-shockwave-turb"
          type="fractalNoise"
          baseFrequency="0.014"
          numOctaves="2"
          seed="7"
          result="noise"
        />
        <feDisplacementMap
          id="c3d-shockwave-disp"
          in="SourceGraphic"
          in2="noise"
          scale="0"
          xChannelSelector="R"
          yChannelSelector="G"
        />
      </filter>
    </defs>
  </svg>
);

function renderOrnamentGeometry(key: OrnamentKey): React.ReactNode {
  switch (key) {
    case 'anime_eclipse_sever':
      return (
        <g>
          <defs>
            <linearGradient id="c3d-es-rim-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="34%" stopColor="#ffd166" />
              <stop offset="72%" stopColor="#ff1e42" />
              <stop offset="100%" stopColor="#991b1b" />
            </linearGradient>
            <linearGradient id="c3d-es-spire-grad" x1="50%" y1="0%" x2="50%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="45%" stopColor="#ffd166" />
              <stop offset="100%" stopColor="#ff1e42" />
            </linearGradient>
          </defs>

          {/* Outer Sacred Astral Vernier Ring & 24 Precision Degree Ticks */}
          <circle
            cx="0"
            cy="0"
            r="98"
            fill="none"
            stroke="#ffd166"
            strokeWidth="1.2"
            strokeDasharray="26 8 4 8"
            opacity="0.82"
          />
          {ANGLES_24.map((deg) => (
            <line
              key={`es-tick-${deg}`}
              x1="0"
              y1="-102"
              x2="0"
              y2={deg % 45 === 0 ? '-91' : '-95'}
              stroke={deg % 90 === 0 ? '#ffffff' : deg % 45 === 0 ? '#ffd166' : '#ff1e42'}
              strokeWidth={deg % 45 === 0 ? '1.9' : '1.1'}
              opacity={deg % 45 === 0 ? '0.95' : '0.68'}
              transform={`rotate(${deg})`}
            />
          ))}

          {/* Twin-Crescent Bisected Eclipse Ring (cleaved along x=0 with physical shear offset) */}
          <g transform="translate(-2.2, 2.4)">
            <path
              d="M -7 -90 C -62 -86 -102 -46 -102 0 C -102 46 -62 86 -7 90 C -50 76 -82 42 -82 0 C -82 -42 -50 -76 -7 -90 Z"
              fill="#0b0308"
              stroke="url(#c3d-es-rim-grad)"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path
              d="M -12 -82 C -52 -70 -78 -38 -78 0 C -78 38 -52 70 -12 82"
              fill="none"
              stroke="#ffffff"
              strokeWidth="1.2"
              strokeLinecap="round"
              opacity="0.86"
            />
          </g>
          <g transform="translate(2.2, -2.4)">
            <path
              d="M 7 -90 C 62 -86 102 -46 102 0 C 102 46 62 86 7 90 C 50 76 82 42 82 0 C 82 -42 50 -76 7 -90 Z"
              fill="#12040b"
              stroke="url(#c3d-es-rim-grad)"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path
              d="M 12 -82 C 52 -70 78 -38 78 0 C 78 38 52 70 12 82"
              fill="none"
              stroke="#ffd166"
              strokeWidth="1.4"
              strokeLinecap="round"
              opacity="0.92"
            />
            {/* Right-rim Diamond-Ring Solar Corona Glint */}
            <polygon
              points="96,0 87,-3.2 84,-12 81,-3.2 72,0 81,3.2 84,12 87,3.2"
              fill="#ffffff"
              stroke="#ffd166"
              strokeWidth="0.9"
            />
          </g>

          {/* Vertical Meridian Light-Cleave Spire (top & bottom, clearing center AC text) */}
          <g>
            {/* Upper Meridian Spire */}
            <polygon
              points="0,-119 8,-86 0,-66 -8,-86"
              fill="url(#c3d-es-spire-grad)"
              stroke="#ffffff"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <polygon points="0,-119 0,-66 -8,-86" fill="#ffffff" fillOpacity="0.48" />
            <line x1="0" y1="-119" x2="0" y2="-64" stroke="#ffffff" strokeWidth="1.8" />

            {/* Lower Meridian Spire */}
            <polygon
              points="0,119 8,86 0,66 -8,86"
              fill="url(#c3d-es-spire-grad)"
              stroke="#ffffff"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <polygon points="0,119 8,86 0,66" fill="#ffffff" fillOpacity="0.48" />
            <line x1="0" y1="64" x2="0" y2="119" stroke="#ffffff" strokeWidth="1.8" />
          </g>

          {/* 4 Orbiting Cardinal Star-Daggers */}
          <g className="c3d-eclipse-dagger-orbit">
            {ANGLES_4_DIAG.map((deg, idx) => (
              <g key={`es-dagger-${deg}`} transform={`rotate(${deg})`}>
                <polygon
                  points="0,-116 6.5,-97 0,-85 -6.5,-97"
                  fill={idx % 2 === 0 ? '#ffd166' : '#ff1e42'}
                  stroke="#ffffff"
                  strokeWidth="1.15"
                  strokeLinejoin="round"
                />
                <polygon points="0,-116 0,-85 -6.5,-97" fill="#ffffff" fillOpacity="0.55" />
                <line x1="-8" y1="-97" x2="8" y2="-97" stroke="#ffffff" strokeWidth="1.2" />
                <circle cx="0" cy="-97" r="2" fill="#ffffff" />
              </g>
            ))}
          </g>
        </g>
      );

    case 'anime_frieren':
      return (
        <g>
          {/* Outer segmented elven mana ring */}
          <circle
            cx="0"
            cy="0"
            r="96"
            fill="none"
            stroke="var(--c3d-glow, #fde047)"
            strokeWidth="1.8"
            strokeDasharray="112 38.8"
            strokeLinecap="round"
            opacity="0.92"
          />
          <circle
            cx="0"
            cy="0"
            r="84"
            fill="none"
            stroke="var(--c3d-primary, #38bdf8)"
            strokeWidth="1.2"
            strokeDasharray="5 7"
            opacity="0.85"
          />
          <circle
            cx="0"
            cy="0"
            r="74"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1"
            opacity="0.58"
          />
          {/* 4 cardinal Zoltraak lance spires */}
          {ANGLES_4.map((deg) => (
            <g key={`f-card-${deg}`} transform={`rotate(${deg})`}>
              <polygon
                points="0,-115 7,-88 0,-66 -7,-88"
                fill="var(--c3d-glow, #fde047)"
                stroke="#ffffff"
                strokeWidth="1.1"
              />
              <line x1="0" y1="-111" x2="0" y2="-70" stroke="#ffffff" strokeWidth="1.2" />
            </g>
          ))}
          {/* 4 intercardinal elven lotus cusps */}
          {ANGLES_4_DIAG.map((deg) => (
            <g key={`f-diag-${deg}`} transform={`rotate(${deg})`}>
              <polygon
                points="0,-101 8,-83 0,-68 -8,-83"
                fill="var(--c3d-primary, #38bdf8)"
                fillOpacity="0.82"
                stroke="#ffffff"
                strokeWidth="1"
              />
              <polygon points="0,-109 3,-104 0,-99 -3,-104" fill="#ffffff" />
            </g>
          ))}
        </g>
      );

    case 'anime_bluelock':
      return (
        <g>
          {/* Outer egoist hexagon pitch frame */}
          <polygon
            points="0,-108 93.5,-54 93.5,54 0,108 -93.5,54 -93.5,-54"
            fill="none"
            stroke="var(--c3d-glow, #38bdf8)"
            strokeWidth="2.2"
          />
          <polygon
            points="0,-96 83.1,-48 83.1,48 0,96 -83.1,48 -83.1,-48"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.1"
            strokeDasharray="24 10"
            opacity="0.85"
          />
          {/* Spatial Voronoi perimeter chords */}
          <path
            d="M -46 -80 L 46 -80 M 78 -26 L 78 26 M 46 80 L -46 80 M -78 26 L -78 -26"
            fill="none"
            stroke="var(--c3d-primary, #0284c7)"
            strokeWidth="1.4"
            opacity="0.8"
          />
          {/* 6 vertex tactical lock nodes */}
          {[
            [0, -108],
            [93.5, -54],
            [93.5, 54],
            [0, 108],
            [-93.5, 54],
            [-93.5, -54],
          ].map(([cx, cy], idx) => (
            <circle
              key={`bl-node-${idx}`}
              cx={cx}
              cy={cy}
              r="3.4"
              fill="#ffffff"
              stroke="var(--c3d-glow, #38bdf8)"
              strokeWidth="1.5"
            />
          ))}
          {/* 4 tactical crosshair ticks */}
          {ANGLES_4.map((deg) => (
            <g key={`bl-cross-${deg}`} transform={`rotate(${deg})`}>
              <line x1="0" y1="-116" x2="0" y2="-78" stroke="#ffffff" strokeWidth="1.8" />
              <line x1="-8" y1="-92" x2="8" y2="-92" stroke="var(--c3d-glow, #38bdf8)" strokeWidth="1.5" />
              <line x1="-5" y1="-84" x2="5" y2="-84" stroke="#ffffff" strokeWidth="1.1" />
            </g>
          ))}
        </g>
      );

    case 'anime_sandevistan':
      return (
        <g>
          {/* Left & Right cybernetic neural spine segmented vertebrae */}
          {[-48, -32, -16, 0, 16, 32, 48].map((deg, idx) => {
            const isMid = idx === 3;
            return (
              <React.Fragment key={`sd-spine-${deg}`}>
                <g transform={`rotate(${deg})`}>
                  <polygon
                    points={isMid ? '84,-6 112,-9 112,9 84,6' : '86,-5 106,-7 106,7 86,5'}
                    fill="var(--c3d-glow, #fde047)"
                    fillOpacity={isMid ? 0.96 : 0.8}
                    stroke="#ffffff"
                    strokeWidth="1"
                  />
                </g>
                <g transform={`rotate(${180 + deg})`}>
                  <polygon
                    points={isMid ? '84,-6 112,-9 112,9 84,6' : '86,-5 106,-7 106,7 86,5'}
                    fill="var(--c3d-primary, #06b6d4)"
                    fillOpacity={isMid ? 0.96 : 0.8}
                    stroke="#ffffff"
                    strokeWidth="1"
                  />
                </g>
              </React.Fragment>
            );
          })}
          {/* Top & Bottom tachometer gauge arcs */}
          <path
            d="M -68 -66 A 94 94 0 0 1 68 -66"
            fill="none"
            stroke="var(--c3d-glow, #fde047)"
            strokeWidth="2.2"
          />
          <path
            d="M -68 66 A 94 94 0 0 0 68 66"
            fill="none"
            stroke="var(--c3d-primary, #06b6d4)"
            strokeWidth="2.2"
          />
          {/* Speed tachometer radial ticks */}
          {[-45, -30, -15, 0, 15, 30, 45].map((deg) => (
            <React.Fragment key={`sd-tach-${deg}`}>
              <line
                x1="0"
                y1="-88"
                x2="0"
                y2="-74"
                stroke={deg >= 30 ? '#fb7185' : '#ffffff'}
                strokeWidth={deg === 0 || deg >= 30 ? '2' : '1.3'}
                transform={`rotate(${deg})`}
              />
              <line
                x1="0"
                y1="88"
                x2="0"
                y2="74"
                stroke={deg <= -30 ? '#fb7185' : '#ffffff'}
                strokeWidth={deg === 0 || deg <= -30 ? '2' : '1.3'}
                transform={`rotate(${deg})`}
              />
            </React.Fragment>
          ))}
        </g>
      );

    case 'anime_sololeveling':
      return (
        <g>
          {/* Double Shadow Monarch rune halo */}
          <circle
            cx="0"
            cy="0"
            r="88"
            fill="none"
            stroke="var(--c3d-glow, #c084fc)"
            strokeWidth="1.8"
            strokeDasharray="22 8 4 8"
          />
          <circle
            cx="0"
            cy="0"
            r="79"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1"
            opacity="0.65"
          />
          {/* 5 jagged obsidian crown spires crowning the top */}
          {[
            { deg: 0, tip: -116, base: -76, half: 10 },
            { deg: -26, tip: -108, base: -77, half: 8 },
            { deg: 26, tip: -108, base: -77, half: 8 },
            { deg: -54, tip: -100, base: -78, half: 7 },
            { deg: 54, tip: -100, base: -78, half: 7 },
          ].map((s, idx) => (
            <polygon
              key={`sl-crown-${idx}`}
              points={`0,${s.tip} ${s.half},${s.base} 0,${s.base + 7} ${-s.half},${s.base}`}
              fill="#0a0616"
              stroke="var(--c3d-glow, #c084fc)"
              strokeWidth="1.8"
              transform={`rotate(${s.deg})`}
            />
          ))}
          {/* Center crown white-hot spine */}
          <line x1="0" y1="-113" x2="0" y2="-76" stroke="#ffffff" strokeWidth="1.4" />
          {/* Side shadow-wing barbs & lower abyssal fangs */}
          {[-96, 96].map((deg) => (
            <polygon
              key={`sl-wing-${deg}`}
              points="0,-106 7,-82 0,-74 -7,-82"
              fill="#0a0616"
              stroke="var(--c3d-glow, #c084fc)"
              strokeWidth="1.5"
              transform={`rotate(${deg})`}
            />
          ))}
          {[150, 180, 210].map((deg) => (
            <polygon
              key={`sl-fang-${deg}`}
              points="0,-104 6,-82 0,-76 -6,-82"
              fill="#0a0616"
              stroke="#ffffff"
              strokeWidth="1.3"
              transform={`rotate(${deg})`}
            />
          ))}
          {/* 8 diamond rune studs */}
          {ANGLES_8.map((deg) => (
            <polygon
              key={`sl-rune-${deg}`}
              points="0,-92 3,-88 0,-84 -3,-88"
              fill="#ffffff"
              transform={`rotate(${deg + 22.5})`}
            />
          ))}
        </g>
      );

    case 'anime_demonslayer':
      return (
        <g>
          {/* Forged Japanese katana tsuba (sword guard) bezel */}
          <ellipse
            cx="0"
            cy="0"
            rx="110"
            ry="76"
            fill="none"
            stroke="#14080a"
            strokeWidth="7"
          />
          <ellipse
            cx="0"
            cy="0"
            rx="110"
            ry="76"
            fill="none"
            stroke="var(--c3d-glow, #fbbf24)"
            strokeWidth="2.2"
          />
          <ellipse
            cx="0"
            cy="0"
            rx="94"
            ry="61"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.2"
            opacity="0.8"
          />
          {/* 12 enclosed sun-wheel tsuba spokes */}
          {ANGLES_12.map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const x1 = Math.cos(rad) * 79;
            const y1 = Math.sin(rad) * 48;
            const x2 = Math.cos(rad) * 94;
            const y2 = Math.sin(rad) * 61;
            return (
              <line
                key={`ds-spoke-${deg}`}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="var(--c3d-glow, #fbbf24)"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
            );
          })}
          {/* Flanking Hinokami flame-scroll wings */}
          <path
            d="M -104 -18 C -118 -10 -118 10 -104 18 M 104 -18 C 118 -10 118 10 104 18"
            fill="none"
            stroke="var(--c3d-primary, #dc2626)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M -104 -18 C -115 -9 -115 9 -104 18 M 104 -18 C 115 -9 115 9 104 18"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          {/* 4 tsuba rivet studs */}
          {ANGLES_4_DIAG.map((deg) => {
            const rad = (deg * Math.PI) / 180;
            return (
              <circle
                key={`ds-rivet-${deg}`}
                cx={Math.cos(rad) * 102}
                cy={Math.sin(rad) * 68}
                r="2.8"
                fill="#ffffff"
                stroke="var(--c3d-primary, #dc2626)"
                strokeWidth="1.2"
              />
            );
          })}
        </g>
      );

    case 'anime_sukuna':
      return (
        <g>
          {/* Inverted Malevolent Shrine Torii lintel & upturned eaves */}
          <path
            d="M -106 -76 Q -56 -90 0 -86 Q 56 -90 106 -76 L 96 -65 Q 50 -76 0 -73 Q -50 -76 -96 -65 Z"
            fill="#14040a"
            stroke="var(--c3d-primary, #e11d48)"
            strokeWidth="2"
          />
          <path
            d="M -86 -62 L 86 -62"
            fill="none"
            stroke="var(--c3d-glow, #fb7185)"
            strokeWidth="2.2"
          />
          {/* Twin outer shrine pillars */}
          <path
            d="M -78 -65 L -84 62 M 78 -65 L 84 62"
            fill="none"
            stroke="var(--c3d-primary, #e11d48)"
            strokeWidth="3.5"
            strokeLinecap="square"
          />
          {/* Inverted shrine base seal */}
          <path
            d="M -62 76 Q 0 92 62 76"
            fill="none"
            stroke="var(--c3d-glow, #fb7185)"
            strokeWidth="2"
          />
          {/* Razor cross-cleave hairs framing outer corners (never touching center AC) */}
          <g strokeLinecap="round">
            <line x1="-116" y1="-44" x2="-68" y2="-98" stroke="#ffffff" strokeWidth="1.6" />
            <line x1="68" y1="-98" x2="116" y2="-44" stroke="#ffffff" strokeWidth="1.6" />
            <line x1="-116" y1="42" x2="-66" y2="98" stroke="var(--c3d-glow, #fb7185)" strokeWidth="1.6" />
            <line x1="66" y1="98" x2="116" y2="42" stroke="var(--c3d-glow, #fb7185)" strokeWidth="1.6" />
          </g>
        </g>
      );

    case 'anime_naruto':
      return (
        <g>
          {/* Counter-rotating Wind Style chakra vortex rings */}
          <circle
            cx="0"
            cy="0"
            r="79"
            fill="none"
            stroke="var(--c3d-glow, #38bdf8)"
            strokeWidth="2"
            strokeDasharray="34 14"
          />
          <circle
            cx="0"
            cy="0"
            r="70"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.2"
            opacity="0.72"
          />
          {/* 4 swept Rasenshuriken wind-chakra sickle blades */}
          {ANGLES_4.map((deg) => (
            <g key={`nr-blade-${deg}`} transform={`rotate(${deg})`}>
              <path
                d="M 14,-74 C 46,-82 88,-74 114,-34 C 92,-48 64,-52 38,-62 C 30,-65 20,-66 12,-70 Z"
                fill="#ffffff"
                fillOpacity="0.92"
                stroke="var(--c3d-glow, #38bdf8)"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <path
                d="M 24,-70 C 56,-74 86,-64 106,-40"
                fill="none"
                stroke="var(--c3d-primary, #0284c7)"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </g>
          ))}
        </g>
      );

    case 'anime_aot':
      return (
        <g>
          {/* Celestial Paths compass ring */}
          <circle
            cx="0"
            cy="0"
            r="86"
            fill="none"
            stroke="var(--c3d-glow, #fde047)"
            strokeWidth="1.4"
            opacity="0.82"
          />
          {/* Coordinate root nexus & symmetrical Paths branches curving outside center */}
          <path
            d="M 0 112 L 0 74 M -18 106 Q -8 88 0 74 M 18 106 Q 8 88 0 74"
            fill="none"
            stroke="var(--c3d-glow, #fde047)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* Left & Right Coordinate arterial arcs */}
          <path
            d="M -14 78 C -66 72 -96 34 -94 -12 C -92 -52 -62 -82 -18 -92"
            fill="none"
            stroke="var(--c3d-glow, #fde047)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M 14 78 C 66 72 96 34 94 -12 C 92 -52 62 -82 18 -92"
            fill="none"
            stroke="var(--c3d-glow, #fde047)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* Bifurcating upper Coordinate crown branches */}
          <path
            d="M 0 -74 L 0 -114 M 0 -86 L -22 -106 M 0 -86 L 22 -106 M -48 -78 L -74 -102 M 48 -78 L 74 -102 M -86 -36 L -108 -54 M 86 -36 L 108 -54"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          {/* 4 cardinal Coordinate star flares */}
          {ANGLES_4.map((deg) => (
            <polygon
              key={`aot-star-${deg}`}
              points="0,-96 2.8,-88 9,-86 2.8,-84 0,-76 -2.8,-84 -9,-86 -2.8,-88"
              fill="#ffffff"
              transform={`rotate(${deg})`}
            />
          ))}
        </g>
      );

    case 'anime_onepiece':
      return (
        <g>
          {/* Warm scalloped dawn solar collar */}
          <circle
            cx="0"
            cy="0"
            r="79"
            fill="none"
            stroke="var(--c3d-glow, #fbbf24)"
            strokeWidth="2.4"
          />
          {/* 6 billowing Gear 5 hagoromo liberation cloud curls around perimeter */}
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <g key={`op-cloud-${deg}`} transform={`rotate(${deg})`}>
              <path
                d="M -28 -84 C -24 -102 -4 -110 10 -98 C 22 -106 36 -96 32 -82"
                fill="none"
                stroke="#ffffff"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              <path
                d="M -18 -88 C -14 -97 -4 -100 4 -93"
                fill="none"
                stroke="var(--c3d-glow, #fbbf24)"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </g>
          ))}
          {/* 4 Taiko drum ring crests at diagonal quadrants */}
          {ANGLES_4_DIAG.map((deg) => (
            <g key={`op-drum-${deg}`} transform={`rotate(${deg})`}>
              <circle
                cx="0"
                cy="-90"
                r="7.5"
                fill="var(--c3d-primary, #f97316)"
                stroke="#ffffff"
                strokeWidth="1.6"
              />
              <circle cx="0" cy="-90" r="2.6" fill="#ffffff" />
            </g>
          ))}
        </g>
      );

    case 'anime_bleach':
      return (
        <g>
          {/* Eclipsed lunar crescent sweeping left arc outside blade plaque */}
          <path
            d="M -28 -82 C -138 -64, -138 64, -28 82 C -114 52, -114 -52, -28 -82 Z"
            fill="#ffffff"
            stroke="var(--c3d-glow, #f43f5e)"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Zanpakuto Tensa guard sleek right-flank prongs & broken chain link */}
          <path
            d="M 100 -28 L 112 -28 L 112 28 L 100 28"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.4"
            strokeLinecap="square"
          />
          <rect
            x="98"
            y="-9"
            width="10"
            height="18"
            rx="4"
            fill="none"
            stroke="var(--c3d-glow, #f43f5e)"
            strokeWidth="1.8"
          />
          {/* Tsuba vertical guard tangs top & bottom */}
          <path
            d="M -18 -64 L 18 -64 M -18 64 L 18 64"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          {/* Getsuga crescent slash arc on lower-right rim */}
          <path
            d="M 18 76 Q 82 64 108 14 Q 88 54 18 70 Z"
            fill="var(--c3d-glow, #f43f5e)"
            stroke="#ffffff"
            strokeWidth="1.1"
          />
        </g>
      );

    case 'anime_eva':
      return (
        <g>
          {/* Octagonal Anti-AT Field interference rings */}
          <polygon
            points="0,-102 72,-72 102,0 72,72 0,102 -72,72 -102,0 -72,-72"
            fill="none"
            stroke="var(--c3d-primary, #f97316)"
            strokeWidth="1.8"
          />
          <polygon
            points="0,-90 63.6,-63.6 90,0 63.6,63.6 0,90 -63.6,63.6 -90,0 -63.6,-63.6"
            fill="none"
            stroke="var(--c3d-glow, #fb7185)"
            strokeWidth="1.2"
            strokeDasharray="14 6"
          />
          {/* Cross-horizon outer spear beams (stopping outside center AC) */}
          {ANGLES_4.map((deg) => (
            <polygon
              key={`eva-cross-${deg}`}
              points="0,-116 3.5,-84 0,-70 -3.5,-84"
              fill="#ffffff"
              stroke="var(--c3d-glow, #fb7185)"
              strokeWidth="1"
              transform={`rotate(${deg})`}
            />
          ))}
          {/* 4 NERV corner targeting reticule brackets */}
          {ANGLES_4_DIAG.map((deg) => (
            <path
              key={`eva-ret-${deg}`}
              d="M -12 -98 L 0 -106 L 12 -98"
              fill="none"
              stroke="#ffffff"
              strokeWidth="2"
              strokeLinecap="square"
              transform={`rotate(${deg})`}
            />
          ))}
        </g>
      );

    case 'ac_lgm_singularity':
      return (
        <g>
          {/* Twin relativistic Einstein-ring gravitational warp arcs */}
          <ellipse
            cx="0"
            cy="0"
            rx="112"
            ry="62"
            fill="none"
            stroke="var(--c3d-glow, #fde047)"
            strokeWidth="2"
            transform="rotate(-18)"
            opacity="0.92"
          />
          <ellipse
            cx="0"
            cy="0"
            rx="112"
            ry="62"
            fill="none"
            stroke="var(--c3d-primary, #ef4444)"
            strokeWidth="1.8"
            transform="rotate(18)"
            opacity="0.86"
          />
          {/* Photon event-horizon ring + 24 relativistic lens tick marks */}
          <circle
            cx="0"
            cy="0"
            r="84"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.3"
            opacity="0.72"
          />
          {ANGLES_24.map((deg) => (
            <line
              key={`sing-tick-${deg}`}
              x1="0"
              y1="-92"
              x2="0"
              y2={deg % 45 === 0 ? '-78' : '-84'}
              stroke={deg % 45 === 0 ? '#ffffff' : 'var(--c3d-glow, #fde047)'}
              strokeWidth={deg % 45 === 0 ? '2' : '1.2'}
              transform={`rotate(${deg})`}
            />
          ))}
          {/* Polar relativistic jet needles */}
          <polygon points="0,-116 4,-92 0,-84 -4,-92" fill="#ffffff" />
          <polygon points="0,116 4,92 0,84 -4,92" fill="#ffffff" />
        </g>
      );

    case 'ac_lgm_celestial_prism':
      return (
        <g>
          {/* Inner octagonal refraction bezel */}
          <polygon
            points="0,-78 55,-55 78,0 55,55 0,78 -55,55 -78,0 -55,-55"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.3"
            opacity="0.78"
          />
          {/* 8 faceted asymmetric crystal prism shards (dual-tone lit/shadow faces) */}
          {ANGLES_8.map((deg, idx) => {
            const isCardinal = idx % 2 === 0;
            const tipY = isCardinal ? -114 : -98;
            const baseY = -72;
            const halfW = isCardinal ? 9 : 7.5;
            return (
              <g key={`prism-shard-${deg}`} transform={`rotate(${deg})`}>
                <polygon
                  points={`0,${tipY} 0,${baseY} ${-halfW},${baseY + 8}`}
                  fill="#ffffff"
                  fillOpacity="0.9"
                />
                <polygon
                  points={`0,${tipY} ${halfW},${baseY + 8} 0,${baseY}`}
                  fill={isCardinal ? 'var(--c3d-glow, #67e8f9)' : 'var(--c3d-primary, #a855f7)'}
                  fillOpacity="0.88"
                />
                <polygon
                  points={`0,${tipY} ${halfW},${baseY + 8} 0,${baseY} ${-halfW},${baseY + 8}`}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="1"
                />
              </g>
            );
          })}
          {/* 4 refracted diamond spark glints */}
          {ANGLES_4_DIAG.map((deg) => (
            <polygon
              key={`prism-glint-${deg}`}
              points="0,-112 3,-106 0,-100 -3,-106"
              fill="var(--c3d-secondary, #f472b6)"
              stroke="#ffffff"
              strokeWidth="0.8"
              transform={`rotate(${deg})`}
            />
          ))}
        </g>
      );

    case 'ac_lgm_event_horizon_crownfall':
      return (
        <g>
          {/* Chronometer seal: incomplete ring, vertical seam, four quarter marks, missing quadrant. */}
          <path
            d="M -92 -28 A 96 96 0 0 1 -20 -88 M 20 -88 A 96 96 0 1 1 -86 34"
            fill="none"
            stroke="#79e7e2"
            strokeWidth="2.8"
            strokeLinecap="square"
          />
          <path
            d="M -68 70 A 96 96 0 0 0 0 96 A 96 96 0 0 0 68 70"
            fill="none"
            stroke="#f6d98b"
            strokeWidth="1.6"
            strokeDasharray="4 7"
            opacity="0.9"
          />
          <path d="M 0 -106 L 0 106" stroke="#fff8d6" strokeWidth="2.4" />
          <path d="M -7 -82 L 7 -82 M -7 82 L 7 82" stroke="#f6d98b" strokeWidth="2" />
          <path d="M -82 -7 L -82 7 M 82 -7 L 82 7" stroke="#f6d98b" strokeWidth="2" />
          <path d="M -16 -16 L 0 0 L 18 -32" fill="none" stroke="#fff8d6" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M -30 -92 L -10 -106 M 30 -92 L 10 -106" stroke="#79e7e2" strokeWidth="1.6" />
          <path d="M -30 92 L -10 106 M 30 92 L 10 106" stroke="#f6d98b" strokeWidth="1.6" />
        </g>
      );

    case 'ac_lgm_sakura_dragon':
      return (
        <g>
          {/* Imperial kamon crest ring */}
          <circle
            cx="0"
            cy="0"
            r="83"
            fill="none"
            stroke="#fde047"
            strokeWidth="1.8"
            strokeDasharray="28 10"
          />
          {/* Twin swept imperial dragon horns crowning top */}
          <path
            d="M -38 -68 C -56 -88 -54 -108 -74 -114 C -62 -100 -64 -84 -50 -64 Z"
            fill="#180814"
            stroke="#fde047"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M 38 -68 C 56 -88 54 -108 74 -114 C 62 -100 64 -84 50 -64 Z"
            fill="#180814"
            stroke="#fde047"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          {/* Curling dragon whisker cloud filigree flanks */}
          <path
            d="M -84 -16 C -106 -18 -114 4 -96 14 C -106 24 -94 38 -80 30 M 84 -16 C 106 -18 114 4 96 14 C 106 24 94 38 80 30"
            fill="none"
            stroke="var(--c3d-glow, #f9a8d4)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* 5 notched sakura petal crests */}
          {[0, 126, 162, 198, 234].map((deg) => (
            <g key={`sd-petal-${deg}`} transform={`rotate(${deg})`}>
              <path
                d="M 0 -80 C -9 -86 -10 -100 -3 -106 L 0 -100 L 3 -106 C 10 -100 9 -86 0 -80 Z"
                fill="var(--c3d-glow, #f9a8d4)"
                stroke="#ffffff"
                strokeWidth="1.1"
              />
            </g>
          ))}
        </g>
      );
  }
}

/**
 * Bespoke per-theme geometric SVG crest framing `.c3d-gojo-ac-seal` without obscuring center "AC" text.
 * Returns null for Gojo Hollow Purple and non-illustrated themes.
 */
export const AnimeSealOrnament: React.FC<AnimeSealOrnamentProps> = ({ sceneTheme, cfSkinId }) => {
  const key = resolveOrnamentKey(sceneTheme, cfSkinId);
  if (!key) return null;

  return (
    <svg
      className="c3d-seal-svg-ornament"
      data-ornament-theme={key}
      viewBox="-120 -120 240 240"
      aria-hidden="true"
      focusable="false"
    >
      {renderOrnamentGeometry(key)}
    </svg>
  );
};

export interface RankBreakerSigilProps {
  rankOrder: number;
  isBreaking: boolean;
  label: string;
}

/**
 * Sculpted SVG Rank-Breaker & Anticipation Lock Sigil for standard rarities (rankOrder 1..7).
 * Replaces plain CSS dashed circles with a faceted crystal-lock reticle that physically splits
 * along a jagged diagonal fracture seam during `rank_break`.
 */
export const RankBreakerSigil: React.FC<RankBreakerSigilProps> = ({
  rankOrder,
  isBreaking,
  label,
}) => {
  return (
    <div
      className={`c3d-breaker-wrap ${isBreaking ? 'is-breaking' : 'is-charging'} rank-tier-${Math.min(8, Math.max(1, rankOrder))}`}
      aria-hidden="true"
    >
      <svg
        className="c3d-breaker-svg"
        viewBox="-140 -140 280 280"
        aria-hidden="true"
        focusable="false"
      >
        {/* Outer angular lock brackets */}
        <g className="c3d-breaker-brackets" fill="none" stroke="var(--c3d-beat-glow, #38bdf8)" strokeWidth="2.4">
          <path d="M -88 -54 L -102 -54 L -102 -88 L -66 -88" />
          <path d="M 88 -54 L 102 -54 L 102 -88 L 66 -88" />
          <path d="M -88 54 L -102 54 L -102 88 L -66 88" />
          <path d="M 88 54 L 102 54 L 102 88 L 66 88" />
        </g>

        {/* Segmented mechanical arc ring */}
        <g className="c3d-breaker-ring-outer" fill="none" stroke="var(--c3d-beat-glow, #38bdf8)">
          <circle cx="0" cy="0" r="82" strokeWidth="1.6" strokeDasharray="34 18 10 18" opacity="0.86" />
          <circle cx="0" cy="0" r="68" strokeWidth="1" stroke="var(--c3d-beat-primary, #6366f1)" strokeDasharray="16 12" opacity="0.72" />
        </g>

        {/* Left & Right faceted obsidian crest halves (split apart forcefully during rank_break) */}
        <g className="c3d-breaker-half c3d-breaker-half-left">
          <polygon
            points="0,-58 -52,-18 -40,40 -14,56 -4,14 -18,-10 4,-34"
            fill="rgba(7, 9, 22, 0.92)"
            stroke="var(--c3d-beat-glow, #38bdf8)"
            strokeWidth="2.2"
          />
          <polyline
            points="-44,-14 -24,-24 -12,-4"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.2"
            opacity="0.7"
          />
        </g>

        <g className="c3d-breaker-half c3d-breaker-half-right">
          <polygon
            points="6,-56 52,-18 42,40 0,58 -10,54 2,16 -12,-8 10,-32"
            fill="rgba(10, 8, 26, 0.92)"
            stroke="var(--c3d-beat-glow, #38bdf8)"
            strokeWidth="2.2"
          />
          <polyline
            points="44,-14 26,8 14,34"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.2"
            opacity="0.7"
          />
        </g>

        {/* Central sharp diamond core */}
        <polygon
          className="c3d-breaker-core-gem"
          points="0,-24 18,0 0,24 -18,0"
          fill="#ffffff"
          stroke="var(--c3d-beat-glow, #38bdf8)"
          strokeWidth="2.2"
        />

        {/* Jagged plasma fissure cutting straight across the crest during active Rank Break */}
        {isBreaking && (
          <g className="c3d-breaker-fissure" fill="none" strokeLinecap="butt" strokeLinejoin="miter">
            <polyline
              points="-24,-108 -6,-56 12,-28 -16,4 8,36 -18,74 4,114"
              stroke="rgba(4, 2, 12, 0.92)"
              strokeWidth="7"
            />
            <polyline
              points="-24,-108 -6,-56 12,-28 -16,4 8,36 -18,74 4,114"
              stroke="var(--c3d-glow, #ef4444)"
              strokeWidth="3.6"
            />
            <polyline
              points="-24,-108 -6,-56 12,-28 -16,4 8,36 -18,74 4,114"
              stroke="#ffffff"
              strokeWidth="1.5"
            />
            {/* Secondary horizontal splinter */}
            <polyline
              points="-96,-14 -42,-4 -16,4 40,-10 98,-26"
              stroke="var(--c3d-glow, #ef4444)"
              strokeWidth="2.2"
              opacity="0.9"
            />
            <polyline
              points="-96,-14 -42,-4 -16,4 40,-10 98,-26"
              stroke="#ffffff"
              strokeWidth="0.9"
            />
          </g>
        )}
      </svg>

      <div className="c3d-breaker-badge">
        <span className="c3d-breaker-badge-text">{label}</span>
      </div>
    </div>
  );
};

export interface RankTierCrestProps {
  rankOrder: number;
}

/**
 * Tier-escalating sculpted SVG framing behind non-LGM 3D emblems (rankOrder 1..7)
 * so lower and mid rarities look refined and cohesive with LGM / Anime seals.
 */
export const RankTierCrest: React.FC<RankTierCrestProps> = ({ rankOrder }) => {
  return (
    <svg
      className="c3d-rank-tier-crest"
      data-tier-rank={rankOrder}
      viewBox="-120 -120 240 240"
      aria-hidden="true"
      focusable="false"
    >
      {rankOrder <= 2 && (
        <g fill="none" stroke="var(--c3d-glow, #94a3b8)">
          <path d="M -86 -26 L -98 0 L -86 26" strokeWidth="2.2" />
          <path d="M 86 -26 L 98 0 L 86 26" strokeWidth="2.2" />
          <circle cx="0" cy="0" r="76" strokeWidth="1.1" strokeDasharray="10 14" opacity="0.6" />
        </g>
      )}
      {(rankOrder === 3 || rankOrder === 4) && (
        <g fill="none" stroke="var(--c3d-glow, #38bdf8)">
          <polygon points="0,-96 96,0 0,96 -96,0" strokeWidth="1.4" opacity="0.68" />
          <path d="M -78 -36 L -92 0 L -78 36" strokeWidth="2.4" />
          <path d="M 78 -36 L 92 0 L 78 36" strokeWidth="2.4" />
          {[0, 90, 180, 270].map((deg) => (
            <polygon
              key={`rt4-${deg}`}
              points="0,-102 5,-88 0,-82 -5,-88"
              fill="#ffffff"
              stroke="none"
              transform={`rotate(${deg})`}
            />
          ))}
        </g>
      )}
      {(rankOrder === 5 || rankOrder === 6) && (
        <g fill="none" stroke="var(--c3d-glow, #f59e0b)">
          <polygon
            points="0,-98 85,-49 85,49 0,98 -85,49 -85,-49"
            strokeWidth="1.6"
            opacity="0.78"
          />
          <circle cx="0" cy="0" r="82" strokeWidth="1.2" strokeDasharray="24 12" opacity="0.62" />
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <polygon
              key={`rt6-${deg}`}
              points="0,-108 5,-92 0,-85 -5,-92"
              fill="var(--c3d-glow, #f59e0b)"
              stroke="#ffffff"
              strokeWidth="0.9"
              transform={`rotate(${deg})`}
            />
          ))}
        </g>
      )}
      {rankOrder >= 7 && (
        <g fill="none" stroke="var(--c3d-glow, #ef4444)">
          <circle cx="0" cy="0" r="92" strokeWidth="1.8" strokeDasharray="42 14 12 14" opacity="0.88" />
          <polygon points="0,-104 74,-74 104,0 74,74 0,104 -74,74 -104,0 -74,-74" strokeWidth="1.2" opacity="0.58" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <polygon
              key={`rt7-${deg}`}
              points="0,-112 6,-94 0,-86 -6,-94"
              fill={deg % 90 === 0 ? '#ffffff' : 'var(--c3d-glow, #ef4444)'}
              stroke="none"
              transform={`rotate(${deg})`}
            />
          ))}
        </g>
      )}
    </svg>
  );
};

/**
 * Articulated 2D cel-shaded Solar Phoenix with independent flapping wings,
 * secondary-lag flowing flame tail ribbons, body lift physics, and rising embers.
 */
export const AnimatedPhoenix2D: React.FC = () => {
  return (
    <div className="c3d-phoenix-2d-stage" aria-label="AC">
      <svg
        className="c3d-phoenix-2d-svg"
        viewBox="-165 -155 330 335"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <linearGradient id="c3d-phx-grad-wing" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#dc2626" />
            <stop offset="45%" stopColor="#f97316" />
            <stop offset="82%" stopColor="#facc15" />
            <stop offset="100%" stopColor="#fef08a" />
          </linearGradient>
          <linearGradient id="c3d-phx-grad-gold" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#f97316" />
            <stop offset="55%" stopColor="#fbbf24" />
            <stop offset="100%" stopColor="#fef9c3" />
          </linearGradient>
          <linearGradient id="c3d-phx-grad-body" x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stopColor="#fde047" />
            <stop offset="52%" stopColor="#f97316" />
            <stop offset="100%" stopColor="#dc2626" />
          </linearGradient>
          <linearGradient id="c3d-phx-grad-tail" x1="50%" y1="0%" x2="40%" y2="100%">
            <stop offset="0%" stopColor="#ea580c" />
            <stop offset="52%" stopColor="#f97316" />
            <stop offset="100%" stopColor="#fde047" />
          </linearGradient>
        </defs>

        {/* Entire phoenix body group lifts upward cleanly on every wing downstroke */}
        <g className="c3d-phx-flight-group">
          {/* Flowing multi-ribbon flame tail (pivoted at base of torso, delayed wave motion) */}
          <g className="c3d-phx-tail-outer">
            <path
              d="M 2 34 C 36 58, 56 102, 24 134 C 4 152, -32 146, -12 162 C 16 176, 56 158, 66 122 C 74 88, 42 50, 12 28 Z"
              fill="url(#c3d-phx-grad-tail)"
            />
            <path
              d="M -2 38 C 12 68, -2 106, -34 128 C -56 144, -44 168, -10 172 C 16 176, 36 162, 16 154 C -10 144, -18 134, -4 114 C 14 90, 18 62, 6 34 Z"
              fill="#ea580c"
              opacity="0.92"
            />
          </g>
          <g className="c3d-phx-tail-inner">
            <path
              d="M 4 36 C 24 64, 34 98, 8 124 C -12 142, -26 146, -14 156 C 4 166, 36 146, 44 118 C 52 90, 28 56, 10 34 Z"
              fill="url(#c3d-phx-grad-gold)"
            />
            <path
              d="M 6 44 C 20 68, 16 94, -4 114 C -14 124, -12 132, -2 132 C 14 132, 28 112, 30 92 C 32 72, 18 54, 6 44 Z"
              fill="#fef08a"
              opacity="0.88"
            />
          </g>

          {/* Left articulated wing (pivoted at left shoulder -10, -10) */}
          <g className="c3d-phx-wing-left">
            <path
              d="M -8 -10 C -36 -30, -76 -78, -94 -138 C -104 -110, -98 -82, -88 -62 C -110 -86, -128 -114, -134 -144 C -140 -106, -126 -72, -104 -46 C -126 -62, -144 -82, -152 -106 C -150 -70, -132 -42, -102 -24 C -124 -30, -142 -40, -152 -54 C -142 -24, -118 -8, -86 0 C -104 4, -120 2, -132 -4 C -114 16, -86 22, -56 16 C -68 24, -84 26, -98 24 C -74 36, -42 32, -12 16 Z"
              fill="url(#c3d-phx-grad-wing)"
            />
            <path
              d="M -14 -8 C -42 -26, -78 -70, -96 -124 C -100 -94, -92 -68, -76 -46 C -98 -64, -116 -92, -126 -118 C -124 -84, -108 -56, -84 -36 C -106 -44, -124 -58, -134 -74 C -124 -44, -102 -24, -72 -14 C -88 -8, -104 -8, -114 -12 C -94 4, -64 10, -24 4 Z"
              fill="url(#c3d-phx-grad-gold)"
            />
          </g>

          {/* Right articulated wing (pivoted at right shoulder 10, -10) */}
          <g className="c3d-phx-wing-right">
            <path
              d="M 8 -10 C 36 -30, 76 -78, 94 -138 C 104 -110, 98 -82, 88 -62 C 110 -86, 128 -114, 134 -144 C 140 -106, 126 -72, 104 -46 C 126 -62, 144 -82, 152 -106 C 150 -70, 132 -42, 102 -24 C 124 -30, 142 -40, 152 -54 C 142 -24, 118 -8, 86 0 C 104 4, 120 2, 132 -4 C 114 16, 86 22, 56 16 C 68 24, 84 26, 98 24 C 74 36, 42 32, 12 16 Z"
              fill="url(#c3d-phx-grad-wing)"
            />
            <path
              d="M 14 -8 C 42 -26, 78 -70, 96 -124 C 100 -94, 92 -68, 76 -46 C 98 -64, 116 -92, 126 -118 C 124 -84, 108 -56, 84 -36 C 106 -44, 124 -58, 134 -74 C 124 -44, 102 -24, 72 -14 C 88 -8, 104 -8, 114 -12 C 94 4, 64 10, 24 4 Z"
              fill="url(#c3d-phx-grad-gold)"
            />
          </g>

          {/* Upright soaring torso, proud head, golden beak & swirling flame crest */}
          <g className="c3d-phx-body">
            {/* Tucked golden talons */}
            <path
              d="M -6 32 L -14 48 M -14 48 L -20 52 M -14 48 L -12 56 M 2 34 L -4 50 M -4 50 L -10 56 M -4 50 L 0 58"
              fill="none"
              stroke="#fbbf24"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            {/* Main graceful S-curved torso & neck */}
            <path
              d="M -4 -66 C 8 -68, 18 -62, 22 -52 C 16 -46, 12 -36, 16 -22 C 24 0, 20 26, 4 38 C -12 30, -24 12, -20 -12 C -18 -28, -8 -42, -10 -54 C -10 -62, -8 -66, -4 -66 Z"
              fill="url(#c3d-phx-grad-body)"
            />
            {/* Bright golden breast highlight */}
            <path
              d="M -2 -44 C 4 -34, 8 -18, 6 2 C 4 14, -4 20, -10 14 C -16 6, -14 -12, -8 -28 C -6 -36, -4 -40, -2 -44 Z"
              fill="#fde047"
            />
            {/* Sharp golden beak & fierce eye */}
            <path d="M 18 -60 L 34 -54 L 18 -49 Z" fill="#fef08a" />
            <circle cx="14" cy="-56" r="2.2" fill="#7c2d12" />
            <circle cx="14.6" cy="-56.5" r="0.8" fill="#ffffff" />

            {/* Swirling 3-plume flame crown crest */}
            <g className="c3d-phx-crest">
              <path
                d="M -2 -64 C -14 -76, -24 -94, -10 -106 C -14 -92, -6 -82, 4 -72 Z"
                fill="#fde047"
              />
              <path
                d="M 4 -66 C -2 -82, 4 -100, 18 -106 C 10 -94, 10 -80, 12 -66 Z"
                fill="#fb923c"
              />
              <path
                d="M 10 -62 C 18 -76, 28 -84, 34 -94 C 32 -78, 24 -68, 16 -58 Z"
                fill="#fef08a"
              />
            </g>
          </g>
        </g>

        {/* Rising flame wisps around wingtips & tail */}
        <g className="c3d-phx-wisps">
          <path className="c3d-phx-wisp c3d-phx-wisp-1" d="M -146 -116 C -152 -128, -144 -140, -138 -148 C -140 -134, -134 -124, -146 -116 Z" fill="#fb923c" />
          <path className="c3d-phx-wisp c3d-phx-wisp-2" d="M 148 -118 C 154 -130, 146 -142, 140 -150 C 142 -136, 136 -126, 148 -118 Z" fill="#fde047" />
          <path className="c3d-phx-wisp c3d-phx-wisp-3" d="M -52 -58 C -58 -68, -52 -80, -46 -86 C -48 -74, -44 -66, -52 -58 Z" fill="#f97316" />
          <path className="c3d-phx-wisp c3d-phx-wisp-4" d="M -46 98 C -56 106, -58 118, -50 128 C -48 116, -40 108, -46 98 Z" fill="#facc15" />
          <path className="c3d-phx-wisp c3d-phx-wisp-5" d="M 62 74 C 70 84, 68 96, 60 104 C 60 92, 54 84, 62 74 Z" fill="#fb923c" />
          <path className="c3d-phx-wisp c3d-phx-wisp-6" d="M 18 164 C 28 168, 38 164, 46 158 C 36 168, 24 174, 18 164 Z" fill="#ea580c" />
        </g>
      </svg>
    </div>
  );
};
