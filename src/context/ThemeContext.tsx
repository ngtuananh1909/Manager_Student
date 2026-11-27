import React, { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { flushSync } from 'react-dom';
import '../styles/custom-theme.css';
import '../styles/celebration-3d.css';
import { apiFetch, getAccessToken } from '../lib/api';
import {
  ThemeMode,
  CustomThemeConfig,
  SchoolThemeConfig,
  ThemeConfigApiResponse,
  Celebration3DConfig,
  Ui3DLevel,
  DEFAULT_CUSTOM_THEME,
  DEFAULT_SCHOOL_THEME_CONFIG,
  DEFAULT_CELEBRATION_3D,
  DEFAULT_UI_3D_LEVEL,
  VALID_THEME_MODES,
  CUSTOM_THEME_CSS_VAR_KEYS,
  computeCustomThemeCssVars,
  sanitizeCustomTheme,
  sanitizeCelebration3D,
  sanitizeUi3dLevel,
} from '../types/customTheme';

export type AppTheme = ThemeMode;
export type ThemeStudioTab = 'personal' | 'effects3d' | 'admin';
export type { ThemeMode, CustomThemeConfig, SchoolThemeConfig, Celebration3DConfig, Ui3DLevel };

export const THEME_STORAGE_KEY = 'schooljudge_theme';
export const CUSTOM_THEME_STORAGE_KEY = 'schooljudge_custom_theme';
export const CUSTOM_THEME_VARS_STORAGE_KEY = 'schooljudge_custom_theme_vars';
export const THEME_EXPLICIT_STORAGE_KEY = 'schooljudge_theme_explicit';
export const REDUCED_MOTION_STORAGE_KEY = 'schooljudge_reduced_motion';
export const CELEBRATION_3D_STORAGE_KEY = 'schooljudge_celebration_3d';
export const UI_3D_LEVEL_STORAGE_KEY = 'schooljudge_ui_3d_level';

export interface ThemeClickOrigin {
  clientX?: number;
  clientY?: number;
}

function isValidTheme(value: string | null | undefined): value is ThemeMode {
  return typeof value === 'string' && (VALID_THEME_MODES as ReadonlyArray<string>).includes(value);
}

function readStoredTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (isValidTheme(saved)) return saved;
  } catch {
    // Ignore storage read errors in restricted environments
  }
  return 'dark';
}

function readStoredCustomTheme(): CustomThemeConfig {
  try {
    const raw = localStorage.getItem(CUSTOM_THEME_STORAGE_KEY);
    if (raw) {
      const parsed = sanitizeCustomTheme(JSON.parse(raw));
      if (parsed) return parsed;
    }
  } catch {
    // Ignore malformed JSON
  }
  return DEFAULT_CUSTOM_THEME;
}

function readStoredCelebration3D(): Celebration3DConfig {
  try {
    const raw = localStorage.getItem(CELEBRATION_3D_STORAGE_KEY);
    if (raw) {
      const parsed = sanitizeCelebration3D(JSON.parse(raw));
      if (parsed) return parsed;
    }
  } catch {
    // Ignore malformed JSON
  }
  return DEFAULT_CELEBRATION_3D;
}

function readStoredUi3dLevel(): Ui3DLevel {
  try {
    const raw = localStorage.getItem(UI_3D_LEVEL_STORAGE_KEY);
    return sanitizeUi3dLevel(raw, DEFAULT_UI_3D_LEVEL);
  } catch {
    return DEFAULT_UI_3D_LEVEL;
  }
}

