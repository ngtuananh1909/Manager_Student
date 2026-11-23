'use strict';

const crypto = require('crypto');

const VALID_THEME_MODES = new Set(['dark', 'light', 'cozy', 'custom']);
const VALID_BASE_MODES = new Set(['dark', 'light', 'cozy']);
const VALID_RADIUS_PRESETS = new Set(['sharp', 'modern', 'bento']);
const VALID_FONT_PRESETS = new Set(['inter', 'cozy', 'mono']);
const VALID_BG_PATTERNS = new Set(['solid', 'dots', 'grid']);
const VALID_CARD_STYLES = new Set(['flat', 'glass', 'sticker']);
const VALID_BUTTON_STYLES = new Set(['flat', 'clay']);

const VALID_CELEBRATION_EFFECTS = new Set([
  'medal3d',
  'holoCard3d',
  'cubeBurst3d',
  'warpPortal3d',
  'supernova3d',
  'cyberStrike3d',
  'none'
]);
const VALID_CELEBRATION_COLOR_MODES = new Set(['auto', 'custom']);
const VALID_CELEBRATION_INTENSITIES = new Set(['light', 'medium', 'burst']);
const VALID_CELEBRATION_SPEEDS = new Set(['fast', 'normal', 'cinematic']);
const VALID_CELEBRATION_ICONS = new Set(['trophy', 'star', 'crown', 'flame', 'code', 'bolt']);
const VALID_UI_3D_LEVELS = new Set(['off', 'subtle', 'full']);

const DEFAULT_CELEBRATION_3D = Object.freeze({
  effect: 'medal3d',
  colorMode: 'auto',
  primaryColor: '#6366f1',
  glowColor: '#38bdf8',
  intensity: 'medium',
  speed: 'normal',
  label: 'ACCEPTED!',
  icon: 'trophy',
  soundEnabled: true
});
const DEFAULT_UI_3D_LEVEL = 'full';

const STRICT_HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const REQUIRED_COLOR_KEYS = ['primary', 'bgApp', 'bgSurface', 'textMain'];
const OPTIONAL_BENTO_COLOR_KEYS = ['bentoStrawberry', 'bentoMatcha', 'bentoButter', 'bentoTaro'];

const initializedHandles = new WeakSet();

function resolveSqliteDb(explicitPool = null) {
  const targetPool = explicitPool || require('./pool.cjs');
  const sqliteDb = targetPool && targetPool.dbInstance;
  if (!sqliteDb || !sqliteDb.open) {
    throw new Error('CSDL SQLite hiện không mở.');
  }
  return sqliteDb;
}

function ensureUserThemeTable(sqliteDb, force = false) {
  if (!force && initializedHandles.has(sqliteDb)) return;
  sqliteDb.exec(`
    CREATE TABLE IF NOT EXISTS user_theme_preferences (
      user_id TEXT PRIMARY KEY,
      theme_mode TEXT NOT NULL DEFAULT 'dark',
      custom_theme TEXT,
      celebration_3d TEXT,
      ui_3d_level TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shared_custom_themes (
      id TEXT PRIMARY KEY,
      share_code TEXT UNIQUE NOT NULL,
      author_id TEXT NOT NULL,
      author_name TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      theme_json TEXT NOT NULL,
      celebration_json TEXT,
      likes_count INTEGER DEFAULT 0,
      applies_count INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_shared_themes_popular
      ON shared_custom_themes(likes_count DESC, applies_count DESC, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_shared_themes_created
      ON shared_custom_themes(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_shared_themes_author
      ON shared_custom_themes(author_id);

    CREATE TABLE IF NOT EXISTS shared_theme_likes (
      theme_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (theme_id, user_id)
    );
  `);
  // Idempotent migration for existing databases created in Round 5
  const cols = new Set(sqliteDb.prepare('PRAGMA table_info("user_theme_preferences")').all().map((c) => c.name));
  if (!cols.has('celebration_3d')) {
    sqliteDb.exec('ALTER TABLE user_theme_preferences ADD COLUMN celebration_3d TEXT');
  }
  if (!cols.has('ui_3d_level')) {
    sqliteDb.exec('ALTER TABLE user_theme_preferences ADD COLUMN ui_3d_level TEXT');
  }
  initializedHandles.add(sqliteDb);
}

function withEnsuredThemeTable(sqliteDb, fn) {
  ensureUserThemeTable(sqliteDb, false);
  try {
    return fn();
  } catch (err) {
    const msg = String(err && err.message || '');
    if (
      /no such table:\s*(user_theme_preferences|shared_custom_themes|shared_theme_likes)/i.test(msg) ||
      /no such column:\s*(celebration_3d|ui_3d_level)/i.test(msg)
    ) {
      ensureUserThemeTable(sqliteDb, true);
      return fn();
    }
    throw err;
  }
}

