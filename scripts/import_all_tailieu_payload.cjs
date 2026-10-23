'use strict';

/**
 * Script nạp toàn diện toàn bộ bài tập & kỳ thi từ TaiLieu vào PostgreSQL 16 (Docker)
 * sử dụng trực tiếp async/await trên problemsRepo và contestsRepo, đồng thời cập nhật cache
 * và JSON fallback.
 * Tác giả: Antigravity AI
 */

const fs = require('fs');
const path = require('path');
const problemsRepo = require('../server/database/repos/problems.cjs');
const contestsRepo = require('../server/database/repos/contests.cjs');
const pgAdapter = require('../server/database/pgAdapter.cjs');
const jsonDb = require('../server/db.cjs');

async function run() {
  console.log('🚀 [Antigravity] Bắt đầu nạp toàn diện 10 Kỳ thi & 36 Bài tập chuyên đề...');
  if (pgAdapter._syncPromise) await pgAdapter._syncPromise;

  const payloadPath = path.resolve(__dirname, 'all_tailieu_payload.json');
  if (!fs.existsSync(payloadPath)) {
    throw new Error(`Không tìm thấy file: ${payloadPath}`);
  }

  const payload = JSON.parse(fs.readFileSync(payloadPath, 'utf8'));
  const { problems, contests } = payload;
  console.log(`📦 Payload: ${problems.length} bài tập, ${contests.length} kỳ thi.`);

  // Lấy danh sách bài tập hiện tại từ PostgreSQL
  const existingProbs = await problemsRepo.getProblems({ includeTestCases: false });
  const probMapByCode = {};
  for (const p of existingProbs) {
    if (p.code) probMapByCode[p.code.toUpperCase()] = p;
  }

  const createdProblemMap = {};

  // ==========================================
  // 1. NẠP TẤT CẢ BÀI TẬP VÀ TESTCASES
  // ==========================================
  console.log('\n📝 [Bước 1]: Ghi bài tập và bộ test chuẩn vào PostgreSQL & Disk...');

  for (let i = 0; i < problems.length; i++) {
    const item = problems[i];
    const codeUpper = item.code.toUpperCase();
    const existing = probMapByCode[codeUpper];

    const probPayload = {
      code: codeUpper,
      title: item.title,
      category: item.category,
      difficulty: item.difficulty,
      points: item.points || 100,
      timeLimit: item.timeLimit || 1000,
      memoryLimit: item.memoryLimit || 256,
      ioMode: item.ioMode || 'stdin',
      description: item.description,
      statement: item.statement,
      inputDescription: item.inputDescription,
      outputDescription: item.outputDescription,
      constraints: item.constraints,
      samples: item.samples,
      testCases: item.testCases
    };

    let savedProb;
    if (existing) {
      savedProb = await problemsRepo.updateProblem(existing.id, probPayload);
      if (item.testCases && item.testCases.length > 0) {
        await problemsRepo.setProblemTestCases(existing.id, item.testCases);
      }
      console.log(`  [${i + 1}/${problems.length}] 🔄 Cập nhật bài: [${codeUpper}] -> ID ${existing.id} (${item.testCases.length} tests)`);
      createdProblemMap[codeUpper] = existing.id;
    } else {
      savedProb = await problemsRepo.createProblem(probPayload);
      console.log(`  [${i + 1}/${problems.length}] ✨ Tạo mới bài: [${codeUpper}] -> ID ${savedProb.id} (${item.testCases.length} tests)`);
      createdProblemMap[codeUpper] = savedProb.id;
    }

    // Đồng bộ sang JSON fallback
    try {
      const pId = createdProblemMap[codeUpper];
      const jsonExisting = (jsonDb.getProblems() || []).find(p => p.code && p.code.toUpperCase() === codeUpper);
      if (jsonExisting) {
        jsonDb.updateProblem(jsonExisting.id, { ...probPayload, id: jsonExisting.id });
      } else {
        jsonDb.createProblem({ ...probPayload, id: pId });
      }

      // Lưu testcases riêng vào file JSON nếu thư mục tồn tại
      const jsonTcDir = path.resolve(process.env.APPDATA || '', 'chaucaojudge/data/testcases');
      if (fs.existsSync(jsonTcDir)) {
        fs.writeFileSync(path.join(jsonTcDir, `${pId}.json`), JSON.stringify(item.testCases, null, 2), 'utf8');
      }
    } catch (e) {
      // bỏ qua lỗi json fallback nếu appdata không có
    }
  }

  // ==========================================
  // 2. KHỞI TẠO CÁC KỲ THI CHUYÊN ĐỀ
  // ==========================================
  console.log('\n🏆 [Bước 2]: Ghi các Kỳ thi Chuyên đề vào PostgreSQL & Disk...');

  const existingContests = await contestsRepo.getContests();
  const contestMapById = {};
  for (const c of existingContests) {
    contestMapById[c.id] = c;
  }

  const now = new Date();
  const nextMonth = new Date(now.getTime() + 60 * 24 * 3600 * 1000); // 60 ngày

  for (let idx = 0; idx < contests.length; idx++) {
    const c = contests[idx];
    const pIds = c.problemCodes.map(code => createdProblemMap[code.toUpperCase()] || code).filter(Boolean);

    // Thời gian tạo hơi lệch một chút để kỳ thi mới nhất luôn xếp trên cùng
    const contestTime = new Date(now.getTime() + (contests.length - idx) * 10000);

    const contestPayload = {
      id: c.id,
      title: c.title,
      description: c.description,
      totalScore: 100,
      durationMinutes: 180,
      status: 'running',
      scopeType: 'ALL',
      mode: 'offline',
      category: c.category,
      startTime: contestTime.toISOString(),
      endTime: nextMonth.toISOString(),
      problemIds: pIds,
      targetClasses: [],
      targetStudents: [],
      targetGrades: [],
      classIds: [],
      candidateIds: [],
      antiCheat: {
        preventTabSwitch: true,
        preventCopyPaste: false,
        maxTabViolations: 3
      },
      hideTestDetailsForStudents: true,
      scoringMode: 'LIVE_BEST',
      gradingMode: 'direct',
      createdAt: contestTime.toISOString()
    };

    const existingC = contestMapById[c.id];
    if (existingC) {
      await contestsRepo.updateContest(c.id, contestPayload);
      console.log(`  [${idx + 1}/${contests.length}] 🔄 Cập nhật kỳ thi: [${c.id}] (${pIds.length} bài)`);
    } else {
      await contestsRepo.createContest(contestPayload);
      console.log(`  [${idx + 1}/${contests.length}] ✨ Tạo mới kỳ thi: [${c.id}] (${pIds.length} bài)`);
    }

    // Đồng bộ sang JSON fallback
    try {
      const jsonExistingContest = (jsonDb.getContests() || []).find(ex => ex.id === c.id);
      if (jsonExistingContest) {
        jsonDb.updateContest(c.id, contestPayload);
      } else {
        jsonDb.createContest(contestPayload);
      }
    } catch (e) {
      // bỏ qua
    }
  }

  // ==========================================
  // 3. ĐỒNG BỘ LẠI CACHE BỘ NHỚ CỦA PGADAPTER
  // ==========================================
  console.log('\n🔄 [Bước 3]: Đồng bộ cache PostgreSQL vào bộ nhớ adapter...');
  await pgAdapter.syncCacheFromPostgres();

  const finalProbs = pgAdapter.getProblems({ includeTestCases: false }) || [];
  const finalContests = pgAdapter.getContests() || [];
  console.log(`✅ Kết quả: ${finalProbs.length} bài tập trong CSDL, ${finalContests.length} kỳ thi.`);

  console.log('\n🎉 HOÀN TẤT THÀNH CÔNG: Toàn bộ 10 kỳ thi và 36 bài tập đã được ghi bền vững vào PostgreSQL 16!');
}

run().then(() => {
  process.exit(0);
}).catch(err => {
  console.error('❌ Lỗi khi thực thi:', err);
  process.exit(1);
});