function readStoredReducedMotion(): boolean {
  try {
    return localStorage.getItem(REDUCED_MOTION_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function readStoredUserRole(): 'host' | 'student' | null {
  try {
    const raw = localStorage.getItem('schooljudge_user');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.role === 'host' || parsed?.role === 'teacher' || parsed?.role === 'admin') {
      return 'host';
    }
    if (parsed?.role === 'student') return 'student';
  } catch {
    // Ignore JSON errors
  }
  return null;
}

function resolveDefaultServerUrl(): string {
  try {
    const isElectronEnv = typeof window !== 'undefined' && !!(window as any).electronAPI;
    if (!isElectronEnv && typeof window !== 'undefined' && /^https?:$/i.test(window.location.protocol)) {
      if (window.location.port === '5173') {
        return `${window.location.protocol}//${window.location.hostname}:4000`;
      }
      return window.location.origin.replace(/\/+$/, '');
    }
    const netMode = localStorage.getItem('schooljudge_net_mode') || 'lan';
    const lanUrl = localStorage.getItem('schooljudge_lan_url') || localStorage.getItem('schooljudge_server_url');
    const internetUrl = localStorage.getItem('schooljudge_internet_url');
    const chosen = netMode === 'internet' && internetUrl ? internetUrl : lanUrl;
    if (chosen && /^https?:\/\//i.test(chosen)) {
      return chosen.replace(/\/+$/, '');
    }
  } catch {
    // Ignore
  }
  return 'http://localhost:4000';
}

function applyCustomThemeDom(config: CustomThemeConfig): Record<string, string> {
  const root = document.documentElement;
  const vars = computeCustomThemeCssVars(config);
  root.setAttribute('data-theme', 'custom');
  root.setAttribute('data-custom-base', config.baseMode);
  root.setAttribute('data-custom-card', config.cardStyle);
  root.setAttribute('data-custom-btn', config.buttonStyle);
  root.setAttribute('data-custom-bg', config.bgPattern);
  for (const [key, val] of Object.entries(vars)) {
    root.style.setProperty(key, val);
  }
  return vars;
}

function clearCustomThemeDom(): void {
  const root = document.documentElement;
  root.removeAttribute('data-custom-base');
  root.removeAttribute('data-custom-card');
  root.removeAttribute('data-custom-btn');
  root.removeAttribute('data-custom-bg');
  for (const key of CUSTOM_THEME_CSS_VAR_KEYS) {
    root.style.removeProperty(key);
  }
}

function persistCustomThemeToStorage(config: CustomThemeConfig): void {
  try {
    const vars = computeCustomThemeCssVars(config);
    localStorage.setItem(CUSTOM_THEME_STORAGE_KEY, JSON.stringify(config));
    localStorage.setItem(CUSTOM_THEME_VARS_STORAGE_KEY, JSON.stringify(vars));
  } catch {
    // Ignore storage write errors
  }
}

export function isReducedMotionActive(): boolean {
  try {
    if (typeof document !== 'undefined' && document.documentElement.getAttribute('data-reduced-motion') === 'true') {
      return true;
    }
    return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

interface ThemeContextValue {
  theme: ThemeMode;
  rawTheme: ThemeMode;
  setTheme: (next: ThemeMode, origin?: ThemeClickOrigin) => void;
  cycleTheme: (origin?: ThemeClickOrigin) => void;
  isCozy: boolean;
  isLight: boolean;
  isDark: boolean;
  isCustom: boolean;
  customTheme: CustomThemeConfig;
  activeCustomTheme: CustomThemeConfig;
  previewCustomTheme: CustomThemeConfig | null;
  setPreviewCustomTheme: (next: CustomThemeConfig | null) => void;
  schoolThemeConfig: SchoolThemeConfig;
  isCustomThemeAllowed: boolean;
  celebration3d: Celebration3DConfig;
  ui3dLevel: Ui3DLevel;
  setUi3dLevel: (next: Ui3DLevel) => void;
  cycleUi3dLevel: () => void;
  saveCelebration3D: (cfg: Celebration3DConfig, nextUi3dLevel?: Ui3DLevel) => Promise<{ ok: boolean; error?: string }>;
  isThemeStudioOpen: boolean;
  themeStudioTab: ThemeStudioTab;
  openThemeStudio: (tab?: ThemeStudioTab) => void;
  closeThemeStudio: () => void;
  savePersonalTheme: (
    mode: ThemeMode,
    config?: CustomThemeConfig | null,
    nextCelebration?: Celebration3DConfig,
    nextUi3dLevel?: Ui3DLevel
  ) => Promise<{ ok: boolean; error?: string }>;
  resetPersonalTheme: () => Promise<{ ok: boolean; error?: string }>;
  saveSchoolTheme: (payload: SchoolThemeConfig) => Promise<{ ok: boolean; error?: string }>;
  refreshThemeConfig: () => Promise<void>;
  reducedMotion: boolean;
  setReducedMotion: (next: boolean) => void;
  toggleReducedMotion: () => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [rawTheme, setRawThemeState] = useState<ThemeMode>(() => readStoredTheme());
  const [customTheme, setCustomThemeState] = useState<CustomThemeConfig>(() => readStoredCustomTheme());
  const [previewCustomTheme, setPreviewCustomThemeState] = useState<CustomThemeConfig | null>(null);
  const [schoolThemeConfig, setSchoolThemeConfig] = useState<SchoolThemeConfig>(DEFAULT_SCHOOL_THEME_CONFIG);
  const [celebration3d, setCelebration3dState] = useState<Celebration3DConfig>(() => readStoredCelebration3D());
  const [ui3dLevel, setUi3dLevelState] = useState<Ui3DLevel>(() => {
    const initial = readStoredUi3dLevel();
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-ui-3d', initial);
    }
    return initial;
  });

  const [isThemeStudioOpen, setIsThemeStudioOpen] = useState(false);
  const [themeStudioTab, setThemeStudioTab] = useState<ThemeStudioTab>('personal');
  const [userRole, setUserRole] = useState<'host' | 'student' | null>(() => readStoredUserRole());
  const [serverUrl, setServerUrl] = useState<string>(() => resolveDefaultServerUrl());

  const [reducedMotion, setReducedMotionState] = useState<boolean>(() => {
    const initial = readStoredReducedMotion();
    if (typeof document !== 'undefined') {
      if (initial) {
        document.documentElement.setAttribute('data-reduced-motion', 'true');
      } else {
        document.documentElement.removeAttribute('data-reduced-motion');
      }
    }
    return initial;
  });

  const isCustomThemeAllowed = userRole !== 'student' || schoolThemeConfig.allowStudentCustomTheme;

  const { effectiveTheme, activeCustomTheme } = useMemo(() => {
    if (previewCustomTheme) {
      return {
        effectiveTheme: 'custom' as ThemeMode,
        activeCustomTheme: previewCustomTheme,
      };
    }

    if (rawTheme === 'custom') {
      if (!isCustomThemeAllowed) {
        if (schoolThemeConfig.schoolDefaultTheme === 'custom' && schoolThemeConfig.schoolCustomTheme) {
          return {
            effectiveTheme: 'custom' as ThemeMode,
            activeCustomTheme: schoolThemeConfig.schoolCustomTheme,
          };
        }
        const fallbackMode: ThemeMode =
          schoolThemeConfig.schoolDefaultTheme !== 'custom'
            ? schoolThemeConfig.schoolDefaultTheme
            : 'dark';
        return {
          effectiveTheme: fallbackMode,
          activeCustomTheme: customTheme,
        };
      }
      return {
        effectiveTheme: 'custom' as ThemeMode,
        activeCustomTheme: customTheme,
      };
    }

    return {
      effectiveTheme: rawTheme,
      activeCustomTheme: customTheme,
    };
  }, [previewCustomTheme, rawTheme, isCustomThemeAllowed, schoolThemeConfig, customTheme]);

  const prevThemeRef = useRef<ThemeMode>(effectiveTheme);

  // Sync effective theme + CSS vars to DOM (no old confetti burst on theme switch!)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (effectiveTheme === 'custom') {
      applyCustomThemeDom(activeCustomTheme);
      if (!previewCustomTheme) {
        persistCustomThemeToStorage(activeCustomTheme);
      }
    } else {
      clearCustomThemeDom();
      document.documentElement.setAttribute('data-theme', effectiveTheme);
    }

    if (!previewCustomTheme) {
      try {
        localStorage.setItem(THEME_STORAGE_KEY, effectiveTheme);
      } catch {
        // Ignore storage write errors
      }
    }

    window.dispatchEvent(
      new CustomEvent('schooljudge-theme-change', {
        detail: {
          theme: effectiveTheme,
          baseMode: effectiveTheme === 'custom' ? activeCustomTheme.baseMode : effectiveTheme,
        },
      })
    );
    prevThemeRef.current = effectiveTheme;
  }, [effectiveTheme, activeCustomTheme, previewCustomTheme]);

  // Sync data-ui-3d attribute & localStorage
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-ui-3d', ui3dLevel);
    }
    try {
      localStorage.setItem(UI_3D_LEVEL_STORAGE_KEY, ui3dLevel);
    } catch {
      // Ignore storage write errors
    }
  }, [ui3dLevel]);

  // Sync reduced motion attribute
  useEffect(() => {
    if (reducedMotion) {
      document.documentElement.setAttribute('data-reduced-motion', 'true');
    } else {
      document.documentElement.removeAttribute('data-reduced-motion');
    }
    try {
      localStorage.setItem(REDUCED_MOTION_STORAGE_KEY, String(reducedMotion));
    } catch {
      // Ignore storage write errors
    }
  }, [reducedMotion]);

  // Fetch /api/theme/config from backend (public + optional authenticated preference)
  const refreshThemeConfig = useCallback(async () => {
    const baseUrl = serverUrl || resolveDefaultServerUrl();
    if (!baseUrl) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4000);

    try {
      const res = await apiFetch(`${baseUrl}/api/theme/config`, {
        headers: { 'X-Bypass-Cache': '1' },
        signal: controller.signal,
      });
      if (!res.ok) return;
      const data: ThemeConfigApiResponse = await res.json();
      if (!data || typeof data !== 'object') return;

      const parsedSchoolCustom = data.schoolCustomTheme ? sanitizeCustomTheme(data.schoolCustomTheme) : null;
      const parsedSchoolCel = data.schoolCelebration3d ? sanitizeCelebration3D(data.schoolCelebration3d) : null;
      const parsedSchoolUi3d = data.schoolUi3dLevel ? sanitizeUi3dLevel(data.schoolUi3dLevel) : DEFAULT_UI_3D_LEVEL;

      const nextSchool: SchoolThemeConfig = {
        schoolDefaultTheme: isValidTheme(data.schoolDefaultTheme) ? data.schoolDefaultTheme : 'dark',
        schoolCustomTheme: parsedSchoolCustom,
        allowStudentCustomTheme: data.allowStudentCustomTheme !== false,
        schoolCelebration3d: parsedSchoolCel,
        schoolUi3dLevel: parsedSchoolUi3d,
      };
      setSchoolThemeConfig(nextSchool);

      const pref = data.userPreference;
      if (pref && isValidTheme(pref.themeMode)) {
        const parsedUserCustom = pref.customTheme ? sanitizeCustomTheme(pref.customTheme) : null;
        if (parsedUserCustom) {
          setCustomThemeState(parsedUserCustom);
          persistCustomThemeToStorage(parsedUserCustom);
        }
        const parsedUserCel = pref.celebration3d ? sanitizeCelebration3D(pref.celebration3d) : null;
        if (parsedUserCel) {
          setCelebration3dState(parsedUserCel);
          try { localStorage.setItem(CELEBRATION_3D_STORAGE_KEY, JSON.stringify(parsedUserCel)); } catch {}
        } else if (parsedSchoolCel) {
          setCelebration3dState(parsedSchoolCel);
        }
        if (pref.ui3dLevel) {
          setUi3dLevelState(sanitizeUi3dLevel(pref.ui3dLevel));
        }
        setRawThemeState(pref.themeMode);
        try {
          localStorage.setItem(THEME_EXPLICIT_STORAGE_KEY, '1');
        } catch {}
      } else {
        let hasExplicitLocal = false;
        try {
          hasExplicitLocal = localStorage.getItem(THEME_EXPLICIT_STORAGE_KEY) === '1';
        } catch {}
        if (!hasExplicitLocal) {
          if (nextSchool.schoolDefaultTheme === 'custom' && nextSchool.schoolCustomTheme) {
            setCustomThemeState(nextSchool.schoolCustomTheme);
            persistCustomThemeToStorage(nextSchool.schoolCustomTheme);
            setRawThemeState('custom');
          } else if (nextSchool.schoolDefaultTheme !== 'custom') {
            setRawThemeState(nextSchool.schoolDefaultTheme);
          }
          if (parsedSchoolCel) {
            setCelebration3dState(parsedSchoolCel);
            try { localStorage.setItem(CELEBRATION_3D_STORAGE_KEY, JSON.stringify(parsedSchoolCel)); } catch {}
          }
          if (data.schoolUi3dLevel) {
            setUi3dLevelState(parsedSchoolUi3d);
          }
        }
      }
    } catch {
      // Offline or server still booting: keep local theme cleanly
    } finally {
      window.clearTimeout(timer);
    }
  }, [serverUrl]);

  useEffect(() => {
    void refreshThemeConfig();
  }, [refreshThemeConfig, userRole]);

  // Listen to storage, auth, network, school-theme Socket.IO broadcast, and global Studio open event
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY && isValidTheme(e.newValue)) {
        setRawThemeState(e.newValue);
      } else if (e.key === CUSTOM_THEME_STORAGE_KEY && e.newValue) {
        try {
          const parsed = sanitizeCustomTheme(JSON.parse(e.newValue));
          if (parsed) setCustomThemeState(parsed);
        } catch {}
      } else if (e.key === CELEBRATION_3D_STORAGE_KEY && e.newValue) {
        try {
          const parsed = sanitizeCelebration3D(JSON.parse(e.newValue));
          if (parsed) setCelebration3dState(parsed);
        } catch {}
      } else if (e.key === UI_3D_LEVEL_STORAGE_KEY && e.newValue) {
        setUi3dLevelState(sanitizeUi3dLevel(e.newValue));
      } else if (e.key === REDUCED_MOTION_STORAGE_KEY) {
        setReducedMotionState(e.newValue === 'true');
      } else if (e.key === 'schooljudge_user') {
        setUserRole(readStoredUserRole());
      } else if (e.key === 'schooljudge_lan_url' && e.newValue) {
        setServerUrl(e.newValue.replace(/\/+$/, ''));
      }
    };

    const handleAuthChanged = () => {
      setUserRole(readStoredUserRole());
      void refreshThemeConfig();
    };

    const handleServerUrlReady = (e: Event) => {
      const nextUrl = (e as CustomEvent)?.detail?.serverUrl;
      if (typeof nextUrl === 'string' && nextUrl) {
        setServerUrl(nextUrl.replace(/\/+$/, ''));
      }
    };

    const handleSchoolThemeUpdated = (e: Event) => {
      const payload = (e as CustomEvent)?.detail;
      if (payload && typeof payload === 'object') {
        const parsedCustom = payload.schoolCustomTheme ? sanitizeCustomTheme(payload.schoolCustomTheme) : null;
        const parsedCel = payload.schoolCelebration3d ? sanitizeCelebration3D(payload.schoolCelebration3d) : null;
        setSchoolThemeConfig({
          schoolDefaultTheme: isValidTheme(payload.schoolDefaultTheme) ? payload.schoolDefaultTheme : 'dark',
          schoolCustomTheme: parsedCustom,
          allowStudentCustomTheme: payload.allowStudentCustomTheme !== false,
          schoolCelebration3d: parsedCel,
          schoolUi3dLevel: payload.schoolUi3dLevel ? sanitizeUi3dLevel(payload.schoolUi3dLevel) : DEFAULT_UI_3D_LEVEL,
        });
      }
      void refreshThemeConfig();
    };

    const handleOpenStudio = (e: Event) => {
      const requestedTab = (e as CustomEvent)?.detail?.tab;
      const roleNow = readStoredUserRole();
      if (requestedTab === 'admin' && roleNow === 'host') {
        setThemeStudioTab('admin');
      } else if (requestedTab === 'effects3d') {
        setThemeStudioTab('effects3d');
      } else {
        setThemeStudioTab('personal');
      }
      setIsThemeStudioOpen(true);
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener('schooljudge-auth-changed', handleAuthChanged);
    window.addEventListener('schooljudge:server-url-ready', handleServerUrlReady);
    window.addEventListener('schooljudge:school-theme-updated', handleSchoolThemeUpdated);
    window.addEventListener('schooljudge-open-theme-studio', handleOpenStudio);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('schooljudge-auth-changed', handleAuthChanged);
      window.removeEventListener('schooljudge:server-url-ready', handleServerUrlReady);
      window.removeEventListener('schooljudge:school-theme-updated', handleSchoolThemeUpdated);
      window.removeEventListener('schooljudge-open-theme-studio', handleOpenStudio);
    };
  }, [refreshThemeConfig]);

  const applyThemeWithTransition = useCallback(
    (next: ThemeMode, origin?: ThemeClickOrigin) => {
      if (!isValidTheme(next)) return;
      if (next === 'custom' && !isCustomThemeAllowed) return;

      const current = document.documentElement.getAttribute('data-theme') as ThemeMode;
      const applySync = () => {
        setPreviewCustomThemeState(null);
        setRawThemeState(next);
        try {
          localStorage.setItem(THEME_EXPLICIT_STORAGE_KEY, '1');
        } catch {}
      };

      if (current === next && !previewCustomTheme) return;

      const startVT = (document as any).startViewTransition;
      if (typeof startVT !== 'function' || isReducedMotionActive()) {
        applySync();
        return;
      }

      const x = typeof origin?.clientX === 'number' && origin.clientX > 0 ? origin.clientX : window.innerWidth - 90;
      const y = typeof origin?.clientY === 'number' && origin.clientY > 0 ? origin.clientY : 24;
      const endRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      try {
        const transition = startVT.call(document, () => {
          flushSync(() => {
            applySync();
          });
          if (next === 'custom') {
            applyCustomThemeDom(customTheme);
          } else {
            clearCustomThemeDom();
            document.documentElement.setAttribute('data-theme', next);
          }
        });

        transition.ready
          .then(() => {
            document.documentElement.animate(
              {
                clipPath: [
                  `circle(0px at ${x}px ${y}px)`,
                  `circle(${endRadius}px at ${x}px ${y}px)`,
                ],
              },
              {
                duration: 260,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                pseudoElement: '::view-transition-new(root)',
              }
            );
          })
          .catch(() => {
            // Graceful fallback if transition skipped
          });
      } catch {
        applySync();
      }
    },
    [isCustomThemeAllowed, previewCustomTheme, customTheme]
  );

  const syncModeToBackendQuietly = useCallback(
    (mode: ThemeMode, config?: CustomThemeConfig, nextCel?: Celebration3DConfig, nextLevel?: Ui3DLevel) => {
      if (!getAccessToken()) return;
      const baseUrl = serverUrl || resolveDefaultServerUrl();
      if (!baseUrl) return;
      void apiFetch(`${baseUrl}/api/theme/me`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          themeMode: mode,
          customTheme: config || (mode === 'custom' ? customTheme : null),
          celebration3d: nextCel || celebration3d,
          ui3dLevel: nextLevel || ui3dLevel,
        }),
      }).catch(() => {
        // Offline-friendly fallback
      });
    },
    [serverUrl, customTheme, celebration3d, ui3dLevel]
  );

  const setTheme = useCallback(
    (next: ThemeMode, origin?: ThemeClickOrigin) => {
      if (next === 'custom' && !isCustomThemeAllowed) return;
      applyThemeWithTransition(next, origin);
      syncModeToBackendQuietly(next);
    },
    [applyThemeWithTransition, syncModeToBackendQuietly, isCustomThemeAllowed]
  );

  const cycleTheme = useCallback(
    (origin?: ThemeClickOrigin) => {
      const order: ThemeMode[] = isCustomThemeAllowed
        ? ['dark', 'light', 'cozy', 'custom']
        : ['dark', 'light', 'cozy'];
      const idx = order.indexOf(effectiveTheme);
      const next = order[(idx + 1) % order.length];
      setTheme(next, origin);
    },
    [effectiveTheme, isCustomThemeAllowed, setTheme]
  );

  const setUi3dLevel = useCallback(
    (next: Ui3DLevel) => {
      const clean = sanitizeUi3dLevel(next);
      setUi3dLevelState(clean);
      syncModeToBackendQuietly(effectiveTheme, undefined, celebration3d, clean);
    },
    [effectiveTheme, celebration3d, syncModeToBackendQuietly]
  );

  const cycleUi3dLevel = useCallback(() => {
    const order: Ui3DLevel[] = ['full', 'subtle', 'off'];
    const next = order[(order.indexOf(ui3dLevel) + 1) % order.length];
    setUi3dLevel(next);
  }, [ui3dLevel, setUi3dLevel]);

  const openThemeStudio = useCallback((tab: ThemeStudioTab = 'personal') => {
    const roleNow = readStoredUserRole();
    if (tab === 'admin' && roleNow === 'host') {
      setThemeStudioTab('admin');
    } else if (tab === 'effects3d') {
      setThemeStudioTab('effects3d');
    } else {
      setThemeStudioTab('personal');
    }
    setIsThemeStudioOpen(true);
  }, []);

  const closeThemeStudio = useCallback(() => {
    setPreviewCustomThemeState(null);
    setIsThemeStudioOpen(false);
  }, []);

  const savePersonalTheme = useCallback(
    async (
      mode: ThemeMode,
      config?: CustomThemeConfig | null,
      nextCelebration?: Celebration3DConfig,
      nextUi3dLevel?: Ui3DLevel
    ): Promise<{ ok: boolean; error?: string }> => {
      const sanitized = config ? sanitizeCustomTheme(config) : null;
      const cleanCel = nextCelebration ? sanitizeCelebration3D(nextCelebration) || celebration3d : celebration3d;
      const cleanLevel = nextUi3dLevel ? sanitizeUi3dLevel(nextUi3dLevel) : ui3dLevel;

      if (mode === 'custom' && !sanitized) {
        return { ok: false, error: 'Cấu hình màu Custom Theme không hợp lệ.' };
      }
      if (mode === 'custom' && !isCustomThemeAllowed) {
        return { ok: false, error: 'Giáo viên đang tạm khóa Custom Theme cho học sinh.' };
      }

      const token = getAccessToken();
      if (token) {
        const baseUrl = serverUrl || resolveDefaultServerUrl();
        try {
          const res = await apiFetch(`${baseUrl}/api/theme/me`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              themeMode: mode,
              customTheme: sanitized || (mode === 'custom' ? customTheme : null),
              celebration3d: cleanCel,
              ui3dLevel: cleanLevel,
            }),
          });
          if (!res.ok) {
            const errJson = await res.json().catch(() => ({}));
            return {
              ok: false,
              error: errJson?.error || `Không thể lưu giao diện (HTTP ${res.status}).`,
            };
          }
        } catch (err: any) {
          return { ok: false, error: err?.message || 'Lỗi kết nối máy chủ khi lưu giao diện.' };
        }
      }

      if (sanitized) {
        setCustomThemeState(sanitized);
        persistCustomThemeToStorage(sanitized);
      }
      setCelebration3dState(cleanCel);
      setUi3dLevelState(cleanLevel);
      setPreviewCustomThemeState(null);
      setRawThemeState(mode);
      try {
        localStorage.setItem(CELEBRATION_3D_STORAGE_KEY, JSON.stringify(cleanCel));
        localStorage.setItem(UI_3D_LEVEL_STORAGE_KEY, cleanLevel);
        localStorage.setItem(THEME_EXPLICIT_STORAGE_KEY, '1');
        localStorage.setItem(THEME_STORAGE_KEY, mode);
      } catch {}
      return { ok: true };
    },
    [isCustomThemeAllowed, serverUrl, customTheme, celebration3d, ui3dLevel]
  );

  const saveCelebration3D = useCallback(
    async (cfg: Celebration3DConfig, nextUi3dLevel?: Ui3DLevel): Promise<{ ok: boolean; error?: string }> => {
      const cleanCel = sanitizeCelebration3D(cfg);
      if (!cleanCel) return { ok: false, error: 'Cấu hình Hiệu ứng 3D không hợp lệ.' };
      const cleanLevel = nextUi3dLevel ? sanitizeUi3dLevel(nextUi3dLevel) : ui3dLevel;

      const token = getAccessToken();
      if (token) {
        const baseUrl = serverUrl || resolveDefaultServerUrl();
        try {
          const res = await apiFetch(`${baseUrl}/api/theme/me`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              themeMode: effectiveTheme,
              customTheme: effectiveTheme === 'custom' ? customTheme : null,
              celebration3d: cleanCel,
              ui3dLevel: cleanLevel,
            }),
          });
          if (!res.ok) {
            const errJson = await res.json().catch(() => ({}));
            return { ok: false, error: errJson?.error || `Không thể lưu Hiệu ứng 3D (HTTP ${res.status}).` };
          }
        } catch (err: any) {
          return { ok: false, error: err?.message || 'Lỗi kết nối máy chủ.' };
        }
      }

      setCelebration3dState(cleanCel);
      setUi3dLevelState(cleanLevel);
      try {
        localStorage.setItem(CELEBRATION_3D_STORAGE_KEY, JSON.stringify(cleanCel));
        localStorage.setItem(UI_3D_LEVEL_STORAGE_KEY, cleanLevel);
      } catch {}
      return { ok: true };
    },
    [serverUrl, effectiveTheme, customTheme, ui3dLevel]
  );

  const resetPersonalTheme = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    const token = getAccessToken();
    if (token) {
      const baseUrl = serverUrl || resolveDefaultServerUrl();
      try {
        const res = await apiFetch(`${baseUrl}/api/theme/me`, { method: 'DELETE' });
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          return { ok: false, error: errJson?.error || `Lỗi đặt lại giao diện (HTTP ${res.status}).` };
        }
      } catch (err: any) {
        return { ok: false, error: err?.message || 'Lỗi kết nối máy chủ.' };
      }
    }

    setPreviewCustomThemeState(null);
    setCustomThemeState(DEFAULT_CUSTOM_THEME);
    setCelebration3dState(schoolThemeConfig.schoolCelebration3d || DEFAULT_CELEBRATION_3D);
    setUi3dLevelState(schoolThemeConfig.schoolUi3dLevel || DEFAULT_UI_3D_LEVEL);
    try {
      localStorage.removeItem(CUSTOM_THEME_STORAGE_KEY);
      localStorage.removeItem(CUSTOM_THEME_VARS_STORAGE_KEY);
      localStorage.removeItem(CELEBRATION_3D_STORAGE_KEY);
      localStorage.removeItem(UI_3D_LEVEL_STORAGE_KEY);
      localStorage.removeItem(THEME_EXPLICIT_STORAGE_KEY);
    } catch {}

    if (schoolThemeConfig.schoolDefaultTheme === 'custom' && schoolThemeConfig.schoolCustomTheme) {
      setCustomThemeState(schoolThemeConfig.schoolCustomTheme);
      persistCustomThemeToStorage(schoolThemeConfig.schoolCustomTheme);
      setRawThemeState('custom');
    } else {
      const fallback = schoolThemeConfig.schoolDefaultTheme !== 'custom' ? schoolThemeConfig.schoolDefaultTheme : 'dark';
      setRawThemeState(fallback);
    }
    return { ok: true };
  }, [serverUrl, schoolThemeConfig]);

  const saveSchoolTheme = useCallback(
    async (payload: SchoolThemeConfig): Promise<{ ok: boolean; error?: string }> => {
      const baseUrl = serverUrl || resolveDefaultServerUrl();
      const sanitizedCustom = payload.schoolCustomTheme ? sanitizeCustomTheme(payload.schoolCustomTheme) : null;
      const sanitizedCel = payload.schoolCelebration3d ? sanitizeCelebration3D(payload.schoolCelebration3d) : null;
      const sanitizedLevel = payload.schoolUi3dLevel ? sanitizeUi3dLevel(payload.schoolUi3dLevel) : DEFAULT_UI_3D_LEVEL;

      if (payload.schoolDefaultTheme === 'custom' && !sanitizedCustom) {
        return { ok: false, error: 'Cần cấu hình Custom Theme hợp lệ khi chọn làm Theme Toàn Trường.' };
      }

      try {
        const res = await apiFetch(`${baseUrl}/api/theme/school`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            schoolDefaultTheme: payload.schoolDefaultTheme,
            schoolCustomTheme: sanitizedCustom,
            allowStudentCustomTheme: payload.allowStudentCustomTheme,
            schoolCelebration3d: sanitizedCel,
            schoolUi3dLevel: sanitizedLevel,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: json?.error || `Lỗi lưu Theme Toàn Trường (HTTP ${res.status}).` };
        }

        const nextSchool: SchoolThemeConfig = {
          schoolDefaultTheme: payload.schoolDefaultTheme,
          schoolCustomTheme: sanitizedCustom,
          allowStudentCustomTheme: payload.allowStudentCustomTheme,
          schoolCelebration3d: sanitizedCel,
          schoolUi3dLevel: sanitizedLevel,
        };
        setSchoolThemeConfig(nextSchool);
        window.dispatchEvent(new CustomEvent('schooljudge:school-theme-updated', { detail: nextSchool }));
        return { ok: true };
      } catch (err: any) {
        return { ok: false, error: err?.message || 'Lỗi kết nối máy chủ.' };
      }
    },
    [serverUrl]
  );

  const setReducedMotion = useCallback((next: boolean) => {
    setReducedMotionState(!!next);
  }, []);

  const toggleReducedMotion = useCallback(() => {
    setReducedMotionState((prev) => !prev);
  }, []);

  const isCozy = effectiveTheme === 'cozy' || (effectiveTheme === 'custom' && activeCustomTheme.baseMode === 'cozy');
  const isLight = effectiveTheme === 'light' || (effectiveTheme === 'custom' && activeCustomTheme.baseMode === 'light');
  const isDark = effectiveTheme === 'dark' || (effectiveTheme === 'custom' && activeCustomTheme.baseMode === 'dark');

  return (
    <ThemeContext.Provider
      value={{
        theme: effectiveTheme,
        rawTheme,
        setTheme,
        cycleTheme,
        isCozy,
        isLight,
        isDark,
        isCustom: effectiveTheme === 'custom',
        customTheme,
        activeCustomTheme,
        previewCustomTheme,
        setPreviewCustomTheme: setPreviewCustomThemeState,
        schoolThemeConfig,
        isCustomThemeAllowed,
        celebration3d,
        ui3dLevel,
        setUi3dLevel,
        cycleUi3dLevel,
        saveCelebration3D,
        isThemeStudioOpen,
        themeStudioTab,
        openThemeStudio,
        closeThemeStudio,
        savePersonalTheme,
        resetPersonalTheme,
        saveSchoolTheme,
        refreshThemeConfig,
        reducedMotion,
        setReducedMotion,
        toggleReducedMotion,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
