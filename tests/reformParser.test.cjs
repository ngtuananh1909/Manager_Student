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