function sanitizeThemeName(rawName) {
  if (typeof rawName !== 'string') {
    return { ok: false, error: 'Tên giao diện (name) phải là chuỗi văn bản.' };
  }
  // Strip control characters and dangerous CSS/HTML delimiters (< > ; { })
  const printable = Array.from(rawName)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join('');
  const stripped = printable.replace(/[<>;{}]/g, '').trim();

  if (stripped.length < 1) {
    return { ok: false, error: 'Tên giao diện không được để trống hoặc chỉ chứa ký tự đặc biệt.' };
  }
  if (stripped.length > 48) {
    return { ok: false, error: 'Tên giao diện tối đa 48 ký tự.' };
  }
  return { ok: true, value: stripped };
}

function validateCustomTheme(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Cấu hình customTheme phải là một đối tượng JSON hợp lệ.' };
  }

  const nameRes = sanitizeThemeName(raw.name);
  if (!nameRes.ok) return nameRes;

  if (typeof raw.baseMode !== 'string' || !VALID_BASE_MODES.has(raw.baseMode)) {
    return { ok: false, error: 'Trường baseMode không hợp lệ (chỉ nhận dark, light, cozy).' };
  }
  if (typeof raw.radiusPreset !== 'string' || !VALID_RADIUS_PRESETS.has(raw.radiusPreset)) {
    return { ok: false, error: 'Trường radiusPreset không hợp lệ (chỉ nhận sharp, modern, bento).' };
  }
  if (typeof raw.fontPreset !== 'string' || !VALID_FONT_PRESETS.has(raw.fontPreset)) {
    return { ok: false, error: 'Trường fontPreset không hợp lệ (chỉ nhận inter, cozy, mono).' };
  }
  if (typeof raw.bgPattern !== 'string' || !VALID_BG_PATTERNS.has(raw.bgPattern)) {
    return { ok: false, error: 'Trường bgPattern không hợp lệ (chỉ nhận solid, dots, grid).' };
  }
  if (typeof raw.cardStyle !== 'string' || !VALID_CARD_STYLES.has(raw.cardStyle)) {
    return { ok: false, error: 'Trường cardStyle không hợp lệ (chỉ nhận flat, glass, sticker).' };
  }
  if (typeof raw.buttonStyle !== 'string' || !VALID_BUTTON_STYLES.has(raw.buttonStyle)) {
    return { ok: false, error: 'Trường buttonStyle không hợp lệ (chỉ nhận flat, clay).' };
  }

  const clean = {
    name: nameRes.value,
    baseMode: raw.baseMode,
    primary: '',
    bgApp: '',
    bgSurface: '',
    textMain: '',
    radiusPreset: raw.radiusPreset,
    fontPreset: raw.fontPreset,
    bgPattern: raw.bgPattern,
    cardStyle: raw.cardStyle,
    buttonStyle: raw.buttonStyle
  };

  for (let i = 0; i < REQUIRED_COLOR_KEYS.length; i += 1) {
    const key = REQUIRED_COLOR_KEYS[i];
    const val = raw[key];
    if (typeof val !== 'string' || !STRICT_HEX_COLOR_RE.test(val)) {
      return {
        ok: false,
        error: `Mã màu "${key}" không hợp lệ (bắt buộc định dạng hex 6 ký tự #RRGGBB).`
      };
    }
    clean[key] = val.toLowerCase();
  }

  for (let i = 0; i < OPTIONAL_BENTO_COLOR_KEYS.length; i += 1) {
    const key = OPTIONAL_BENTO_COLOR_KEYS[i];
    const val = raw[key];
    if (val === undefined || val === null || val === '') continue;
    if (typeof val !== 'string' || !STRICT_HEX_COLOR_RE.test(val)) {
      return {
        ok: false,
        error: `Mã màu tùy chọn "${key}" không hợp lệ (bắt buộc định dạng hex 6 ký tự #RRGGBB).`
      };
    }
    clean[key] = val.toLowerCase();
  }

  return { ok: true, value: clean };
}

function sanitizeCelebrationLabel(rawLabel) {
  if (typeof rawLabel !== 'string') {
    return { ok: false, error: 'Nhãn hiệu ứng 3D (label) phải là chuỗi văn bản.' };
  }
  const printable = Array.from(rawLabel)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join('');
  const stripped = printable.replace(/[<>;{}]/g, '').trim();
  if (stripped.length < 1) {
    return { ok: false, error: 'Nhãn hiệu ứng 3D không được rỗng.' };
  }
  if (stripped.length > 16) {
    return { ok: false, error: 'Nhãn hiệu ứng 3D tối đa 16 ký tự.' };
  }
  return { ok: true, value: stripped };
}

function validateUi3dLevel(raw) {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Trường ui3dLevel phải là chuỗi (off, subtle, full).' };
  }
  const normalized = raw.trim().toLowerCase();
  if (!VALID_UI_3D_LEVELS.has(normalized)) {
    return { ok: false, error: 'Trường ui3dLevel không hợp lệ (chỉ nhận off, subtle, full).' };
  }
  return { ok: true, value: normalized };
}

