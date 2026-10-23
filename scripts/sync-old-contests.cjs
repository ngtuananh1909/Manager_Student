'use strict';

const fs = require('fs');
const path = require('path');
const mammoth = require('mammoth');

const db = require('../server/database/index.cjs');
const pool = require('../server/database/pool.cjs');
const jsonDb = require('../server/db.cjs');

function getPossibleUploadDirs() {
  return [
    path.join(__dirname, '..', 'uploads', 'pdfs'),
    path.join(__dirname, '..', 'uploads'),
    path.join(__dirname, '..', 'storage', 'statements'),
    path.join(__dirname, '..', 'storage')
  ];
}

function resolveStatementFilePath(preferredPath, idPrefix, safeFileName) {
  if (preferredPath && fs.existsSync(preferredPath)) {
    return preferredPath;
  }
  const searchDirs = getPossibleUploadDirs();
  for (const dir of searchDirs) {
    if (!fs.existsSync(dir)) continue;
    try {
      const files = fs.readdirSync(dir);
      if (idPrefix) {
        const match = files.find(f => f.startsWith(idPrefix));
        if (match) return path.join(dir, match);
      }
      if (safeFileName) {
        const match = files.find(f => f.toLowerCase() === safeFileName.toLowerCase() || f.toLowerCase().endsWith('_' + safeFileName.toLowerCase()));
        if (match) return path.join(dir, match);
      }
    } catch (e) {}
  }
  return null;
}

function sliceStatementForProblem(fullHtml, problem, allProblemsInContest) {
  if (!fullHtml) return '';
  const code = (problem.code || '').trim().toUpperCase();
  const title = (problem.title || '').trim().toUpperCase();

  // Try to find section header for this problem
  // Regex looks for "BÀI 1", "BÀI 2", "CÂU 1", "CÂU 2", or problem code/title
  const allCodes = allProblemsInContest.map(p => (p.code || '').trim().toUpperCase()).filter(Boolean);

  // Split fullHtml into paragraphs / headings
  // Check if HTML has headings or paragraphs with the problem code or "Bài X"
  const regexPatterns = [
    new RegExp(`(<(?:h[1-6]|p|strong|b)[^>]*>(?:\\s|&nbsp;)*(?:BÀI|CÂU|Bài|Câu|Problem)\\s*\\d*[^<]*${code}[^<]*<\\/)`, 'i'),
    new RegExp(`(<(?:h[1-6]|p|strong|b)[^>]*>(?:\\s|&nbsp;)*${code}[^<]*<\\/)`, 'i')
  ];

  for (const regex of regexPatterns) {
    const match = fullHtml.match(regex);
    if (match && match.index !== undefined) {
      const startIdx = match.index;
      // Find where next problem starts
      let nextStart = fullHtml.length;
      for (const other of allProblemsInContest) {
        if (other.id === problem.id) continue;
        const otherCode = (other.code || '').trim().toUpperCase();
        if (!otherCode) continue;
        const otherRegex = new RegExp(`(<(?:h[1-6]|p|strong|b)[^>]*>(?:\\s|&nbsp;)*(?:(?:BÀI|CÂU|Bài|Câu|Problem)\\s*\\d*[^<]*)?${otherCode}[^<]*<\\/)`, 'i');
        const otherMatch = fullHtml.substring(startIdx + 20).match(otherRegex);
        if (otherMatch && otherMatch.index !== undefined) {
          const candidateIdx = startIdx + 20 + otherMatch.index;
          if (candidateIdx < nextStart) {
            nextStart = candidateIdx;
          }
        }
      }
      const sectionHtml = fullHtml.substring(startIdx, nextStart).trim();
      if (sectionHtml.length > 50) {
        return sectionHtml;
      }
    }
  }

  // Fallback: If no clean slice found, return fullHtml
  return fullHtml;
}

