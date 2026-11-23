export type ThemeMode = 'dark' | 'light' | 'cozy' | 'custom';
export type CustomThemeBaseMode = 'dark' | 'light' | 'cozy';
export type CustomThemeRadiusPreset = 'sharp' | 'modern' | 'bento';
export type CustomThemeFontPreset = 'inter' | 'cozy' | 'mono';
export type CustomThemeBgPattern = 'solid' | 'dots' | 'grid';
export type CustomThemeCardStyle = 'flat' | 'glass' | 'sticker';
export type CustomThemeButtonStyle = 'flat' | 'clay';

export type CelebrationEffect =
  | 'medal3d'
  | 'holoCard3d'
  | 'cubeBurst3d'
  | 'warpPortal3d'
  | 'supernova3d'
  | 'cyberStrike3d'
  | 'none';
export type Celebration3DEffect = CelebrationEffect;
export type CelebrationColorMode = 'auto' | 'custom';
export type CelebrationIntensity = 'light' | 'medium' | 'burst';
export type CelebrationSpeed = 'fast' | 'normal' | 'cinematic';
export type CelebrationIcon = 'trophy' | 'star' | 'crown' | 'flame' | 'code' | 'bolt';
export type Ui3DLevel = 'off' | 'subtle' | 'full';

export interface Celebration3DConfig {
  effect: CelebrationEffect;
  colorMode: CelebrationColorMode;
  primaryColor: string;
  glowColor: string;
  intensity: CelebrationIntensity;
  speed: CelebrationSpeed;
  label: string;
  icon: CelebrationIcon;
  soundEnabled: boolean;
}

export interface CustomThemeConfig {
  name: string;
  baseMode: CustomThemeBaseMode;
  primary: string;
  bgApp: string;
  bgSurface: string;
  textMain: string;
  bentoStrawberry?: string;
  bentoMatcha?: string;
  bentoButter?: string;
  bentoTaro?: string;
  radiusPreset: CustomThemeRadiusPreset;
  fontPreset: CustomThemeFontPreset;
  bgPattern: CustomThemeBgPattern;
  cardStyle: CustomThemeCardStyle;
  buttonStyle: CustomThemeButtonStyle;
}

export interface SchoolThemeConfig {
  schoolDefaultTheme: ThemeMode;
  schoolCustomTheme: CustomThemeConfig | null;
  allowStudentCustomTheme: boolean;
  schoolCelebration3d?: Celebration3DConfig | null;
  schoolUi3dLevel?: Ui3DLevel;
}

export interface UserThemePreference {
  themeMode: ThemeMode;
  customTheme: CustomThemeConfig | null;
  celebration3d?: Celebration3DConfig | null;
  ui3dLevel?: Ui3DLevel;
  updatedAt?: string;
}

export interface ThemeConfigApiResponse extends SchoolThemeConfig {
  userPreference: UserThemePreference | null;
}

const HEX_6_RE = /^#[0-9a-fA-F]{6}$/;

export const VALID_THEME_MODES: ReadonlyArray<ThemeMode> = ['dark', 'light', 'cozy', 'custom'];
export const VALID_BASE_MODES: ReadonlyArray<CustomThemeBaseMode> = ['dark', 'light', 'cozy'];
export const VALID_RADIUS_PRESETS: ReadonlyArray<CustomThemeRadiusPreset> = ['sharp', 'modern', 'bento'];
export const VALID_FONT_PRESETS: ReadonlyArray<CustomThemeFontPreset> = ['inter', 'cozy', 'mono'];
export const VALID_BG_PATTERNS: ReadonlyArray<CustomThemeBgPattern> = ['solid', 'dots', 'grid'];
export const VALID_CARD_STYLES: ReadonlyArray<CustomThemeCardStyle> = ['flat', 'glass', 'sticker'];
export const VALID_BUTTON_STYLES: ReadonlyArray<CustomThemeButtonStyle> = ['flat', 'clay'];