function validateCelebration3D(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Cấu hình celebration3d phải là một đối tượng JSON hợp lệ.' };
  }
  if (typeof raw.effect !== 'string' || !VALID_CELEBRATION_EFFECTS.has(raw.effect)) {
    return {
      ok: false,
      error: 'Trường effect không hợp lệ (chỉ nhận medal3d, holoCard3d, cubeBurst3d, warpPortal3d, supernova3d, cyberStrike3d, none).'
    };
  }
  if (typeof raw.colorMode !== 'string' || !VALID_CELEBRATION_COLOR_MODES.has(raw.colorMode)) {
    return { ok: false, error: 'Trường colorMode không hợp lệ (chỉ nhận auto, custom).' };
  }
  if (typeof raw.intensity !== 'string' || !VALID_CELEBRATION_INTENSITIES.has(raw.intensity)) {
    return { ok: false, error: 'Trường intensity không hợp lệ (chỉ nhận light, medium, burst).' };
  }
  if (typeof raw.speed !== 'string' || !VALID_CELEBRATION_SPEEDS.has(raw.speed)) {
    return { ok: false, error: 'Trường speed không hợp lệ (chỉ nhận fast, normal, cinematic).' };
  }
  if (typeof raw.icon !== 'string' || !VALID_CELEBRATION_ICONS.has(raw.icon)) {
    return { ok: false, error: 'Trường icon không hợp lệ (chỉ nhận trophy, star, crown, flame, code, bolt).' };
  }
  if (typeof raw.soundEnabled !== 'boolean') {
    return { ok: false, error: 'Trường soundEnabled phải có kiểu boolean.' };
  }

  const labelRes = sanitizeCelebrationLabel(raw.label);
  if (!labelRes.ok) return labelRes;

  let primaryColor = DEFAULT_CELEBRATION_3D.primaryColor;
  if (raw.primaryColor !== undefined) {
    if (typeof raw.primaryColor !== 'string' || !STRICT_HEX_COLOR_RE.test(raw.primaryColor)) {
      return { ok: false, error: 'Mã màu primaryColor không hợp lệ (bắt buộc định dạng hex 6 ký tự #RRGGBB).' };
    }
    primaryColor = raw.primaryColor.toLowerCase();
  } else if (raw.colorMode === 'custom') {
    return { ok: false, error: 'Cần mã màu primaryColor (#RRGGBB) khi chọn colorMode = custom.' };
  }

  let glowColor = DEFAULT_CELEBRATION_3D.glowColor;
  if (raw.glowColor !== undefined) {
    if (typeof raw.glowColor !== 'string' || !STRICT_HEX_COLOR_RE.test(raw.glowColor)) {
      return { ok: false, error: 'Mã màu glowColor không hợp lệ (bắt buộc định dạng hex 6 ký tự #RRGGBB).' };
    }
    glowColor = raw.glowColor.toLowerCase();
  } else if (raw.colorMode === 'custom') {
    return { ok: false, error: 'Cần mã màu glowColor (#RRGGBB) khi chọn colorMode = custom.' };
  }

  return {
    ok: true,
    value: {
      effect: raw.effect,
      colorMode: raw.colorMode,
      primaryColor,
      glowColor,
      intensity: raw.intensity,
      speed: raw.speed,
      label: labelRes.value,
      icon: raw.icon,
      soundEnabled: raw.soundEnabled
    }
  };
}

function parseStoredCelebration3D(rawJson) {
  if (!rawJson) return null;
  try {
    const obj = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
    if (!obj || typeof obj !== 'object') return null;
    const validated = validateCelebration3D(obj);
    return validated.ok ? validated.value : null;
  } catch {
    return null;
  }
}

