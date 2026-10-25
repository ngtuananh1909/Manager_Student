'use strict';

const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const { execSync } = require('child_process');

const BASE_DIR = path.resolve(__dirname, '..');
const TOPIC_DIR = path.join(BASE_DIR, 'content', 'topic-6');
const PROBLEMS_DIR = path.join(TOPIC_DIR, 'problems');
const VERIFY_REPORT = path.join(TOPIC_DIR, 'verify_report.json');

// Parse dòng lệnh
const args = process.argv.slice(2);
const isDryRun = args.includes('--dry-run');
const dbArgIdx = args.indexOf('--db');
const targetDb = dbArgIdx !== -1 && args[dbArgIdx + 1] ? args[dbArgIdx + 1] : (process.env.PG_DATABASE || 'chaucaojudge');

async function main() {
  console.log(`========================================================================`);
  console.log(`🚀 SCRIPT IMPORT TOPIC-6: PREFIX SUM & RANGE QUERIES`);
  console.log(`- Database mục tiêu: ${targetDb}`);
  console.log(`- Chế độ Dry-Run: ${isDryRun ? 'BẬT (Không ghi vào DB)' : 'TẮT (Ghi thực tế)'}`);
  console.log(`========================================================================\n`);

  // 1. Kiểm tra báo cáo verify
  if (!fs.existsSync(VERIFY_REPORT)) {
    console.error('❌ Không tìm thấy file verify_report.json! Vui lòng chạy verify.cjs trước.');
    process.exit(1);
  }
  const verifyResults = JSON.parse(fs.readFileSync(VERIFY_REPORT, 'utf8'));
  const failedProbs = verifyResults.filter(r => r.status !== 'PASS');
  if (failedProbs.length > 0) {
    console.error(`❌ CẢNH BÁO: Có ${failedProbs.length} bài tập chưa đạt bước verify:`);
    for (const f of failedProbs) console.error(`   - ${f.code}: ${f.error}`);
    console.error('Theo quy tắc: Không import bất kỳ bài nào chưa pass verify. Dừng lại!');
    process.exit(1);
  }
  console.log(`✅ Toàn bộ ${verifyResults.length} bài tập đều đã PASS bước kiểm định (verify.cjs).\n`);

  // 2. Tự động sao lưu database trước khi import (nếu không phải dry-run)
  if (!isDryRun) {
    console.log(`📦 Đang tự động sao lưu database "${targetDb}" trước khi import...`);
    try {
      execSync('node scripts/backup-db.cjs', { stdio: 'inherit', cwd: BASE_DIR });
      console.log('✅ Sao lưu hoàn tất an toàn.\n');
    } catch (e) {
      console.error('❌ Lỗi sao lưu database:', e.message);
      process.exit(1);
    }
  }

  // 3. Kết nối database
  const pool = new Pool({
    host: process.env.PG_HOST || '127.0.0.1',
    port: parseInt(process.env.PG_PORT || '5432', 10),
    database: targetDb,
    user: process.env.PG_USER || 'chaucaojudge_admin',
    password: process.env.PG_PASSWORD || 'chaucaojudge_secret_2026',
    max: 5
  });

  try {
    // 4. Import Lý thuyết Bước 1 (topic_lesson)
    const lessonPath = path.join(TOPIC_DIR, 'lesson.md');
    if (fs.existsSync(lessonPath)) {
      const lessonContent = fs.readFileSync(lessonPath, 'utf8');
      const lessonTitle = 'Lý Thuyết Cốt Lõi: Mảng Cộng Dồn (Prefix Sum) & Truy Vấn Đoạn';
      console.log(`📖 [topic_lesson] Đang nạp bài học lý thuyết cho topic-6...`);
      if (!isDryRun) {
        await pool.query(`
          INSERT INTO topic_lesson (topic_id, tieu_de, noi_dung_markdown, tao_luc, cap_nhat_luc)
          VALUES ($1, $2, $3, NOW(), NOW())
          ON CONFLICT (topic_id) DO UPDATE SET
            tieu_de = EXCLUDED.tieu_de,
            noi_dung_markdown = EXCLUDED.noi_dung_markdown,
            cap_nhat_luc = NOW()
        `, ['topic-6', lessonTitle, lessonContent]);
      }
      console.log(`   -> OK: Đã nạp bài học "${lessonTitle}"`);
    }

    // 5. Import Câu hỏi Đoán trước Bước 2 (prediction_question)
    const predPath = path.join(TOPIC_DIR, 'predictions.json');
    if (fs.existsSync(predPath)) {
      const preds = JSON.parse(fs.readFileSync(predPath, 'utf8'));
      console.log(`\n❓ [prediction_question] Đang nạp ${preds.length} câu hỏi đoán trước cho topic-6...`);
      for (const p of preds) {
        const qId = 60000 + p.thuTu; // ID cố định idempotent cho topic-6 (60001..60004)
        if (!isDryRun) {
          await pool.query(`
            INSERT INTO prediction_question (id, topic_id, code, cau_hoi, dap_an, dap_an_dung, giai_thich, thu_tu)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            ON CONFLICT (id) DO UPDATE SET
              code = EXCLUDED.code,
              cau_hoi = EXCLUDED.cau_hoi,
              dap_an = EXCLUDED.dap_an,
              dap_an_dung = EXCLUDED.dap_an_dung,
              giai_thich = EXCLUDED.giai_thich,
              thu_tu = EXCLUDED.thu_tu
          `, [qId, 'topic-6', p.code, p.cauHoi, JSON.stringify(p.dapAn), p.dapAnDung, p.giaiThich, p.thuTu]);
        }
        console.log(`   -> OK: Câu #${p.thuTu}: "${p.cauHoi.substring(0, 45)}..."`);
      }
    }

    // 6. Import 19 bài tập (problems, test_cases, hint)
    console.log(`\n📚 [problems] Bắt đầu nạp 19 bài tập vào topic-6...`);
    const probDirs = fs.readdirSync(PROBLEMS_DIR).filter(d => fs.statSync(path.join(PROBLEMS_DIR, d)).isDirectory());

    // Sắp xếp bài gốc lên trước để lấy ID liên kết cho bài biến thể/đệm/tìm lỗi
    probDirs.sort((a, b) => {
      if (a.includes('GOC') && !b.includes('GOC')) return -1;
      if (!a.includes('GOC') && b.includes('GOC')) return 1;
      return a.localeCompare(b);
    });

    const codeToIdMap = new Map();
    const importedProblems = [];

    // Tìm thư mục storage testcase của hệ thống
    const candidateDirs = [
      path.join(BASE_DIR, 'storage', 'testcases'),
      path.join('D:\\Manager_Student', 'storage', 'testcases')
    ];
    let storageDir = candidateDirs.find(d => fs.existsSync(d)) || candidateDirs[0];
    if (!fs.existsSync(storageDir)) fs.mkdirSync(storageDir, { recursive: true });

    for (const code of probDirs) {
      const pdir = path.join(PROBLEMS_DIR, code);
      const meta = JSON.parse(fs.readFileSync(path.join(pdir, 'problem.json'), 'utf8'));
      const statement = fs.readFileSync(path.join(pdir, 'statement.md'), 'utf8');

      // Xác định ID bài tập (idempotent: giữ nguyên ID nếu đã có bài mang mã code này)
      let probId = `p_${code.toLowerCase()}`;
      const checkRes = await pool.query('SELECT id, code FROM problems WHERE UPPER(code) = UPPER($1)', [code]);
      if (checkRes.rows.length > 0) {
        probId = checkRes.rows[0].id;
      }
      codeToIdMap.set(code, probId);

      // Giải quyết bai_goc_id
      let linkedGocId = null;
      if (meta.bai_goc_id && codeToIdMap.has(meta.bai_goc_id)) {
        linkedGocId = codeToIdMap.get(meta.bai_goc_id);
      }

      console.log(`   [${code}] -> ID: ${probId} | Loại: ${meta.loai_bai} | Trạng thái: ẨN (needs_admin_review)`);

      if (!isDryRun) {
        // 6.1. Upsert bảng problems
        await pool.query(`
          INSERT INTO problems (
            id, code, title, difficulty, points, time_limit, memory_limit,
            category, description, statement, topic_id, loai_bai, bai_goc_id,
            code_loi, gioi_han_phut, thoi_gian_toi_thieu_giay, review_status, created_at
          )
          VALUES (
            $1, $2, $3::varchar, $4, $5, $6, $7,
            'Prefix Sum', $3::text, $8, 'topic-6', $9, $10,
            $11, $12, $13, 'needs_admin_review', NOW()
          )
          ON CONFLICT (id) DO UPDATE SET
            code = EXCLUDED.code,
            title = EXCLUDED.title,
            difficulty = EXCLUDED.difficulty,
            points = EXCLUDED.points,
            time_limit = EXCLUDED.time_limit,
            memory_limit = EXCLUDED.memory_limit,
            statement = EXCLUDED.statement,
            topic_id = 'topic-6',
            loai_bai = EXCLUDED.loai_bai,
            bai_goc_id = EXCLUDED.bai_goc_id,
            code_loi = EXCLUDED.code_loi,
            gioi_han_phut = EXCLUDED.gioi_han_phut,
            thoi_gian_toi_thieu_giay = EXCLUDED.thoi_gian_toi_thieu_giay,
            review_status = 'needs_admin_review'
        `, [
          probId,
          code,
          meta.title,
          meta.difficulty,
          meta.points || 100,
          meta.time_limit || 1000,
          meta.memory_limit || 256,
          statement,
          meta.loai_bai,
          linkedGocId,
          meta.code_loi || null,
          meta.gioi_han_phut || null,
          meta.thoi_gian_toi_thieu_giay || 45
        ]);

        // 6.2. Ghi Testcases vào storage & bảng test_cases
        const tdir = path.join(pdir, 'tests');
        const inDir = path.join(tdir, 'input');
        const outDir = path.join(tdir, 'output');
        const probStorageDir = path.join(storageDir, probId);
        fs.mkdirSync(probStorageDir, { recursive: true });

        await pool.query('DELETE FROM test_cases WHERE problem_id = $1', [probId]);

        const inFiles = fs.readdirSync(inDir).filter(f => f.endsWith('.txt')).sort();
        for (let i = 0; i < inFiles.length; i++) {
          const inF = inFiles[i];
          const outF = inF.replace('input', 'output');
          const testIdx = i + 1;
          const tcId = `${probId}-tc${testIdx}`;

          const inContent = fs.readFileSync(path.join(inDir, inF), 'utf8');
          const outContent = fs.existsSync(path.join(outDir, outF)) ? fs.readFileSync(path.join(outDir, outF), 'utf8') : '';

          // Ghi ra file vật lý trong storage
          const diskIn = path.join(probStorageDir, `${tcId}.inp`);
          const diskOut = path.join(probStorageDir, `${tcId}.out`);
          fs.writeFileSync(diskIn, inContent, 'utf8');
          fs.writeFileSync(diskOut, outContent, 'utf8');

          // Lưu metadata DB
          const inRel = path.relative(process.cwd(), diskIn).replace(/\\/g, '/');
          const outRel = path.relative(process.cwd(), diskOut).replace(/\\/g, '/');
          await pool.query(`
            INSERT INTO test_cases (id, problem_id, test_index, name, score, is_sample, is_trap, input_path, output_path)
            VALUES ($1, $2, $3, $4, 10, $5, false, $6, $7)
            ON CONFLICT (id) DO UPDATE SET
              test_index = EXCLUDED.test_index,
              name = EXCLUDED.name,
              score = EXCLUDED.score,
              is_sample = EXCLUDED.is_sample,
              input_path = EXCLUDED.input_path,
              output_path = EXCLUDED.output_path
          `, [tcId, probId, testIdx, `test${String(testIdx).padStart(2, '0')}`, testIdx <= 2, inRel, outRel]);
        }

        // Cập nhật test_count
        await pool.query('UPDATE problems SET test_count = $1 WHERE id = $2', [inFiles.length, probId]);

        // 6.3. Nạp gợi ý 3 mức (hint)
        await pool.query('DELETE FROM hint WHERE problem_id = $1', [probId]);
        const hints = meta.hints || [];
        for (let hIdx = 0; hIdx < hints.length; hIdx++) {
          await pool.query(`
            INSERT INTO hint (problem_id, muc, noi_dung)
            VALUES ($1, $2, $3)
            ON CONFLICT (problem_id, muc) DO UPDATE SET
              noi_dung = EXCLUDED.noi_dung
          `, [probId, hIdx + 1, hints[hIdx]]);
        }
      }

      importedProblems.push({
        code,
        id: probId,
        title: meta.title,
        loai_bai: meta.loai_bai,
        difficulty: meta.difficulty,
        linkedGoc: meta.bai_goc_id || 'None',
        hintsCount: (meta.hints || []).length,
        testCount: 12
      });
    }

    console.log(`\n========================================================================`);
    console.log(`🎉 KẾT QUẢ IMPORT TOPIC-6 VÀO [${targetDb}]`);
    console.log(`========================================================================`);
    console.log(`Tổng số bài tập: ${importedProblems.length}`);
    console.log(`Lý thuyết Bước 1: 1 bài học Markdown`);
    console.log(`Câu hỏi tư duy Bước 2: 4 câu trắc nghiệm`);
    console.log(`Trạng thái toàn bộ bài tập: ẨN (needs_admin_review) - Giáo viên cần duyệt trước khi mở`);
    console.log(`========================================================================\n`);

  } finally {
    await pool.end();
  }
}

main().catch(err => {
  console.error('❌ Lỗi khi import topic-6:', err);
  process.exit(1);
});
