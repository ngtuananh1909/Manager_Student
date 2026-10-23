'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const pool = require('../server/database/pool.cjs');
const problemsRepo = require('../server/database/repos/problems.cjs');
const contestsRepo = require('../server/database/repos/contests.cjs');

function newId(prefix) {
  return `${prefix}-${crypto.randomUUID()}`;
}

async function run() {
  console.log('🚀 Bắt đầu import 20 bài tập và 2 kỳ thi chuyên đề DFS Yên Bái...');

  const problemsJsonPath = path.join(__dirname, '..', 'scratch', 'yenbai_problems.json');
  if (!fs.existsSync(problemsJsonPath)) {
    throw new Error('Không tìm thấy scratch/yenbai_problems.json');
  }

  const extracted = JSON.parse(fs.readFileSync(problemsJsonPath, 'utf8'));
  console.log(`Đã đọc ${extracted.length} bài tập từ JSON.`);

  // 1. Đồng bộ vào PostgreSQL
  const isPgOk = (await pool.testConnection()).ok;
  console.log('PostgreSQL status:', isPgOk ? 'Connected' : 'Offline');

  // Paths for JSON mode
  const appDataJson = 'C:/Users/qkhai/AppData/Roaming/chaucaojudge/data/schooljudge_data.json';
  const appDataTcDir = 'C:/Users/qkhai/AppData/Roaming/chaucaojudge/data/testcases';
  if (!fs.existsSync(appDataTcDir)) fs.mkdirSync(appDataTcDir, { recursive: true });

  let jsonData = null;
  if (fs.existsSync(appDataJson)) {
    jsonData = JSON.parse(fs.readFileSync(appDataJson, 'utf8'));
  }

  const codeToIdMap = {};

  for (const item of extracted) {
    let probId = null;

    // Check existing in PostgreSQL
    if (isPgOk) {
      const existing = await problemsRepo.getProblem(item.code, { includeTestCases: false });
      if (existing) {
        probId = existing.id;
        console.log(`Cập nhật bài PG: [${item.code}] ${item.title} (ID: ${probId})`);
        await problemsRepo.updateProblem(probId, item);
      } else {
        probId = newId('prob');
        console.log(`Tạo mới bài PG: [${item.code}] ${item.title} (ID: ${probId})`);
        await problemsRepo.createProblem({
          ...item,
          id: probId
        });
      }
    }

    // Check existing in JSON
    if (jsonData) {
      let jProb = jsonData.problems.find(p => p.code && p.code.toUpperCase() === item.code.toUpperCase());
      if (jProb) {
        if (!probId) probId = jProb.id;
        Object.assign(jProb, {
          title: item.title,
          category: item.category,
          difficulty: item.difficulty,
          points: item.points,
          timeLimit: item.timeLimit,
          memoryLimit: item.memoryLimit,
          ioMode: item.ioMode,
          description: item.description,
          statement: item.statement,
          inputDescription: item.inputDescription,
          outputDescription: item.outputDescription,
          constraints: item.constraints,
          samples: item.samples,
          solution: item.solution,
          solutionVisible: item.solutionVisible,
          testCount: item.testCases.length
        });
      } else {
        if (!probId) probId = newId('prob');
        jProb = {
          id: probId,
          code: item.code,
          title: item.title,
          category: item.category,
          difficulty: item.difficulty,
          points: item.points,
          timeLimit: item.timeLimit,
          memoryLimit: item.memoryLimit,
          ioMode: item.ioMode,
          description: item.description,
          statement: item.statement,
          inputDescription: item.inputDescription,
          outputDescription: item.outputDescription,
          constraints: item.constraints,
          samples: item.samples,
          solution: item.solution,
          solutionVisible: item.solutionVisible,
          testCount: item.testCases.length
        };
        jsonData.problems.push(jProb);
      }

      // Save test cases to AppData JSON
      const tcFile = path.join(appDataTcDir, `${probId}.json`);
      fs.writeFileSync(tcFile, JSON.stringify(item.testCases), 'utf8');
    }

    codeToIdMap[item.code] = probId;
  }

  // 2. Tạo 2 Kỳ thi Chuyên đề DFS
  const now = new Date();
  const next2Months = new Date(now.getTime() + 60 * 24 * 3600 * 1000);

  const contestsDef = [
    {
      id: 'cnt-chuyen-de-dfs-co-ban-yen-bai',
      title: 'Chuyên đề Duyệt Đồ thị DFS Cơ bản & Các thành phần liên thông - THPT Chuyên Nguyễn Tất Thành',
      description: 'Tuyển tập 10 bài toán nền tảng về thuật toán duyệt đồ thị theo chiều sâu (DFS), đếm và liệt kê các thành phần liên thông, tìm thành phần liên thông cực đại, truy vết đường đi và giải thuật xây cầu nối đảo từ Chuyên đề Hội thảo Duyên hải Bắc Bộ của THPT Chuyên Nguyễn Tất Thành - Yên Bái.',
      category: 'Chuyên đề Đồ thị & DFS',
      totalScore: 100,
      durationMinutes: 180,
      status: 'running',
      startTime: now.toISOString(),
      endTime: next2Months.toISOString(),
      mode: 'offline',
      scopeType: 'ALL',
      requireFreopen: false,
      allowReopen: true,
      manualEndOnly: true,
      scoringMode: 'LIVE_BEST',
      problemCodes: [
        'DFSVLT', 'DFSNVLT', 'DFSMVLT', 'DFSLVLT', 'DFSSTVLT',
        'DFSBRIGE', 'DFSTRACE', 'DFSLMAX', 'DFSLK', 'DFSSECUR'
      ]
    },
    {
      id: 'cnt-chuyen-de-dfs-nang-cao-yen-bai',
      title: 'Chuyên đề Duyệt Đồ thị DFS Nâng cao: Đồ thị có hướng & Tối ưu hóa - THPT Chuyên Nguyễn Tất Thành',
      description: 'Tuyển tập 10 bài toán nâng cao ứng dụng DFS: thành phần liên thông có trọng số và nguyên tố, đồ thị có hướng, đường truyền đa luồng an toàn, điểm hẹn chung và tối ưu chi phí từ Chuyên đề Hội thảo Duyên hải Bắc Bộ của THPT Chuyên Nguyễn Tất Thành - Yên Bái.',
      category: 'Chuyên đề Đồ thị & DFS',
      totalScore: 100,
      durationMinutes: 180,
      status: 'running',
      startTime: now.toISOString(),
      endTime: next2Months.toISOString(),
      mode: 'offline',
      scopeType: 'ALL',
      requireFreopen: false,
      allowReopen: true,
      manualEndOnly: true,
      scoringMode: 'LIVE_BEST',
      problemCodes: [
        'DFSSMAX', 'DFSPRIME', 'DFSTS', 'DFSTK', 'DFSBRG2',
        'DFSORIEN', 'DFSOST', 'DFSOST2', 'DFSSAFE', 'DFSSAFE2'
      ]
    }
  ];

  for (const c of contestsDef) {
    const problemIds = c.problemCodes.map(code => codeToIdMap[code] || code);
    const contestPayload = {
      id: c.id,
      title: c.title,
      description: c.description,
      category: c.category,
      totalScore: c.totalScore,
      durationMinutes: c.durationMinutes,
      status: c.status,
      startTime: c.startTime,
      endTime: c.endTime,
      mode: c.mode,
      scopeType: c.scopeType,
      requireFreopen: c.requireFreopen,
      allowReopen: c.allowReopen,
      manualEndOnly: c.manualEndOnly,
      scoringMode: c.scoringMode,
      problemIds,
      createdAt: now.toISOString()
    };

    if (isPgOk) {
      const existing = await contestsRepo.getContest(c.id);
      if (existing) {
        console.log(`Cập nhật kỳ thi PG: ${c.title} (ID: ${c.id})`);
        await contestsRepo.updateContest(c.id, contestPayload);
      } else {
        console.log(`Tạo mới kỳ thi PG: ${c.title} (ID: ${c.id})`);
        await contestsRepo.createContest(contestPayload);
      }
    }

    if (jsonData) {
      const jIdx = jsonData.contests.findIndex(x => x.id === c.id);
      if (jIdx !== -1) {
        Object.assign(jsonData.contests[jIdx], contestPayload);
      } else {
        jsonData.contests.unshift(contestPayload);
      }
    }
  }

  // Save JSON
  if (jsonData) {
    fs.writeFileSync(appDataJson, JSON.stringify(jsonData, null, 2), 'utf8');
    console.log('✅ Đã lưu CSDL JSON hoàn tất tại:', appDataJson);
  }

  console.log('\n🎉 HOÀN TẤT NHẬP KỲ THI YÊN BÁI VÀO CẢ POSTGRESQL & JSON!');
  process.exit(0);
}

run().catch(err => {
  console.error('Lỗi khi import:', err);
  process.exit(1);
});
