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

function removeDiacritics(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/đ/g, 'd');
}

function sliceContestIntoProblems(fullHtml, problems) {
  if (!fullHtml || !problems || problems.length === 0) return {};

  const boundaryRegex = /(?:<h[1-6][^>]*>(?:<[^>]+>)*\s*(?:BÀI|CÂU|Bài|Câu|Problem)\s*(\d+)[\s\S]*?<\/h[1-6]>|<p[^>]*>\s*<(?:strong|b)>\s*(?:BÀI|CÂU|Bài|Câu|Problem)\s*(\d+)[\s\S]*?<\/(?:strong|b)>\s*<\/p>)/gi;

  const sections = [];
  let m;
  while ((m = boundaryRegex.exec(fullHtml)) !== null) {
    const headingHtml = m[0];
    const headingText = headingHtml.replace(/<[^>]+>/g, '').trim();
    const num = parseInt(m[1] || m[2], 10);
    
    if (headingText.length > 200) continue;

    if (sections.length > 0) {
      sections[sections.length - 1].endIndex = m.index;
      sections[sections.length - 1].html = fullHtml.slice(sections[sections.length - 1].startIndex, m.index);
    }

    sections.push({
      num,
      headingText,
      headingHtml,
      startIndex: m.index
    });
  }

  if (sections.length > 0) {
    sections[sections.length - 1].endIndex = fullHtml.length;
    sections[sections.length - 1].html = fullHtml.slice(sections[sections.length - 1].startIndex);
  }

  const result = {};

  for (let i = 0; i < problems.length; i++) {
    const p = problems[i];
    const code = (p.code || '').trim().toUpperCase();
    const normCode = removeDiacritics(code);
    const normTitle = removeDiacritics(p.title);
    const order = p.order_index || (i + 1);

    let matchedSection = null;

    // 1. Direct match: Section heading has code e.g. "(SORT1)"
    matchedSection = sections.find(s => {
      const hNorm = removeDiacritics(s.headingText);
      return hNorm.includes(`(${normCode})`) || hNorm.includes(`[${normCode}]`) || hNorm.includes(` ${normCode} `) || hNorm.endsWith(` ${normCode}`);
    });

    // 2. Direct match: Section body explicitly mentions "${code}.INP" or "${code}.CPP"
    if (!matchedSection) {
      matchedSection = sections.find(s => {
        const body = s.html.toUpperCase();
        return body.includes(`${code}.INP`) || body.includes(`${code}.CPP`);
      });
    }

    // 3. Match by Title in section heading
    if (!matchedSection && normTitle.length > 2) {
      matchedSection = sections.find(s => {
        const hNorm = removeDiacritics(s.headingText);
        return hNorm.includes(normTitle);
      });
    }

    // 4. Match by Problem Number: s.num === order
    if (!matchedSection) {
      matchedSection = sections.find(s => s.num === order);
    }

    // 5. Match by index in sections array: sections[i]
    if (!matchedSection && sections[i]) {
      matchedSection = sections[i];
    }

    if (matchedSection && matchedSection.html && matchedSection.html.length >= 200) {
      result[p.id] = matchedSection.html.trim();
    } else {
      result[p.id] = fullHtml;
    }
  }

  return result;
}

async function run() {
  console.log('=== SYNCING OLD CONTESTS AND PROBLEMS STATEMENTS ===');

  let contests = [];
  if (pool) {
    try {
      const res = await pool.query('SELECT * FROM contests ORDER BY id');
      contests = res.rows;
    } catch (e) {
      console.warn('PG query error:', e.message);
    }
  }
  if (!contests.length) {
    contests = (jsonDb.data && jsonDb.data.contests) || [];
  }

  console.log(`Processing ${contests.length} contests...`);

  let totalUpdatedProblems = 0;

  for (const contest of contests) {
    const cid = contest.id;
    let filePath = resolveStatementFilePath(contest.pdf_path || contest._pdfDiskPath, `contest_${cid}_`, contest.pdf_file_name || contest.pdfFileName);

    let statementHtml = contest.statement_html || contest.statementHtml || '';

    // If no statementHtml yet or file exists, re-parse with Mammoth to ensure full quality
    if (filePath && fs.existsSync(filePath)) {
      const ext = path.extname(filePath).toLowerCase();
      if ((ext === '.docx' || ext === '.doc') && (!statementHtml || statementHtml.length < 500)) {
        try {
          const res = await mammoth.convertToHtml({ path: filePath });
          statementHtml = res.value || '';
          console.log(`Parsed ${path.basename(filePath)} -> ${statementHtml.length} chars HTML`);
          if (pool && statementHtml) {
            await pool.query('UPDATE contests SET statement_html = $1 WHERE id = $2', [statementHtml, cid]);
          }
        } catch (e) {
          console.warn(`Mammoth failed on ${filePath}:`, e.message);
        }
      }
    }

    // Get problems for this contest
    let problems = [];
    if (pool) {
      const pRes = await pool.query(
        'SELECT cp.order_index, p.id, p.code, p.title, p.pdf_url, p.pdf_file_name, p.statement_html ' +
        'FROM contest_problems cp JOIN problems p ON cp.problem_id = p.id ' +
        'WHERE cp.contest_id = $1 ORDER BY cp.order_index ASC',
        [cid]
      );
      problems = pRes.rows;
    } else {
      problems = (jsonDb.data && jsonDb.data.problems || []).filter(p => p.contestId === cid);
    }

    if (problems.length === 0) continue;

    console.log(`\nContest "${contest.title}" (${problems.length} problems):`);

    const slices = sliceContestIntoProblems(statementHtml, problems);

    const pdfUrl = contest.pdf_url || contest.pdfUrl || `/api/contests/${cid}/pdf`;
    const pdfFileName = contest.pdf_file_name || contest.pdfFileName || `${contest.title}.docx`;

    for (const prob of problems) {
      const slicedHtml = slices[prob.id] || statementHtml || '';
      console.log(`  Updating Problem [${prob.code}] ${prob.title}: sliced len = ${slicedHtml.length}`);

      if (pool) {
        await pool.query(
          'UPDATE problems SET pdf_url = $1, pdf_file_name = $2, statement_html = $3 WHERE id = $4',
          [pdfUrl, pdfFileName, slicedHtml, prob.id]
        );
      }

      // Also update jsonDb
      if (jsonDb.data && jsonDb.data.problems) {
        const jProb = jsonDb.data.problems.find(p => p.id === prob.id);
        if (jProb) {
          jProb.pdfUrl = pdfUrl;
          jProb.pdfFileName = pdfFileName;
          jProb.contestDocUrl = pdfUrl;
          jProb.contestDocFileName = pdfFileName;
          jProb.statementHtml = slicedHtml;
        }
      }

      totalUpdatedProblems++;
    }

    // Update contest in jsonDb
    if (jsonDb.data && jsonDb.data.contests) {
      const jContest = jsonDb.data.contests.find(c => c.id === cid);
      if (jContest) {
        jContest.statementHtml = statementHtml;
        jContest.pdfUrl = pdfUrl;
        jContest.pdfFileName = pdfFileName;
      }
    }
  }

  if (jsonDb.save) {
    try {
      jsonDb.save();
      console.log('Saved schooljudge_data.json successfully.');
    } catch (e) {
      console.warn('Failed saving jsonDb:', e.message);
    }
  }

  console.log(`\n=== DONE: Successfully synced ${totalUpdatedProblems} problems across all contests! ===`);
  process.exit(0);
}

run().catch(err => {
  console.error('Fatal error in sync:', err);
  process.exit(1);
});