function parseStoredUi3dLevel(rawVal, fallback = null) {
  if (rawVal === undefined || rawVal === null || rawVal === '') return fallback;
  let str = String(rawVal).trim();
  try {
    const parsed = JSON.parse(str);
    if (typeof parsed === 'string') str = parsed.trim();
  } catch {
    str = str.replace(/^["']|["']$/g, '').trim();
  }
  const v = validateUi3dLevel(str);
  return v.ok ? v.value : fallback;
}

function parseStoredCustomTheme(rawJson) {
  if (!rawJson) return null;
  try {
    const obj = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
    if (!obj || typeof obj !== 'object') return null;
    const validated = validateCustomTheme(obj);
    return validated.ok ? validated.value : null;
  } catch {
    return null;
  }
}

function getUserThemePreference(userId, { pool = null } = {}) {
  if (!userId || typeof userId !== 'string') return null;
  const sqliteDb = resolveSqliteDb(pool);
  const row = withEnsuredThemeTable(sqliteDb, () =>
    sqliteDb
      .prepare('SELECT user_id, theme_mode, custom_theme, celebration_3d, ui_3d_level, updated_at FROM user_theme_preferences WHERE user_id = ?')
      .get(userId)
  );
  if (!row) return null;

  const themeMode = VALID_THEME_MODES.has(row.theme_mode) ? row.theme_mode : 'dark';
  const customTheme = parseStoredCustomTheme(row.custom_theme);
  const celebration3d = parseStoredCelebration3D(row.celebration_3d);
  const ui3dLevel = parseStoredUi3dLevel(row.ui_3d_level, null);
  return {
    themeMode,
    customTheme,
    celebration3d,
    ui3dLevel,
    updatedAt: row.updated_at
  };
}

function saveUserThemePreference(userId, payload = {}, { pool = null } = {}) {
  if (!userId || typeof userId !== 'string') {
    return { ok: false, statusCode: 400, error: 'Định danh người dùng không hợp lệ.' };
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, statusCode: 400, error: 'Dữ liệu giao diện gửi lên không hợp lệ.' };
  }

  const sqliteDb = resolveSqliteDb(pool);
  const existing = getUserThemePreference(userId, { pool });

  const has3dPatch = payload.celebration3d !== undefined || payload.ui3dLevel !== undefined;
  let rawMode;
  if (payload.themeMode === undefined && has3dPatch) {
    rawMode = existing ? existing.themeMode : 'dark';
  } else {
    rawMode = typeof payload.themeMode === 'string' ? payload.themeMode.trim().toLowerCase() : '';
  }
  if (!VALID_THEME_MODES.has(rawMode)) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Chế độ themeMode không hợp lệ (chỉ nhận dark, light, cozy, custom).'
    };
  }

  let nextCustomTheme = existing ? existing.customTheme : null;
  if (payload.customTheme === null) {
    nextCustomTheme = null;
  } else if (payload.customTheme !== undefined) {
    const validated = validateCustomTheme(payload.customTheme);
    if (!validated.ok) {
      return { ok: false, statusCode: 400, error: validated.error };
    }
    nextCustomTheme = validated.value;
  }

  let nextCelebration3d = existing ? existing.celebration3d : null;
  if (payload.celebration3d === null) {
    nextCelebration3d = null;
  } else if (payload.celebration3d !== undefined) {
    const validated3d = validateCelebration3D(payload.celebration3d);
    if (!validated3d.ok) {
      return { ok: false, statusCode: 400, error: validated3d.error };
    }
    nextCelebration3d = validated3d.value;
  }

  let nextUi3dLevel = existing ? existing.ui3dLevel : null;
  if (payload.ui3dLevel === null) {
    nextUi3dLevel = null;
  } else if (payload.ui3dLevel !== undefined) {
    const validatedLvl = validateUi3dLevel(payload.ui3dLevel);
    if (!validatedLvl.ok) {
      return { ok: false, statusCode: 400, error: validatedLvl.error };
    }
    nextUi3dLevel = validatedLvl.value;
  }

  if (rawMode === 'custom' && !nextCustomTheme) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Cần cung cấp cấu hình customTheme hợp lệ khi kích hoạt chế độ Custom Theme.'
    };
  }

  const updatedAt = new Date().toISOString();
  const serializedCustom = nextCustomTheme ? JSON.stringify(nextCustomTheme) : null;
  const serialized3d = nextCelebration3d ? JSON.stringify(nextCelebration3d) : null;

  withEnsuredThemeTable(sqliteDb, () => {
    sqliteDb
      .prepare(`
        INSERT INTO user_theme_preferences (user_id, theme_mode, custom_theme, celebration_3d, ui_3d_level, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
          theme_mode = excluded.theme_mode,
          custom_theme = excluded.custom_theme,
          celebration_3d = excluded.celebration_3d,
          ui_3d_level = excluded.ui_3d_level,
          updated_at = excluded.updated_at
      `)
      .run(userId, rawMode, serializedCustom, serialized3d, nextUi3dLevel, updatedAt);
  });

  return {
    ok: true,
    userPreference: {
      themeMode: rawMode,
      customTheme: nextCustomTheme,
      celebration3d: nextCelebration3d,
      ui3dLevel: nextUi3dLevel,
      updatedAt
    }
  };
}

function clearUserThemePreference(userId, { pool = null } = {}) {
  if (!userId || typeof userId !== 'string') {
    return { success: false };
  }
  const sqliteDb = resolveSqliteDb(pool);
  withEnsuredThemeTable(sqliteDb, () => {
    sqliteDb.prepare('DELETE FROM user_theme_preferences WHERE user_id = ?').run(userId);
  });
  return { success: true };
}

