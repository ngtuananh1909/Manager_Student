/**
 * ChauCaoJudge - Đồng bộ lại file đề bài cho toàn bộ kỳ thi cũ
 * Usage: node scripts/sync-all-statements.cjs
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const mammoth = require('mammoth');
const pool = require('../server/database/pool.cjs');

async function syncAllStatements() {
  console.log('=== BẮT ĐẦU ĐỒNG BỘ FILE ĐỀ BÀI CHO CÁC KỲ THI CŨ ===\n');

  // 1. Tạo thư mục đích
  const targetDirs = [
    path.resolve('uploads/pdfs'),
    path.resolve('storage/statements')
  ];

  for (const dir of targetDirs) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
      console.log(`✓ Đã tạo thư mục: ${dir}`);
    }
  }

  // 2. Tìm thư mục nguồn AppData
  const appDataDirs = [
    path.join(os.homedir(), 'AppData', 'Roaming', 'chaucaojudge', 'data', 'uploads', 'pdfs'),
    process.env.APPDATA ? path.join(process.env.APPDATA, 'chaucaojudge', 'data', 'uploads', 'pdfs') : null
  ].filter(Boolean);

  let sourceDir = null;
  for (const d of appDataDirs) {
    if (fs.existsSync(d)) {
      sourceDir = d;
      break;
    }
  }

  if (sourceDir) {
    console.log(`📁 Thư mục nguồn AppData: ${sourceDir}`);
    const files = fs.readdirSync(sourceDir);
    let copiedCount = 0;
    for (const f of files) {
      const srcFile = path.join(sourceDir, f);
      for (const tDir of targetDirs) {
        const destFile = path.join(tDir, f);
        if (!fs.existsSync(destFile)) {
          fs.copyFileSync(srcFile, destFile);
          copiedCount++;
        }
      }
    }
    console.log(`✓ Đã sao chép đồng bộ ${files.length} file tài liệu đề sang uploads/pdfs & storage/statements (mới chép: ${copiedCount})\n`);
  } else {
    console.log('ℹ Không tìm thấy thư mục AppData, kiểm tra tài liệu trong project hiện tại.');
  }

  // 3. Xử lý kỳ thi Kiem_tra_danh_gia_HSG_Tin hoc_THCS (cnt-cfcef63f-e7ad-401a-b15d-7d2eac4f3290)
  const targetContestId = 'cnt-cfcef63f-e7ad-401a-b15d-7d2eac4f3290';
  const sourceDocxName = 'contest_cnt-2f61ad25-72ed-4081-ae21-f5510baa014f_1790948538762_De_test_HSG_lan_2_tuan1_thang_10.docx';
  const targetDocxName = `contest_${targetContestId}_De_test_HSG_lan_2_tuan1_thang_10.docx`;

  for (const tDir of targetDirs) {
    const srcPath = path.join(tDir, sourceDocxName);
    const destPath = path.join(tDir, targetDocxName);
    if (fs.existsSync(srcPath) && !fs.existsSync(destPath)) {
      fs.copyFileSync(srcPath, destPath);
      console.log(`✓ Đã nhân bản file đề cho "${targetContestId}": ${targetDocxName} tại ${tDir}`);
    }
  }

  // Chuyển file docx của Kiem_tra_danh_gia sang HTML
  let hsgDocxPath = path.resolve('uploads/pdfs', targetDocxName);
  if (!fs.existsSync(hsgDocxPath)) {
    hsgDocxPath = path.resolve('uploads/pdfs', sourceDocxName);
  }

  let hsgHtml = '';
  if (fs.existsSync(hsgDocxPath)) {
    try {
      const converted = await mammoth.convertToHtml({ path: hsgDocxPath });
      hsgHtml = converted.value || '';
      console.log(`✓ Đã parse HTML đề bài từ docx (${hsgHtml.length} ký tự) cho "${targetContestId}"`);
    } catch (e) {
      console.warn('Lỗi mammoth parse:', e.message);
    }
  }

  // Cập nhật CSDL PostgreSQL cho kỳ thi này
  await pool.query(`
    UPDATE contests
    SET pdf_url = $1,
        pdf_file_name = $2,
        statement_html = CASE WHEN LENGTH(COALESCE(statement_html, '')) < 50 THEN $3 ELSE statement_html END
    WHERE id = $4
  `, [
    `/api/contests/${targetContestId}/pdf`,
    'De_test_HSG_lan_2_tuan1_thang_10.docx',
    hsgHtml,
    targetContestId
  ]);

  // Cập nhật các bài tập thuộc kỳ thi này
  await pool.query(`
    UPDATE problems
    SET pdf_url = $1,
        pdf_file_name = $2
    WHERE id IN (
      SELECT problem_id FROM contest_problems WHERE contest_id = $3
    )
  `, [
    `/api/contests/${targetContestId}/pdf`,
    'De_test_HSG_lan_2_tuan1_thang_10.docx',
    targetContestId
  ]);
  console.log(`✓ Đã cập nhật pdf_url & pdf_file_name cho kỳ thi Kiem_tra_danh_gia_HSG_Tin hoc_THCS trong PostgreSQL!`);

  // 4. Quét và đồng bộ toàn bộ 15 kỳ thi trong PostgreSQL
  console.log('\n--- ĐỒNG BỘ TOÀN BỘ DANH SÁCH KỲ THI TRONG CSDL ---');
  const resContests = await pool.query('SELECT id, title, pdf_url, pdf_file_name, statement_html FROM contests ORDER BY created_at DESC');
  
  function findDocxFile(contestId, fileName) {
    for (const dir of targetDirs) {
      if (!fs.existsSync(dir)) continue;
      const files = fs.readdirSync(dir);
      const match = files.find(f => 
        (contestId && f.startsWith(`contest_${contestId}_`)) ||
        (contestId && f.includes(contestId)) ||
        (fileName && f.toLowerCase().endsWith(fileName.toLowerCase()))
      );
      if (match) return path.join(dir, match);
    }
    return null;
  }

  for (const c of resContests.rows) {
    const docPath = findDocxFile(c.id, c.pdf_file_name);
    let html = c.statement_html || '';

    if ((!html || html.length < 50) && docPath && fs.existsSync(docPath)) {
      try {
        const m = await mammoth.convertToHtml({ path: docPath });
        html = m.value || '';
        await pool.query('UPDATE contests SET statement_html = $1 WHERE id = $2', [html, c.id]);
        console.log(`[Contest ${c.id}] "${c.title}": Đã trích xuất & lưu ${html.length} ký tự statement_html`);
      } catch (e) {
        console.warn(`[Contest ${c.id}] Lỗi mammoth:`, e.message);
      }
    }

    const effectivePdfUrl = c.pdf_url || `/api/contests/${c.id}/pdf`;
    if (!c.pdf_url) {
      await pool.query('UPDATE contests SET pdf_url = $1 WHERE id = $2', [effectivePdfUrl, c.id]);
    }

    console.log(`✓ [${c.id}] "${c.title}"`);
    console.log(`   - File gốc: ${docPath ? path.basename(docPath) : 'Chưa có file vật lý'}`);
    console.log(`   - Tên file: ${c.pdf_file_name || 'de_thi.docx'}`);
    console.log(`   - statement_html: ${html.length} ký tự`);
  }

  // 5. Đồng bộ schooljudge_data.json
  const jsonPath = path.resolve('schooljudge_data.json');
  if (fs.existsSync(jsonPath)) {
    try {
      const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
      if (Array.isArray(data.contests)) {
        for (const c of data.contests) {
          const docPath = findDocxFile(c.id, c.pdfFileName);
          if (docPath) {
            c._pdfDiskPath = docPath;
            c.pdfUrl = c.pdfUrl || `/api/contests/${c.id}/pdf`;
          }
        }
        fs.writeFileSync(jsonPath, JSON.stringify(data, null, 2), 'utf8');
        console.log('\n✓ Đã đồng bộ đường dẫn _pdfDiskPath vào schooljudge_data.json');
      }
    } catch (e) {
      console.warn('Không thể cập nhật schooljudge_data.json:', e.message);
    }
  }

  console.log('\n=== HOÀN THÀNH ĐỒNG BỘ TẤT CẢ FILE ĐỀ KỲ THI ===\n');
  process.exit(0);
}

syncAllStatements().catch(err => {
  console.error('Lỗi quá trình đồng bộ:', err);
  process.exit(1);
});
