'use strict';

const fs = require('fs');
const path = require('path');
const pool = require('./pool.cjs');
const { createDatabaseBackup } = require('../../scripts/backup-db.cjs');

/**
 * Chạy toàn bộ migrations an toàn:
 * 1. Tự động backup DB trước khi migrate
 * 2. Tạo bảng schema_migrations để theo dõi phiên bản
 * 3. Chỉ chạy các file chưa từng chạy, theo thứ tự tên file
 * 4. Mỗi migration chạy trong transaction nguyên tử
 */
async function runMigrations(options = { backup: true }) {
  const migrationsDir = path.join(__dirname, 'migrations');
  if (!fs.existsSync(migrationsDir)) {
    return { applied: [], skipped: [] };
  }

  // 1. Tạo bảng schema_migrations nếu chưa có
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version VARCHAR(100) PRIMARY KEY,
      applied_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  // 2. Lấy danh sách migration đã chạy
  const appliedRes = await pool.query('SELECT version FROM schema_migrations');
  const appliedSet = new Set(appliedRes.rows.map(r => r.version));

  // 3. Quét các file .sql
  const files = fs.readdirSync(migrationsDir)
    .filter(f => f.endsWith('.sql'))
    .sort();

  const pending = files.filter(f => !appliedSet.has(f));

  if (pending.length === 0) {
    return { applied: [], skipped: files };
  }

  // 4. Nếu có migration cần chạy và bật backup -> tự động sao lưu trước
  if (options.backup) {
    try {
      createDatabaseBackup();
    } catch (err) {
      console.warn('⚠️ [Migrator] Không thể sao lưu tự động trước migration:', err.message);
    }
  }

  const applied = [];
  for (const file of pending) {
    const filePath = path.join(migrationsDir, file);
    const sql = fs.readFileSync(filePath, 'utf8');

    console.log(`🚀 [Migrator] Đang áp dụng migration: ${file}...`);
    await pool.transaction(async (client) => {
      await client.query(sql);
      await client.query(
        'INSERT INTO schema_migrations (version, applied_at) VALUES ($1, NOW()) ON CONFLICT (version) DO NOTHING',
        [file]
      );
    });

    console.log(`✅ [Migrator] Hoàn tất migration: ${file}`);
    applied.push(file);
  }

  return { applied, skipped: files.filter(f => appliedSet.has(f)) };
}

if (require.main === module) {
  runMigrations()
    .then((res) => {
      console.log('🎉 Migrations hoàn tất:', res);
      process.exit(0);
    })
    .catch((err) => {
      console.error('❌ Migration thất bại:', err);
      process.exit(1);
    });
}

module.exports = {
  runMigrations
};
