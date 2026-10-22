/**
 * ChauCaoJudge - Bulk DOCX to PDF Conversion Utility using LibreOffice Headless
 * Usage: node scripts/convert-docx-to-pdf.cjs
 */

const fs = require('fs');
const path = require('path');
const { execSync, execFileSync } = require('child_process');
const os = require('os');

console.log('=== CHAUCAOJUDGE - CHUYỂN ĐỔI HÀNG LOẠT DOCX SANG PDF BẰNG LIBREOFFICE ===\n');

// 1. Detect LibreOffice / soffice executable
function findSoffice() {
  if (process.env.SOFFICE_PATH && fs.existsSync(process.env.SOFFICE_PATH)) {
    return process.env.SOFFICE_PATH;
  }
  const candidates = ['soffice', 'libreoffice'];
  if (process.platform === 'win32') {
    candidates.push(
      'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
      'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe'
    );
  } else if (process.platform === 'darwin') {
    candidates.push('/Applications/LibreOffice.app/Contents/MacOS/soffice');
  } else {
    candidates.push(
      '/usr/bin/soffice',
      '/usr/bin/libreoffice',
      '/usr/local/bin/soffice'
    );
  }

  for (const cmd of candidates) {
    if (cmd.includes('/') || cmd.includes('\\')) {
      if (fs.existsSync(cmd)) return cmd;
    } else {
      try {
        const checkCmd = process.platform === 'win32' ? `where ${cmd}` : `which ${cmd}`;
        const out = execSync(checkCmd, { stdio: ['pipe', 'pipe', 'ignore'], timeout: 2000 }).toString().trim();
        if (out) return out.split(/\r?\n/)[0].trim();
      } catch (e) {}
    }
  }
  return null;
}

const sofficeBin = findSoffice();
if (!sofficeBin) {
  console.error('❌ KHÔNG TÌM THẤY LIBREOFFICE (soffice)!');
  console.error('👉 Trên VPS Linux (Ubuntu / Debian), vui lòng cài đặt bằng lệnh:');
  console.error('   sudo apt update && sudo apt install -y libreoffice-writer fonts-liberation fonts-crosextra-carlito\n');
  console.error('👉 Trên Windows, vui lòng tải và cài đặt LibreOffice từ: https://www.libreoffice.org/');
  process.exit(1);
}

console.log(`✓ Đã tìm thấy LibreOffice: ${sofficeBin}\n`);

// 2. Conversion helper
function convertDocx(docxPath, outDir) {
  const baseName = path.basename(docxPath, path.extname(docxPath));
  const expectedPdf = path.join(outDir, `${baseName}.pdf`);

  if (fs.existsSync(expectedPdf)) {
    const docxTime = fs.statSync(docxPath).mtimeMs;
    const pdfTime = fs.statSync(expectedPdf).mtimeMs;
    if (pdfTime >= docxTime && fs.statSync(expectedPdf).size > 0) {
      return { status: 'skipped', path: expectedPdf };
    }
  }

  const tempProfile = path.join(os.tmpdir(), `soffice_cli_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`);
  const fileUri = 'file:///' + tempProfile.replace(/\\/g, '/');

  try {
    execFileSync(sofficeBin, [
      `-env:UserInstallation=${fileUri}`,
      '--headless',
      '--convert-to',
      'pdf',
      '--outdir',
      outDir,
      docxPath
    ], { timeout: 60000, stdio: ['pipe', 'pipe', 'pipe'] });

    if (fs.existsSync(expectedPdf) && fs.statSync(expectedPdf).size > 0) {
      return { status: 'converted', path: expectedPdf };
    }
    return { status: 'failed', error: 'PDF file was not created' };
  } catch (err) {
    return { status: 'failed', error: err.message };
  } finally {
    try {
      if (fs.existsSync(tempProfile)) {
        fs.rmSync(tempProfile, { recursive: true, force: true });
      }
    } catch (e) {}
  }
}

