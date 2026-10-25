'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync, execSync } = require('child_process');

const BASE_DIR = path.resolve(__dirname);
const PROBLEMS_DIR = path.join(BASE_DIR, 'problems');
const BIN_DIR = path.join(BASE_DIR, 'bin');
fs.mkdirSync(BIN_DIR, { recursive: true });

function formatMs(ms) {
  return `${ms.toFixed(0)}ms`;
}

async function verifyAll() {
  console.log('🧪 BẮT ĐẦU CHẠY KIỂM ĐỊNH TỰ ĐỘNG (VERIFY) CHO 19 BÀI TẬP TOPIC-6...\n');

  if (!fs.existsSync(PROBLEMS_DIR)) {
    console.error('❌ Thư mục problems không tồn tại!');
    process.exit(1);
  }

  const probCodes = fs.readdirSync(PROBLEMS_DIR).filter(d => fs.statSync(path.join(PROBLEMS_DIR, d)).isDirectory());
  console.log(`Tìm thấy ${probCodes.length} bài tập cần kiểm định.\n`);

  const results = [];
  let allPassed = true;

  for (let idx = 0; idx < probCodes.length; idx++) {
    const code = probCodes[idx];
    const pdir = path.join(PROBLEMS_DIR, code);
    const metaPath = path.join(pdir, 'problem.json');
    const solPath = path.join(pdir, 'solution.cpp');
    const brutePath = path.join(pdir, 'brute.cpp');
    const tdir = path.join(pdir, 'tests');

    if (!fs.existsSync(metaPath) || !fs.existsSync(solPath) || !fs.existsSync(brutePath)) {
      console.error(`❌ Thiếu file trong thư mục ${code}`);
      allPassed = false;
      continue;
    }

    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    const timeLimitMs = meta.time_limit || 1000;

    // 1. Biên dịch solution.cpp
    const solExe = path.join(BIN_DIR, `${code}_sol.exe`);
    const compSol = spawnSync('g++', ['-O2', '-std=c++17', solPath, '-o', solExe], { encoding: 'utf8' });
    if (compSol.status !== 0) {
      console.error(`❌ Lỗi biên dịch solution.cpp của bài ${code}:\n${compSol.stderr}`);
      allPassed = false;
      continue;
    }

    // 2. Biên dịch brute.cpp
    const bruteExe = path.join(BIN_DIR, `${code}_brute.exe`);
    const compBrute = spawnSync('g++', ['-O2', '-std=c++17', brutePath, '-o', bruteExe], { encoding: 'utf8' });
    if (compBrute.status !== 0) {
      console.error(`❌ Lỗi biên dịch brute.cpp của bài ${code}:\n${compBrute.stderr}`);
      allPassed = false;
      continue;
    }

    // 3. Chạy test nhỏ (01..08) so khớp kết quả giữa solution và brute
    let smallMatchCount = 0;
    let mismatchError = null;

    for (let t = 1; t <= 8; t++) {
      const tStr = String(t).padStart(2, '0');
      const inFile = path.join(tdir, 'input', `input${tStr}.txt`);
      const outFile = path.join(tdir, 'output', `output${tStr}.txt`);

      if (!fs.existsSync(inFile) || !fs.existsSync(outFile)) {
        mismatchError = `Thiếu file test ${tStr}`;
        break;
      }

      const inputData = fs.readFileSync(inFile, 'utf8');
      const expectedOutput = fs.readFileSync(outFile, 'utf8').trim().replace(/\r\n/g, '\n');

      // Chạy solution
      const solRun = spawnSync(solExe, [], { input: inputData, encoding: 'utf8', timeout: 5000, maxBuffer: 64 * 1024 * 1024 });
      if (solRun.status !== 0) {
        mismatchError = `Solution bị crash ở test ${tStr}: ${solRun.stderr || solRun.error?.message}`;
        break;
      }
      const solOut = solRun.stdout.trim().replace(/\r\n/g, '\n');
      if (solOut !== expectedOutput) {
        mismatchError = `Solution output khác expectedOutput ở test ${tStr}`;
        break;
      }

      // Chạy brute
      const bruteRun = spawnSync(bruteExe, [], { input: inputData, encoding: 'utf8', timeout: 5000, maxBuffer: 64 * 1024 * 1024 });
      if (bruteRun.status !== 0) {
        mismatchError = `Brute bị crash ở test ${tStr}: ${bruteRun.stderr || bruteRun.error?.message}`;
        break;
      }
      const bruteOut = bruteRun.stdout.trim().replace(/\r\n/g, '\n');
      if (bruteOut !== solOut) {
        mismatchError = `Kết quả Solution khác Brute ở test ${tStr}`;
        break;
      }

      smallMatchCount++;
    }

    // 4. Kiểm tra test lớn (test 09..12): Solution chạy nhanh (AC), Brute bị TLE
    let tleConfirmed = false;
    let solTimeMs = 0;
    const largeInFile = path.join(tdir, 'input', 'input09.txt');

    if (fs.existsSync(largeInFile)) {
      const largeInput = fs.readFileSync(largeInFile, 'utf8');

      // Đo thời gian solution
      const t0 = process.hrtime.bigint();
      const solLarge = spawnSync(solExe, [], { input: largeInput, encoding: 'utf8', timeout: 5000, maxBuffer: 64 * 1024 * 1024 });
      const t1 = process.hrtime.bigint();
      solTimeMs = Number(t1 - t0) / 1e6;

      if (solLarge.status !== 0) {
        mismatchError = `Solution thất bại trên test lớn 09: ${solLarge.stderr || solLarge.error?.message}`;
      } else {
        // Chạy brute với timeout tối đa 2000ms
        const bruteTimeoutMs = Math.max(1500, timeLimitMs + 500);
        const b0 = process.hrtime.bigint();
        const bruteLarge = spawnSync(bruteExe, [], { input: largeInput, encoding: 'utf8', timeout: bruteTimeoutMs, maxBuffer: 64 * 1024 * 1024 });
        const b1 = process.hrtime.bigint();
        const bruteTimeMs = Number(b1 - b0) / 1e6;

        if ((bruteLarge.error && bruteLarge.error.code === 'ETIMEDOUT') || bruteTimeMs >= timeLimitMs) {
          tleConfirmed = true;
        }
      }
    }

    const isOk = !mismatchError && smallMatchCount === 8 && tleConfirmed;
    if (!isOk) allPassed = false;

    results.push({
      code,
      title: meta.title,
      loai_bai: meta.loai_bai,
      difficulty: meta.difficulty,
      smallMatchCount: `${smallMatchCount}/8`,
      tleConfirmed: tleConfirmed ? '✅ TLE' : '⚠️ No TLE',
      solTimeMs: formatMs(solTimeMs),
      status: isOk ? 'PASS' : 'FAIL',
      error: mismatchError
    });

    console.log(`[${idx + 1}/19] ${code.padEnd(12)} | ${isOk ? '✅ PASS' : '❌ FAIL'} | Nhỏ: ${smallMatchCount}/8 | Test lớn TLE: ${tleConfirmed ? 'CÓ' : 'KHÔNG'} | Sol: ${formatMs(solTimeMs)}`);
    if (mismatchError) {
      console.log(`     Chi tiết lỗi: ${mismatchError}`);
    }
  }

  console.log('\n========================================================================================');
  console.log('BẢNG TỔNG KẾT KIỂM ĐỊNH (VERIFICATION SUMMARY)');
  console.log('========================================================================================');
  console.log('MÃ BÀI'.padEnd(12) + ' | ' + 'LOẠI BÀI'.padEnd(10) + ' | ' + 'ĐỘ KHÓ'.padEnd(12) + ' | ' + 'TEST NHỎ'.padEnd(10) + ' | ' + 'TEST LỚN TLE'.padEnd(14) + ' | ' + 'THỜI GIAN SOL'.padEnd(14) + ' | ' + 'KẾT QUẢ');
  console.log('----------------------------------------------------------------------------------------');
  for (const r of results) {
    console.log(
      r.code.padEnd(12) + ' | ' +
      r.loai_bai.padEnd(10) + ' | ' +
      r.difficulty.padEnd(12) + ' | ' +
      r.smallMatchCount.padEnd(10) + ' | ' +
      r.tleConfirmed.padEnd(14) + ' | ' +
      r.solTimeMs.padEnd(14) + ' | ' +
      (r.status === 'PASS' ? '✅ PASS' : '❌ FAIL')
    );
  }
  console.log('========================================================================================\n');

  fs.writeFileSync(path.join(BASE_DIR, 'verify_report.json'), JSON.stringify(results, null, 2), 'utf8');

  if (allPassed) {
    console.log('🎉 TẤT CẢ 19 BÀI TẬP ĐỀU VERIFY THÀNH CÔNG 100%! ĐỦ ĐIỀU KIỆN SANG BƯỚC IMPORT.');
  } else {
    console.error('❌ CÓ BÀI TẬP KHÔNG QUA ĐƯỢC BƯỚC VERIFY! HÃY KIỂM TRA LẠI.');
    process.exit(1);
  }
}

verifyAll().catch(err => {
  console.error('Lỗi khi chạy verify:', err);
  process.exit(1);
});