function parseBooleanSetting(rawVal, defaultVal = true) {
  if (rawVal === undefined || rawVal === null) return defaultVal;
  if (typeof rawVal === 'boolean') return rawVal;
  const s = String(rawVal).replace(/^["']|["']$/g, '').trim().toLowerCase();
  if (s === 'true' || s === '1') return true;
  if (s === 'false' || s === '0') return false;
  return defaultVal;
}

function parseModeSetting(rawVal, defaultMode = 'dark') {
  if (rawVal === undefined || rawVal === null) return defaultMode;
  let unquoted = String(rawVal).trim();
  try {
    const parsed = JSON.parse(unquoted);
    if (typeof parsed === 'string') unquoted = parsed.trim();
  } catch {
    unquoted = unquoted.replace(/^["']|["']$/g, '').trim();
  }
  const lower = unquoted.toLowerCase();
  return VALID_THEME_MODES.has(lower) ? lower : defaultMode;
}

function getSchoolThemeConfig({ pool = null } = {}) {
  const sqliteDb = resolveSqliteDb(pool);
  const rows = sqliteDb
    .prepare("SELECT key, value FROM settings WHERE key IN ('schoolDefaultTheme', 'schoolCustomTheme', 'allowStudentCustomTheme', 'allowThemeSharing', 'schoolCelebration3d', 'schoolUi3dLevel')")
    .all();

  const map = Object.create(null);
  for (let i = 0; i < rows.length; i += 1) {
    map[rows[i].key] = rows[i].value;
  }

  let schoolDefaultTheme = parseModeSetting(map.schoolDefaultTheme, 'dark');
  const schoolCustomTheme = parseStoredCustomTheme(map.schoolCustomTheme);
  if (schoolDefaultTheme === 'custom' && !schoolCustomTheme) {
    schoolDefaultTheme = 'dark';
  }
  const allowStudentCustomTheme = parseBooleanSetting(map.allowStudentCustomTheme, true);
  const allowThemeSharing = parseBooleanSetting(map.allowThemeSharing, true);
  const schoolCelebration3d = parseStoredCelebration3D(map.schoolCelebration3d) || { ...DEFAULT_CELEBRATION_3D };
  const schoolUi3dLevel = parseStoredUi3dLevel(map.schoolUi3dLevel, DEFAULT_UI_3D_LEVEL);

  return {
    schoolDefaultTheme,
    schoolCustomTheme,
    allowStudentCustomTheme,
    allowThemeSharing,
    schoolCelebration3d,
    schoolUi3dLevel
  };
}

function saveSchoolThemeConfig(input = {}, { db = null, pool = null } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, statusCode: 400, error: 'Dữ liệu cấu hình giao diện toàn trường không hợp lệ.' };
  }

  const current = getSchoolThemeConfig({ pool });

  let nextDefaultTheme = current.schoolDefaultTheme;
  if (input.schoolDefaultTheme !== undefined) {
    if (typeof input.schoolDefaultTheme !== 'string' || !VALID_THEME_MODES.has(input.schoolDefaultTheme.trim().toLowerCase())) {
      return {
        ok: false,
        statusCode: 400,
        error: 'Trường schoolDefaultTheme không hợp lệ (chỉ nhận dark, light, cozy, custom).'
      };
    }
    nextDefaultTheme = input.schoolDefaultTheme.trim().toLowerCase();
  }

  let nextAllowStudent = current.allowStudentCustomTheme;
  if (input.allowStudentCustomTheme !== undefined) {
    if (typeof input.allowStudentCustomTheme !== 'boolean') {
      return {
        ok: false,
        statusCode: 400,
        error: 'Trường allowStudentCustomTheme phải có kiểu boolean (true/false).'
      };
    }
    nextAllowStudent = input.allowStudentCustomTheme;
  }

  let nextAllowThemeSharing = current.allowThemeSharing;
  if (input.allowThemeSharing !== undefined) {
    if (typeof input.allowThemeSharing !== 'boolean') {
      return {
        ok: false,
        statusCode: 400,
        error: 'Trường allowThemeSharing phải có kiểu boolean (true/false).'
      };
    }
    nextAllowThemeSharing = input.allowThemeSharing;
  }

  let nextSchoolCustom = current.schoolCustomTheme;
  if (input.schoolCustomTheme === null) {
    nextSchoolCustom = null;
  } else if (input.schoolCustomTheme !== undefined) {
    const validated = validateCustomTheme(input.schoolCustomTheme);
    if (!validated.ok) {
      return { ok: false, statusCode: 400, error: validated.error };
    }
    nextSchoolCustom = validated.value;
  }

  let nextSchoolCelebration3d = current.schoolCelebration3d;
  if (input.schoolCelebration3d === null) {
    nextSchoolCelebration3d = { ...DEFAULT_CELEBRATION_3D };
  } else if (input.schoolCelebration3d !== undefined) {
    const validated3d = validateCelebration3D(input.schoolCelebration3d);
    if (!validated3d.ok) {
      return { ok: false, statusCode: 400, error: validated3d.error };
    }
    nextSchoolCelebration3d = validated3d.value;
  }

  let nextSchoolUi3dLevel = current.schoolUi3dLevel;
  if (input.schoolUi3dLevel === null) {
    nextSchoolUi3dLevel = DEFAULT_UI_3D_LEVEL;
  } else if (input.schoolUi3dLevel !== undefined) {
    const validatedLvl = validateUi3dLevel(input.schoolUi3dLevel);
    if (!validatedLvl.ok) {
      return { ok: false, statusCode: 400, error: validatedLvl.error };
    }
    nextSchoolUi3dLevel = validatedLvl.value;
  }

  if (nextDefaultTheme === 'custom' && !nextSchoolCustom) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Vui lòng cung cấp cấu hình schoolCustomTheme hợp lệ khi chọn chế độ Custom làm mặc định toàn trường.'
    };
  }

  const sqliteDb = resolveSqliteDb(pool);
  const nowIso = new Date().toISOString();
  const upsertStmt = sqliteDb.prepare(`
    INSERT INTO settings (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `);

  const writeTx = sqliteDb.transaction(() => {
    upsertStmt.run('schoolDefaultTheme', JSON.stringify(nextDefaultTheme), nowIso);
    upsertStmt.run('schoolCustomTheme', JSON.stringify(nextSchoolCustom), nowIso);
    upsertStmt.run('allowStudentCustomTheme', JSON.stringify(nextAllowStudent), nowIso);
    upsertStmt.run('allowThemeSharing', JSON.stringify(nextAllowThemeSharing), nowIso);
    upsertStmt.run('schoolCelebration3d', JSON.stringify(nextSchoolCelebration3d), nowIso);
    upsertStmt.run('schoolUi3dLevel', JSON.stringify(nextSchoolUi3dLevel), nowIso);
  });
  writeTx();

  if (db && db.cache && db.cache.settings && typeof db.cache.settings === 'object') {
    db.cache.settings.schoolDefaultTheme = nextDefaultTheme;
    db.cache.settings.schoolCustomTheme = nextSchoolCustom;
    db.cache.settings.allowStudentCustomTheme = nextAllowStudent;
    db.cache.settings.allowThemeSharing = nextAllowThemeSharing;
    db.cache.settings.schoolCelebration3d = nextSchoolCelebration3d;
    db.cache.settings.schoolUi3dLevel = nextSchoolUi3dLevel;
  }
  if (db && typeof db.bumpCacheVersion === 'function') {
    db.bumpCacheVersion('settings');
  }

  return {
    ok: true,
    schoolTheme: {
      schoolDefaultTheme: nextDefaultTheme,
      schoolCustomTheme: nextSchoolCustom,
      allowStudentCustomTheme: nextAllowStudent,
      allowThemeSharing: nextAllowThemeSharing,
      schoolCelebration3d: nextSchoolCelebration3d,
      schoolUi3dLevel: nextSchoolUi3dLevel
    }
  };
}

