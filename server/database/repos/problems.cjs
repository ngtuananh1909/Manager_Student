'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { query, transaction } = require('../pool.cjs');

function newId(prefix) {
  return `${prefix}-${crypto.randomUUID()}`;
}

function getBaseDataDir() {
  if (process.env.SCHOOLJUDGE_DATA_DIR) {
    return path.resolve(process.env.SCHOOLJUDGE_DATA_DIR);
  }
  return process.cwd();
}

function getStorageDir() {
  if (process.env.SCHOOLJUDGE_DATA_DIR) {
    const dataStorageDir = path.join(path.resolve(process.env.SCHOOLJUDGE_DATA_DIR), 'storage', 'testcases');
    if (!fs.existsSync(dataStorageDir)) {
      fs.mkdirSync(dataStorageDir, { recursive: true });
    }
    return dataStorageDir;
  }

  const candidates = [
    path.join(process.cwd(), 'storage', 'testcases'),
    path.join(__dirname, '..', '..', '..', 'storage', 'testcases')
  ];
  let dir = candidates.find(d => fs.existsSync(d));
  if (!dir) {
    dir = candidates[0];
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function resolveTestcasePath(relOrAbsPath) {
  if (!relOrAbsPath) return '';
  if (path.isAbsolute(relOrAbsPath) && fs.existsSync(relOrAbsPath)) {
    return relOrAbsPath;
  }
  const cleanPath = String(relOrAbsPath).replace(/^[\\/]+/, '');
  const candidates = [
    process.env.SCHOOLJUDGE_DATA_DIR ? path.join(path.resolve(process.env.SCHOOLJUDGE_DATA_DIR), cleanPath) : '',
    process.resourcesPath ? path.join(process.resourcesPath, cleanPath) : '',
    path.join(__dirname, '..', '..', '..', cleanPath),
    path.join(process.cwd(), cleanPath)
  ].filter(Boolean);
  const found = candidates.find(c => fs.existsSync(c));
  return found || candidates[0];
}

/**
 * Đọc nội dung toàn bộ testcases của một bài tập từ ổ đĩa
 */
async function getProblemTestCases(problemId) {
  if (!problemId) return [];
  const sql = `
    SELECT id, problem_id AS "problemId", test_index AS "testIndex",
           name, score, is_sample AS "isSample", is_trap AS "isTrap",
           input_path AS "inputPath", output_path AS "outputPath"
    FROM test_cases
    WHERE problem_id = $1
    ORDER BY test_index ASC
  `;
  const res = await query(sql, [problemId]);
  
  return res.rows.map(tc => {
    let input = '';
    let expectedOutput = '';
    try {
      const inPath = resolveTestcasePath(tc.inputPath);
      if (fs.existsSync(inPath)) input = fs.readFileSync(inPath, 'utf8');
    } catch {}

    try {
      const outPath = resolveTestcasePath(tc.outputPath);
      if (fs.existsSync(outPath)) expectedOutput = fs.readFileSync(outPath, 'utf8');
    } catch {}

    return {
      id: tc.id,
      name: tc.name,
      score: Number(tc.score),
      isSample: !!tc.isSample,
      isTrap: !!tc.isTrap,
      input,
      expectedOutput
    };
  });
}

/**
 * Lưu các testcases vào thư mục storage/testcases/<problemId>/ và cập nhật metadata vào bảng test_cases
 */
async function setProblemTestCases(problemId, testCases = []) {
  if (!problemId) return;
  const list = Array.isArray(testCases) ? testCases : [];
  const probStorageDir = path.join(getStorageDir(), problemId);
  if (!fs.existsSync(probStorageDir)) {
    fs.mkdirSync(probStorageDir, { recursive: true });
  }

  await transaction(async (client) => {
    // 1. Xóa metadata cũ trong bảng test_cases
    await client.query('DELETE FROM test_cases WHERE problem_id = $1', [problemId]);

    // 2. Ghi từng file và insert metadata
    for (let i = 0; i < list.length; i++) {
      const tc = list[i];
      const testIdx = i + 1;
      const tcId = (tc.id && tc.id.startsWith(problemId)) ? tc.id : `${problemId}-tc${testIdx}`;
      const tcName = tc.name || `test${String(testIdx).padStart(2, '0')}`;
      const score = tc.score !== undefined && tc.score !== null ? Number(tc.score) : 0;
      const isSample = !!tc.isSample;
      const isTrap = !!tc.isTrap;

      const inFileName = `${tcName}.inp`;
      const outFileName = `${tcName}.out`;
      const inAbsPath = path.join(probStorageDir, inFileName);
      const outAbsPath = path.join(probStorageDir, outFileName);

      fs.writeFileSync(inAbsPath, tc.input || '', 'utf8');
      fs.writeFileSync(outAbsPath, (tc.expectedOutput !== undefined ? tc.expectedOutput : tc.output) || '', 'utf8');

      // Lưu đường dẫn tương đối theo thư mục dữ liệu gốc để dễ backup / di chuyển thư mục
      const baseDataDir = getBaseDataDir();
      const inRelPath = path.relative(baseDataDir, inAbsPath);
      const outRelPath = path.relative(baseDataDir, outAbsPath);

      await client.query(`
        INSERT INTO test_cases (id, problem_id, test_index, name, score, is_sample, is_trap, input_path, output_path)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          score = EXCLUDED.score,
          is_sample = EXCLUDED.is_sample,
          is_trap = EXCLUDED.is_trap,
          input_path = EXCLUDED.input_path,
          output_path = EXCLUDED.output_path
      `, [tcId, problemId, testIdx, tcName, score, isSample, isTrap, inRelPath, outRelPath]);
    }

    // 3. Cập nhật test_count trong problems
    await client.query('UPDATE problems SET test_count = $1 WHERE id = $2', [list.length, problemId]);
  });
}

/**
 * Lấy danh sách các bài tập
 */
async function getProblems(options = {}) {
  const sql = `
    SELECT 
      id, code, title, difficulty, points, time_limit AS "timeLimit",
      memory_limit AS "memoryLimit", category, description, statement,
      statement_html AS "statementHtml", sample_code AS "sampleCode",
      pdf_url AS "pdfUrl", pdf_file_name AS "pdfFileName",
      samples, test_count AS "testCount", created_at AS "createdAt",
      skills, role, review_status AS "reviewStatus",
      lesson_id AS "lessonId", stage_id AS "stageId",
      topic_id AS "topicId", topic_id,
      loai_bai AS "loaiBai", loai_bai,
      bai_goc_id AS "baiGocId", bai_goc_id,
      code_loi AS "codeLoi", code_loi,
      gioi_han_phut AS "gioiHanPhut", gioi_han_phut,
      thoi_gian_toi_thieu_giay AS "thoiGianToiThieuGiay", thoi_gian_toi_thieu_giay,
      min_token_hash AS "minTokenHash", min_token_hash
    FROM problems
    ORDER BY created_at DESC
  `;
  const res = await query(sql);

  const normalizeRow = (prob) => ({
    ...prob,
    skills: Array.isArray(prob.skills) ? prob.skills : [],
    role: prob.role || 'practice'
  });

  if (options.includeTestCases) {
    // Nếu yêu cầu kèm testcase đầy đủ
    return await Promise.all(res.rows.map(async (prob) => {
      const testCases = await getProblemTestCases(prob.id);
      return { ...normalizeRow(prob), testCases };
    }));
  }

  // Mặc định trả về metadata nhẹ kèm samples
  return res.rows.map(prob => ({
    ...normalizeRow(prob),
    testCases: []
  }));
}

/**
 * Lấy chi tiết một bài tập theo ID hoặc Code
 */
async function getProblem(idOrCode, options = {}) {
  if (!idOrCode) return null;
  const sql = `
    SELECT 
      id, code, title, difficulty, points, time_limit AS "timeLimit",
      memory_limit AS "memoryLimit", category, description, statement,
      statement_html AS "statementHtml", sample_code AS "sampleCode",
      pdf_url AS "pdfUrl", pdf_file_name AS "pdfFileName",
      samples, test_count AS "testCount", created_at AS "createdAt",
      skills, role, review_status AS "reviewStatus",
      lesson_id AS "lessonId", stage_id AS "stageId",
      topic_id AS "topicId", topic_id,
      loai_bai AS "loaiBai", loai_bai,
      bai_goc_id AS "baiGocId", bai_goc_id,
      code_loi AS "codeLoi", code_loi,
      gioi_han_phut AS "gioiHanPhut", gioi_han_phut,
      thoi_gian_toi_thieu_giay AS "thoiGianToiThieuGiay", thoi_gian_toi_thieu_giay,
      min_token_hash AS "minTokenHash", min_token_hash
    FROM problems
    WHERE id = $1 OR UPPER(code) = UPPER($1)
  `;
  const res = await query(sql, [idOrCode]);
  if (res.rows.length === 0) return null;
  const prob = {
    ...res.rows[0],
    skills: Array.isArray(res.rows[0].skills) ? res.rows[0].skills : [],
    role: res.rows[0].role || 'practice'
  };

  if (options.includeTestCases !== false) {
    prob.testCases = await getProblemTestCases(prob.id);
  } else {
    prob.testCases = [];
  }
  return prob;
}

/**
 * Tạo một bài tập mới
 */
async function createProblem(prob) {
  const id = prob.id || newId('prob');
  const code = String(prob.code || 'BAI').toUpperCase().trim();
  const title = String(prob.title || prob.code || 'Bài tập').trim();
  const difficulty = prob.difficulty || 'Trung bình';
  const points = Number(prob.points) || 100;
  const timeLimit = Number(prob.timeLimit) || 1000;
  const memoryLimit = Number(prob.memoryLimit) || 256;
  const category = prob.category || 'C++11';
  const description = prob.description || '';
  const statement = prob.statement || '';
  const statementHtml = prob.statementHtml || '';
  const sampleCode = prob.sampleCode || '#include <iostream>\nusing namespace std;\n\nint main() {\n    // Code C++\n    return 0;\n}\n';
  const pdfUrl = prob.pdfUrl || '';
  const pdfFileName = prob.pdfFileName || '';
  const samples = Array.isArray(prob.samples) ? prob.samples : [];
  const rawTestCases = Array.isArray(prob.testCases) ? prob.testCases : [];

  const topicId = prob.topicId || prob.topic_id || null;
  const loaiBai = prob.loaiBai || prob.loai_bai || 'goc';
  const baiGocId = prob.baiGocId || prob.bai_goc_id || null;
  const codeLoi = prob.codeLoi || prob.code_loi || null;
  const gioiHanPhut = (prob.gioiHanPhut !== undefined && prob.gioiHanPhut !== null && prob.gioiHanPhut !== '')
    ? Number(prob.gioiHanPhut)
    : ((prob.gioi_han_phut !== undefined && prob.gioi_han_phut !== null && prob.gioi_han_phut !== '') ? Number(prob.gioi_han_phut) : null);
  const thoiGianToiThieuGiay = (prob.thoiGianToiThieuGiay !== undefined && prob.thoiGianToiThieuGiay !== null && prob.thoiGianToiThieuGiay !== '')
    ? Number(prob.thoiGianToiThieuGiay)
    : ((prob.thoi_gian_toi_thieu_giay !== undefined && prob.thoi_gian_toi_thieu_giay !== null && prob.thoi_gian_toi_thieu_giay !== '') ? Number(prob.thoi_gian_toi_thieu_giay) : 60);
  const minTokenHash = (prob.minTokenHash !== undefined && prob.minTokenHash !== null && prob.minTokenHash !== '')
    ? Number(prob.minTokenHash)
    : ((prob.min_token_hash !== undefined && prob.min_token_hash !== null && prob.min_token_hash !== '') ? Number(prob.min_token_hash) : null);

  const sql = `
    INSERT INTO problems (
      id, code, title, difficulty, points, time_limit, memory_limit,
      category, description, statement, statement_html, sample_code,
      pdf_url, pdf_file_name, samples, test_count,
      topic_id, loai_bai, bai_goc_id, code_loi, gioi_han_phut, thoi_gian_toi_thieu_giay, min_token_hash
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23)
    RETURNING id, code, title, difficulty, points, time_limit AS "timeLimit",
              memory_limit AS "memoryLimit", category, description, statement,
              statement_html AS "statementHtml", sample_code AS "sampleCode",
              pdf_url AS "pdfUrl", pdf_file_name AS "pdfFileName",
              samples, test_count AS "testCount", created_at AS "createdAt",
      topic_id AS "topicId", topic_id,
      loai_bai AS "loaiBai", loai_bai,
      bai_goc_id AS "baiGocId", bai_goc_id,
      code_loi AS "codeLoi", code_loi,
      gioi_han_phut AS "gioiHanPhut", gioi_han_phut,
      thoi_gian_toi_thieu_giay AS "thoiGianToiThieuGiay", thoi_gian_toi_thieu_giay,
      min_token_hash AS "minTokenHash", min_token_hash
  `;

  const res = await query(sql, [
    id, code, title, difficulty, points, timeLimit, memoryLimit,
    category, description, statement, statementHtml, sampleCode,
    pdfUrl, pdfFileName, JSON.stringify(samples), rawTestCases.length,
    topicId, loaiBai, baiGocId, codeLoi, gioiHanPhut, thoiGianToiThieuGiay, minTokenHash
  ]);
  const created = res.rows[0];

  // Lưu testcases vào storage nếu có
  if (rawTestCases.length > 0) {
    await setProblemTestCases(id, rawTestCases);
  }

  return { ...created, testCases: rawTestCases };
}

/**
 * Cập nhật thông tin bài tập
 */
async function updateProblem(id, updates = {}) {
  const current = await getProblem(id, { includeTestCases: false });
  if (!current) return null;

  const fields = [];
  const values = [];
  let idx = 1;

  if (updates.code !== undefined) {
    fields.push(`code = $${idx++}`);
    values.push(String(updates.code).toUpperCase().trim());
  }
  if (updates.title !== undefined) {
    fields.push(`title = $${idx++}`);
    values.push(String(updates.title).trim());
  }
  if (updates.difficulty !== undefined) {
    fields.push(`difficulty = $${idx++}`);
    values.push(updates.difficulty);
  }
  if (updates.points !== undefined) {
    fields.push(`points = $${idx++}`);
    values.push(Number(updates.points));
  }
  if (updates.timeLimit !== undefined) {
    fields.push(`time_limit = $${idx++}`);
    values.push(Number(updates.timeLimit));
  }
  if (updates.memoryLimit !== undefined) {
    fields.push(`memory_limit = $${idx++}`);
    values.push(Number(updates.memoryLimit));
  }
  if (updates.category !== undefined) {
    fields.push(`category = $${idx++}`);
    values.push(updates.category);
  }
  if (updates.description !== undefined) {
    fields.push(`description = $${idx++}`);
    values.push(updates.description);
  }
  if (updates.statement !== undefined) {
    fields.push(`statement = $${idx++}`);
    values.push(updates.statement);
  }
  if (updates.statementHtml !== undefined) {
    fields.push(`statement_html = $${idx++}`);
    values.push(updates.statementHtml);
  }
  if (updates.sampleCode !== undefined) {
    fields.push(`sample_code = $${idx++}`);
    values.push(updates.sampleCode);
  }
  if (updates.pdfUrl !== undefined) {
    fields.push(`pdf_url = $${idx++}`);
    values.push(updates.pdfUrl);
  }
  if (updates.pdfFileName !== undefined) {
    fields.push(`pdf_file_name = $${idx++}`);
    values.push(updates.pdfFileName);
  }
  if (updates.samples !== undefined) {
    fields.push(`samples = $${idx++}`);
    values.push(JSON.stringify(Array.isArray(updates.samples) ? updates.samples : []));
  }

  // Anti-Rote & Roadmap fields
  if (updates.topicId !== undefined || updates.topic_id !== undefined) {
    fields.push(`topic_id = $${idx++}`);
    values.push((updates.topicId !== undefined ? updates.topicId : updates.topic_id) || null);
  }
  if (updates.loaiBai !== undefined || updates.loai_bai !== undefined) {
    fields.push(`loai_bai = $${idx++}`);
    values.push((updates.loaiBai !== undefined ? updates.loaiBai : updates.loai_bai) || 'goc');
  }
  if (updates.baiGocId !== undefined || updates.bai_goc_id !== undefined) {
    fields.push(`bai_goc_id = $${idx++}`);
    values.push((updates.baiGocId !== undefined ? updates.baiGocId : updates.bai_goc_id) || null);
  }
  if (updates.codeLoi !== undefined || updates.code_loi !== undefined) {
    fields.push(`code_loi = $${idx++}`);
    values.push((updates.codeLoi !== undefined ? updates.codeLoi : updates.code_loi) || null);
  }
  if (updates.gioiHanPhut !== undefined || updates.gioi_han_phut !== undefined) {
    const val = updates.gioiHanPhut !== undefined ? updates.gioiHanPhut : updates.gioi_han_phut;
    fields.push(`gioi_han_phut = $${idx++}`);
    values.push(val !== null && val !== '' && !isNaN(val) ? Number(val) : null);
  }
  if (updates.thoiGianToiThieuGiay !== undefined || updates.thoi_gian_toi_thieu_giay !== undefined) {
    const val = updates.thoiGianToiThieuGiay !== undefined ? updates.thoiGianToiThieuGiay : updates.thoi_gian_toi_thieu_giay;
    fields.push(`thoi_gian_toi_thieu_giay = $${idx++}`);
    values.push(val !== null && val !== '' && !isNaN(val) ? Number(val) : 60);
  }
  if (updates.minTokenHash !== undefined || updates.min_token_hash !== undefined) {
    const val = updates.minTokenHash !== undefined ? updates.minTokenHash : updates.min_token_hash;
    fields.push(`min_token_hash = $${idx++}`);
    values.push(val !== null && val !== '' && !isNaN(val) ? Number(val) : null);
  }

  if (fields.length > 0) {
    values.push(current.id);
    const sql = `UPDATE problems SET ${fields.join(', ')} WHERE id = $${idx}`;
    await query(sql, values);
  }

  // Nếu cập nhật danh sách testcase
  if (Array.isArray(updates.testCases)) {
    const existingTcs = await getProblemTestCases(current.id);
    const incoming = updates.testCases;
    if (incoming.length === 0 && existingTcs.length > 0 && updates.clearTestCases !== true) {
      // Bỏ qua update rỗng vô ý
    } else if (incoming.length > 0) {
      const mergedTcs = incoming.map((tc, i) => {
        const oldTc = existingTcs.find(o => o.id === tc.id) || existingTcs[i];
        const hasInput = tc.input !== undefined && tc.input !== '';
        const hasOutput = tc.expectedOutput !== undefined && tc.expectedOutput !== '';
        return {
          ...tc,
          input: hasInput ? tc.input : (oldTc ? (oldTc.input || '') : ''),
          expectedOutput: hasOutput ? tc.expectedOutput : (oldTc ? (oldTc.expectedOutput || '') : ''),
          score: tc.score !== undefined ? tc.score : (tc.points !== undefined ? tc.points : (oldTc ? oldTc.score || 10 : 10))
        };
      });
      await setProblemTestCases(current.id, mergedTcs);
    } else {
      await setProblemTestCases(current.id, []);
    }
  }

  return await getProblem(current.id);
}

/**
 * Xóa một bài tập và dọn dẹp thư mục testcase tương ứng
 */
async function deleteProblem(id) {
  const res = await query('DELETE FROM problems WHERE id = $1 RETURNING id', [id]);
  if (res.rows.length > 0) {
    try {
      const probStorageDir = path.join(getStorageDir(), id);
      if (fs.existsSync(probStorageDir)) {
        fs.rmSync(probStorageDir, { recursive: true, force: true });
      }
    } catch {}
    return true;
  }
  return false;
}

/**
 * Xác thực nghiệp vụ cho bài tập Anti-Rote & Roadmap
 */
function validateProblemData(probData, existingProb = null, getProblemFn = null) {
  const loaiBai = probData.loaiBai !== undefined ? probData.loaiBai : (probData.loai_bai !== undefined ? probData.loai_bai : (existingProb ? (existingProb.loaiBai || existingProb.loai_bai) : null));
  const topicId = probData.topicId !== undefined ? probData.topicId : (probData.topic_id !== undefined ? probData.topic_id : (existingProb ? (existingProb.topicId || existingProb.topic_id) : null));
  const baiGocId = probData.baiGocId !== undefined ? probData.baiGocId : (probData.bai_goc_id !== undefined ? probData.bai_goc_id : (existingProb ? (existingProb.baiGocId || existingProb.bai_goc_id) : null));
  const codeLoi = probData.codeLoi !== undefined ? probData.codeLoi : (probData.code_loi !== undefined ? probData.code_loi : (existingProb ? (existingProb.codeLoi || existingProb.code_loi) : null));
  const gioiHanPhut = probData.gioiHanPhut !== undefined ? probData.gioiHanPhut : (probData.gioi_han_phut !== undefined ? probData.gioi_han_phut : (existingProb ? (existingProb.gioiHanPhut ?? existingProb.gioi_han_phut) : null));

  if (['bien_the', 'tim_loi', 'dem'].includes(loaiBai)) {
    if (!baiGocId) {
      throw new Error(`Bài tập loại "${loaiBai}" bắt buộc phải chọn bài gốc liên kết (bai_goc_id)`);
    }
    const gocProb = typeof getProblemFn === 'function' ? getProblemFn(baiGocId) : null;
    if (gocProb && typeof gocProb.then !== 'function') {
      const gocTopic = gocProb.topicId || gocProb.topic_id || null;
      if (topicId && gocTopic && topicId !== gocTopic) {
        throw new Error(`Bài tập liên kết phải có cùng chủ đề với bài gốc (${gocTopic})`);
      }
    }
  }

  if (loaiBai === 'tim_loi') {
    if (!codeLoi || !String(codeLoi).trim()) {
      throw new Error('Bài tập loại "tìm lỗi sai" (tim_loi) bắt buộc phải có mã nguồn lỗi (code_loi)');
    }
  }

  if (loaiBai === 'kiem_tra') {
    if (!topicId || !String(topicId).trim()) {
      throw new Error('Bài kiểm tra (kiem_tra) bắt buộc phải thuộc một chủ đề (topic_id)');
    }
    if (gioiHanPhut === undefined || gioiHanPhut === null || Number(gioiHanPhut) <= 0) {
      throw new Error('Bài kiểm tra (kiem_tra) bắt buộc phải có thời gian giới hạn lớn hơn 0 phút (gioi_han_phut)');
    }
  }
}

module.exports = {
  getProblems,
  getProblem,
  createProblem,
  updateProblem,
  deleteProblem,
  getProblemTestCases,
  setProblemTestCases,
  validateProblemData,
  getStorageDir,
  resolveTestcasePath
};
