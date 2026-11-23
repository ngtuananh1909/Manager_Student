const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, before, describe, it } = require('node:test');
const argon2 = require('argon2');
const JSZip = require('jszip');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'schooljudge-stmt-fidelity-'));
process.env.SCHOOLJUDGE_DATA_DIR = dataDir;
process.env.SCHOOLJUDGE_SKIP_SEED = '1';

const db = require('../server/database/index.cjs');
const { server, stopServer } = require('../server/index.cjs');

let baseUrl = '';
let hostToken = '';
let studentToken = '';
let defaultClassId = '';

async function buildGenuineDocxBuffer() {
  const zip = new JSZip();

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );

  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>`
  );

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
            xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">
  <w:body>
    <w:p>
      <w:pPr><w:jc w:val="center"/></w:pPr>
      <w:r>
        <w:rPr>
          <w:b/>
          <w:color w:val="1D4ED8"/>
          <w:sz w:val="32"/>
        </w:rPr>
        <w:t>ĐỀ THI HỌC SINH GIỎI TIN HỌC — BÀI 1: TỔNG BÌNH PHƯƠNG</w:t>
      </w:r>
    </w:p>
    <w:p>
      <w:r>
        <w:t xml:space="preserve">Cho hai số nguyên dương a, b. Tính giá trị công thức: </w:t>
      </w:r>
      <m:oMath>
        <m:sSup>
          <m:e><m:r><m:t>a</m:t></m:r></m:e>
          <m:sup><m:r><m:t>2</m:t></m:r></m:sup>
        </m:sSup>
        <m:r><m:t>+</m:t></m:r>
        <m:sSup>
          <m:e><m:r><m:t>b</m:t></m:r></m:e>
          <m:sup><m:r><m:t>2</m:t></m:r></m:sup>
        </m:sSup>
        <m:r><m:t>=c</m:t></m:r>
      </m:oMath>
    </w:p>
    <w:tbl>
      <w:tblPr>
        <w:tblBorders>
          <w:top w:val="single" w:sz="6" w:space="0" w:color="334155"/>
          <w:left w:val="single" w:sz="6" w:space="0" w:color="334155"/>
          <w:bottom w:val="single" w:sz="6" w:space="0" w:color="334155"/>
          <w:right w:val="single" w:sz="6" w:space="0" w:color="334155"/>
          <w:insideH w:val="single" w:sz="4" w:space="0" w:color="64748B"/>
          <w:insideV w:val="single" w:sz="4" w:space="0" w:color="64748B"/>
        </w:tblBorders>
      </w:tblPr>
      <w:tr>
        <w:tc><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>INPUT (TONG.INP)</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>OUTPUT (TONG.OUT)</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>3 4</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>25</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
    <w:sectPr/>
  </w:body>
</w:document>`
  );

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

function buildMinimalValidPdfBuffer() {
  const pdf = [
    '%PDF-1.4',
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] >> endobj',
    'xref',
    '0 4',
    '0000000000 65535 f ',
    '0000000009 00000 n ',
    '0000000058 00000 n ',
    '0000000115 00000 n ',
    'trailer << /Size 4 /Root 1 0 R >>',
    'startxref',
    '190',
    '%%EOF\n'
  ].join('\n');
  return Buffer.from(pdf, 'utf8');
}

async function login(username, password) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  return body.accessToken;
}

