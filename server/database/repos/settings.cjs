'use strict';

const { query } = require('../pool.cjs');

const DEFAULT_ANTI_ROTE_CONFIG = {
  mastery_pass_threshold: 70,
  weight_variant: 0.35,
  weight_exam: 0.30,
  weight_review_day7: 0.20,
  weight_independence: 0.15,
  hint_penalties: {
    "1": 5,
    "2": 15,
    "3": 30
  },
  wrong_submit_penalty: 2,
  submission_error_penalty: 2, // alias tương thích
  variant_fail_threshold: 3,
  review_wait_days: 7,
  review_pass_score: 100, // Điểm tối thiểu bài ôn phải đạt (mặc định 100 = AC)
  min_token_threshold_for_hash: 25,
  canonical_hash_ratio: 0.30,
  red_flag_consecutive_fails: 8,
  red_flag_inactivity_days: 7,
  anti_rote_start_date: '2026-10-24',
  signal_window_days: 14,
  topic_anti_rote_enabled: {
    'topic-1': true,
    'topic-2': true,
    'topic-3': true,
    'topic-4': true,
    'topic-5': true,
    'topic-6': true,
    'topic-7': true,
    'topic-8': true,
    'topic-9': true,
    'topic-10': true,
    'topic-11': true,
    'topic-12': false,
    'topic-13': false,
    'topic-14': false,
    'topic-15': false,
    'topic-16': false,
    'topic-17': false,
    'topic-18': false,
    'topic-19': false,
    'topic-20': false
  }
};

/**
 * Kiểm tra xem một chủ đề có được bật tính năng anti-rote hay không
 * Mặc định Phase 0-3 (topic-1 đến topic-11) là bật, từ Phase 4 (topic-12) trở đi là tắt.
 */
function isTopicAntiRoteEnabled(topicId, config = {}) {
  if (!topicId) return false;
  const map = config.topic_anti_rote_enabled || {};
  if (map[topicId] !== undefined) return !!map[topicId];
  if (typeof topicId === 'string' && (
    topicId.startsWith('topic-test') ||
    topicId.startsWith('topic-hk-') ||
    topicId.startsWith('topic-fallback-') ||
    topicId.startsWith('topic-4c-')
  )) {
    return true;
  }
  const defaultEnabled = [
    'topic-1', 'topic-2', 'topic-3', 'topic-4', 'topic-5',
    'topic-6', 'topic-7', 'topic-8', 'topic-9', 'topic-10', 'topic-11'
  ];
  return defaultEnabled.includes(topicId);
}

const DEFAULT_SETTINGS = {
  serverName: "ChauCaoJudge LAN - Máy Chủ Chấm Bài C++",
  port: 4000,
  compilerPath: "g++",
  useDocker: true,
  dockerImage: "gcc:13-bookworm",
  globalMemoryLimit: 256,
  contestMode: false,
  contestEndTime: null,
  freezeScoreboard: false,
  allowCustomRun: true,
  submissionMode: 'direct',
  submissionsClosed: false,
  device_registration_enabled: false,
  cpuVendorMode: 'auto',
  cpuPerformanceMode: 'balanced',
  cpuCustomJudgeWorkers: null,
  cpuCustomCompileLimit: null,
  cpuCustomQueueConcurrency: null,
  anti_rote_config: DEFAULT_ANTI_ROTE_CONFIG
};

const VALID_CPU_VENDOR_MODES = new Set([
  'auto',
  'intel_hybrid',
  'intel_standard',
  'amd_ryzen',
  'generic_vm'
]);

const VALID_CPU_PERFORMANCE_MODES = new Set([
  'quiet',
  'balanced',
  'turbo',
  'strict_fair',
  'custom'
]);

const NULLABLE_POSITIVE_INT_SETTING_KEYS = new Set([
  'cpuCustomJudgeWorkers',
  'cpuCustomCompileLimit',
  'cpuCustomQueueConcurrency'
]);

/**
 * Chuẩn hóa giá trị từ SQLite/PostgreSQL sang đúng kiểu dữ liệu nguyên bản (boolean, number, object, string)
 */
