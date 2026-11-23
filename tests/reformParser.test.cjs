const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {
  extractRawData,
  normalizeMath,
  formatMathInText,
  parseSubtasks,
  parseExam,
  parseSingleProblem
} = require('../server/reformParser.cjs');

test('reformParser: normalizeMath handles superscripts, subscripts, and comparison operators', () => {
  const input = 'a <= 10^5, b >= 10^6, c != d, a × b, S ≤ 100, x² + y²';
  const out = normalizeMath(input);
  assert.match(out, /\\le/);
  assert.match(out, /\\ge/);
  assert.match(out, /\\ne/);
  assert.match(out, /\\times/);
  assert.match(out, /10\^\{5\}/);
  assert.match(out, /10\^\{6\}/);
});

test('reformParser: parseSubtasks formats structured subtasks with percentages and points', () => {
  const rawSubtasks = `
Subtask 1 (25%): N <= 100
Subtask 2 (25%): N <= 1000
Subtask 3 (50%): N <= 10^5
`;
  const { markdown, structured } = parseSubtasks(normalizeMath(rawSubtasks), 20.0);
  assert.equal(structured.length, 3);
  assert.equal(structured[0].scorePercent, 25);
  assert.equal(structured[0].points, 5.0);
  assert.equal(structured[2].scorePercent, 50);
  assert.equal(structured[2].points, 10.0);

  // Markdown table verification
  assert.match(markdown, /\| Subtask \| Phân bổ điểm \|/);
  assert.match(markdown, /Subtask 1/);
  assert.match(markdown, /`25%` \(5đ\)/);
});

