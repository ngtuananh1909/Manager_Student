const assert = require('assert');
const { cleanDeepSeekOutput, extractJsonFromText, exportContestZip } = require('../server/ollamaService.cjs');
const JSZip = require('jszip');

// Test 1: Strip <think> tags from DeepSeek R1
const sampleR1Output = `
<think>
We need to parse this exam with two problems:
1. SUM
2. ARRAY
The user wants JSON array.
</think>
\`\`\`json
[
  {
    "order": 1,
    "code": "SUM",
    "title": "Tổng dãy số",
    "points": 5.0
  }
]
\`\`\`
`;

const cleaned = cleanDeepSeekOutput(sampleR1Output);
assert.strictEqual(cleaned.includes('<think>'), false, 'Should strip <think>');
assert.strictEqual(cleaned.includes('We need to parse'), false, 'Should strip reasoning text');

const json = extractJsonFromText(sampleR1Output);
assert.ok(Array.isArray(json), 'Should extract array');
assert.strictEqual(json[0].code, 'SUM');
assert.strictEqual(json[0].title, 'Tổng dãy số');

// Test 2: Export Contest Zip structure
(async () => {
  const zipBuf = await exportContestZip({
    contestTitle: 'Kỳ Thi HK1 Tin 11',
    originalFileName: 'De_Chinh_Thuc.docx',
    originalFileBuffer: Buffer.from('Fake docx content'),
    problems: [
      {
        code: 'BAI1',
        testCases: [
          { input: '5\n1 2 3 4 5', output: '15' },
          { input: '2\n10 20', output: '30' }
        ]
      },
      {
        code: 'BAI2',
        testCases: [
          { input: '3\n', output: 'YES' }
        ]
      }
    ]
  });

  assert.ok(Buffer.isBuffer(zipBuf), 'Should return buffer');
  const zip = await JSZip.loadAsync(zipBuf);
  const files = Object.keys(zip.files);

  assert.ok(files.some(f => f.includes('De_Chinh_Thuc.docx')), 'Should contain original exam file');
  assert.ok(files.some(f => f.includes('Testcase/BAI1/01.inp')), 'Should contain BAI1 01.inp');
  assert.ok(files.some(f => f.includes('Testcase/BAI1/01.out')), 'Should contain BAI1 01.out');
  assert.ok(files.some(f => f.includes('Testcase/BAI1/02.inp')), 'Should contain BAI1 02.inp');
  assert.ok(files.some(f => f.includes('Testcase/BAI2/01.inp')), 'Should contain BAI2 01.inp');

  console.log('ALL OLLAMA & ZIP SERVICE TESTS PASSED SUCCESSFULLY!');
})();