// 3. Scan & Convert files
const dbFile = path.join(process.cwd(), 'schooljudge_data.json');
let dbData = null;
if (fs.existsSync(dbFile)) {
  try {
    dbData = JSON.parse(fs.readFileSync(dbFile, 'utf8'));
  } catch (e) {
    console.warn('Không thể đọc file schooljudge_data.json:', e.message);
  }
}

const uploadsDirs = [
  path.join(process.cwd(), 'uploads', 'pdfs'),
  path.join(process.cwd(), 'uploads')
];
if (process.env.APPDATA) {
  uploadsDirs.push(path.join(process.env.APPDATA, 'chaucaojudge', 'data', 'uploads', 'pdfs'));
}

let totalProcessed = 0;
let totalConverted = 0;
let totalSkipped = 0;
let totalFailed = 0;

// Scan directories for any .docx/.doc files
for (const dir of uploadsDirs) {
  if (!fs.existsSync(dir)) continue;
  console.log(`📁 Đang quét thư mục: ${dir}...`);
  const files = fs.readdirSync(dir);
  for (const f of files) {
    if (f.toLowerCase().endsWith('.docx') || f.toLowerCase().endsWith('.doc')) {
      const fullPath = path.join(dir, f);
      totalProcessed++;
      process.stdout.write(`  [${totalProcessed}] ${f} ... `);
      const res = convertDocx(fullPath, dir);
      if (res.status === 'converted') {
        console.log('✓ ĐÃ CHUYỂN ĐỔI');
        totalConverted++;
      } else if (res.status === 'skipped') {
        console.log('— ĐÃ CÓ (Bỏ qua)');
        totalSkipped++;
      } else {
        console.log(`✗ THẤT BẠI: ${res.error}`);
        totalFailed++;
      }
    }
  }
}

// Update DB records
if (dbData) {
  let dbChanged = false;

  // Contests
  if (Array.isArray(dbData.contests)) {
    for (const c of dbData.contests) {
      if (c._pdfDiskPath && (c._pdfDiskPath.toLowerCase().endsWith('.docx') || c._pdfDiskPath.toLowerCase().endsWith('.doc'))) {
        const outDir = path.dirname(c._pdfDiskPath);
        const baseName = path.basename(c._pdfDiskPath, path.extname(c._pdfDiskPath));
        const pdfPath = path.join(outDir, `${baseName}.pdf`);
        if (fs.existsSync(pdfPath)) {
          c.statementPdf = `/api/contests/${c.id}/statement-pdf`;
          c._pdfConvertedDiskPath = pdfPath;
          dbChanged = true;
        }
      }
    }
  }

  // Problems
  if (Array.isArray(dbData.problems)) {
    for (const p of dbData.problems) {
      if (p._pdfDiskPath && (p._pdfDiskPath.toLowerCase().endsWith('.docx') || p._pdfDiskPath.toLowerCase().endsWith('.doc'))) {
        const outDir = path.dirname(p._pdfDiskPath);
        const baseName = path.basename(p._pdfDiskPath, path.extname(p._pdfDiskPath));
        const pdfPath = path.join(outDir, `${baseName}.pdf`);
        if (fs.existsSync(pdfPath)) {
          p.statementPdf = `/api/problems/${p.id}/statement-pdf`;
          p._pdfConvertedDiskPath = pdfPath;
          dbChanged = true;
        }
      }
    }
  }

  if (dbChanged) {
    fs.writeFileSync(dbFile, JSON.stringify(dbData, null, 2), 'utf8');
    console.log('\n✓ Đã đồng bộ đường dẫn statementPdf vào CSDL (schooljudge_data.json)!');
  }
}

console.log('\n=== KẾT QUẢ HOÀN THÀNH ===');
console.log(`- Tổng số file quét: ${totalProcessed}`);
console.log(`- Đã chuyển đổi mới: ${totalConverted}`);
console.log(`- Đã có sẵn (bỏ qua): ${totalSkipped}`);
console.log(`- Lỗi: ${totalFailed}`);
console.log('===========================\n');