function parseSettingValue(key, val) {
  if (NULLABLE_POSITIVE_INT_SETTING_KEYS.has(key)) {
    if (val === null || val === undefined || val === '' || val === 'null') return null;
    const rawStr = typeof val === 'string' ? val.replace(/^["']|["']$/g, '').trim() : String(val);
    if (!rawStr || rawStr === 'null') return null;
    const n = Number(rawStr);
    if (!Number.isFinite(n) || n <= 0) return null;
    return Math.max(1, Math.min(256, Math.round(n)));
  }

  if (key === 'cpuVendorMode') {
    const raw = val === null || val === undefined
      ? 'auto'
      : String(val).replace(/^["']|["']$/g, '').trim().toLowerCase();
    return VALID_CPU_VENDOR_MODES.has(raw) ? raw : 'auto';
  }

  if (key === 'cpuPerformanceMode') {
    const raw = val === null || val === undefined
      ? 'balanced'
      : String(val).replace(/^["']|["']$/g, '').trim().toLowerCase();
    return VALID_CPU_PERFORMANCE_MODES.has(raw) ? raw : 'balanced';
  }

  if (val === null || val === undefined) return null;
  if (typeof val === 'boolean' || typeof val === 'number') return val;
  if (typeof val === 'object') return val;

  const str = String(val).trim();

  // Thử JSON.parse trước
  try {
    const parsed = JSON.parse(str);
    if (parsed !== null && parsed !== undefined) {
      if (key === 'contestMode' || key === 'useDocker' || key === 'allowCustomRun' || key === 'freezeScoreboard' || key === 'submissionsClosed' || key === 'device_registration_enabled') {
        if (parsed === '1.0' || parsed === '1' || parsed === 1 || parsed === true || parsed === 'true') return true;
        if (parsed === '0.0' || parsed === '0' || parsed === 0 || parsed === false || parsed === 'false') return false;
      }
      return parsed;
    }
  } catch {}

  // Heuristics cho chuỗi boolean / null đặc thù
  if (str === 'true' || str === '1' || str === '1.0') return true;
  if (str === 'false' || str === '0' || str === '0.0') return false;
  if (str === 'null' || str === '') return null;

  // Gỡ bỏ dấu nháy kép bọc ngoài nếu bị stringify 2 lần
  if ((str.startsWith('"') && str.endsWith('"')) || (str.startsWith("'") && str.endsWith("'"))) {
    const unquoted = str.slice(1, -1);
    if (unquoted === 'true') return true;
    if (unquoted === 'false') return false;
    return unquoted;
  }

  return str;
}

/**
 * Lấy toàn bộ cài đặt hệ thống (ghép từ bảng settings hoặc giá trị mặc định)
 */
async function getSettings() {
  const sql = 'SELECT key, value FROM settings';
  const res = await query(sql);
  const current = { ...DEFAULT_SETTINGS };

  for (const row of res.rows) {
    current[row.key] = parseSettingValue(row.key, row.value);
  }
  return current;
}

/**
 * Lấy riêng cấu hình Anti-Rote
 */
async function getAntiRoteConfig() {
  const all = await getSettings();
  return {
    ...DEFAULT_ANTI_ROTE_CONFIG,
    ...all.anti_rote_config
  };
}

/**
 * Cập nhật cấu hình hệ thống
 */
async function updateSettings(newSettings = {}) {
  for (const [key, rawValue] of Object.entries(newSettings)) {
    const value = parseSettingValue(key, rawValue);
    await query(`
      INSERT INTO settings (key, value, updated_at)
      VALUES ($1, $2, NOW())
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
    `, [key, JSON.stringify(value)]);
  }
  return await getSettings();
}

/**
 * Cập nhật riêng cấu hình Anti-Rote
 */
async function updateAntiRoteConfig(newConfig = {}) {
  const current = await getAntiRoteConfig();
  const merged = { ...current, ...newConfig };
  await updateSettings({ anti_rote_config: merged });
  return merged;
}

module.exports = {
  getSettings,
  updateSettings,
  getAntiRoteConfig,
  updateAntiRoteConfig,
  isTopicAntiRoteEnabled,
  parseSettingValue,
  DEFAULT_SETTINGS,
  DEFAULT_ANTI_ROTE_CONFIG
};
