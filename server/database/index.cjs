'use strict';

/**
 * ChauCaoJudge LAN — Embedded Zero-Config Database Facade
 * 
 * Hỗ trợ chuyển đổi linh hoạt:
 * - 'sqlite' (Mặc định): Chạy qua SQLite nhúng trực tiếp (better-sqlite3) với WAL mode & zero-config.
 * - 'json' (Fallback): Chạy qua file schooljudge_data.json truyền thống (server/db.cjs).
 */

const fs = require('fs');
const path = require('path');

// Tự động nạp file .env nếu có (Node v20.12+)
const envPath = path.resolve(__dirname, '..', '..', '.env');
if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(envPath);
  } catch (e) {}
}

const mode = (process.env.SCHOOLJUDGE_DB_MODE || 'sqlite').toLowerCase();

if (mode === 'json') {
  console.log('📦 [Database Mode]: Đang chạy ở chế độ Fallback JSON (schooljudge_data.json)');
  module.exports = require('../db.cjs');
} else {
  console.log('🗄️ [Database Mode]: Đang chạy ở chế độ SQLite nhúng trực tiếp (better-sqlite3 WAL)');
  module.exports = require('./pgAdapter.cjs');
}
