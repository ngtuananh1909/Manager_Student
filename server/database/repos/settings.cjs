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
  anti_rote_start_date: '2026-10-24'
};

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
  anti_rote_config: DEFAULT_ANTI_ROTE_CONFIG
};

/**
 * Lấy toàn bộ cài đặt hệ thống (ghép từ bảng settings hoặc giá trị mặc định)
 */
async function getSettings() {
  const sql = 'SELECT key, value FROM settings';
  const res = await query(sql);
  const current = { ...DEFAULT_SETTINGS };

  for (const row of res.rows) {
    current[row.key] = row.value;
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
    ...(all.anti_rote_config || {})
  };
}

/**
 * Cập nhật cấu hình hệ thống
 */
async function updateSettings(newSettings = {}) {
  for (const [key, value] of Object.entries(newSettings)) {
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
  DEFAULT_SETTINGS,
  DEFAULT_ANTI_ROTE_CONFIG
};