// ─── CUSTOM THEME SHARING HUB (COMMUNITY GALLERY + SJ-XXXXXX SHARE CODES) ───

const SHARE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_SHARED_THEMES_PER_STUDENT = 20;

function makeThemeHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  err.statusCode = status;
  return err;
}

function sanitizePlainText(raw, { minLen = 0, maxLen = 160, fieldLabel = 'Nội dung' } = {}) {
  if (raw === undefined || raw === null) {
    if (minLen > 0) throw makeThemeHttpError(400, `${fieldLabel} không được để trống.`);
    return '';
  }
  if (typeof raw !== 'string') {
    throw makeThemeHttpError(400, `${fieldLabel} phải là chuỗi văn bản.`);
  }
  const printable = Array.from(raw)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join('');
  const stripped = printable.replace(/[<>;{}]/g, '').trim();
  if (stripped.length < minLen) {
    throw makeThemeHttpError(400, `${fieldLabel} cần tối thiểu ${minLen} ký tự hợp lệ.`);
  }
  if (stripped.length > maxLen) {
    throw makeThemeHttpError(400, `${fieldLabel} tối đa ${maxLen} ký tự.`);
  }
  return stripped;
}

function generateShareCode() {
  const bytes = crypto.randomBytes(6);
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += SHARE_CODE_ALPHABET[bytes[i] % SHARE_CODE_ALPHABET.length];
  }
  return `SJ-${suffix}`;
}

function hydrateSharedThemeRow(row, likedSet = null) {
  if (!row) return null;
  const customTheme = parseStoredCustomTheme(row.theme_json);
  const celebration3d = parseStoredCelebration3D(row.celebration_json);
  return {
    id: row.id,
    shareCode: row.share_code,
    authorId: row.author_id,
    authorName: row.author_name,
    title: row.title,
    description: row.description || '',
    customTheme,
    celebration3d,
    likesCount: Number(row.likes_count) || 0,
    appliesCount: Number(row.applies_count) || 0,
    likedByMe: likedSet ? likedSet.has(row.id) : false,
    createdAt: row.created_at
  };
}