test('reformParser: parseExam correctly splits problems and formats sections', async () => {
  const examText = `
KHẢO SÁT CHẤT LƯỢNG HỌC SINH GIỎI
Thời gian làm bài: 90 phút

BÀI 1: TÍNH TỔNG (10 Điểm)
Cho 2 số nguyên a và b.
Yêu cầu: Tính tổng a + b.
Input: Nhập từ file TONG.INP gồm 2 số a, b.
Output: Xuất ra file TONG.OUT gồm 1 số duy nhất.
Subtasks
Subtask 1 (40%): a, b <= 100
Subtask 2 (60%): a, b <= 10^9
Ví dụ
TONG.INP
TONG.OUT
Giải thích
2 3
5
Tổng của 2 và 3 là 5.

BÀI 2: ĐẾM ƯỚC (10 Điểm)
Cho số nguyên dương N.
Yêu cầu: Đếm số ước của N.
Input: Từ file DEMUOC.INP
Output: Xuất ra DEMUOC.OUT
Subtasks
Subtask 1 (100%): N <= 10^6
Ví dụ
DEMUOC.INP
DEMUOC.OUT
6
4
`;

  const result = await parseExam({ rawText: examText });
  assert.equal(result.contest.durationMinutes, 90);
  assert.equal(result.problems.length, 2);

  // Problem 1
  const p1 = result.problems[0];
  assert.equal(p1.code, 'TONG');
  assert.equal(p1.points, 10);
  assert.equal(p1.inputFile, 'TONG.INP');
  assert.equal(p1.outputFile, 'TONG.OUT');
  assert.equal(p1.subtasks.length, 2);
  assert.match(p1.description, /### 🎯 Yêu cầu/);
  assert.match(p1.description, /### 📥 Dữ liệu vào/);
  assert.match(p1.description, /### 📤 Dữ liệu ra/);
  assert.match(p1.description, /### 🎯 Ràng buộc & Subtasks/);
  assert.match(p1.description, /### 💡 Ví dụ/);

  // Problem 2
  const p2 = result.problems[1];
  assert.equal(p2.code, 'DEMUOC');
  assert.equal(p2.points, 10);
  assert.equal(p2.inputFile, 'DEMUOC.INP');
  assert.equal(p2.outputFile, 'DEMUOC.OUT');
  assert.equal(p2.subtasks.length, 1);
});

test('reformParser: normalizeMath protects plain numbers like "105 học sinh" but converts constraint powers', () => {
  const plain = 'Có 105 học sinh tham gia kỳ thi trong 106 ngày.';
  const resPlain = normalizeMath(plain);
  assert.equal(resPlain.includes('10^{5}'), false);
  assert.equal(resPlain.includes('105 học sinh'), true);

  const constraint = 'N <= 105, M < 106, K tối đa 105, giới hạn 1018';
  const resConstraint = normalizeMath(constraint);
  assert.match(resConstraint, /10\^\{5\}/);
  assert.match(resConstraint, /10\^\{6\}/);
  assert.match(resConstraint, /10\^\{18\}/);
});

test('reformParser: recognizes various problem heading formats (Bài 1., Bài 1 -, BÀI 1:, Câu 1 (5 điểm), Problem 1, Roman numerals, inline description)', async () => {
  const sample = `
Bài 1. TÍNH TỔNG
Cho hai số nguyên a và b.
TONG.INP
TONG.OUT
1 2
3

Bài 2 - HIỆU HAI SỐ (5 điểm)
Cho hai số.
HIEU.INP
HIEU.OUT
5 2
3

BÀI 3: TÍCH HAI SỐ
TICH.INP
TICH.OUT
2 3
6

Câu 4 (5 điểm)
THUONG.INP
THUONG.OUT
6 2
3

Problem 5: LŨY THỪA
LUYTHUA.INP
LUYTHUA.OUT
2 3
8

Bài VI. SỐ LA MÃ
LAMA.INP
LAMA.OUT
1
I

Bài 7: Cho số nguyên dương N. Hãy đếm số ước của N.
DEMUOC.INP
DEMUOC.OUT
6
4
`;

  const result = await parseExam({ rawText: sample });
  assert.equal(result.problems.length, 7);
  assert.equal(result.problems[0].order, 1);
  assert.equal(result.problems[0].title, 'TÍNH TỔNG');
  assert.equal(result.problems[1].order, 2);
  assert.equal(result.problems[1].title, 'HIỆU HAI SỐ');
  assert.equal(result.problems[1].points, 5.0);
  assert.equal(result.problems[2].order, 3);
  assert.equal(result.problems[2].title, 'TÍCH HAI SỐ');
  assert.equal(result.problems[3].order, 4);
  assert.equal(result.problems[3].points, 5.0);
  assert.equal(result.problems[4].order, 5);
  assert.equal(result.problems[4].title, 'LŨY THỪA');
  assert.equal(result.problems[5].order, 6);
  assert.equal(result.problems[6].order, 7);
  assert.match(result.problems[6].description, /Cho số nguyên dương N/);
});

test('reformParser: multi-line sample input with single-line output is grouped into ONE sample test', async () => {
  const text = `
BÀI 1: TỔNG DÃY SỐ
Nhập dãy số và tính tổng.
Ví dụ:
TONG.INP              TONG.OUT
5
1 2 3 4 5             15
`;
  const result = await parseExam({ rawText: text });
  assert.equal(result.problems.length, 1);
  const p = result.problems[0];
  assert.equal(p.samples.length, 1);
  assert.equal(p.samples[0].input, '5\n1 2 3 4 5');
  assert.equal(p.samples[0].output, '15');
});

test('reformParser: overview table correctly overrides codes, titles, points, and input/output files', async () => {
  const text = `
KỲ THI CHỌN ĐỘI TUYỂN
TỔNG QUAN ĐỀ THI
STT    Tên bài        File CT        File Vào       File Ra        Điểm
1      Tìm số đẹp     SO_DEP.CPP     SODEP.INP      SODEP.OUT      6.0
2      Đường đi ngắn  DIJKSTRA.CPP   GRAPH.INP      GRAPH.OUT      7.0

Bài 1: Tìm số đẹp trong khoảng
...
Bài 2: Tìm đường đi ngắn nhất
...
`;
  const result = await parseExam({ rawText: text });
  assert.equal(result.problems.length, 2);
  assert.equal(result.problems[0].code, 'SO_DEP');
  assert.equal(result.problems[0].title, 'Tìm số đẹp');
  assert.equal(result.problems[0].inputFile, 'SODEP.INP');
  assert.equal(result.problems[0].outputFile, 'SODEP.OUT');
  assert.equal(result.problems[0].points, 6.0);
  assert.equal(result.problems[1].code, 'DIJKSTRA');
  assert.equal(result.problems[1].points, 7.0);
});

test('reformParser: throws PDF_NO_TEXT when PDF has no text or is scanned/empty', async () => {
  const emptyPdfBuffer = Buffer.from('%PDF-1.4 dummy data without any readable text');
  await assert.rejects(
    async () => {
      await extractRawData({ buffer: emptyPdfBuffer, fileName: 'scan_exam.pdf' });
    },
    (err) => {
      assert.equal(err.code, 'PDF_NO_TEXT');
      assert.match(err.message, /PDF_NO_TEXT/);
      return true;
    }
  );
});

test('reformParser: extractRawData normalizes NFC and strips null and soft-hyphen bytes', async () => {
  const decomposed = 'Ti\u0065\u0301ng Vi\u0065\u0323t \u0000v\u00ADà thuật-\n toán';
  const data = await extractRawData({ rawText: decomposed });
  assert.equal(data.text.includes('\u0000'), false);
  assert.equal(data.text.includes('\u00AD'), false);
});

test('reformParser: narrative "Ví dụ, với k = 2:" does not cut off description or corrupt samples', async () => {
  const text = `
Bài 1. Phép nhân chuỗi (7,0 điểm)
Cho chuỗi s và số k. Ta định nghĩa cấp độ của chuỗi.
Ví dụ, với k = 2: · Chuỗi "aabb" có cấp là 1. · Chuỗi "zzzz" có cấp là 2.
Dữ liệu vào: Từ file MULTI.INP gồm hai số n và k.
Dữ liệu ra: Ghi ra file MULTI.OUT kết quả.
Ví dụ:
MULTI.INP       MULTI.OUT
8 2             2
aaacaabb
4 2             0
abab
Subtask:
Subtask 1 (30%): n <= 100
`;
  const result = await parseExam({ rawText: text });
  assert.equal(result.problems.length, 1);
  const p = result.problems[0];
  assert.equal(p.points, 7.0);
  assert.equal(p.samples.length, 2);
  assert.equal(p.samples[0].input, '8 2\naaacaabb');
  assert.equal(p.samples[0].output, '2');
  assert.equal(p.samples[1].input, '4 2\nabab');
  assert.equal(p.samples[1].output, '0');
  assert.match(p.description, /Dữ liệu vào/);
});

test('reformParser: parses DESO5.pdf if present with 3 problems, correct points and accurate samples', async () => {
  const pdfPath = path.resolve(__dirname, '../DESO5.pdf');
  if (!fs.existsSync(pdfPath)) return;

  const result = await parseExam({ filePath: pdfPath });
  assert.equal(result.problems.length, 3);

  const [p1, p2, p3] = result.problems;
  assert.equal(p1.code, 'STRINGLEVEL');
  assert.equal(p1.points, 7.0);
  assert.equal(p1.samples.length, 2);
  assert.equal(p1.samples[0].output, '2');
  assert.equal(p1.samples[1].output, '0');

  assert.equal(p2.code, 'ARRAYPAIR');
  assert.equal(p2.points, 7.0);
  assert.equal(p2.samples.length, 2);
  assert.equal(p2.samples[0].output, '0');
  assert.equal(p2.samples[1].output, '2');

  assert.equal(p3.code, 'GRID');
  assert.equal(p3.points, 6.0);
  assert.equal(p3.samples.length, 3);
  assert.equal(p3.samples[0].output, '11');
  assert.equal(p3.samples[1].output, '6');
  assert.equal(p3.samples[2].output, '1');
});

async function buildSyntheticDocxBuffer(bodyInnerXml) {
  const JSZip = require('jszip');
  const zip = new JSZip();
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8"?>
    <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Default Extension="xml" ContentType="application/xml"/>
      <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
    </Types>`);
  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8"?>
    <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
      <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
    </Relationships>`);
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
                xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">
      <w:body>
        ${bodyInnerXml}
      </w:body>
    </w:document>`);
  return await zip.generateAsync({ type: 'nodebuffer' });
}

test('reformParser v2: DOCX OMML <m:oMath> converts frac, sup, sub, sqrt, sum, Unicode ops to LaTeX & preserves <w:vertAlign> 10^5 (not 105)', async () => {
  const bodyXml = `
    <w:p><w:r><w:t>KỲ THI CHỌN HỌC SINH GIỎI TIN HỌC</w:t></w:r></w:p>
    <w:p><w:r><w:t>Thời gian làm bài: 120 phút</w:t></w:r></w:p>
    <w:p>
      <w:pPr><w:pStyle w:val="Heading1"/></w:pPr>
      <w:r><w:rPr><w:b/></w:rPr><w:t>Bài 1: TỔNG PHÂN SỐ (10 điểm)</w:t></w:r>
    </w:p>
    <w:p><w:r><w:t>Thời gian chạy: 0.5 giây. Bộ nhớ: 128 MB.</w:t></w:r></w:p>
    <w:p>
      <w:r><w:t>Tính tổng </w:t></w:r>
      <m:oMath>
        <m:nary>
          <m:naryPr><m:chr m:val="∑"/></m:naryPr>
          <m:sub><m:r><m:t>i=1</m:t></m:r></m:sub>
          <m:sup><m:r><m:t>n</m:t></m:r></m:sup>
          <m:e>
            <m:f>
              <m:num><m:rad><m:e><m:sSub><m:e><m:r><m:t>a</m:t></m:r></m:e><m:sub><m:r><m:t>i</m:t></m:r></m:sub></m:sSub></m:e></m:rad></m:num>
              <m:den><m:sSup><m:e><m:r><m:t>b</m:t></m:r></m:e><m:sup><m:r><m:t>2</m:t></m:r></m:sup></m:sSup></m:den>
            </m:f>
          </m:e>
        </m:nary>
      </m:oMath>
      <w:r><w:t> với điều kiện n ≤ 10</w:t></w:r>
      <w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:t>5</w:t></w:r>
      <w:r><w:t> và giá trị a</w:t></w:r>
      <w:r><w:rPr><w:vertAlign w:val="subscript"/></w:rPr><w:t>i</w:t></w:r>
      <w:r><w:t> ≤ 10</w:t></w:r>
      <w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:t>1</w:t></w:r>
      <w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:t>8</w:t></w:r>
      <w:r><w:t>.</w:t></w:r>
    </w:p>
    <w:p><w:r><w:t>Dữ liệu vào: đọc từ file FRACSUM.INP.</w:t></w:r></w:p>
    <w:p><w:r><w:t>Dữ liệu ra: ghi ra file FRACSUM.OUT.</w:t></w:r></w:p>
    <w:p><w:r><w:t>Subtasks:</w:t></w:r></w:p>
    <w:p><w:r><w:t>Subtask 1 (40%): n ≤ 1000</w:t></w:r></w:p>
    <w:p><w:r><w:t>Subtask 2 (60%): không có ràng buộc thêm</w:t></w:r></w:p>
    <w:p><w:r><w:t>Ví dụ:</w:t></w:r></w:p>
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Dữ liệu vào</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Kết quả</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc>
          <w:p><w:r><w:t>3</w:t></w:r></w:p>
          <w:p><w:r><w:t>4 9 16</w:t></w:r></w:p>
        </w:tc>
        <w:tc>
          <w:p><w:r><w:t>Line 1: 2</w:t></w:r></w:p>
          <w:p><w:r><w:t>Line 2: 3</w:t></w:r></w:p>
          <w:p><w:r><w:t>Line 3: 4</w:t></w:r></w:p>
        </w:tc>
      </w:tr>
    </w:tbl>
  `;

  const docxBuf = await buildSyntheticDocxBuffer(bodyXml);
  const res = await parseExam({ buffer: docxBuf, fileName: 'de_hsg_omml.docx' });
  assert.equal(res.source, 'docx-xml');
  assert.equal(res.contest.durationMinutes, 120);
  assert.equal(res.problems.length, 1);

  const p = res.problems[0];
  assert.equal(p.code, 'FRACSUM');
  assert.equal(p.timeLimit, 500);
  assert.equal(p.memoryLimit, 128);
  assert.equal(p.ioMode, 'file');
  assert.equal(p.requireFreopen, true);

  // Verify OMML LaTeX conversion
  assert.match(p.description, /\\sum_\{i=1\}\^\{n\}/);
  assert.match(p.description, /\\frac\{\\sqrt\{a_\{i\}\}\}\{b\^\{2\}\}/);

  // Verify <w:vertAlign> 10^5 and 10^18 and a_i preserved (NEVER collapsed to 105 / 1018)
  assert.ok(p.description.includes('$10^{5}$'), 'Expected $10^{5}$ from <w:vertAlign>');
  assert.ok(p.description.includes('$10^{18}$'), 'Expected coalesced $10^{18}$ from adjacent superscript runs');
  assert.ok(p.description.includes('$a_{i}$'), 'Expected $a_{i}$ from <w:vertAlign subscript>');
  assert.equal(/\b105\b/.test(p.description), false, 'Must not collapse 10^5 into 105');

  // Verify multi-line Output cell preserved as ONE sample with 3 lines
  assert.equal(p.samples.length, 1);
  assert.equal(p.samples[0].input, '3\n4 9 16');
  assert.equal(p.samples[0].output, 'Line 1: 2\nLine 2: 3\nLine 3: 4');

  // Complete problem should have high confidence and zero warnings
  assert.equal(p.confidence, 100);
  assert.deepEqual(p.warnings, []);
});

test('reformParser v2: DOCX skips Overview Table (no duplicate empty problems) and never splits inline prose references like "xem lại Bài 1"', async () => {
  const bodyXml = `
    <w:p><w:r><w:t>ĐỀ THI HỌC SINH GIỎI CẤP TRƯỜNG</w:t></w:r></w:p>
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Bài</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Tên bài</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>File CT</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Thời gian</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Điểm</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Bài 1</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Tổng đoạn</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>TONG.CPP</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>1s</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>10</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Bài 2</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Đường đi</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>PATH.CPP</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>2s</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>10</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
    <w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Bài 1: Tổng đoạn</w:t></w:r></w:p>
    <w:p><w:r><w:t>Cho dãy N số nguyên dương. Hãy tính tổng các đoạn con liên tiếp.</w:t></w:r></w:p>
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Input</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Output</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>3</w:t></w:r></w:p><w:p><w:r><w:t>1 2 3</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>6</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
    <w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Bài 2: Đường đi</w:t></w:r></w:p>
    <w:p><w:r><w:t>Lưu ý: quy ước dữ liệu giống như Bài 1 ở trên; nếu quên định dạng hãy xem lại Bài 1 trước khi làm.</w:t></w:r></w:p>
    <w:p><w:r><w:t>Yêu cầu tìm đường đi ngắn nhất từ đỉnh 1 tới đỉnh N.</w:t></w:r></w:p>
  `;

  const docxBuf = await buildSyntheticDocxBuffer(bodyXml);
  const res = await parseExam({ buffer: docxBuf, fileName: 'overview_and_prose.docx' });
  assert.equal(res.problems.length, 2, 'Overview table and inline prose references must NOT create duplicate problems');
  assert.equal(res.problems[0].code, 'TONG');
  assert.equal(res.problems[0].timeLimit, 1000);
  assert.equal(res.problems[0].samples.length, 1);
  assert.equal(res.problems[1].code, 'PATH');
  assert.equal(res.problems[1].timeLimit, 2000);
  assert.match(res.problems[1].description, /xem lại Bài 1/);
  // Problem 2 has no samples and no memory limit -> warnings & lowered confidence
  assert.ok(res.problems[1].warnings.length >= 2);
  assert.ok(res.problems[1].confidence < 100 && res.problems[1].confidence >= 30);
});

test('reformParser v2: formatMathInText fixes broken character-class regex & auto-detects stdin vs freopen', async () => {
  const prose = 'Biến hello-world hoặc file-name không phải công thức, nhưng 1 \\le N \\le 10^{5} và $a + b = c$ thì đúng.';
  const formatted = formatMathInText(prose);
  assert.equal(formatted.includes('$hello-world$'), false, 'Must NOT wrap plain hyphenated word hello-world');
  assert.equal(formatted.includes('$file-name$'), false, 'Must NOT wrap plain hyphenated word file-name');
  assert.ok(formatted.includes('$1 \\le N \\le 10^{5}$'), 'Must wrap inequality with \\le');
  assert.equal(formatted.includes('$$a + b = c$$'), false, 'Must NOT double-wrap existing $...$ math');

  const stdioExam = `
Bài 1: CỘNG HAI SỐ (5 điểm)
Giới hạn thời gian: 1500 ms. Giới hạn bộ nhớ: 512 MB.
Nhập từ bàn phím (stdin) hai số nguyên a và b. In ra tổng của chúng.
Ví dụ:
Input    Output
3 4      7
`;
  const res = await parseExam({ rawText: stdioExam });
  assert.equal(res.problems.length, 1);
  assert.equal(res.problems[0].timeLimit, 1500);
  assert.equal(res.problems[0].memoryLimit, 512);
  assert.equal(res.problems[0].ioMode, 'stdio');
  assert.equal(res.problems[0].requireFreopen, false);
  const single = await parseSingleProblem({ rawText: stdioExam });
  assert.equal(single.timeLimit, 1500);
  assert.equal(single.ioMode, 'stdio');
});