async function syncAllOldContests() {
  console.log('🔄 Bắt đầu đồng bộ đề thi cho toàn bộ các contest cũ...');

  if (db._syncPromise) await db._syncPromise;
  const contests = await db.getContests();
  console.log(`Tìm thấy ${contests.length} contest trong hệ thống.`);

  const pgConnected = (await pool.testConnection()).ok;
  console.log('PostgreSQL connected:', pgConnected);

  let updatedContests = 0;
  let updatedProblems = 0;

  for (const contest of contests) {
    const filePath = resolveStatementFilePath(contest._pdfDiskPath, `contest_${contest.id}_`, contest.pdfFileName);
    let statementHtml = contest.statementHtml || '';

    if (filePath && fs.existsSync(filePath)) {
      try {
        const ext = path.extname(filePath).toLowerCase();
        if (ext === '.docx' || ext === '.doc') {
          const buffer = fs.readFileSync(filePath);
          const result = await mammoth.convertToHtml({ buffer });
          if (result.value && result.value.length > statementHtml.length) {
            statementHtml = result.value;
          }
        }
      } catch (err) {
        console.warn(`[Mammoth] Lỗi đọc file ${filePath}:`, err.message);
      }
    }

    const pdfUrl = `/api/contests/${contest.id}/pdf`;
    const pdfFileName = contest.pdfFileName || (filePath ? path.basename(filePath) : `${contest.title}.docx`);

    // Update contest in DB
    const contestUpdate = {
      pdfUrl,
      pdfFileName,
      statementHtml,
      _pdfDiskPath: filePath || contest._pdfDiskPath || ''
    };

    await db.updateContest(contest.id, contestUpdate);
    updatedContests++;

    // Update contest in PostgreSQL directly if connected
    if (pgConnected) {
      try {
        await pool.query(
          `UPDATE contests SET pdf_url = $1, pdf_file_name = $2, statement_html = $3 WHERE id = $4`,
          [pdfUrl, pdfFileName, statementHtml, contest.id]
        );
      } catch (e) {
        console.warn('PG contest update warning:', e.message);
      }
    }

    // Now update all child problems of this contest
    const pids = contest.problemIds || [];
    const childProblems = pids.map(pid => db.getProblem(pid)).filter(Boolean);

    for (const prob of childProblems) {
      const slicedHtml = sliceStatementForProblem(statementHtml, prob, childProblems);

      const probUpdate = {
        pdfUrl: prob.pdfUrl || pdfUrl,
        pdfFileName: prob.pdfFileName || pdfFileName,
        contestId: contest.id,
        contestTitle: contest.title,
        contestDocUrl: pdfUrl,
        contestDocFileName: pdfFileName,
        contestStatementHtml: statementHtml,
        statementHtml: prob.statementHtml || slicedHtml || statementHtml
      };

      await db.updateProblem(prob.id, probUpdate);
      updatedProblems++;

      if (pgConnected) {
        try {
          await pool.query(
            `UPDATE problems SET 
              pdf_url = COALESCE(NULLIF(pdf_url, ''), $1),
              pdf_file_name = COALESCE(NULLIF(pdf_file_name, ''), $2),
              statement_html = COALESCE(NULLIF(statement_html, ''), $3)
             WHERE id = $4`,
            [
              pdfUrl,
              pdfFileName,
              probUpdate.statementHtml,
              prob.id
            ]
          );
        } catch (e) {
          console.warn('PG problem update warning:', e.message);
        }
      }
    }
  }

  // Also sync JSON database file directly
  try {
    const rawData = jsonDb.load();
    for (const c of (rawData.contests || [])) {
      const active = contests.find(item => item.id === c.id);
      if (active) {
        c.pdfUrl = `/api/contests/${c.id}/pdf`;
        c.statementHtml = active.statementHtml || c.statementHtml;
        c.pdfFileName = active.pdfFileName || c.pdfFileName;
      }
      for (const p of (c.problems || [])) {
        p.pdfUrl = p.pdfUrl || c.pdfUrl;
        p.pdfFileName = p.pdfFileName || c.pdfFileName;
        p.contestDocUrl = c.pdfUrl;
        p.contestDocFileName = c.pdfFileName;
        p.contestStatementHtml = c.statementHtml;
        p.statementHtml = p.statementHtml || c.statementHtml;
      }
    }
    for (const p of (rawData.problems || [])) {
      const parentContest = (rawData.contests || []).find(c => (c.problemIds || []).includes(p.id) || (c.problems || []).some(x => x.id === p.id));
      if (parentContest) {
        p.pdfUrl = p.pdfUrl || parentContest.pdfUrl;
        p.pdfFileName = p.pdfFileName || parentContest.pdfFileName;
        p.contestDocUrl = parentContest.pdfUrl;
        p.contestDocFileName = parentContest.pdfFileName;
        p.contestStatementHtml = parentContest.statementHtml;
        p.statementHtml = p.statementHtml || parentContest.statementHtml;
      }
    }
    jsonDb.save(rawData);
    console.log('✅ Đã cập nhật xong file schooljudge_data.json');
  } catch (err) {
    console.warn('Lỗi ghi schooljudge_data.json:', err.message);
  }

  console.log(`🎉 HOÀN TẤT: Đã đồng bộ ${updatedContests} kỳ thi và ${updatedProblems} bài tập con!`);
  process.exit(0);
}

syncAllOldContests().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