before(async () => {
  if (typeof db.waitForReady === 'function') {
    await db.waitForReady();
  }
  const hashOpts = { type: argon2.argon2id, memoryCost: 19 * 1024, timeCost: 2, parallelism: 1 };
  const [hostHash, studHash] = await Promise.all([
    argon2.hash('host-fid-123', hashOpts),
    argon2.hash('stud-fid-123', hashOpts)
  ]);
  const setup = db.setupFirstAdmin({
    username: 'host_fid',
    fullName: 'Host Fidelity',
    className: 'Tin 12',
    passwordHash: hostHash
  });
  defaultClassId = setup.defaultClass.id;
  db.createUser({
    username: 'stud_fid',
    fullName: 'Student Fidelity',
    role: 'user',
    classId: defaultClassId,
    passwordHash: studHash
  });

  await new Promise((resolve, reject) => {
    server.listen(0, '127.0.0.1', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  hostToken = await login('host_fid', 'host-fid-123');
  studentToken = await login('stud_fid', 'stud-fid-123');
});

after(async () => {
  await new Promise((resolve) => stopServer(resolve));
  if (typeof db.flushSync === 'function') {
    try { db.flushSync(); } catch {}
  }
  try {
    fs.rmSync(dataDir, { recursive: true, force: true });
  } catch {}
});

describe('100%-Fidelity Statement DOCX->PDF Conversion, On-Demand Regen, DTO Enrichment & Security (WU-1K)', () => {
  it('1. Contest DOCX upload preserves exact bytes, converts via Word/LibreOffice to %PDF-, enriches Problem/Contest DTOs, and regenerates on-demand', async () => {
    const docxBuffer = await buildGenuineDocxBuffer();

    const prob = db.createProblem({
      code: 'FID_P1',
      title: 'Tổng Bình Phương',
      points: 100,
      testCases: [{ id: 's1', input: '3 4', expectedOutput: '25', isSample: true, score: 100 }]
    });
    const contest = db.createContest({
      title: 'Kỳ thi HSG Fidelity',
      startTime: new Date(Date.now() - 60_000).toISOString(),
      endTime: new Date(Date.now() + 3600_000).toISOString(),
      status: 'running',
      classIds: [defaultClassId],
      problemIds: [prob.id]
    });

    // Upload genuine .docx to contest
    const uploadRes = await fetch(`${baseUrl}/api/contests/${contest.id}/pdf`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${hostToken}`
      },
      body: JSON.stringify({
        fileName: 'DeThi_HSG_Goc.docx',
        fileData: `data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,${docxBuffer.toString('base64')}`
      })
    });
    assert.equal(uploadRes.status, 200);
    const uploadBody = await uploadRes.json();
    assert.equal(uploadBody.success, true);

    // 1a. GET /api/contests/:id/pdf returns exact byte-for-byte original .docx (PK..)
    const rawDocRes = await fetch(`${baseUrl}/api/contests/${contest.id}/pdf`, {
      headers: { Authorization: `Bearer ${studentToken}` }
    });
    assert.equal(rawDocRes.status, 200);
    assert.equal(rawDocRes.headers.get('content-encoding'), null);
    assert.equal(rawDocRes.headers.get('x-content-type-options'), 'nosniff');
    assert.match(rawDocRes.headers.get('cache-control') || '', /private,\s*max-age=300/);
    const downloadedDocx = Buffer.from(await rawDocRes.arrayBuffer());
    assert.equal(downloadedDocx.slice(0, 2).toString('ascii'), 'PK');
    assert.equal(Buffer.compare(downloadedDocx, docxBuffer), 0, 'Original DOCX must be byte-for-byte identical');

    // 1b. GET /api/contests/:id/statement-pdf returns 200 application/pdf starting with %PDF-
    const stmtPdfRes = await fetch(`${baseUrl}/api/contests/${contest.id}/statement-pdf`, {
      headers: { Authorization: `Bearer ${studentToken}` }
    });
    assert.equal(stmtPdfRes.status, 200);
    assert.match(stmtPdfRes.headers.get('content-type') || '', /application\/pdf/);
    assert.equal(stmtPdfRes.headers.get('content-encoding'), null);
    assert.equal(stmtPdfRes.headers.get('x-content-type-options'), 'nosniff');
    const convertedPdfBuf = Buffer.from(await stmtPdfRes.arrayBuffer());
    assert.equal(convertedPdfBuf.slice(0, 5).toString('ascii'), '%PDF-');
    assert.ok(convertedPdfBuf.length > 500, 'Converted PDF should have real rendered content');

    // 1c. GET /api/problems/:id includes contestDocUrl, contestDocFileName, AND contestStatementPdf
    const probRes = await fetch(`${baseUrl}/api/problems/${prob.id}`, {
      headers: { Authorization: `Bearer ${studentToken}` }
    });
    assert.equal(probRes.status, 200);
    const probDto = await probRes.json();
    assert.equal(probDto.contestDocUrl, `/api/contests/${contest.id}/pdf`);
    assert.equal(probDto.contestDocFileName, 'DeThi_HSG_Goc.docx');
    assert.equal(probDto.contestStatementPdf, `/api/contests/${contest.id}/statement-pdf`);

    // Also verify GET /api/contests/:id includes statementPdf for eligible student
    const contestRes = await fetch(`${baseUrl}/api/contests/${contest.id}`, {
      headers: { Authorization: `Bearer ${studentToken}` }
    });
    assert.equal(contestRes.status, 200);
    const contestDto = await contestRes.json();
    assert.equal(contestDto.statementPdf, `/api/contests/${contest.id}/statement-pdf`);

    // 1d. On-demand regeneration: delete cached converted PDF from disk (leaving only .docx)
    const liveContest = db.getContest(contest.id);
    assert.ok(liveContest._pdfConvertedDiskPath && fs.existsSync(liveContest._pdfConvertedDiskPath));
    fs.unlinkSync(liveContest._pdfConvertedDiskPath);
    assert.equal(fs.existsSync(liveContest._pdfConvertedDiskPath), false);

    const regenRes = await fetch(`${baseUrl}/api/contests/${contest.id}/statement-pdf`, {
      headers: { Authorization: `Bearer ${studentToken}` }
    });
    assert.equal(regenRes.status, 200);
    assert.match(regenRes.headers.get('content-type') || '', /application\/pdf/);
    const regenBuf = Buffer.from(await regenRes.arrayBuffer());
    assert.equal(regenBuf.slice(0, 5).toString('ascii'), '%PDF-');
    assert.ok(fs.existsSync(liveContest._pdfConvertedDiskPath), 'Regenerated PDF must be cached back on disk');
  });

  it('2. Direct PDF upload to Problem returns exact byte-for-byte %PDF-1.4 and streams on both /pdf and /statement-pdf', async () => {
    const pdfBuf = buildMinimalValidPdfBuffer();
    const prob = db.createProblem({
      code: 'FID_PDF',
      title: 'Direct PDF Problem',
      points: 100,
      testCases: []
    });

    const uploadRes = await fetch(`${baseUrl}/api/problems/${prob.id}/pdf`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${hostToken}`
      },
      body: JSON.stringify({
        fileName: 'DirectExam.pdf',
        fileData: `data:application/pdf;base64,${pdfBuf.toString('base64')}`
      })
    });
    assert.equal(uploadRes.status, 200);

    const directRes = await fetch(`${baseUrl}/api/problems/${prob.id}/pdf`, {
      headers: { Authorization: `Bearer ${studentToken}` }
    });
    assert.equal(directRes.status, 200);
    assert.equal(directRes.headers.get('content-encoding'), null);
    assert.equal(directRes.headers.get('x-content-type-options'), 'nosniff');
    const gotBuf = Buffer.from(await directRes.arrayBuffer());
    assert.equal(Buffer.compare(gotBuf, pdfBuf), 0, 'Direct PDF bytes must match upload byte-for-byte');

    // /statement-pdf on a raw PDF problem streams the exact PDF directly too
    const stmtDirectRes = await fetch(`${baseUrl}/api/problems/${prob.id}/statement-pdf`, {
      headers: { Authorization: `Bearer ${studentToken}` }
    });
    assert.equal(stmtDirectRes.status, 200);
    const gotStmtBuf = Buffer.from(await stmtDirectRes.arrayBuffer());
    assert.equal(Buffer.compare(gotStmtBuf, pdfBuf), 0);
  });

  it('3. Protected kiem_tra problem blocks unauthorized student on both /pdf and /statement-pdf (403) while allowing host (200)', async () => {
    const pdfBuf = buildMinimalValidPdfBuffer();
    const protectedProb = db.createProblem({
      code: 'FID_LOCKED',
      title: 'Protected Exam Problem',
      points: 100,
      loaiBai: 'kiem_tra',
      topicId: 'topic-locked-test',
      gioiHanPhut: 30,
      testCases: []
    });

    const uploadRes = await fetch(`${baseUrl}/api/problems/${protectedProb.id}/pdf`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${hostToken}`
      },
      body: JSON.stringify({
        fileName: 'SecretExam.pdf',
        fileData: `data:application/pdf;base64,${pdfBuf.toString('base64')}`
      })
    });
    assert.equal(uploadRes.status, 200);

    const studPdf = await fetch(`${baseUrl}/api/problems/${protectedProb.id}/pdf`, {
      headers: { Authorization: `Bearer ${studentToken}` }
    });
    assert.equal(studPdf.status, 403);

    const studStmtPdf = await fetch(`${baseUrl}/api/problems/${protectedProb.id}/statement-pdf`, {
      headers: { Authorization: `Bearer ${studentToken}` }
    });
    assert.equal(studStmtPdf.status, 403);

    const hostPdf = await fetch(`${baseUrl}/api/problems/${protectedProb.id}/pdf`, {
      headers: { Authorization: `Bearer ${hostToken}` }
    });
    assert.equal(hostPdf.status, 200);
  });
});
