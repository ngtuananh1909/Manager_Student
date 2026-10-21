const fs = require('fs');
const path = require('path');
const db = require('./db.cjs');

class AuditLogger {
  constructor() {
    this.primaryLogsDir = this.ensureDir(path.join(db.DATA_DIR || process.cwd(), 'logs'));
    // Also mirror to project root logs/ if running in a different DATA_DIR so it's super easy to find
    this.localLogsDir = (db.DATA_DIR && db.DATA_DIR !== process.cwd()) 
      ? this.ensureDir(path.join(process.cwd(), 'logs')) 
      : null;
  }

  ensureDir(dirPath) {
    try {
      if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
      }
      return dirPath;
    } catch (e) {
      console.error('AuditLogger mkdir error:', e.message);
      return null;
    }
  }

  formatTime(date = new Date()) {
    const pad = (n) => String(n).padStart(2, '0');
    const d = pad(date.getDate());
    const m = pad(date.getMonth() + 1);
    const y = date.getFullYear();
    const h = pad(date.getHours());
    const min = pad(date.getMinutes());
    const s = pad(date.getSeconds());
    return `${d}/${m}/${y} ${h}:${min}:${s}`;
  }

  sanitizeFileName(str) {
    if (!str) return 'chung';
    // Remove Vietnamese accents for clean cross-platform filenames
    const cleanStr = String(str)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .replace(/[\\/:*?"<>|#%&{}\\$!'@+`=]/g, '_')
      .replace(/\s+/g, '_')
      .replace(/_+/g, '_')
      .slice(0, 60);
    return cleanStr || 'chung';
  }

  getContestLogPath(contestId, contestTitle) {
    const safeTitle = this.sanitizeFileName(contestTitle || contestId);
    return path.join(this.primaryLogsDir, `nhat_ky_thi_${safeTitle}.txt`);
  }

  getGeneralLogPath() {
    return path.join(this.primaryLogsDir, 'nhat_ky_phong_thi.txt');
  }

  writeLineToFile(filePath, line) {
    try {
      if (!fs.existsSync(filePath)) {
        const header = `================================================================================\n` +
                       `                   NHẬT KÝ THEO DÕI PHÒNG THI - SCHOOLJUDGE LAN\n` +
                       `                   Tạo lúc: ${this.formatTime()}\n` +
                       `================================================================================\n\n`;
        fs.writeFileSync(filePath, header, 'utf8');
      }
      fs.appendFileSync(filePath, line + '\n', 'utf8');
    } catch (e) {
      console.error('AuditLogger write error:', e.message);
    }
  }

  /**
   * Log an exam event
   * @param {Object} event
   * @param {string} event.contestId
   * @param {string} [event.contestTitle]
   * @param {string} event.userId
   * @param {string} [event.username]
   * @param {string} [event.fullName]
   * @param {string} [event.className]
   * @param {string} [event.ip]
   * @param {string} event.action - e.g. 'VÀO THI', 'RỜI TAB', 'QUAY LẠI', 'NỘP BÀI', 'CẢNH BÁO', 'KHÓA MÁY', 'MỞ KHÓA'
   * @param {string} event.details - description
   */
  logExamEvent(event) {
    const timeStr = this.formatTime();
    const actionTag = event.action ? `[${event.action.toUpperCase()}]` : '[HOẠT ĐỘNG]';
    const studentInfo = `${event.fullName || 'Thí sinh'} (@${event.username || event.userId})` +
      (event.className ? ` - Lớp: ${event.className}` : '') +
      (event.ip ? ` - IP: ${event.ip}` : '');

    const line = `[${timeStr}] ${actionTag} ${studentInfo}\n` +
                 `              Chi tiết: ${event.details || 'Không có mô tả'}\n`;

    // 1. Write to contest specific log file
    if (event.contestId) {
      const contestFile = this.getContestLogPath(event.contestId, event.contestTitle);
      this.writeLineToFile(contestFile, line);

      if (this.localLogsDir) {
        const localContestFile = path.join(this.localLogsDir, path.basename(contestFile));
        this.writeLineToFile(localContestFile, line);
      }
    }

    // 2. Write to master general log file
    const generalFile = this.getGeneralLogPath();
    this.writeLineToFile(generalFile, line);
    if (this.localLogsDir) {
      const localGeneralFile = path.join(this.localLogsDir, 'nhat_ky_phong_thi.txt');
      this.writeLineToFile(localGeneralFile, line);
    }
  }

  /**
   * Read raw content of a contest log file
   */
  readContestLog(contestId, contestTitle) {
    const primary = this.getContestLogPath(contestId, contestTitle);
    if (fs.existsSync(primary)) {
      return fs.readFileSync(primary, 'utf8');
    }
    if (this.localLogsDir) {
      const local = path.join(this.localLogsDir, path.basename(primary));
      if (fs.existsSync(local)) {
        return fs.readFileSync(local, 'utf8');
      }
    }
    return 'Chưa có nhật ký ghi nhận cho kỳ thi này.';
  }
}

module.exports = new AuditLogger();
