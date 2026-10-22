const test = require('node:test');
const assert = require('node:assert/strict');
const {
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