export const CURATED_THEME_PRESETS: ReadonlyArray<CustomThemeConfig> = [
  {
    name: 'Midnight Neon',
    baseMode: 'dark',
    primary: '#8b5cf6',
    bgApp: '#070a14',
    bgSurface: '#101729',
    textMain: '#f1f5f9',
    radiusPreset: 'modern',
    fontPreset: 'inter',
    bgPattern: 'grid',
    cardStyle: 'glass',
    buttonStyle: 'flat',
  },
  {
    name: 'Sakura Stationery',
    baseMode: 'cozy',
    primary: '#b4436c',
    bgApp: '#fffaf7',
    bgSurface: '#ffffff',
    textMain: '#3d2c2e',
    bentoStrawberry: '#fce0e8',
    bentoMatcha: '#def5e8',
    bentoButter: '#fef2cc',
    bentoTaro: '#ece0fb',
    radiusPreset: 'bento',
    fontPreset: 'cozy',
    bgPattern: 'dots',
    cardStyle: 'sticker',
    buttonStyle: 'clay',
  },
  {
    name: 'Matcha Latte',
    baseMode: 'cozy',
    primary: '#237a57',
    bgApp: '#fafcf7',
    bgSurface: '#ffffff',
    textMain: '#26382f',
    bentoStrawberry: '#fae2e4',
    bentoMatcha: '#daf3e3',
    bentoButter: '#fbf0c4',
    bentoTaro: '#e8e0f7',
    radiusPreset: 'bento',
    fontPreset: 'cozy',
    bgPattern: 'dots',
    cardStyle: 'sticker',
    buttonStyle: 'clay',
  },
  {
    name: 'Ocean Breeze',
    baseMode: 'light',
    primary: '#0284c7',
    bgApp: '#f0f8ff',
    bgSurface: '#ffffff',
    textMain: '#0f2942',
    radiusPreset: 'modern',
    fontPreset: 'inter',
    bgPattern: 'solid',
    cardStyle: 'flat',
    buttonStyle: 'flat',
  },
  {
    name: 'Cyber Emerald',
    baseMode: 'dark',
    primary: '#10b981',
    bgApp: '#06110e',
    bgSurface: '#0c1f1a',
    textMain: '#e6fff5',
    radiusPreset: 'sharp',
    fontPreset: 'mono',
    bgPattern: 'grid',
    cardStyle: 'glass',
    buttonStyle: 'flat',
  },
  {
    name: 'Sunset Clay',
    baseMode: 'cozy',
    primary: '#c2572d',
    bgApp: '#fff9f2',
    bgSurface: '#ffffff',
    textMain: '#3d2920',
    bentoStrawberry: '#fbdcd5',
    bentoMatcha: '#dff2e3',
    bentoButter: '#feecc4',
    bentoTaro: '#ebdcf7',
    radiusPreset: 'bento',
    fontPreset: 'cozy',
    bgPattern: 'dots',
    cardStyle: 'sticker',
    buttonStyle: 'clay',
  },
];

export const DEFAULT_CUSTOM_THEME: CustomThemeConfig = {
  ...CURATED_THEME_PRESETS[0],
};

export const DEFAULT_SCHOOL_THEME_CONFIG: SchoolThemeConfig = {
  schoolDefaultTheme: 'dark',
  schoolCustomTheme: null,
  allowStudentCustomTheme: true,
};

export function isValidHex(value: unknown): value is string {
  return typeof value === 'string' && HEX_6_RE.test(value.trim());
}

export function normalizeHex(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (HEX_6_RE.test(trimmed)) return trimmed.toLowerCase();
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) return `#${trimmed.toLowerCase()}`;
  return fallback;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = normalizeHex(hex, '#000000').slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
  );
}

export function mixHex(hexA: string, hexB: string, weightA: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weightA));
  return rgbToHex(
    a.r * w + b.r * (1 - w),
    a.g * w + b.g * (1 - w),
    a.b * w + b.b * (1 - w)
  );
}