function publishSharedTheme(
  { userId, userName, isHost = false, title, description = '', customTheme, celebration3d = null } = {},
  { pool = null } = {}
) {
  if (!userId) {
    throw makeThemeHttpError(401, 'Vui lòng đăng nhập để chia sẻ giao diện.');
  }
  const cfg = getSchoolThemeConfig({ pool });
  if (!isHost && cfg.allowThemeSharing === false) {
    throw makeThemeHttpError(403, 'Giáo viên đang tạm khóa tính năng chia sẻ Custom Theme.');
  }

  const cleanTitle = sanitizePlainText(title, { minLen: 2, maxLen: 60, fieldLabel: 'Tiêu đề giao diện' });
  const cleanDescription = sanitizePlainText(description || '', { minLen: 0, maxLen: 160, fieldLabel: 'Mô tả giao diện' });
  const cleanAuthorName = sanitizePlainText(userName || 'Thành viên', { minLen: 1, maxLen: 80, fieldLabel: 'Tên tác giả' });

  const validatedTheme = validateCustomTheme(customTheme);
  if (!validatedTheme.ok) {
    throw makeThemeHttpError(400, validatedTheme.error);
  }

  let validatedCelebration = null;
  if (celebration3d !== null && celebration3d !== undefined) {
    const cRes = validateCelebration3D(celebration3d);
    if (!cRes.ok) {
      throw makeThemeHttpError(400, cRes.error);
    }
    validatedCelebration = cRes.value;
  }

  const sqliteDb = resolveSqliteDb(pool);
  return withEnsuredThemeTable(sqliteDb, () => {
    if (!isHost) {
      const cntRow = sqliteDb
        .prepare('SELECT COUNT(*) AS cnt FROM shared_custom_themes WHERE author_id = ?')
        .get(String(userId));
      if (Number(cntRow?.cnt || 0) >= MAX_SHARED_THEMES_PER_STUDENT) {
        throw makeThemeHttpError(400, `Bạn chỉ có thể chia sẻ tối đa ${MAX_SHARED_THEMES_PER_STUDENT} giao diện cùng lúc. Hãy xóa bớt giao diện cũ trước khi đăng mới.`);
      }
    }

    let shareCode = generateShareCode();
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const dup = sqliteDb.prepare('SELECT 1 FROM shared_custom_themes WHERE share_code = ?').get(shareCode);
      if (!dup) break;
      shareCode = generateShareCode();
    }

    const id = `sht_${crypto.randomUUID()}`;
    const nowIso = new Date().toISOString();
    sqliteDb.prepare(`
      INSERT INTO shared_custom_themes (
        id, share_code, author_id, author_name, title, description,
        theme_json, celebration_json, likes_count, applies_count, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)
    `).run(
      id,
      shareCode,
      String(userId),
      cleanAuthorName,
      cleanTitle,
      cleanDescription,
      JSON.stringify(validatedTheme.value),
      validatedCelebration ? JSON.stringify(validatedCelebration) : null,
      nowIso
    );

    const inserted = sqliteDb.prepare('SELECT * FROM shared_custom_themes WHERE id = ?').get(id);
    return hydrateSharedThemeRow(inserted, new Set());
  });
}

