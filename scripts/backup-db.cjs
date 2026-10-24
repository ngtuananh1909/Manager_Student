'use strict';

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

function pruneOldBackups(backupDir, keepCount = 10) {
  if (!fs.existsSync(backupDir)) return;
  try {
    const files = fs.readdirSync(backupDir)
      .filter(f => f.startsWith('backup_') && f.endsWith('.sql'))
      .sort()
      .reverse(); // Mới nhất xếp trước

    if (files.length > keepCount) {
      const toDelete = files.slice(keepCount);
      for (const file of toDelete) {
        try {
          fs.unlinkSync(path.join(backupDir, file));
          console.log(`🧹 [Backup] Đã dọn dẹp bản sao lưu cũ: ${file}`);
        } catch (delErr) {
          console.warn(`⚠️ [Backup] Không thể xóa bản sao lưu cũ ${file}:`, delErr.message);
        }
      }
    }
  } catch (err) {
    console.warn('⚠️ [Backup] Lỗi khi dọn dẹp bản sao lưu cũ:', err.message);
  }
}

function createDatabaseBackup(backupDir = path.join(__dirname, '..', 'backups'), keepCount = 10) {
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
  const backupFileName = `backup_${timestamp}.sql`;
  const backupFilePath = path.join(backupDir, backupFileName);

  console.log(`📦 [Backup] Đang tạo bản sao lưu dữ liệu tại: ${backupFilePath}`);

  let success = false;

  // 1. Thử lệnh pg_dump trực tiếp trên máy host
  try {
    const host = process.env.PG_HOST || '127.0.0.1';
    const port = process.env.PG_PORT || '5432';
    const user = process.env.PG_USER || 'chaucaojudge_admin';
    const db = process.env.PG_DATABASE || 'chaucaojudge';
    const password = process.env.PG_PASSWORD || 'chaucaojudge_secret_2026';

    const cmd = `pg_dump -h ${host} -p ${port} -U ${user} -d ${db} -F p -f "${backupFilePath}"`;
    execSync(cmd, {
      env: { ...process.env, PGPASSWORD: password },
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 30000
    });

    if (fs.existsSync(backupFilePath) && fs.statSync(backupFilePath).size > 0) {
      console.log(`✅ [Backup] Sao lưu thành công bằng pg_dump native (${fs.statSync(backupFilePath).size} bytes).`);
      success = true;
    }
  } catch (err) {
    // Thử bước tiếp theo qua Docker
  }

  // 2. Thử qua Docker exec chaucaojudge_db nếu native thất bại
  if (!success) {
    try {
      const cmd = `docker exec chaucaojudge_db pg_dump -U chaucaojudge_admin chaucaojudge`;
      const output = execSync(cmd, {
        maxBuffer: 50 * 1024 * 1024,
        timeout: 30000
      });

      if (output && output.length > 0) {
        fs.writeFileSync(backupFilePath, output);
        console.log(`✅ [Backup] Sao lưu thành công qua Docker chaucaojudge_db (${output.length} bytes).`);
        success = true;
      }
    } catch (err) {
      // Docker thất bại
    }
  }

  if (!success) {
    throw new Error('Không thể thực hiện pg_dump qua cả native lẫn Docker container!');
  }

  // Giữ 10 bản gần nhất, xóa bản cũ hơn
  pruneOldBackups(backupDir, keepCount);

  return backupFilePath;
}

if (require.main === module) {
  try {
    const file = createDatabaseBackup();
    console.log(`🎉 Backup hoàn tất: ${file}`);
    process.exit(0);
  } catch (err) {
    console.error(`❌ Backup thất bại:`, err.message);
    process.exit(1);
  }
}

module.exports = {
  createDatabaseBackup,
  pruneOldBackups
};
