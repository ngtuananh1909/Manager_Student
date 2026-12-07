/**
 * 100% Offline Cute & Cosmic Inline SVG Sprite Bank + Procedural WebAudio Chime Synth
 * Zero external CDN URLs, zero external audio files, CSP `img-src data:` safe.
 */

export type VfxSpriteKey =
  | 'cat'
  | 'star_smile'
  | 'heart'
  | 'cloud'
  | 'boba'
  | 'cookie'
  | 'crown'
  | 'sakura'
  | 'paw'
  | 'pixel_cat'
  | 'pixel_slime'
  | 'pixel_star'
  | 'planet'
  | 'rocket'
  | 'sparkle';

export type VfxChimeKind = 'ac' | 'streak' | 'rank' | 'gacha' | 'click' | 'cheer';

export const VFX_SPRITE_KEYS: VfxSpriteKey[] = [
  'cat',
  'star_smile',
  'heart',
  'cloud',
  'boba',
  'cookie',
  'crown',
  'sakura',
  'paw',
  'pixel_cat',
  'pixel_slime',
  'pixel_star',
  'planet',
  'rocket',
  'sparkle'
];

const RAW_SVG_SPRITES: Record<VfxSpriteKey, string> = {
  cat: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <defs>
      <radialGradient id="c_body" cx="38%" cy="32%" r="65%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="55%" stop-color="#fff1e6"/>
        <stop offset="100%" stop-color="#fbcfe8"/>
      </radialGradient>
      <linearGradient id="c_rim" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#f9a8d4"/>
        <stop offset="50%" stop-color="#f472b6"/>
        <stop offset="100%" stop-color="#be185d"/>
      </linearGradient>
      <linearGradient id="c_ear" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#fda4af"/>
        <stop offset="100%" stop-color="#f472b6"/>
      </linearGradient>
    </defs>
    <path d="M12 24 L16 8 L28 18 Q32 16 36 18 L48 8 L52 24 Q58 34 54 46 Q48 56 32 56 Q16 56 10 46 Q6 34 12 24 Z" fill="url(#c_body)" stroke="url(#c_rim)" stroke-width="2.8" stroke-linejoin="round"/>
    <path d="M16 25 Q22 19 32 19 Q42 19 48 25" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" opacity="0.8"/>
    <path d="M16 13 L23.5 19.5 L15 24 Z" fill="url(#c_ear)"/>
    <path d="M48 13 L40.5 19.5 L49 24 Z" fill="url(#c_ear)"/>
    <circle cx="24" cy="34" r="3.5" fill="#1e293b"/>
    <circle cx="40" cy="34" r="3.5" fill="#1e293b"/>
    <circle cx="25.2" cy="32.6" r="1.3" fill="#ffffff"/>
    <circle cx="41.2" cy="32.6" r="1.3" fill="#ffffff"/>
    <ellipse cx="18" cy="40" rx="4.4" ry="2.5" fill="#fb7185" opacity="0.55"/>
    <ellipse cx="46" cy="40" rx="4.4" ry="2.5" fill="#fb7185" opacity="0.55"/>
    <path d="M29 38 L32 41 L35 38" fill="none" stroke="#db2777" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M26 43 Q32 48 38 43" fill="none" stroke="#db2777" stroke-width="2.1" stroke-linecap="round"/>
    <path d="M8 35 L16 36 M8 41 L16 40 M56 35 L48 36 M56 41 L48 40" stroke="#f472b6" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`,

  star_smile: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <defs>
      <radialGradient id="ss_fill" cx="36%" cy="28%" r="68%">
        <stop offset="0%" stop-color="#fef9c3"/>
        <stop offset="45%" stop-color="#fde047"/>
        <stop offset="100%" stop-color="#f59e0b"/>
      </radialGradient>
      <linearGradient id="ss_rim" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fef08a"/>
        <stop offset="50%" stop-color="#d97706"/>
        <stop offset="100%" stop-color="#92400e"/>
      </linearGradient>
    </defs>
    <path d="M32 5 L39.8 21.5 L58 24 L44.6 36.6 L48 55 L32 46 L16 55 L19.4 36.6 L6 24 L24.2 21.5 Z" fill="url(#ss_fill)" stroke="url(#ss_rim)" stroke-width="2.8" stroke-linejoin="round"/>
    <path d="M32 9 L38 22.5 L52 24.5" fill="none" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round" opacity="0.65"/>
    <circle cx="25" cy="32" r="2.8" fill="#451a03"/>
    <circle cx="39" cy="32" r="2.8" fill="#451a03"/>
    <circle cx="26" cy="30.9" r="1.1" fill="#ffffff"/>
    <circle cx="40" cy="30.9" r="1.1" fill="#ffffff"/>
    <ellipse cx="21" cy="37" rx="3.2" ry="1.8" fill="#fb7185" opacity="0.72"/>
    <ellipse cx="43" cy="37" rx="3.2" ry="1.8" fill="#fb7185" opacity="0.72"/>
    <path d="M28 38 Q32 43 36 38" fill="none" stroke="#78350f" stroke-width="2.3" stroke-linecap="round"/>
  </svg>`,

  heart: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <defs>
      <radialGradient id="h_fill" cx="35%" cy="28%" r="70%">
        <stop offset="0%" stop-color="#fecdd3"/>
        <stop offset="40%" stop-color="#fb7185"/>
        <stop offset="85%" stop-color="#e11d48"/>
        <stop offset="100%" stop-color="#9f1239"/>
      </radialGradient>
      <linearGradient id="h_rim" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#ffe4e6"/>
        <stop offset="55%" stop-color="#be123c"/>
        <stop offset="100%" stop-color="#881337"/>
      </linearGradient>
    </defs>
    <path d="M32 56 C14 44 6 33 6 22 C6 13 13 7 21 7 C26.5 7 30.2 10 32 14 C33.8 10 37.5 7 43 7 C51 7 58 13 58 22 C58 33 50 44 32 56 Z" fill="url(#h_fill)" stroke="url(#h_rim)" stroke-width="2.6" stroke-linejoin="round"/>
    <ellipse cx="20" cy="18.5" rx="6.2" ry="3.5" transform="rotate(-28 20 18.5)" fill="#ffffff" opacity="0.78"/>
    <circle cx="45" cy="24" r="2.2" fill="#ffe4e6" opacity="0.72"/>
  </svg>`,

  cloud: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <defs>
      <linearGradient id="cl_fill" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="65%" stop-color="#e0f2fe"/>
        <stop offset="100%" stop-color="#bae6fd"/>
      </linearGradient>
      <linearGradient id="cl_rim" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#7dd3fc"/>
        <stop offset="100%" stop-color="#0284c7"/>
      </linearGradient>
    </defs>
    <path d="M18 48 H48 A11 11 0 0 0 49 26.2 A15 15 0 0 0 20.5 22.5 A12 12 0 0 0 18 48 Z" fill="url(#cl_fill)" stroke="url(#cl_rim)" stroke-width="2.8" stroke-linejoin="round"/>
    <path d="M23 22 A12 12 0 0 1 42 19" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity="0.9"/>
    <circle cx="26" cy="35" r="2.4" fill="#0369a1"/>
    <circle cx="38" cy="35" r="2.4" fill="#0369a1"/>
    <circle cx="26.8" cy="34.1" r="0.8" fill="#ffffff"/>
    <circle cx="38.8" cy="34.1" r="0.8" fill="#ffffff"/>
    <ellipse cx="21" cy="39" rx="3" ry="1.7" fill="#f472b6" opacity="0.75"/>
    <ellipse cx="43" cy="39" rx="3" ry="1.7" fill="#f472b6" opacity="0.75"/>
    <path d="M29 38 Q32 42 35 38" fill="none" stroke="#0284c7" stroke-width="2.1" stroke-linecap="round"/>
  </svg>`,

  boba: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <defs>
      <linearGradient id="bb_cup" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#fef3c7"/>
        <stop offset="45%" stop-color="#fde68a"/>
        <stop offset="100%" stop-color="#f59e0b"/>
      </linearGradient>
      <linearGradient id="bb_tea" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fbbf24"/>
        <stop offset="100%" stop-color="#b45309"/>
      </linearGradient>
      <linearGradient id="bb_straw" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#f9a8d4"/>
        <stop offset="50%" stop-color="#f472b6"/>
        <stop offset="100%" stop-color="#be185d"/>
      </linearGradient>
    </defs>
    <rect x="31" y="4" width="6" height="16" rx="2" transform="rotate(10 34 12)" fill="url(#bb_straw)" stroke="#9d174d" stroke-width="1.8"/>
    <path d="M16 20 H48 L44 56 Q43.5 59 40 59 H24 Q20.5 59 20 56 Z" fill="url(#bb_cup)" stroke="#92400e" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M17.5 30 Q26 26 32 30 T46.5 30 L44 55 Q43.5 58 40 58 H24 Q20.5 58 20 55 Z" fill="url(#bb_tea)" opacity="0.72"/>
    <path d="M20 24 L22.5 54" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity="0.65"/>
    <rect x="13" y="16" width="38" height="6" rx="3" fill="#fffbeb" stroke="#92400e" stroke-width="2.4"/>
    <circle cx="25" cy="52" r="3.4" fill="#291408"/>
    <circle cx="32" cy="53" r="3.4" fill="#291408"/>
    <circle cx="39" cy="52" r="3.4" fill="#291408"/>
    <circle cx="28.5" cy="46.5" r="3.2" fill="#291408"/>
    <circle cx="35.5" cy="46.5" r="3.2" fill="#291408"/>
    <circle cx="24" cy="50.8" r="0.9" fill="#fef3c7" opacity="0.6"/>
    <circle cx="31" cy="51.8" r="0.9" fill="#fef3c7" opacity="0.6"/>
    <circle cx="38" cy="50.8" r="0.9" fill="#fef3c7" opacity="0.6"/>
    <circle cx="26" cy="35" r="2.2" fill="#451a03"/>
    <circle cx="38" cy="35" r="2.2" fill="#451a03"/>
    <path d="M29 38 Q32 41 35 38" fill="none" stroke="#78350f" stroke-width="2" stroke-linecap="round"/>
  </svg>`,

  cookie: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <defs>
      <radialGradient id="ck_fill" cx="35%" cy="30%" r="68%">
        <stop offset="0%" stop-color="#fde68a"/>
        <stop offset="48%" stop-color="#fbbf24"/>
        <stop offset="100%" stop-color="#b45309"/>
      </radialGradient>
      <linearGradient id="ck_rim" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fcd34d"/>
        <stop offset="100%" stop-color="#78350f"/>
      </linearGradient>
    </defs>
    <circle cx="32" cy="32" r="24" fill="url(#ck_fill)" stroke="url(#ck_rim)" stroke-width="2.8"/>
    <path d="M15 20 A20 20 0 0 1 42 14" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.55"/>
    <circle cx="22" cy="20" r="3.5" fill="#5c280a"/>
    <circle cx="42" cy="22" r="3.1" fill="#5c280a"/>
    <circle cx="46" cy="38" r="3.5" fill="#5c280a"/>
    <circle cx="19" cy="41" r="3.1" fill="#5c280a"/>
    <circle cx="33" cy="47" r="2.9" fill="#5c280a"/>
    <circle cx="26" cy="31" r="2.3" fill="#291408"/>
    <circle cx="38" cy="31" r="2.3" fill="#291408"/>
    <circle cx="26.8" cy="30.2" r="0.8" fill="#ffffff"/>
    <circle cx="38.8" cy="30.2" r="0.8" fill="#ffffff"/>
    <path d="M29 36 Q32 39.5 35 36" fill="none" stroke="#451a03" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`,

  crown: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <defs>
      <linearGradient id="cr_gold" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fef9c3"/>
        <stop offset="35%" stop-color="#facc15"/>
        <stop offset="75%" stop-color="#eab308"/>
        <stop offset="100%" stop-color="#a16207"/>
      </linearGradient>
      <linearGradient id="cr_band" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#ca8a04"/>
        <stop offset="40%" stop-color="#fde047"/>
        <stop offset="100%" stop-color="#a16207"/>
      </linearGradient>
      <radialGradient id="cr_ruby" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stop-color="#fecdd3"/>
        <stop offset="45%" stop-color="#f43f5e"/>
        <stop offset="100%" stop-color="#9f1239"/>
      </radialGradient>
      <radialGradient id="cr_sap" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stop-color="#e0f2fe"/>
        <stop offset="45%" stop-color="#38bdf8"/>
        <stop offset="100%" stop-color="#0369a1"/>
      </radialGradient>
    </defs>
    <path d="M8 46 L12 18 L24 30 L32 12 L40 30 L52 18 L56 46 Z" fill="url(#cr_gold)" stroke="#92400e" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M13 22 L24 32 L32 15" fill="none" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round" opacity="0.65"/>
    <rect x="8" y="45" width="48" height="8" rx="3" fill="url(#cr_band)" stroke="#92400e" stroke-width="2.6"/>
    <circle cx="32" cy="11" r="3.8" fill="#fef9c3" stroke="#92400e" stroke-width="1.8"/>
    <circle cx="12" cy="17" r="3.1" fill="#fef9c3" stroke="#92400e" stroke-width="1.8"/>
    <circle cx="52" cy="17" r="3.1" fill="#fef9c3" stroke="#92400e" stroke-width="1.8"/>
    <circle cx="32" cy="38" r="4.2" fill="url(#cr_ruby)" stroke="#881337" stroke-width="1.2"/>
    <circle cx="20" cy="39" r="3.2" fill="url(#cr_sap)" stroke="#075985" stroke-width="1.2"/>
    <circle cx="44" cy="39" r="3.2" fill="url(#cr_sap)" stroke="#075985" stroke-width="1.2"/>
  </svg>`,

  sakura: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <defs>
      <radialGradient id="sk_petal" cx="50%" cy="35%" r="65%">
        <stop offset="0%" stop-color="#fff1f2"/>
        <stop offset="55%" stop-color="#fbcfe8"/>
        <stop offset="100%" stop-color="#f472b6"/>
      </radialGradient>
      <radialGradient id="sk_core" cx="35%" cy="35%" r="65%">
        <stop offset="0%" stop-color="#fef9c3"/>
        <stop offset="55%" stop-color="#fde047"/>
        <stop offset="100%" stop-color="#d97706"/>
      </radialGradient>
    </defs>
    <g fill="url(#sk_petal)" stroke="#db2777" stroke-width="2" stroke-linejoin="round">
      <path d="M32 30 C25 18 26 8 32 6 C38 8 39 18 32 30 Z"/>
      <path d="M32 30 C44 22 54 23 58 29 C55 35 45 36 32 30 Z"/>
      <path d="M32 30 C42 40 46 50 42 56 C36 55 32 45 32 30 Z"/>
      <path d="M32 30 C22 40 18 50 22 56 C28 55 32 45 32 30 Z"/>
      <path d="M32 30 C20 22 10 23 6 29 C9 35 19 36 32 30 Z"/>
    </g>
    <circle cx="32" cy="31" r="5.6" fill="url(#sk_core)" stroke="#b45309" stroke-width="1.8"/>
  </svg>`,

  paw: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <defs>
      <radialGradient id="pw_pad" cx="38%" cy="32%" r="68%">
        <stop offset="0%" stop-color="#fce7f3"/>
        <stop offset="50%" stop-color="#f9a8d4"/>
        <stop offset="100%" stop-color="#ec4899"/>
      </radialGradient>
      <radialGradient id="pw_toe" cx="38%" cy="32%" r="68%">
        <stop offset="0%" stop-color="#fff1f2"/>
        <stop offset="55%" stop-color="#fbcfe8"/>
        <stop offset="100%" stop-color="#f472b6"/>
      </radialGradient>
    </defs>
    <ellipse cx="32" cy="41" rx="14" ry="11" fill="url(#pw_pad)" stroke="#be185d" stroke-width="2.4"/>
    <ellipse cx="27" cy="37" rx="5.5" ry="2.6" transform="rotate(-18 27 37)" fill="#ffffff" opacity="0.55"/>
    <circle cx="17" cy="26" r="6" fill="url(#pw_toe)" stroke="#be185d" stroke-width="2.2"/>
    <circle cx="27" cy="18" r="6" fill="url(#pw_toe)" stroke="#be185d" stroke-width="2.2"/>
    <circle cx="39" cy="18" r="6" fill="url(#pw_toe)" stroke="#be185d" stroke-width="2.2"/>
    <circle cx="48" cy="26" r="6" fill="url(#pw_toe)" stroke="#be185d" stroke-width="2.2"/>
  </svg>`,

  pixel_cat: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <defs>
      <linearGradient id="pc_fur" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#ffedd5"/>
        <stop offset="48%" stop-color="#fdba74"/>
        <stop offset="100%" stop-color="#ea580c"/>
      </linearGradient>
      <linearGradient id="pc_rim" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fed7aa"/>
        <stop offset="100%" stop-color="#9a3412"/>
      </linearGradient>
    </defs>
    <rect x="10" y="10" width="12" height="15" rx="4" fill="#fb923c" stroke="#9a3412" stroke-width="2.2"/>
    <rect x="42" y="10" width="12" height="15" rx="4" fill="#fb923c" stroke="#9a3412" stroke-width="2.2"/>
    <rect x="10" y="18" width="44" height="32" rx="11" fill="url(#pc_fur)" stroke="url(#pc_rim)" stroke-width="2.5"/>
    <path d="M18 22 H46" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.65"/>
    <circle cx="23" cy="33" r="3.4" fill="#0f172a"/>
    <circle cx="41" cy="33" r="3.4" fill="#0f172a"/>
    <circle cx="24.2" cy="31.8" r="1.2" fill="#ffffff"/>
    <circle cx="42.2" cy="31.8" r="1.2" fill="#ffffff"/>
    <ellipse cx="32" cy="38" rx="3.4" ry="2.2" fill="#ec4899"/>
    <rect x="17" y="49" width="10" height="7" rx="3.5" fill="#fb923c" stroke="#9a3412" stroke-width="2"/>
    <rect x="37" y="49" width="10" height="7" rx="3.5" fill="#fb923c" stroke="#9a3412" stroke-width="2"/>
  </svg>`,

  pixel_slime: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <defs>
      <radialGradient id="ps_gel" cx="35%" cy="28%" r="70%">
        <stop offset="0%" stop-color="#e0f2fe"/>
        <stop offset="35%" stop-color="#38bdf8"/>
        <stop offset="80%" stop-color="#0284c7"/>
        <stop offset="100%" stop-color="#075985"/>
      </radialGradient>
      <linearGradient id="ps_rim" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#bae6fd"/>
        <stop offset="100%" stop-color="#0c4a6e"/>
      </linearGradient>
    </defs>
    <path d="M10 42 C10 22 20 12 32 12 C44 12 54 22 54 42 C54 50 46 54 32 54 C18 54 10 50 10 42 Z" fill="url(#ps_gel)" stroke="url(#ps_rim)" stroke-width="2.5"/>
    <ellipse cx="23" cy="23" rx="6.5" ry="3.4" transform="rotate(-24 23 23)" fill="#ffffff" opacity="0.8"/>
    <circle cx="24" cy="37" r="3.4" fill="#0f172a"/>
    <circle cx="40" cy="37" r="3.4" fill="#0f172a"/>
    <circle cx="25.1" cy="35.8" r="1.2" fill="#ffffff"/>
    <circle cx="41.1" cy="35.8" r="1.2" fill="#ffffff"/>
    <path d="M28 43 Q32 46.5 36 43" fill="none" stroke="#f472b6" stroke-width="2.4" stroke-linecap="round"/>
  </svg>`,

  pixel_star: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <defs>
      <radialGradient id="pst_fill" cx="36%" cy="28%" r="70%">
        <stop offset="0%" stop-color="#fef9c3"/>
        <stop offset="45%" stop-color="#facc15"/>
        <stop offset="100%" stop-color="#ca8a04"/>
      </radialGradient>
      <linearGradient id="pst_rim" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fef08a"/>
        <stop offset="100%" stop-color="#854d0e"/>
      </linearGradient>
    </defs>
    <path d="M32 6 C35 6 38 16 40 21 C45 22 56 23 57 26 C58 29 49 36 46 39 C47 44 50 54 47 56 C44 58 36 50 32 48 C28 50 20 58 17 56 C14 54 17 44 18 39 C15 36 6 29 7 26 C8 23 19 22 24 21 C26 16 29 6 32 6 Z" fill="url(#pst_fill)" stroke="url(#pst_rim)" stroke-width="2.4" stroke-linejoin="round"/>
    <ellipse cx="26" cy="21" rx="4" ry="2.2" transform="rotate(-25 26 21)" fill="#ffffff" opacity="0.7"/>
    <circle cx="26" cy="32" r="2.6" fill="#451a03"/>
    <circle cx="38" cy="32" r="2.6" fill="#451a03"/>
    <circle cx="26.8" cy="31" r="0.9" fill="#ffffff"/>
    <circle cx="38.8" cy="31" r="0.9" fill="#ffffff"/>
  </svg>`,

  planet: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <defs>
      <radialGradient id="pl_orb" cx="34%" cy="28%" r="68%">
        <stop offset="0%" stop-color="#ddd6fe"/>
        <stop offset="45%" stop-color="#8b5cf6"/>
        <stop offset="85%" stop-color="#5b21b6"/>
        <stop offset="100%" stop-color="#3b0764"/>
      </radialGradient>
      <linearGradient id="pl_ring" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#38bdf8"/>
        <stop offset="50%" stop-color="#e0f2fe"/>
        <stop offset="100%" stop-color="#f472b6"/>
      </linearGradient>
    </defs>
    <ellipse cx="32" cy="34" rx="28" ry="10" transform="rotate(-18 32 34)" fill="none" stroke="url(#pl_ring)" stroke-width="4.2" opacity="0.72"/>
    <circle cx="32" cy="32" r="17" fill="url(#pl_orb)" stroke="#4c1d95" stroke-width="2.4"/>
    <path d="M19 26 Q32 20 45 26" fill="none" stroke="#e9d5ff" stroke-width="2.6" opacity="0.75"/>
    <path d="M17 36 Q32 42 47 36" fill="none" stroke="#f9a8d4" stroke-width="2.6" opacity="0.75"/>
    <ellipse cx="25" cy="22" rx="4.5" ry="2.2" transform="rotate(-30 25 22)" fill="#ffffff" opacity="0.65"/>
    <path d="M6 42 Q32 49 58 26" fill="none" stroke="url(#pl_ring)" stroke-width="3.6" stroke-linecap="round"/>
  </svg>`,

  rocket: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <defs>
      <linearGradient id="rk_hull" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="55%" stop-color="#e2e8f0"/>
        <stop offset="100%" stop-color="#94a3b8"/>
      </linearGradient>
      <linearGradient id="rk_cone" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fda4af"/>
        <stop offset="50%" stop-color="#f43f5e"/>
        <stop offset="100%" stop-color="#9f1239"/>
      </linearGradient>
      <radialGradient id="rk_win" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stop-color="#e0f2fe"/>
        <stop offset="55%" stop-color="#38bdf8"/>
        <stop offset="100%" stop-color="#0369a1"/>
      </radialGradient>
      <linearGradient id="rk_flame" x1="100%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#fef08a"/>
        <stop offset="55%" stop-color="#fb923c"/>
        <stop offset="100%" stop-color="#ef4444"/>
      </linearGradient>
    </defs>
    <path d="M18 46 L8 56 L22 50 Z" fill="url(#rk_flame)"/>
    <path d="M22 42 L13 51 L26 46 Z" fill="#fef08a"/>
    <path d="M48 16 C40 16 28 24 20 34 L30 44 C40 36 48 24 48 16 Z" fill="url(#rk_hull)" stroke="#334155" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M48 16 C44 16 40 18 37 21 L43 27 C46 24 48 20 48 16 Z" fill="url(#rk_cone)"/>
    <path d="M20 34 L12 36 L19 43 Z" fill="#38bdf8" stroke="#0369a1" stroke-width="2" stroke-linejoin="round"/>
    <path d="M30 44 L28 52 L21 45 Z" fill="#38bdf8" stroke="#0369a1" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="34" cy="30" r="4.8" fill="url(#rk_win)" stroke="#0f172a" stroke-width="2.1"/>
  </svg>`,

  sparkle: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <defs>
      <radialGradient id="sp_glow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="45%" stop-color="#fef08a"/>
        <stop offset="100%" stop-color="#f59e0b"/>
      </radialGradient>
      <linearGradient id="sp_rim" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fef9c3"/>
        <stop offset="100%" stop-color="#d97706"/>
      </linearGradient>
    </defs>
    <path d="M32 4 Q35 28 60 32 Q35 36 32 60 Q29 36 4 32 Q29 28 32 4 Z" fill="url(#sp_glow)" stroke="url(#sp_rim)" stroke-width="2.2" stroke-linejoin="round"/>
    <circle cx="32" cy="32" r="5.5" fill="#ffffff"/>
  </svg>`
};

const spriteDataUrlCache = new Map<VfxSpriteKey, string>();
const spriteImageCache = new Map<VfxSpriteKey, HTMLImageElement>();

export function getVfxSpriteDataUrl(key: VfxSpriteKey): string {
  const safeKey: VfxSpriteKey = key in RAW_SVG_SPRITES ? key : 'sparkle';
  const cached = spriteDataUrlCache.get(safeKey);
  if (cached) return cached;
  const encoded = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(RAW_SVG_SPRITES[safeKey])}`;
  spriteDataUrlCache.set(safeKey, encoded);
  return encoded;
}

export function getVfxSpriteImage(key: VfxSpriteKey): HTMLImageElement | null {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;
  const safeKey: VfxSpriteKey = key in RAW_SVG_SPRITES ? key : 'sparkle';
  let img = spriteImageCache.get(safeKey);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = getVfxSpriteDataUrl(safeKey);
    spriteImageCache.set(safeKey, img);
  }
  if (img.complete && img.naturalWidth > 0) {
    return img;
  }
  return null;
}

