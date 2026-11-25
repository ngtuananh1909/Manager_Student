'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const JSZip = require('jszip');

const {
  isSymbolFont,
  isTcvn3Font,
  isVniFont,
  decodeWordSymbolChar,
  decodeSymbolFontRun,
  decodeWordSymbolPua,
  tcvn3ToUnicode,
  vniToUnicode,
  normalizeExamText
} = require('../server/textNormalizer.cjs');

const {
  extractRawData,
  extractPdfWithPdfjs,
  normalizeMath,
  formatMathInText,
  parseExam
} = require('../server/reformParser.cjs');

async function buildSyntheticDocx(bodyInnerXml) {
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
      <w:body>${bodyInnerXml}</w:body>
    </w:document>`);
  return await zip.generateAsync({ type: 'nodebuffer' });
}

describe('Round 20: Exam Parser Unicode, Word PUA/Symbol, TCVN3/VNI & Math Normalization (WU-1T)', () => {
  it('1. decodeWordSymbolChar & decodeWordSymbolPua decode PUA U+F0xx + Symbol bytes with zero tofu boxes left', () => {
    const puaInput = '1 \uF0A3 N \uF0B3 0, a \uF0B4 b \uF0B9 c, x \uF0CE S, y \uF0CF T, lim \uF0A5, \uF0E5 \uF0D6 x \uF0B1 1 \uF0AE 2 \uF0DB 3';
    const decoded = decodeWordSymbolPua(puaInput);

    assert.equal(decoded, '1 ≤ N ≥ 0, a × b ≠ c, x ∈ S, y ∉ T, lim ∞, ∑ √ x ± 1 → 2 ⇔ 3');
    assert.equal(/[\uF000-\uF0FF]/.test(decoded), false, 'Must leave zero PUA codepoints');

    // Direct code & hex decoding
    assert.equal(decodeWordSymbolChar('F0A3', 'Symbol'), '≤');
    assert.equal(decodeWordSymbolChar('0xB3', 'Symbol'), '≥');
    assert.equal(decodeWordSymbolChar(0xF0B4, 'Symbol'), '×');
    assert.equal(decodeWordSymbolChar('F0B9', 'Symbol'), '≠');
    assert.equal(decodeWordSymbolChar('F0CE', 'Symbol'), '∈');
    assert.equal(decodeWordSymbolChar('F0CF', 'Symbol'), '∉');
    assert.equal(decodeWordSymbolChar('F0A5', 'Symbol'), '∞');
    assert.equal(decodeWordSymbolChar('F0E5', 'Symbol'), '∑');
    assert.equal(decodeWordSymbolChar('F0D6', 'Symbol'), '√');
    assert.equal(decodeWordSymbolChar('F070', 'Symbol'), 'π');
    assert.equal(decodeWordSymbolChar('F053', 'Symbol'), 'Σ');
    assert.equal(decodeWordSymbolChar('F044', 'Symbol'), 'Δ');
    assert.equal(decodeWordSymbolChar('F057', 'Symbol'), 'Ω');
    assert.equal(decodeWordSymbolChar('F06C', 'Wingdings'), '•');

    // Unknown unrenderable PUA char collapses cleanly instead of remaining as tofu
    const unknownPua = decodeWordSymbolPua('Mục \uF001 thử');
    assert.equal(/[\uF000-\uF0FF]/.test(unknownPua), false);

    // Multi-char Symbol run
    assert.equal(decodeSymbolFontRun('p + D', 'Symbol'), 'π + Δ');
  });

  it('2. tcvn3ToUnicode converts .VnTime / .VnTimeH legacy Vietnamese accurately to NFC Unicode', () => {
    assert.equal(isTcvn3Font('.VnTime'), true);
    assert.equal(isTcvn3Font('.VnArialH'), true);
    assert.equal(isTcvn3Font('Times New Roman'), false);

    const tcvnSentence = '§Ò thi häc sinh giái TiÕng ViÖt - Bµi 1: TÝnh tæng sè nguyªn d\u00AD¬ng';
    const uni = tcvn3ToUnicode(tcvnSentence, '.VnTime');
    assert.equal(uni, 'Đề thi học sinh giỏi Tiếng Việt - Bài 1: Tính tổng số nguyên dương');
    assert.equal(uni, uni.normalize('NFC'));

    // Uppercase .VnTimeH font handling
    const upper = tcvn3ToUnicode('bµi 1: tÝnh tæng', '.VnTimeH');
    assert.equal(upper, 'BÀI 1: TÍNH TỔNG');
  });

  it('3. vniToUnicode converts VNI-Times 2-char and 1-char sequences accurately to NFC Unicode', () => {
    assert.equal(isVniFont('VNI-Times'), true);
    assert.equal(isVniFont('VNI-Helve'), true);
    assert.equal(isVniFont('Arial'), false);

    const vniSentence = 'Ñeà thi hoïc sinh gioûi Tieáng Vieät: Ñöôøng ñi ngaén nhaát, tính toång soá nguyeân döông';
    const uni = vniToUnicode(vniSentence);
    assert.equal(uni, 'Đề thi học sinh giỏi Tiếng Việt: Đường đi ngắn nhất, tính tổng số nguyên dương');
    assert.equal(uni, uni.normalize('NFC'));
  });

  it('4. normalizeExamText normalizes NFD Vietnamese, PDF ligatures, soft hyphens, BOM, NBSP & replacement chars', () => {
    const raw = '\uFEFFTie\u0302\u0301ng\u00A0Vie\u0323\u0302t \uFB01le \uFB02ow \uFB00 \uFB03 \uFB04 thu\u00ADa\u0323\u0302t \uFFFD \u200B1 \uF0A3 N\r\nDo\u0300ng 2';
    const clean = normalizeExamText(raw);

    assert.equal(clean, 'Tiếng Việt file flow ff ffi ffl thuật  1 ≤ N\nDòng 2');
    assert.equal(clean, clean.normalize('NFC'));
    assert.equal(/[\uF000-\uF0FF\u00AD\u200B\uFEFF\uFFFD\u00A0\r]/.test(clean), false);
  });

  it('5. DOCX ZIP extraction decodes <w:sym>, <w:rFonts> (.VnTime / VNI-Times / Symbol), and <m:oMath> OMML cleanly', async () => {
    assert.equal(isSymbolFont('Symbol'), true);
    assert.equal(isSymbolFont('Wingdings'), true);
    assert.equal(isSymbolFont('Calibri'), false);

    const bodyXml = `
      <w:p>
        <w:r>
          <w:rPr><w:rFonts w:ascii=".VnTime" w:hAnsi=".VnTime"/></w:rPr>
          <w:t>Bµi 1: TÝnh tæng (10 ®iÓm)</w:t>
        </w:r>
      </w:p>
      <w:p>
        <w:r>
          <w:rPr><w:rFonts w:ascii="VNI-Times" w:hAnsi="VNI-Times"/></w:rPr>
          <w:t>Cho daõy soá nguyeân döông N vôùi ñieàu kieän 1 </w:t>
        </w:r>
        <w:r>
          <w:sym w:font="Symbol" w:char="F0A3"/>
        </w:r>
        <w:r><w:t> N </w:t></w:r>
        <w:r>
          <w:sym w:font="Symbol" w:char="F0A3"/>
        </w:r>
        <w:r><w:t> 10</w:t></w:r>
        <w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:t>5</w:t></w:r>
        <w:r><w:t> và </w:t></w:r>
        <w:r>
          <w:rPr><w:rFonts w:ascii="Symbol" w:hAnsi="Symbol"/></w:rPr>
          <w:t>a</w:t>
        </w:r>
        <w:r><w:t> = </w:t></w:r>
        <m:oMath>
          <m:f>
            <m:num><m:r><m:t>N(N+1)</m:t></m:r></m:num>
            <m:den><m:r><m:t>2</m:t></m:r></m:den>
          </m:f>
        </m:oMath>
      </w:p>
      <w:p><w:r><w:t>Dữ liệu vào: đọc từ file SUMSEQ.INP</w:t></w:r></w:p>
      <w:p><w:r><w:t>Dữ liệu ra: ghi ra file SUMSEQ.OUT</w:t></w:r></w:p>
    `;

    const docxBuf = await buildSyntheticDocx(bodyXml);
    const extracted = await extractRawData({ buffer: docxBuf, fileName: 'de_legacy_fonts.docx' });
    assert.equal(extracted.source, 'docx-xml');
    assert.ok(extracted.text.includes('Bài 1: Tính tổng (10 điểm)'), `Got: ${extracted.text}`);
    assert.ok(extracted.text.includes('Cho dãy số nguyên dương N với điều kiện 1 ≤ N ≤ $10^{5}$'), `Got: ${extracted.text}`);
    assert.ok(extracted.text.includes('α = $\\frac{N(N+1)}{2}$'), `Got: ${extracted.text}`);
    assert.equal(/[\uF000-\uF0FF]/.test(extracted.text), false);

    const parsed = await parseExam({ buffer: docxBuf, fileName: 'de_legacy_fonts.docx' });
    assert.equal(parsed.problems.length, 1);
    assert.equal(parsed.problems[0].code, 'SUMSEQ');
    assert.ok(parsed.problems[0].description.includes('$\\frac{N(N+1)}{2}$'));
  });

  it('6. normalizeMath preserves existing $...$ blocks untouched, repairs standalone Unicode powers, and avoids raw \\cdot/\\le leaks in Vietnamese prose', () => {
    const input = 'Cho $1 \\le N \\le 10^5$ và giới hạn tối đa 10⁹. · Ghi chú: ký hiệu ≤ là nhỏ hơn hoặc bằng.';
    const out = normalizeMath(input);

    // Existing $...$ untouched
    assert.ok(out.includes('$1 \\le N \\le 10^5$'));
    // Standalone Unicode power cleanly delimited
    assert.ok(out.includes('$10^{9}$'), `Expected $10^{9}$ in: ${out}`);
    // Bullet · and prose ≤ NOT corrupted into bare \cdot or \le
    assert.ok(out.includes('· Ghi chú'), `Bullet should stay · in: ${out}`);
    assert.equal(out.includes('\\cdot Ghi'), false);
    assert.ok(out.includes('ký hiệu ≤ là'), `Prose ≤ should stay readable Unicode in: ${out}`);

    // Math expressions like a × b get wrapped cleanly by formatMathInText
    const formatted = formatMathInText(normalizeMath('Tính tích a × b và S ≤ 100.'));
    assert.ok(formatted.includes('$a \\times b$'), `Got: ${formatted}`);
    assert.ok(formatted.includes('$S \\le 100$'), `Got: ${formatted}`);
  });

  it('7. extractPdfWithPdfjs loads cMapUrl + standardFontDataUrl cleanly on Windows and normalizes extracted PDF text', async () => {
    const streamText = 'BT /F1 12 Tf 72 720 Td (Bai 1: Tinh tong hai so nguyen duong a va b voi 1 <= a, b <= 10^5, file SUMAB.INP) Tj ET';
    const objects = [
      '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
      '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
      '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
      '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
      `5 0 obj\n<< /Length ${Buffer.byteLength(streamText, 'ascii')} >>\nstream\n${streamText}\nendstream\nendobj\n`
    ];
    let pdf = '%PDF-1.4\n';
    const offsets = [0];
    for (const obj of objects) {
      offsets.push(Buffer.byteLength(pdf, 'ascii'));
      pdf += obj;
    }
    const xrefOffset = Buffer.byteLength(pdf, 'ascii');
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i < offsets.length; i += 1) {
      pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

    const res = await extractPdfWithPdfjs(Buffer.from(pdf, 'ascii'));
    assert.ok(res && res.layoutText, 'Expected pdfjs-dist extraction to succeed with cMapUrl & standardFontDataUrl');
    assert.ok(res.layoutText.includes('SUMAB.INP'), `Got: ${res.layoutText}`);
    assert.equal(res.layoutText, res.layoutText.normalize('NFC'));
  });
});
