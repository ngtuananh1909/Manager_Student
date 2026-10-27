const { Pool } = require('pg');
const antiCheat = require('../server/antiCheat.cjs');

async function main() {
  const pool = new Pool({
    host: '127.0.0.1',
    port: 5432,
    database: 'chaucaojudge',
    user: 'chaucaojudge_admin',
    password: 'chaucaojudge_secret_2026'
  });

  // Get all AC submissions grouped by problem
  const res = await pool.query(`
    SELECT s.id, s.user_id, s.problem_id, p.code as problem_code, p.title as problem_title,
           s.code, s.status, s.score, s.submitted_at
    FROM submissions s
    JOIN problems p ON s.problem_id = p.id
    WHERE s.status = 'AC'
    ORDER BY s.submitted_at DESC
  `);

  console.log(`Loaded ${res.rows.length} AC submissions.`);

  // Group by problem_id -> by student (latest AC submission per student)
  const byProblem = new Map();
  for (const sub of res.rows) {
    if (!byProblem.has(sub.problem_id)) {
      byProblem.set(sub.problem_id, new Map());
    }
    const studentMap = byProblem.get(sub.problem_id);
    if (!studentMap.has(sub.user_id)) {
      studentMap.set(sub.user_id, sub);
    }
  }

  const results = [];

  for (const [probId, studentMap] of byProblem.entries()) {
    const list = Array.from(studentMap.values());
    if (list.length < 2) continue;

    const probCode = list[0].problem_code;
    const probTitle = list[0].problem_title;

    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const sub1 = list[i];
        const sub2 = list[j];
        const sim = antiCheat.calculateSimilarity(sub1.code, sub2.code);

        if (sim >= 60) {
          results.push({
            problemCode: probCode,
            problemTitle: probTitle,
            sub1Id: sub1.id,
            sub2Id: sub2.id,
            similarity: sim,
            code1: sub1.code,
            code2: sub2.code,
            tokens1: antiCheat.tokenize(sub1.code),
            tokens2: antiCheat.tokenize(sub2.code)
          });
        }
      }
    }
  }

  results.sort((a, b) => b.similarity - a.similarity);

  console.log(`\n=== TÌM THẤY ${results.length} CẶP BÀI NỘP CÓ ĐỘ TƯƠNG ĐỒNG >= 60% ===\n`);

  results.forEach((r, idx) => {
    console.log(`--- [Cặp ${idx + 1}] Bài toán: ${r.problemCode} (${r.problemTitle}) ---`);
    console.log(`Điểm tương đồng Jaccard: ${r.similarity}%`);
    console.log(`Độ dài Token: Bài 1 = ${r.tokens1.length} tokens, Bài 2 = ${r.tokens2.length} tokens`);
    console.log(`Code 1:\n${r.code1.trim()}`);
    console.log(`\nCode 2:\n${r.code2.trim()}`);
    console.log(`\n--------------------------------------------------------------\n`);
  });

  await pool.end();
}

main().catch(console.error);