export function preloadVfxSprites(keys: VfxSpriteKey[] = VFX_SPRITE_KEYS): void {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return;
  for (const key of keys) {
    getVfxSpriteImage(key);
  }
}

// ─── Procedural Offline WebAudio Chime Synth ────────────────────────────────

let sharedAudioCtx: AudioContext | null = null;

function getAudioContextSafe(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

interface ChimeNote {
  freq: number;
  offset: number;
  duration: number;
  type: OscillatorType;
  gainScale?: number;
}

const CHIME_MOTIFS: Record<VfxChimeKind, ChimeNote[]> = {
  ac: [
    { freq: 523.25, offset: 0.0, duration: 0.2, type: 'triangle', gainScale: 0.85 },
    { freq: 659.25, offset: 0.07, duration: 0.22, type: 'triangle', gainScale: 0.9 },
    { freq: 783.99, offset: 0.14, duration: 0.25, type: 'triangle', gainScale: 0.95 },
    { freq: 1046.5, offset: 0.22, duration: 0.42, type: 'sine', gainScale: 1.0 },
    { freq: 1318.5, offset: 0.3, duration: 0.45, type: 'sine', gainScale: 0.85 }
  ],
  streak: [
    { freq: 587.33, offset: 0.0, duration: 0.16, type: 'triangle', gainScale: 0.8 },
    { freq: 880.0, offset: 0.08, duration: 0.2, type: 'triangle', gainScale: 0.9 },
    { freq: 1174.66, offset: 0.16, duration: 0.32, type: 'sine', gainScale: 1.0 },
    { freq: 1479.98, offset: 0.24, duration: 0.4, type: 'sine', gainScale: 0.85 }
  ],
  rank: [
    { freq: 392.0, offset: 0.0, duration: 0.22, type: 'triangle', gainScale: 0.75 },
    { freq: 523.25, offset: 0.09, duration: 0.25, type: 'triangle', gainScale: 0.85 },
    { freq: 659.25, offset: 0.18, duration: 0.28, type: 'triangle', gainScale: 0.95 },
    { freq: 1046.5, offset: 0.28, duration: 0.55, type: 'sine', gainScale: 1.0 }
  ],
  gacha: [
    { freq: 739.99, offset: 0.0, duration: 0.18, type: 'sine', gainScale: 0.8 },
    { freq: 880.0, offset: 0.06, duration: 0.2, type: 'sine', gainScale: 0.85 },
    { freq: 1108.73, offset: 0.12, duration: 0.22, type: 'sine', gainScale: 0.95 },
    { freq: 1318.51, offset: 0.19, duration: 0.28, type: 'triangle', gainScale: 0.9 },
    { freq: 1760.0, offset: 0.27, duration: 0.42, type: 'sine', gainScale: 0.85 }
  ],
  cheer: [
    { freq: 783.99, offset: 0.0, duration: 0.12, type: 'sine', gainScale: 0.7 },
    { freq: 987.77, offset: 0.06, duration: 0.14, type: 'sine', gainScale: 0.75 },
    { freq: 1174.66, offset: 0.12, duration: 0.2, type: 'triangle', gainScale: 0.75 }
  ],
  click: [
    { freq: 880.0, offset: 0.0, duration: 0.05, type: 'sine', gainScale: 0.38 },
    { freq: 1318.5, offset: 0.02, duration: 0.045, type: 'sine', gainScale: 0.25 }
  ]
};

export function playVfxChime(kind: VfxChimeKind, volumePct: number): void {
  const clampedVol = Math.max(0, Math.min(100, Number(volumePct) || 0));
  if (clampedVol <= 0) return;

  const ctx = getAudioContextSafe();
  if (!ctx) return;

  try {
    const now = ctx.currentTime + 0.005;
    const masterGain = (clampedVol / 100) * 0.14;
    const notes = CHIME_MOTIFS[kind] || CHIME_MOTIFS.cheer;

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = note.type;
      osc.frequency.setValueAtTime(note.freq, now + note.offset);

      const peak = Math.max(0.0005, masterGain * (note.gainScale ?? 1));
      gain.gain.setValueAtTime(0.0001, now + note.offset);
      gain.gain.exponentialRampToValueAtTime(peak, now + note.offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.offset + note.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.offset);
      osc.stop(now + note.offset + note.duration + 0.02);
    }
  } catch {
    // silently ignore blocked autoplay or hardware errors
  }
}