function listSharedThemes({ viewerUserId = null, search = '', sort = 'popular' } = {}, { pool = null } = {}) {
  const sqliteDb = resolveSqliteDb(pool);
  return withEnsuredThemeTable(sqliteDb, () => {
    const q = String(search || '').trim().toLowerCase();
    const orderSql = sort === 'newest'
      ? 'ORDER BY created_at DESC'
      : 'ORDER BY likes_count DESC, applies_count DESC, created_at DESC';

    const rows = q
      ? sqliteDb.prepare(`
          SELECT * FROM shared_custom_themes
          WHERE LOWER(title) LIKE ? OR LOWER(description) LIKE ? OR LOWER(author_name) LIKE ? OR LOWER(share_code) LIKE ?
          ${orderSql}
          LIMIT 200
        `).all(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`)
      : sqliteDb.prepare(`SELECT * FROM shared_custom_themes ${orderSql} LIMIT 200`).all();

    let likedSet = new Set();
    if (viewerUserId) {
      const likeRows = sqliteDb
        .prepare('SELECT theme_id FROM shared_theme_likes WHERE user_id = ?')
        .all(String(viewerUserId));
      likedSet = new Set(likeRows.map((r) => r.theme_id));
    }

    return rows.map((r) => hydrateSharedThemeRow(r, likedSet));
  });
}

function getSharedThemeByCode(code, { viewerUserId = null, pool = null } = {}) {
  const normalized = String(code || '').trim().toUpperCase();
  if (!normalized) {
    throw makeThemeHttpError(400, 'Vui lòng nhập mã chia sẻ giao diện (ví dụ: SJ-XXXXXX).');
  }
  const sqliteDb = resolveSqliteDb(pool);
  return withEnsuredThemeTable(sqliteDb, () => {
    const row = sqliteDb
      .prepare('SELECT * FROM shared_custom_themes WHERE UPPER(share_code) = ?')
      .get(normalized);
    if (!row) {
      throw makeThemeHttpError(404, `Không tìm thấy giao diện với mã chia sẻ "${normalized}".`);
    }
    let likedSet = new Set();
    if (viewerUserId) {
      const liked = sqliteDb
        .prepare('SELECT 1 FROM shared_theme_likes WHERE theme_id = ? AND user_id = ?')
        .get(row.id, String(viewerUserId));
      if (liked) likedSet.add(row.id);
    }
    return hydrateSharedThemeRow(row, likedSet);
  });
}

function toggleLikeSharedTheme(themeId, userId, { pool = null } = {}) {
  if (!userId) {
    throw makeThemeHttpError(401, 'Vui lòng đăng nhập để thả tim giao diện.');
  }
  const sqliteDb = resolveSqliteDb(pool);
  return withEnsuredThemeTable(sqliteDb, () => {
    const tx = sqliteDb.transaction(() => {
      const row = sqliteDb.prepare('SELECT id FROM shared_custom_themes WHERE id = ?').get(String(themeId));
      if (!row) {
        throw makeThemeHttpError(404, 'Không tìm thấy giao diện được chia sẻ.');
      }
      const existing = sqliteDb
        .prepare('SELECT 1 FROM shared_theme_likes WHERE theme_id = ? AND user_id = ?')
        .get(String(themeId), String(userId));
      let liked = false;
      if (existing) {
        sqliteDb
          .prepare('DELETE FROM shared_theme_likes WHERE theme_id = ? AND user_id = ?')
          .run(String(themeId), String(userId));
        liked = false;
      } else {
        sqliteDb
          .prepare('INSERT OR IGNORE INTO shared_theme_likes (theme_id, user_id, created_at) VALUES (?, ?, ?)')
          .run(String(themeId), String(userId), new Date().toISOString());
        liked = true;
      }
      const cntRow = sqliteDb
        .prepare('SELECT COUNT(*) AS cnt FROM shared_theme_likes WHERE theme_id = ?')
        .get(String(themeId));
      const likesCount = Number(cntRow?.cnt || 0);
      sqliteDb
        .prepare('UPDATE shared_custom_themes SET likes_count = ? WHERE id = ?')
        .run(likesCount, String(themeId));
      return { liked, likesCount };
    });
    return tx();
  });
}

function recordApplySharedTheme(themeId, { viewerUserId = null, pool = null } = {}) {
  const sqliteDb = resolveSqliteDb(pool);
  return withEnsuredThemeTable(sqliteDb, () => {
    const row = sqliteDb.prepare('SELECT * FROM shared_custom_themes WHERE id = ?').get(String(themeId));
    if (!row) {
      throw makeThemeHttpError(404, 'Không tìm thấy giao diện được chia sẻ.');
    }
    sqliteDb
      .prepare('UPDATE shared_custom_themes SET applies_count = COALESCE(applies_count, 0) + 1 WHERE id = ?')
      .run(String(themeId));
    const updated = sqliteDb.prepare('SELECT * FROM shared_custom_themes WHERE id = ?').get(String(themeId));
    let likedSet = new Set();
    if (viewerUserId) {
      const liked = sqliteDb
        .prepare('SELECT 1 FROM shared_theme_likes WHERE theme_id = ? AND user_id = ?')
        .get(String(themeId), String(viewerUserId));
      if (liked) likedSet.add(String(themeId));
    }
    return hydrateSharedThemeRow(updated, likedSet);
  });
}

function deleteSharedTheme(themeId, { userId, isHost = false } = {}, { pool = null } = {}) {
  if (!userId) {
    throw makeThemeHttpError(401, 'Vui lòng đăng nhập để xóa giao diện.');
  }
  const sqliteDb = resolveSqliteDb(pool);
  return withEnsuredThemeTable(sqliteDb, () => {
    const tx = sqliteDb.transaction(() => {
      const row = sqliteDb.prepare('SELECT id, author_id FROM shared_custom_themes WHERE id = ?').get(String(themeId));
      if (!row) {
        throw makeThemeHttpError(404, 'Không tìm thấy giao diện được chia sẻ.');
      }
      if (!isHost && String(row.author_id) !== String(userId)) {
        throw makeThemeHttpError(403, 'Bạn không có quyền xóa giao diện của người khác.');
      }
      sqliteDb.prepare('DELETE FROM shared_theme_likes WHERE theme_id = ?').run(String(themeId));
      sqliteDb.prepare('DELETE FROM shared_custom_themes WHERE id = ?').run(String(themeId));
      return { deleted: true, id: String(themeId) };
    });
    return tx();
  });
}

module.exports = {
  DEFAULT_CELEBRATION_3D,
  DEFAULT_UI_3D_LEVEL,
  VALID_THEME_MODES,
  VALID_UI_3D_LEVELS,
  clearUserThemePreference,
  getSchoolThemeConfig,
  getGlobalThemeConfig: getSchoolThemeConfig,
  getUserThemePreference,
  saveSchoolThemeConfig,
  saveGlobalThemeConfig: saveSchoolThemeConfig,
  saveUserThemePreference,
  validateCelebration3D,
  sanitizeCelebration3D: validateCelebration3D,
  validateCustomTheme,
  sanitizeCustomTheme: validateCustomTheme,
  validateUi3dLevel,
  publishSharedTheme,
  listSharedThemes,
  getSharedThemeByCode,
  toggleLikeSharedTheme,
  recordApplySharedTheme,
  deleteSharedTheme
};