export function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${Number(a.toFixed(3))})`;
}

/** WCAG 2.1 relative luminance (0 = black, 1 = white) */
export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const [rs, gs, bs] = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

/** Exact WCAG 2.1 contrast ratio (1..21) */
export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

/** Returns high-contrast readable foreground color on any background hex */
export function getReadableOnColor(bgHex: string): '#ffffff' | '#1e1b18' {
  const onWhite = getContrastRatio('#ffffff', bgHex);
  const onDark = getContrastRatio('#1e1b18', bgHex);
  return onWhite >= onDark ? '#ffffff' : '#1e1b18';
}

/** Automatically adjusts textMain so contrast >= 4.5:1 against BOTH bgApp and bgSurface */
export function autoFixContrast(config: CustomThemeConfig): CustomThemeConfig {
  const ratioApp = getContrastRatio(config.textMain, config.bgApp);
  const ratioSurf = getContrastRatio(config.textMain, config.bgSurface);
  if (ratioApp >= 4.5 && ratioSurf >= 4.5) {
    return config;
  }

  const avgLum = (getRelativeLuminance(config.bgApp) + getRelativeLuminance(config.bgSurface)) / 2;
  const targetInk = avgLum < 0.42
    ? '#f8fafc'
    : config.baseMode === 'cozy'
      ? '#382f29'
      : '#0f172a';

  // Try preserving user's hue first by mixing towards targetInk until >= 7.0:1 (or at least >= 4.5:1)
  let candidate = targetInk;
  for (let step = 1; step <= 10; step++) {
    const mixed = mixHex(targetInk, config.textMain, step / 10);
    if (
      getContrastRatio(mixed, config.bgApp) >= 5.5 &&
      getContrastRatio(mixed, config.bgSurface) >= 5.5
    ) {
      candidate = mixed;
      break;
    }
  }

  return {
    ...config,
    textMain: candidate,
  };
}

export function sanitizeThemeName(raw: unknown, fallback = 'Theme Tùy Chỉnh'): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .replace(/[<>;{}]/g, '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, 48);
  return cleaned || fallback;
}

/** Defensive client-side validator matching server themeStore.cjs rules */
export function sanitizeCustomTheme(raw: unknown): CustomThemeConfig | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  if (
    !isValidHex(obj.primary) ||
    !isValidHex(obj.bgApp) ||
    !isValidHex(obj.bgSurface) ||
    !isValidHex(obj.textMain)
  ) {
    return null;
  }

  const baseMode = VALID_BASE_MODES.includes(obj.baseMode as CustomThemeBaseMode)
    ? (obj.baseMode as CustomThemeBaseMode)
    : 'dark';
  const radiusPreset = VALID_RADIUS_PRESETS.includes(obj.radiusPreset as CustomThemeRadiusPreset)
    ? (obj.radiusPreset as CustomThemeRadiusPreset)
    : baseMode === 'cozy'
      ? 'bento'
      : 'modern';
  const fontPreset = VALID_FONT_PRESETS.includes(obj.fontPreset as CustomThemeFontPreset)
    ? (obj.fontPreset as CustomThemeFontPreset)
    : baseMode === 'cozy'
      ? 'cozy'
      : 'inter';
  const bgPattern = VALID_BG_PATTERNS.includes(obj.bgPattern as CustomThemeBgPattern)
    ? (obj.bgPattern as CustomThemeBgPattern)
    : baseMode === 'cozy'
      ? 'dots'
      : 'solid';
  const cardStyle = VALID_CARD_STYLES.includes(obj.cardStyle as CustomThemeCardStyle)
    ? (obj.cardStyle as CustomThemeCardStyle)
    : baseMode === 'cozy'
      ? 'sticker'
      : baseMode === 'dark'
        ? 'glass'
        : 'flat';
  const buttonStyle = VALID_BUTTON_STYLES.includes(obj.buttonStyle as CustomThemeButtonStyle)
    ? (obj.buttonStyle as CustomThemeButtonStyle)
    : baseMode === 'cozy'
      ? 'clay'
      : 'flat';

  const result: CustomThemeConfig = {
    name: sanitizeThemeName(obj.name),
    baseMode,
    primary: obj.primary.trim().toLowerCase(),
    bgApp: obj.bgApp.trim().toLowerCase(),
    bgSurface: obj.bgSurface.trim().toLowerCase(),
    textMain: obj.textMain.trim().toLowerCase(),
    radiusPreset,
    fontPreset,
    bgPattern,
    cardStyle,
    buttonStyle,
  };

  if (isValidHex(obj.bentoStrawberry)) result.bentoStrawberry = obj.bentoStrawberry.trim().toLowerCase();
  if (isValidHex(obj.bentoMatcha)) result.bentoMatcha = obj.bentoMatcha.trim().toLowerCase();
  if (isValidHex(obj.bentoButter)) result.bentoButter = obj.bentoButter.trim().toLowerCase();
  if (isValidHex(obj.bentoTaro)) result.bentoTaro = obj.bentoTaro.trim().toLowerCase();

  return result;
}

const FONT_STACKS: Record<CustomThemeFontPreset, { sans: string; display: string }> = {
  inter: {
    sans: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    display: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  },
  cozy: {
    sans: "'Nunito', 'Quicksand', 'SF Pro Rounded', 'Segoe UI Rounded', ui-rounded, 'Segoe UI', system-ui, sans-serif",
    display: "'Quicksand', 'Nunito', 'SF Pro Rounded', 'Segoe UI Rounded', ui-rounded, system-ui, sans-serif",
  },
  mono: {
    sans: "'JetBrains Mono', 'Inter', Consolas, monospace",
    display: "'JetBrains Mono', 'Inter', Consolas, monospace",
  },
};

const RADIUS_SCALES: Record<
  CustomThemeRadiusPreset,
  { xs: string; sm: string; md: string; lg: string; xl: string }
> = {
  sharp: { xs: '2px', sm: '4px', md: '6px', lg: '8px', xl: '10px' },
  modern: { xs: '4px', sm: '6px', md: '10px', lg: '14px', xl: '18px' },
  bento: { xs: '10px', sm: '14px', md: '20px', lg: '24px', xl: '28px' },
};

/**
 * Derives the complete, WCAG AA–aware CSS variable map for a CustomThemeConfig.
 * Every value is derived strictly from validated #RRGGBB colors & allowlisted presets.
 */
export function computeCustomThemeCssVars(config: CustomThemeConfig): Record<string, string> {
  const surfaceLum = getRelativeLuminance(config.bgSurface);
  const isDarkSurface = surfaceLum < 0.35;

  const bgElevated = isDarkSurface
    ? mixHex('#ffffff', config.bgSurface, 0.06)
    : mixHex(config.bgApp, config.bgSurface, 0.55);
  const bgHover = isDarkSurface
    ? mixHex('#ffffff', config.bgSurface, 0.12)
    : mixHex(config.textMain, config.bgSurface, 0.07);
  const bgCode = isDarkSurface
    ? mixHex('#000000', config.bgApp, 0.25)
    : mixHex(config.textMain, config.bgApp, 0.04);

  const primaryHover = isDarkSurface
    ? mixHex('#000000', config.primary, 0.16)
    : mixHex('#000000', config.primary, 0.14);
  const primaryLight = isDarkSurface
    ? mixHex('#ffffff', config.primary, 0.24)
    : mixHex('#000000', config.primary, 0.08);
  const primaryOnText = getReadableOnColor(config.primary);

  const textSecondary = mixHex(config.textMain, config.bgSurface, isDarkSurface ? 0.72 : 0.78);
  const textMuted = mixHex(config.textMain, config.bgSurface, isDarkSurface ? 0.56 : 0.64);

  const borderSubtle = hexToRgba(config.textMain, isDarkSurface ? 0.12 : 0.11);
  const borderMedium = hexToRgba(config.textMain, isDarkSurface ? 0.22 : 0.19);
  const borderStrong = hexToRgba(config.textMain, isDarkSurface ? 0.34 : 0.3);
  const borderColor = hexToRgba(config.textMain, isDarkSurface ? 0.16 : 0.15);

  const fonts = FONT_STACKS[config.fontPreset] || FONT_STACKS.inter;
  const radii = RADIUS_SCALES[config.radiusPreset] || RADIUS_SCALES.modern;

  const strawberry = config.bentoStrawberry || (isDarkSurface ? '#3a1e2a' : '#fce0e8');
  const matcha = config.bentoMatcha || (isDarkSurface ? '#183329' : '#def5e8');
  const butter = config.bentoButter || (isDarkSurface ? '#362d16' : '#fef2cc');
  const taro = config.bentoTaro || (isDarkSurface ? '#2b203d' : '#ece0fb');

  const patternDotColor = hexToRgba(config.textMain, isDarkSurface ? 0.14 : 0.12);
  const patternGridColor = hexToRgba(config.textMain, isDarkSurface ? 0.08 : 0.07);

  const vars: Record<string, string> = {
    '--bg-app': config.bgApp,
    '--bg-surface': config.bgSurface,
    '--bg-surface-elevated': bgElevated,
    '--bg-surface-hover': bgHover,
    '--bg-card': config.bgSurface,
    '--bg-code': bgCode,
    '--bg-glass': hexToRgba(config.bgSurface, isDarkSurface ? 0.86 : 0.92),
    '--bg-overlay': isDarkSurface ? 'rgba(4, 7, 14, 0.74)' : 'rgba(20, 24, 34, 0.46)',

    '--primary': config.primary,
    '--primary-hover': primaryHover,
    '--primary-light': primaryLight,
    '--primary-glow': hexToRgba(config.primary, isDarkSurface ? 0.3 : 0.2),
    '--primary-subtle': hexToRgba(config.primary, isDarkSurface ? 0.16 : 0.11),
    '--primary-on-text': primaryOnText,

    '--foreground': config.textMain,
    '--text-main': config.textMain,
    '--text-secondary': textSecondary,
    '--text-muted': textMuted,

    '--border-subtle': borderSubtle,
    '--border-medium': borderMedium,
    '--border-strong': borderStrong,
    '--border-color': borderColor,

    '--font-sans': fonts.sans,
    '--font-display': fonts.display,
    '--font-heading': fonts.display,
    '--font-mono': "'JetBrains Mono', 'Fira Code', Consolas, monospace",

    '--radius-xs': radii.xs,
    '--radius-sm': radii.sm,
    '--radius-md': radii.md,
    '--radius-lg': radii.lg,
    '--radius-xl': radii.xl,

    '--cozy-canvas': config.bgApp,
    '--cozy-strawberry': strawberry,
    '--cozy-matcha': matcha,
    '--cozy-butter': butter,
    '--cozy-taro': taro,

    '--custom-pattern-dot': patternDotColor,
    '--custom-pattern-grid': patternGridColor,

    // Adaptive status & medal contrast tokens matching surface lightness
    '--accent-cyan': isDarkSurface ? '#22d3ee' : '#0e7490',
    '--accent-emerald': isDarkSurface ? '#34d399' : '#047857',
    '--accent-amber': isDarkSurface ? '#fbbf24' : '#92400e',
    '--accent-rose': isDarkSurface ? '#fb7185' : '#be123c',
    '--accent-purple': isDarkSurface ? '#c084fc' : '#6d28d9',

    '--status-ac-bg': isDarkSurface ? 'rgba(16, 185, 129, 0.16)' : 'rgba(16, 185, 129, 0.14)',
    '--status-ac-text': isDarkSurface ? '#34d399' : '#047857',
    '--status-ac-border': isDarkSurface ? 'rgba(52, 211, 153, 0.35)' : 'rgba(4, 120, 87, 0.32)',

    '--status-wa-bg': isDarkSurface ? 'rgba(244, 63, 94, 0.16)' : 'rgba(244, 63, 94, 0.12)',
    '--status-wa-text': isDarkSurface ? '#fb7185' : '#be123c',
    '--status-wa-border': isDarkSurface ? 'rgba(251, 113, 133, 0.35)' : 'rgba(190, 18, 60, 0.3)',

    '--status-tle-bg': isDarkSurface ? 'rgba(245, 158, 11, 0.16)' : 'rgba(245, 158, 11, 0.14)',
    '--status-tle-text': isDarkSurface ? '#fbbf24' : '#92400e',
    '--status-tle-border': isDarkSurface ? 'rgba(251, 191, 36, 0.35)' : 'rgba(146, 64, 14, 0.32)',

    '--status-re-bg': isDarkSurface ? 'rgba(168, 85, 247, 0.16)' : 'rgba(147, 51, 234, 0.12)',
    '--status-re-text': isDarkSurface ? '#c084fc' : '#6d28d9',
    '--status-re-border': isDarkSurface ? 'rgba(192, 132, 252, 0.35)' : 'rgba(109, 40, 217, 0.3)',

    '--status-ce-bg': isDarkSurface ? 'rgba(148, 163, 184, 0.16)' : 'rgba(100, 116, 139, 0.12)',
    '--status-ce-text': isDarkSurface ? '#cbd5e1' : '#334155',
    '--status-ce-border': isDarkSurface ? 'rgba(148, 163, 184, 0.32)' : 'rgba(71, 85, 105, 0.28)',

    '--medal-gold-text': isDarkSurface ? '#eab308' : '#78350f',
    '--medal-gold-bg': isDarkSurface ? 'rgba(0, 0, 0, 0.22)' : '#fef3c7',
    '--medal-gold-border': isDarkSurface ? 'rgba(234, 179, 8, 0.45)' : 'rgba(180, 83, 9, 0.38)',

    '--medal-silver-text': isDarkSurface ? '#cbd5e1' : '#334155',
    '--medal-silver-bg': isDarkSurface ? 'rgba(0, 0, 0, 0.22)' : '#f1f5f9',
    '--medal-silver-border': isDarkSurface ? 'rgba(148, 163, 184, 0.42)' : 'rgba(71, 85, 105, 0.34)',

    '--medal-bronze-text': isDarkSurface ? '#f59e0b' : '#9a3412',
    '--medal-bronze-bg': isDarkSurface ? 'rgba(0, 0, 0, 0.22)' : '#ffedd5',
    '--medal-bronze-border': isDarkSurface ? 'rgba(217, 119, 6, 0.42)' : 'rgba(154, 52, 18, 0.34)',

    '--medal-amber-text': isDarkSurface ? '#f59e0b' : '#854d0e',
    '--tone-orange-text': isDarkSurface ? '#fb923c' : '#9a3412',
    '--tone-cyan-text': isDarkSurface ? '#22d3ee' : '#0e7490',
    '--tone-blue-text': isDarkSurface ? '#60a5fa' : '#1d4ed8',
  };

  return vars;
}

/** List of all CSS variable keys managed by computeCustomThemeCssVars for clean teardown */
export const CUSTOM_THEME_CSS_VAR_KEYS: ReadonlyArray<string> = Object.keys(
  computeCustomThemeCssVars(DEFAULT_CUSTOM_THEME)
);

/* --------------------------------------------------------------------------
   CUSTOM 3D CELEBRATION ENGINE & UI 3D LEVEL CONTRACT (Locked with Backend)
   -------------------------------------------------------------------------- */
export const VALID_CELEBRATION_EFFECTS: ReadonlyArray<CelebrationEffect> = [
  'medal3d',
  'holoCard3d',
  'cubeBurst3d',
  'warpPortal3d',
  'supernova3d',
  'cyberStrike3d',
  'none',
];
export const VALID_CELEBRATION_COLOR_MODES: ReadonlyArray<CelebrationColorMode> = ['auto', 'custom'];
export const VALID_CELEBRATION_INTENSITIES: ReadonlyArray<CelebrationIntensity> = ['light', 'medium', 'burst'];
export const VALID_CELEBRATION_SPEEDS: ReadonlyArray<CelebrationSpeed> = ['fast', 'normal', 'cinematic'];
export const VALID_CELEBRATION_ICONS: ReadonlyArray<CelebrationIcon> = ['trophy', 'star', 'crown', 'flame', 'code', 'bolt'];
export const VALID_UI_3D_LEVELS: ReadonlyArray<Ui3DLevel> = ['off', 'subtle', 'full'];

export const DEFAULT_CELEBRATION_3D: Celebration3DConfig = {
  effect: 'medal3d',
  colorMode: 'auto',
  primaryColor: '#4f46e5',
  glowColor: '#38bdf8',
  intensity: 'medium',
  speed: 'normal',
  label: 'ACCEPTED!',
  icon: 'trophy',
  soundEnabled: true,
};

export const DEFAULT_UI_3D_LEVEL: Ui3DLevel = 'full';

export function sanitizeCelebrationLabel(raw: unknown, fallback = 'ACCEPTED!'): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .replace(/[\x00-\x1f\x7f]/g, '')
    .replace(/[<>;{}]/g, '')
    .trim()
    .slice(0, 16);
  return cleaned || fallback;
}

export function sanitizeUi3dLevel(raw: unknown, fallback: Ui3DLevel = DEFAULT_UI_3D_LEVEL): Ui3DLevel {
  if (typeof raw === 'string' && (VALID_UI_3D_LEVELS as ReadonlyArray<string>).includes(raw)) {
    return raw as Ui3DLevel;
  }
  return fallback;
}

/** Defensive client sanitizer matching server validateCelebration3D rules */
export function sanitizeCelebration3D(raw: unknown): Celebration3DConfig | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  const effect = VALID_CELEBRATION_EFFECTS.includes(obj.effect as CelebrationEffect)
    ? (obj.effect as CelebrationEffect)
    : DEFAULT_CELEBRATION_3D.effect;
  const colorMode = VALID_CELEBRATION_COLOR_MODES.includes(obj.colorMode as CelebrationColorMode)
    ? (obj.colorMode as CelebrationColorMode)
    : DEFAULT_CELEBRATION_3D.colorMode;
  const primaryColor = isValidHex(obj.primaryColor)
    ? obj.primaryColor.trim().toLowerCase()
    : DEFAULT_CELEBRATION_3D.primaryColor;
  const glowColor = isValidHex(obj.glowColor)
    ? obj.glowColor.trim().toLowerCase()
    : DEFAULT_CELEBRATION_3D.glowColor;
  const intensity = VALID_CELEBRATION_INTENSITIES.includes(obj.intensity as CelebrationIntensity)
    ? (obj.intensity as CelebrationIntensity)
    : DEFAULT_CELEBRATION_3D.intensity;
  const speed = VALID_CELEBRATION_SPEEDS.includes(obj.speed as CelebrationSpeed)
    ? (obj.speed as CelebrationSpeed)
    : DEFAULT_CELEBRATION_3D.speed;
  const icon = VALID_CELEBRATION_ICONS.includes(obj.icon as CelebrationIcon)
    ? (obj.icon as CelebrationIcon)
    : DEFAULT_CELEBRATION_3D.icon;

  return {
    effect,
    colorMode,
    primaryColor,
    glowColor,
    intensity,
    speed,
    label: sanitizeCelebrationLabel(obj.label, DEFAULT_CELEBRATION_3D.label),
    icon,
    soundEnabled: typeof obj.soundEnabled === 'boolean' ? obj.soundEnabled : DEFAULT_CELEBRATION_3D.soundEnabled,
  };
}
