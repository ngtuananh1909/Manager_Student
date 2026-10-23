'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const util = require('util');
const { execFile, execFileSync } = require('child_process');
const execFileAsync = util.promisify(execFile);

let PDFParse;
try {
  const pdfModule = require('pdf-parse');
  PDFParse = pdfModule.PDFParse || pdfModule;
} catch (e) {
  PDFParse = null;
}

let mammoth;
try {
  mammoth = require('mammoth');
} catch (e) {
  mammoth = null;
}

/**
 * Standardize mathematical and Vietnamese typography to KaTeX / Markdown
 */
function normalizeMath(text) {
  if (!text) return '';
  let res = text;

  // Remove page markers and watermarks
  res = res.replace(/--\s*\d+\s*of\s*\d+\s*--/gi, '');
  res = res.replace(/\n\s*Trang\s*\d+\s*\/\s*\d+\s*\n/gi, '\n');
  res = res.replace(/\n\s*\(Đề\s*có\s*\d+\s*trang\)\s*\n/gi, '\n');

  // Convert Mammoth HTML superscripts / subscripts
  res = res.replace(/<sup>(\d+)<\/sup>/gi, '^{$1}');
  res = res.replace(/<sub>([^<]+)<\/sub>/gi, '_{$1}');

  // Mathematical comparison and arithmetic operators
  res = res.replace(/≤/g, ' \\le ');
  res = res.replace(/<=/g, ' \\le ');
  res = res.replace(/≥/g, ' \\ge ');
  res = res.replace(/>=/g, ' \\ge ');
  res = res.replace(/≠/g, ' \\ne ');
  res = res.replace(/!=/g, ' \\ne ');
  res = res.replace(/×/g, ' \\times ');
  res = res.replace(/·/g, ' \\cdot ');

  // Superscripts
  res = res.replace(/10¹⁸/g, '10^{18}');
  res = res.replace(/10¹⁴/g, '10^{14}');
  res = res.replace(/10¹²/g, '10^{12}');
  res = res.replace(/10¹⁰/g, '10^{10}');
  res = res.replace(/10⁹/g, '10^9');
  res = res.replace(/10⁶/g, '10^6');
  res = res.replace(/10⁵/g, '10^5');
  res = res.replace(/10⁴/g, '10^4');
  res = res.replace(/10³/g, '10^3');
  res = res.replace(/10²/g, '10^2');
  res = res.replace(/a²/g, 'a^2');
  res = res.replace(/b²/g, 'b^2');
  res = res.replace(/c²/g, 'c^2');
  res = res.replace(/n²/g, 'n^2');

  // Subscripts
  res = res.replace(/aᵢ₋₁/g, 'a_{i-1}');
  res = res.replace(/sᵢ₋₁/g, 's_{i-1}');
  res = res.replace(/sᵢ₊₁/g, 's_{i+1}');
  res = res.replace(/aᵢ/g, 'a_i');
  res = res.replace(/bᵢ/g, 'b_i');
  res = res.replace(/sᵢ/g, 's_i');
  res = res.replace(/sⱼ/g, 's_j');
  res = res.replace(/sₖ/g, 's_k');
  res = res.replace(/dᵢ/g, 'd_i');
  res = res.replace(/pᵢ/g, 'p_i');
  res = res.replace(/xᵢ/g, 'x_i');
  res = res.replace(/yᵢ/g, 'y_i');
  res = res.replace(/aₙ/g, 'a_n');
  res = res.replace(/bₘ/g, 'b_m');
  res = res.replace(/a₁/g, 'a_1');
  res = res.replace(/a₂/g, 'a_2');
  res = res.replace(/b₁/g, 'b_1');
  res = res.replace(/b₂/g, 'b_2');

  // Fix common cases in raw text where powers lost superscript only when following math operators or constraint phrases
  // e.g. "\le 105", "\ge 106", "< 105", "> 105", "không vượt quá 105", "tối đa 105", "nhỏ hơn 105"
  // DO NOT match plain quantities like "105 học sinh" or "trong 105 ngày"
  const constraintPrefixRegex = /((\\le|\\ge|<|>|=|không\s*vượt\s*quá|tối\s*đa|nhỏ\s*hơn|lớn\s*hơn|giới\s*hạn|phạm\s*vi)\s*)10([4-9])\b/gi;
  res = res.replace(constraintPrefixRegex, '$110^{$3}');

  const constraint1018Regex = /((\\le|\\ge|<|>|=|không\s*vượt\s*quá|tối\s*đa|nhỏ\s*hơn|lớn\s*hơn|giới\s*hạn|phạm\s*vi)\s*)1018\b/gi;
  res = res.replace(constraint1018Regex, '$110^{18}');

  res = res.replace(/10\^(\d+)/g, '10^{$1}');

  return res;
}

/**
 * Format mathematical inequalities and variable constraints into KaTeX ($ ... $)
 */
function formatMathInText(text) {
  if (!text) return '';
  let res = text;
  // Match mathematical inequalities: variables, numbers, \le, \ge, <, >, =
  res = res.replace(/(?:^|(?<=\s))([a-zA-Z0-9_|\[\],^\\{}]+(?:\s*(?:\\le|\\ge|\\ne|<|>|=|\+|-|\*|\/)\s*[a-zA-Z0-9_|\[\],^\\{}]+)+)(?=\s|[.,;]|$)/g, (m, expr) => {
    if (expr.startsWith('$') || !/[\\le|\\ge|\\ne|<>=]/.test(expr)) return m;
    return `$${expr.trim()}$`;
  });
  return res;
}

/**
 * Extract HTML tables from mammoth HTML output
 */
function parseHtmlTables(html) {
  if (!html) return [];
  const tables = [];
  const tableRegex = /<table>([\s\S]*?)<\/table>/gi;
  let match;
  while ((match = tableRegex.exec(html)) !== null) {
    const tableContent = match[1];
    const rows = [];
    const rowRegex = /<tr>([\s\S]*?)<\/tr>/gi;
    let rMatch;
    while ((rMatch = rowRegex.exec(tableContent)) !== null) {
      const rowContent = rMatch[1];
      const cells = [];
      const cellRegex = /<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi;
      let cMatch;
      while ((cMatch = cellRegex.exec(rowContent)) !== null) {
        let text = cMatch[1]
          .replace(/<\/p>\s*<p>/gi, '\n')
          .replace(/<br\s*\/?>/gi, '\n')
          .replace(/<[^>]+>/g, '')
          .trim();
        cells.push(text);
      }
      if (cells.length > 0) rows.push(cells);
    }
    if (rows.length > 0) tables.push(rows);
  }
  return tables;
}

/**
 * Find pdftotext executable from env or PATH
 */
function findPdftotextCommand() {
  if (process.env.PDFTOTEXT_PATH && fs.existsSync(process.env.PDFTOTEXT_PATH)) {
    return process.env.PDFTOTEXT_PATH;
  }
  return 'pdftotext';
}

/**
 * Extract raw layout text, HTML, and structured tables from a file (PDF, DOCX, TXT)
 */
async function extractRawData(options = {}) {
  const { filePath, buffer, rawText, fileName = '' } = options;

  if (rawText && typeof rawText === 'string') {
    let text = rawText.normalize('NFC').replace(/[\u0000\u00AD]/g, '');
    text = text.replace(/([a-zA-ZÀ-ỹ0-9]+)-\r?\n\s*([a-zA-ZÀ-ỹ0-9]+)/g, '$1$2');
    return { text, html: '', tables: [], source: 'text', spaceMap: null };
  }

  const effectiveName = fileName || (filePath ? path.basename(filePath) : '');
  const ext = path.extname(effectiveName).toLowerCase();
  const fileBuf = buffer || (filePath && fs.existsSync(filePath) ? fs.readFileSync(filePath) : null);

  if (!fileBuf) {
    return { text: '', html: '', tables: [], source: 'none', spaceMap: null };
  }

  // 1. DOCX / DOC: Primary structured source (Mammoth)
  if ((ext === '.docx' || ext === '.doc') && mammoth) {
    try {
      const [htmlRes, rawRes] = await Promise.all([
        mammoth.convertToHtml({ buffer: fileBuf }),
        mammoth.extractRawText({ buffer: fileBuf })
      ]);
      const html = htmlRes?.value || '';
      let text = (rawRes?.value || '').normalize('NFC');
      text = text.replace(/[\u0000\u00AD]/g, '');
      const tables = parseHtmlTables(html);
      return { text, html, tables, source: 'docx', spaceMap: null };
    } catch (e) {
      console.warn('Mammoth docx parse error:', e.message);
    }
  }

  // 2. PDF: Fallback extraction (pdftotext -layout first, then pdf-parse library)
  if (ext === '.pdf') {
    let rawPdfText = '';

    // Step 2a: Run pdftotext with -layout (preserves table column layout)
    let tempPdfFile = null;
    try {
      let targetPdfPath = (filePath && fs.existsSync(filePath)) ? filePath : null;
      if (!targetPdfPath && fileBuf) {
        tempPdfFile = path.join(os.tmpdir(), `temp_pdf_${Date.now()}_${Math.random().toString(36).substring(2, 8)}.pdf`);
        fs.writeFileSync(tempPdfFile, fileBuf);
        targetPdfPath = tempPdfFile;
      }

      if (targetPdfPath) {
        const pdftotextCmd = findPdftotextCommand();
        try {
          const { stdout } = await execFileAsync(pdftotextCmd, ['-layout', targetPdfPath, '-'], {
            encoding: 'utf8',
            timeout: 30000,
            maxBuffer: 20 * 1024 * 1024
          });
          if (stdout && stdout.trim().length >= 50) {
            rawPdfText = stdout;
          }
        } catch (execErr) {
          console.warn('[pdftotext warning]:', execErr.message);
        }
      }
    } finally {
      if (tempPdfFile && fs.existsSync(tempPdfFile)) {
        try { fs.unlinkSync(tempPdfFile); } catch (e) {}
      }
    }

    // Step 2b: pdf-parse library (used as fallback when pdftotext is missing,
    // and to build spaceMap restoring dropped inter-digit spaces in table inputs)
    let plainPdfText = '';
    if (PDFParse) {
      let parser = null;
      try {
        if (typeof PDFParse === 'function' && PDFParse.prototype && PDFParse.prototype.getText) {
          // pdf-parse v2 API
          parser = new PDFParse({ data: fileBuf });
          const res = await parser.getText();
          plainPdfText = res?.text || '';
        } else if (typeof PDFParse === 'function') {
          // pdf-parse v1 API
          const res = await PDFParse(fileBuf);
          plainPdfText = res?.text || '';
        }
      } catch (e) {
        console.warn('[PDFParse warning]:', e.message);
      } finally {
        if (parser && typeof parser.destroy === 'function') {
          try {
            await parser.destroy();
          } catch (dErr) {}
        }
      }
    }

    const spaceMap = new Map();
    if (plainPdfText) {
      for (const raw of plainPdfText.split(/\r?\n/)) {
        const l = raw.trim();
        if (/^\d+(?:\s+\d+)+$/.test(l)) {
          spaceMap.set(l.replace(/\s+/g, ''), l);
        }
      }
    }

    if (!rawPdfText || rawPdfText.trim().length < 50) {
      rawPdfText = plainPdfText;
    }

    // Step 2c: If no text was extracted or text is too short (< 50 chars), throw clear error
    if (!rawPdfText || rawPdfText.trim().length < 50) {
      const err = new Error('PDF_NO_TEXT: không đọc được chữ, có thể là PDF scan');
      err.code = 'PDF_NO_TEXT';
      throw err;
    }

    // Step 2d: Unicode normalize NFC, remove nulls/soft-hyphens, and rejoin end-of-line hyphens
    let cleanText = rawPdfText.normalize('NFC').replace(/\r\n?/g, '\n').replace(/\f/g, '\n');
    cleanText = cleanText.replace(/[\u0000\u00AD]/g, '');
    cleanText = cleanText.replace(/([a-zA-ZÀ-ỹ0-9]+)-\n\s*([a-zA-ZÀ-ỹ0-9]+)/g, '$1$2');
    // Drop page-number lines (a lone 1-3 digit number pushed far right by -layout) and page markers
    cleanText = cleanText.replace(/^[ \t]{30,}\d{1,3}[ \t]*$/gm, '');
    cleanText = cleanText.replace(/^\s*--\s*\d+\s*of\s*\d+\s*--\s*$/gim, '');

    return { text: cleanText, html: '', tables: [], source: 'pdf', spaceMap };
  }

  // 3. Plain text / Markdown
  let text = fileBuf.toString('utf8').normalize('NFC');
  text = text.replace(/[\u0000\u00AD]/g, '');
  return { text, html: '', tables: [], source: 'text' };
}

/**
 * Extract raw text only (backward compatibility)
 */
async function extractRawText(options = {}) {
  const data = await extractRawData(options);
  return data.text;
}

/**
 * Parse Overview Table (TỔNG QUAN ĐỀ THI)
 */
function parseOverviewTable(normalizedText, tables = []) {
  const map = new Map();

  // 1. Try parsing from HTML tables first (100% accurate for Word docx)
  for (const table of tables) {
    if (table.length < 2) continue;
    const headerRow = table[0].map(c => c.toLowerCase());
    const isOverview = headerRow.some(c => 
      c.includes('bài') || c.includes('tên bài') || c.includes('input') || c.includes('output') || c.includes('file ct')
    );
    if (!isOverview) continue;

    const colOrder = headerRow.findIndex(c => c.includes('bài') || c.includes('stt') || c === '#');
    const colTitle = headerRow.findIndex(c => c.includes('tên bài') || c.includes('tên đề'));
    const colSource = headerRow.findIndex(c => c.includes('file ct') || c.includes('chương trình') || c.includes('mã nguồn'));
    const colInput = headerRow.findIndex(c => c.includes('input') || c.includes('dữ liệu vào'));
    const colOutput = headerRow.findIndex(c => c.includes('output') || c.includes('kết quả'));
    const colPoints = headerRow.findIndex(c => c.includes('điểm'));

    for (let r = 1; r < table.length; r++) {
      const row = table[r];
      if (row.length < 3) continue;
      const orderStr = colOrder !== -1 ? row[colOrder] : row[0];
      const numMatch = orderStr.match(/(\d+)/);
      if (!numMatch) continue;
      const order = parseInt(numMatch[1], 10);
      const title = (colTitle !== -1 ? row[colTitle] : row[1] || '').trim();
      const source = (colSource !== -1 ? row[colSource] : '').trim();
      const input = (colInput !== -1 ? row[colInput] : '').trim();
      const output = (colOutput !== -1 ? row[colOutput] : '').trim();
      const rawPoints = colPoints !== -1 ? parseFloat(row[colPoints].replace(',', '.')) : undefined;
      const points = (rawPoints !== undefined && !isNaN(rawPoints)) ? rawPoints : undefined;

      let code = '';
      if (source) code = source.replace(/\.[a-zA-Z0-9*]+$/i, '').toUpperCase();
      else if (input) code = input.replace(/\.[a-zA-Z0-9*]+$/i, '').toUpperCase();
      else code = `BAI${order}`;

      map.set(order, {
        order,
        title,
        code,
        sourceFile: source,
        inputFile: input || `${code}.INP`,
        outputFile: output || `${code}.OUT`,
        points
      });
    }
  }

  if (map.size > 0) return map;

  // 2. Fallback: Parse single-line overview table from raw text
  const overviewRegex = /(?:^|\n)[ \t]*(\d+)[ \t]+([^\n\r]*?)[ \t]+([A-Za-z0-9_]+)\.(?:\*|CPP|PAS|PY)[ \t]+([A-Za-z0-9_]+)\.INP[ \t]+([A-Za-z0-9_]+)\.OUT(?:[ \t]+([\d,\.]+))?/gi;
  let match;
  while ((match = overviewRegex.exec(normalizedText)) !== null) {
    const num = parseInt(match[1], 10);
    const code = match[3].trim().toUpperCase();
    const rawPoints = match[6] ? parseFloat(match[6].replace(',', '.')) : undefined;
    const points = (rawPoints !== undefined && !isNaN(rawPoints)) ? rawPoints : undefined;
    map.set(num, {
      order: num,
      title: match[2].trim(),
      code: code,
      sourceFile: `${code}.CPP`,
      inputFile: `${match[4].trim().toUpperCase()}.INP`,
      outputFile: `${match[5].trim().toUpperCase()}.OUT`,
      points
    });
  }

  return map;
}

/**
 * Find structured sample tests for a problem from HTML tables
 */
function findSampleTableForProblem(tables, code, inputFile, outputFile) {
  const normInp = (inputFile || '').toUpperCase();
  const normOut = (outputFile || '').toUpperCase();
  const normCode = (code || '').toUpperCase();

  for (const table of tables) {
    if (table.length < 2) continue;
    const headerRow = table[0].map(c => c.toUpperCase());
    const isSampleHeader = headerRow.some(c => 
      c.includes('.INP') || c.includes('.OUT') ||
      c.includes('INPUT') || c.includes('OUTPUT') ||
      c.includes('DỮ LIỆU VÀO') || c.includes('KẾT QUẢ')
    );
    if (!isSampleHeader) continue;

    const matchesThisProblem = headerRow.some(c => 
      (normInp && c.includes(normInp)) ||
      (normOut && c.includes(normOut)) ||
      (normCode && c.includes(normCode))
    );

    if (matchesThisProblem) {
      const colInp = headerRow.findIndex(c => c.includes('.INP') || c.includes('INPUT') || c.includes('VÀO'));
      const colOut = headerRow.findIndex(c => c.includes('.OUT') || c.includes('OUTPUT') || c.includes('RA'));
      const colExp = headerRow.findIndex(c => c.includes('GIẢI THÍCH') || c.includes('GHI CHÚ'));

      const samples = [];
      for (let r = 1; r < table.length; r++) {
        const row = table[r];
        if (row.length < 2) continue;
        const inp = colInp !== -1 ? row[colInp] : row[0];
        const out = colOut !== -1 ? row[colOut] : row[1];
        const exp = colExp !== -1 ? (row[colExp] || '') : (row[2] || '');
        if (inp || out) {
          samples.push({
            input: (inp || '').trim(),
            output: (out || '').trim(),
            explanation: (exp || '').trim()
          });
        }
      }
      return samples;
    }
  }
  return [];
}

/**
 * Detect column split boundary (gutter) in layout text
 */
function detectColumnSplitIndex(lines) {
  const gapCounts = new Map();
  for (const line of lines) {
    if (!line.trim()) continue;
    const gapRegex = /\S(\s{2,})\S/g;
    let m;
    while ((m = gapRegex.exec(line)) !== null) {
      const gapStart = m.index + 1;
      const bucket = Math.round(gapStart / 2) * 2;
      gapCounts.set(bucket, (gapCounts.get(bucket) || 0) + 1);
    }
  }

  let bestIndex = -1;
  let maxCount = 0;
  for (const [idx, count] of gapCounts.entries()) {
    if (count > maxCount && idx >= 4) {
      maxCount = count;
      bestIndex = idx;
    }
  }
  return bestIndex;
}

/**
 * Parse sample tests from raw text when HTML table is not available
 */
function parseSampleTestsFromText(exampleText, probCode, spaceMap = null) {
  if (!exampleText || !exampleText.trim()) return [];
  const samples = [];
  const lines = exampleText.split(/\r?\n/).map(l => l.trimEnd());

  // Find header line of example table
  const headerIdx = lines.findIndex(l => 
    /(?:\.INP\b|INP\b|Dữ\s*liệu\s*vào|Input)/i.test(l)
  );

  if (headerIdx === -1) {
    return samples;
  }

  const headerLine = lines[headerIdx];
  const tableLines = lines.slice(headerIdx + 1);

  // Detect column boundaries from header line first
  const inpMatch = headerLine.match(/(?:[A-Za-z0-9_]+\.INP\b|\.INP\b|Dữ\s*liệu\s*vào|Input)/i);
  const outMatch = headerLine.match(/(?:[A-Za-z0-9_]+\.OUT\b|\.OUT\b|Kết\s*quả|Dữ\s*liệu\s*ra|Output)/i);
  const expMatch = headerLine.match(/(?:Giải\s*thích|Ghi\s*chú|Explanation)/i);

  let outColIdx = -1;
  let expColIdx = -1;

  if (inpMatch && outMatch && outMatch.index > inpMatch.index) {
    const inpEnd = inpMatch.index + inpMatch[0].length;
    const outStart = outMatch.index;
    outColIdx = Math.floor((inpEnd + outStart) / 2);
    if (expMatch && expMatch.index > outStart) {
      const outEnd = outStart + outMatch[0].length;
      expColIdx = Math.floor((outEnd + expMatch.index) / 2);
    }
  } else {
    // Detect column split from recurring gutters in table lines
    outColIdx = detectColumnSplitIndex(tableLines);
  }

  let currentInput = [];
  let currentOutput = [];
  let currentExplanation = [];

  const pushCurrentSample = () => {
    if (currentInput.length > 0 || currentOutput.length > 0) {
      samples.push({
        input: currentInput.join('\n').trim(),
        output: currentOutput.join('\n').trim(),
        explanation: currentExplanation.join('\n').trim()
      });
      currentInput = [];
      currentOutput = [];
      currentExplanation = [];
    }
  };

  for (const rawLine of tableLines) {
    const line = rawLine.replace(/\r$/, '');
    if (!line.trim()) {
      if (currentInput.length > 0 && currentOutput.length > 0) {
        pushCurrentSample();
      }
      continue;
    }

    // Skip standalone page number lines
    if (/^[ \t]{30,}\d{1,3}[ \t]*$/.test(line)) continue;

    // Stop if next section starts
    if (/^(?:###?\s*)?(?:Subtask|Bài|Câu|Problem|Ràng\s*buộc|Giới\s*hạn)/i.test(line.trim())) {
      break;
    }

    // Divider line between tests (e.g. "----", "====", or "Ví dụ 2")
    if (/^[=\-–—\s]{3,}$/.test(line.trim()) || /^(?:Ví\s*dụ|Example)\s*\d+/i.test(line.trim())) {
      pushCurrentSample();
      continue;
    }

    if (outColIdx > 0) {
      let partInp = line.slice(0, outColIdx).trim();
      let partOut = expColIdx > 0 
        ? line.slice(outColIdx, expColIdx).trim() 
        : (line.length >= outColIdx ? line.slice(outColIdx).trim() : '');
      let partExp = expColIdx > 0 ? line.slice(expColIdx).trim() : '';

      if (spaceMap && partInp) {
        const key = partInp.replace(/\s+/g, '');
        if (spaceMap.has(key)) partInp = spaceMap.get(key);
      }

      // If this line has output and previous sample is already complete, a new sample starts
      if (partOut !== '' && currentInput.length > 0 && currentOutput.length > 0) {
        pushCurrentSample();
      }

      if (partInp) currentInput.push(partInp);
      if (partOut) currentOutput.push(partOut);
      if (partExp) currentExplanation.push(partExp);
    } else {
      const parts = line.trim().split(/\s{2,}|\t+|\|/);
      if (parts.length >= 2) {
        if (currentInput.length > 0 && currentOutput.length > 0) {
          pushCurrentSample();
        }
        let pInp = parts[0].trim();
        if (spaceMap) {
          const key = pInp.replace(/\s+/g, '');
          if (spaceMap.has(key)) pInp = spaceMap.get(key);
        }
        currentInput.push(pInp);
        currentOutput.push(parts[1].trim());
        if (parts[2]) currentExplanation.push(parts[2].trim());
      } else if (parts.length === 1 && line.trim()) {
        let pInp = line.trim();
        if (spaceMap && currentOutput.length === 0) {
          const key = pInp.replace(/\s+/g, '');
          if (spaceMap.has(key)) pInp = spaceMap.get(key);
        }
        if (currentOutput.length === 0) {
          currentInput.push(pInp);
        } else {
          currentExplanation.push(pInp);
        }
      }
    }
  }

  pushCurrentSample();

  // Fallback for sequential single-cell lines (e.g. from plain text / PDF)
  if (samples.length === 0 && tableLines.length >= 2) {
    const cleanLines = tableLines
      .map(l => l.trim())
      .filter(l => l && !/^(?:[A-Za-z0-9_]+\.(?:INP|OUT)|Giải\s*thích|Ghi\s*chú|Input|Output|Dữ\s*liệu\s*vào|Kết\s*quả)/i.test(l));

    if (cleanLines.length >= 2) {
      samples.push({
        input: cleanLines[0],
        output: cleanLines[1],
        explanation: cleanLines.slice(2).join('\n')
      });
    }
  }

  return samples;
}

/**
 * Parse subtasks into structured data and a beautiful Markdown table
 */
function parseSubtasks(rawSubtasksText, totalProblemPoints = 5.0) {
  if (!rawSubtasksText || !rawSubtasksText.trim()) {
    return { markdown: '', structured: [] };
  }

  const lines = rawSubtasksText.split('\n')
    .map(l => l.trim())
    .filter(l => l && !/^(?:Subtasks?|Giới\s*hạn|Ràng\s*buộc)[\s\.:]*$/i.test(l));

  const items = [];
  let currentItem = null;

  for (const line of lines) {
    const mStandard = line.match(/^Subtask\s*(\d+|[IVX]+)\s*(?:\(([^)]+)\))?[\s\.:\-–—]*(.*)/i);
    const mBullet = line.match(/^[•\-\*]?\s*(?:Có\s*)?(\d+(?:[,\.]\d+)?\s*%(?:\s*số\s*(?:điểm|test))?(?:\s*tương\s*ứng)?(?:[^\n:]*?))(?:\s*[:\-–—]|\s+có\s+|\s+với\s+)(.*)/i);
    const mNum = line.match(/^(\d+)\.\s+(.*)/);

    if (mStandard) {
      if (currentItem) items.push(currentItem);
      currentItem = {
        name: `Subtask ${mStandard[1]}`,
        weightStr: (mStandard[2] || '').trim(),
        text: (mStandard[3] || '').trim()
      };
    } else if (mBullet) {
      if (currentItem) items.push(currentItem);
      currentItem = {
        name: `Subtask ${items.length + 1}`,
        weightStr: mBullet[1].trim(),
        text: mBullet[2].trim()
      };
    } else if (mNum && items.length > 0 && /subtask/i.test(items[0].name)) {
      if (currentItem) items.push(currentItem);
      currentItem = {
        name: `Subtask ${mNum[1]}`,
        weightStr: '',
        text: mNum[2].trim()
      };
    } else if (currentItem) {
      currentItem.text += (currentItem.text ? ' ' : '') + line;
    } else {
      items.push({
        name: `Giới hạn ${items.length + 1}`,
        weightStr: '',
        text: line.replace(/^[•\-\*]\s*/, '').trim()
      });
    }
  }

  if (currentItem) items.push(currentItem);

  if (items.length === 0) {
    return { markdown: rawSubtasksText.trim(), structured: [] };
  }

  const structured = items.map((item, idx) => {
    let percent = null;
    let points = null;

    if (item.weightStr) {
      const pMatch = item.weightStr.match(/(\d+(?:[,\.]\d+)?)\s*%/);
      if (pMatch) {
        percent = parseFloat(pMatch[1].replace(',', '.'));
        points = +(totalProblemPoints * (percent / 100)).toFixed(2);
      }
      const ptMatch = item.weightStr.match(/(\d+(?:[,\.]\d+)?)\s*(?:điểm|đ|pts?)/i);
      if (ptMatch && points === null) {
        points = parseFloat(ptMatch[1].replace(',', '.'));
        if (totalProblemPoints > 0) {
          percent = +((points / totalProblemPoints) * 100).toFixed(1);
        }
      }
    }

    if (percent === null && items.length > 1 && items.every(it => !it.weightStr)) {
      percent = +(100 / items.length).toFixed(1);
      points = +(totalProblemPoints / items.length).toFixed(2);
    }

    let cleanConstraints = item.text.replace(/\s+/g, ' ').trim();
    cleanConstraints = formatMathInText(cleanConstraints);

    return {
      id: idx + 1,
      name: item.name,
      scorePercent: percent,
      points: points,
      weight: item.weightStr || (percent ? `${percent}%` : ''),
      constraints: cleanConstraints
    };
  });

  // Build elegant GitHub Markdown table
  let tableMd = '| Subtask | Phân bổ điểm | Điều kiện & Giới hạn kỹ thuật |\n';
  tableMd += '| :---: | :---: | :--- |\n';

  for (const sub of structured) {
    let scoreCol = '-';
    if (sub.scorePercent && sub.points) {
      scoreCol = `\`${sub.scorePercent}%\` (${sub.points}đ)`;
    } else if (sub.scorePercent) {
      scoreCol = `\`${sub.scorePercent}%\``;
    } else if (sub.points) {
      scoreCol = `\`${sub.points} điểm\``;
    } else if (sub.weight) {
      scoreCol = `\`${sub.weight}\``;
    }

    tableMd += `| **${sub.name}** | ${scoreCol} | ${sub.constraints} |\n`;
  }

  return { markdown: tableMd.trim(), structured };
}

/**
 * Format problem description into professional Markdown with clear icons & structure
 */
function formatDescriptionMarkdown(desc, subtasksMd, samples, meta) {
  let md = desc.trim();

  // Emphasize key sections with consistent, clean icons & typography
  md = md.replace(/(?:^|\n)\s*(?:###?\s*)?Yêu\s*cầu\s*:\s*/gi, '\n\n### 🎯 Yêu cầu\n');
  md = md.replace(/(?:^|\n)\s*(?:###?\s*)?(?:Input|Dữ\s*liệu\s*vào)\s*:\s*/gi, '\n\n### 📥 Dữ liệu vào\n');
  md = md.replace(/(?:^|\n)\s*(?:###?\s*)?(?:Output|Dữ\s*liệu\s*ra|Kết\s*quả)\s*:\s*/gi, '\n\n### 📤 Dữ liệu ra\n');

  // Subtasks section
  if (subtasksMd && subtasksMd.trim()) {
    md += '\n\n### 🎯 Ràng buộc & Subtasks\n\n' + subtasksMd.trim();
  }

  // Samples section
  if (samples && samples.length > 0) {
    md += '\n\n### 💡 Ví dụ\n';
    samples.forEach((s, idx) => {
      md += `\n#### Ví dụ ${idx + 1}:\n`;
      md += `* **Đầu vào (\`${meta.inputFile}\`):**\n\`\`\`\n${s.input}\n\`\`\`\n`;
      md += `* **Đầu ra (\`${meta.outputFile}\`):**\n\`\`\`\n${s.output}\n\`\`\`\n`;
      if (s.explanation) {
        md += `* *Giải thích*: ${s.explanation}\n`;
      }
    });
  }

  return md.trim();
}

/**
 * Convert Roman numerals (I, II, III, IV, V, VI, VII, VIII, IX, X...) to integer
 */
function romanToInt(roman) {
  if (!roman) return 1;
  const s = String(roman).toUpperCase().trim();
  if (/^\d+$/.test(s)) return parseInt(s, 10);
  const romanMap = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  let total = 0;
  for (let i = 0; i < s.length; i++) {
    const current = romanMap[s[i]] || 0;
    const next = romanMap[s[i + 1]] || 0;
    if (current < next) {
      total += (next - current);
      i++;
    } else {
      total += current;
    }
  }
  return total || 1;
}

/**
 * Check if a title candidate is actually the first sentence of the problem description
 */
function isDescriptionOpening(str) {
  if (!str) return false;
  const s = str.trim();
  if (s.length > 50) return true;
  return /^(?:Cho\b|Xét\b|Một\b|Biết\b|Có\b|Hãy\b|Tìm\b|Trong\b|Để\b|Bạn\b|Giả\s*sử\b|Viết\s*chương\s*trình\b|Nhập\s*vào\b)/i.test(s);
}

/**
 * Parse a problem header line (e.g. "Bài 1.", "Bài 1 - TỔNG", "Câu 1 (5 điểm)", "Problem 1", etc.)
 */
function extractProblemHeader(line) {
  if (!line) return null;
  const m = line.match(/(?:^|\n)\s*(?:###?\s*)?(?:(Bài|Câu|Problem)\s*([0-9]+|[IVXLCDM]+))\s*(?:\(([\d,\.]+)\s*(?:điểm|đ|pts?)\))?[\.:\-–—\s]*([^\n\r]*)/i);
  if (!m) return null;

  const rawNum = m[2];
  const order = romanToInt(rawNum);
  let points = m[3] ? parseFloat(m[3].replace(',', '.')) : undefined;
  let rest = (m[4] || '').trim();

  // If points are inside rest: e.g. "TÍNH TỔNG (5 điểm)" or "(5 điểm) TÍNH TỔNG"
  const ptMatch = rest.match(/\(([\d,\.]+)\s*(?:điểm|đ|pts?)\)/i);
  if (ptMatch) {
    if (points === undefined) {
      points = parseFloat(ptMatch[1].replace(',', '.'));
    }
    rest = rest.replace(/\(([\d,\.]+)\s*(?:điểm|đ|pts?)\)/i, '').trim();
  }

  // Strip leading punctuation like ":", "-", "."
  rest = rest.replace(/^[\.:\-–—\s]+/, '').trim();

  let isInlineDesc = false;
  let title = rest;
  if (!title || isDescriptionOpening(title)) {
    isInlineDesc = Boolean(title && isDescriptionOpening(title));
    title = `Bài ${order}`;
  }

  return {
    order,
    title,
    points: (points !== undefined && !isNaN(points)) ? points : undefined,
    isInlineDesc,
    descLine: isInlineDesc ? rest : ''
  };
}

/**
 * Parse inside a problem block
 */
function parseProblemContent(block, meta = {}, docTables = []) {
  let text = block;

  // Header extraction if meta is incomplete
  const parsedHeader = extractProblemHeader(text);
  
  let order = meta.order;
  if (!order && parsedHeader) {
    order = parsedHeader.order;
  }
  order = order || 1;

  const rawTitle = meta.title || (parsedHeader ? parsedHeader.title : `Bài ${order}`);
  let points = meta.points;
  if (points === undefined && parsedHeader) {
    points = parsedHeader.points;
  }
  points = (points !== undefined && !isNaN(points)) ? points : 5.0;

  // Strip header line
  text = text.replace(/^[^\n]*\n?/, '').trim();

  // If the description started on the same line as the header, prepend it back
  const isInline = meta.isInlineDesc !== undefined ? meta.isInlineDesc : (parsedHeader?.isInlineDesc);
  const descLine = meta.descLine !== undefined ? meta.descLine : (parsedHeader?.descLine);
  if (isInline && descLine) {
    text = descLine + '\n' + text;
  }

  // Detect code from file .INP/.OUT mention in text if meta.code is missing
  let detectedCode = meta.code;
  if (!detectedCode) {
    const inpMatch = text.match(/([A-Za-z0-9_]+)\.INP/i);
    if (inpMatch) {
      detectedCode = inpMatch[1].toUpperCase();
    } else {
      detectedCode = `BAI${order}`;
    }
  }

  const inputFile = meta.inputFile || `${detectedCode}.INP`;
  const outputFile = meta.outputFile || `${detectedCode}.OUT`;

  // Find section indices: Subtasks and Examples
  const subtaskMatch = text.match(/(?:^|[\r\n\f])[ \t]*(?:###?[ \t]*)?(?:Subtasks?(?:\s*\d+)?|Giới\s*hạn|Ràng\s*buộc|Thang\s*điểm|Điểm\s*và\s*thời\s*gian)[ \t]*[:\-–—]?[ \t]*(?:\r?\n|$|\()/i);
  const exampleMatch = text.match(/(?:^|[\r\n\f])[ \t]*(?:###?[ \t]*)?(?:Ví\s*dụ(?:\s*\d+)?|Example(?:\s*\d+)?|Test\s*ví\s*dụ|Sample|Bảng\s*ví\s*dụ)[ \t]*[:\-–—]?[ \t]*(?:\r?\n|$|[A-Za-z0-9_]+\.INP)/i);

  let subtaskIdx = subtaskMatch ? subtaskMatch.index : -1;
  let exampleIdx = exampleMatch ? exampleMatch.index : -1;

  // If "Ví dụ" header is missing, detect starting of example table by INP filename
  if (exampleIdx === -1) {
    const inpHeaderRegex = new RegExp(`(?:^|\\n)\\s*${detectedCode}\\.INP\\b`, 'i');
    const inpHeaderMatch = text.match(inpHeaderRegex);
    if (inpHeaderMatch) {
      exampleIdx = inpHeaderMatch.index;
    }
  }

  let descriptionArea = text;
  let subtaskArea = '';
  let exampleArea = '';

  const cutIdx = (subtaskIdx !== -1 && exampleIdx !== -1)
    ? Math.min(subtaskIdx, exampleIdx)
    : (subtaskIdx !== -1 ? subtaskIdx : (exampleIdx !== -1 ? exampleIdx : -1));

  if (cutIdx !== -1) {
    descriptionArea = text.slice(0, cutIdx).trim();
    if (subtaskIdx !== -1 && exampleIdx !== -1) {
      if (subtaskIdx < exampleIdx) {
        subtaskArea = text.slice(subtaskIdx, exampleIdx).trim();
        exampleArea = text.slice(exampleIdx).trim();
      } else {
        exampleArea = text.slice(exampleIdx, subtaskIdx).trim();
        subtaskArea = text.slice(subtaskIdx).trim();
      }
    } else if (subtaskIdx !== -1) {
      subtaskArea = text.slice(subtaskIdx).trim();
    } else if (exampleIdx !== -1) {
      exampleArea = text.slice(exampleIdx).trim();
    }
  }

  // Extract structured samples from HTML tables first, then fallback to text
  let samples = findSampleTableForProblem(docTables, detectedCode, inputFile, outputFile);
  if (samples.length === 0 && exampleArea) {
    samples = parseSampleTestsFromText(exampleArea, detectedCode, meta.spaceMap);
  }

  // Extract structured subtasks and Markdown table
  const { markdown: subtasksMarkdown, structured: structuredSubtasks } = parseSubtasks(subtaskArea, points);

  // Format clean Markdown description
  const markdownDescription = formatDescriptionMarkdown(descriptionArea, subtasksMarkdown, samples, {
    inputFile,
    outputFile
  });

  const sampleCode = `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);
    freopen("${inputFile}", "r", stdin);
    freopen("${outputFile}", "w", stdout);

    // TODO: Viết thuật toán cho bài ${rawTitle} (${detectedCode}) tại đây
    return 0;
}
`;

  return {
    order,
    code: detectedCode,
    title: rawTitle,
    points,
    timeLimit: 1000,
    memoryLimit: 256,
    difficulty: order <= 1 ? 'Dễ' : (order <= 3 ? 'Trung bình' : 'Khó'),
    description: markdownDescription,
    subtasks: structuredSubtasks,
    inputFile,
    outputFile,
    samples,
    sampleCode
  };
}

/**
 * Parse an entire exam file or text (Contest + Overview table + Problems)
 */
async function parseExam(options = {}) {
  const { text: rawText, tables, source = 'text', spaceMap = null } = await extractRawData(options);
  let normalizedText = normalizeMath(rawText);

  // Preprocess: ensure every problem header (Bài/Câu/Problem X) is on a clean newline,
  // even if glued to the end of a previous sentence (e.g. "...NamL17”.Câu 1: Tìm cặp số")
  normalizedText = normalizedText.replace(/([^\n])\s*(?=(?:Bài|Câu|Problem)\s*(?:[0-9]+|[IVXLCDM]+)[\s\(\.\:\-–—])/gi, '$1\n\n');

  // 1. Contest info
  const contest = {
    title: 'KỲ THI CHỌN HỌC SINH GIỎI',
    durationMinutes: 180,
    totalScore: 20,
    examCode: ''
  };

  const titleMatch = normalizedText.match(/(?:KHẢO\s*SÁT\s*CHẤT\s*LƯỢNG[^\n]+|KỲ\s*THI\s*CHỌN\s*HỌC\s*SINH\s*GIỎI[^\n]+|ĐỀ\s*THI\s*HỌC\s*SINH\s*GIỎI[^\n]+|ĐỀ\s*KIỂM\s*TRA[^\n]+|OLYMPIC[^\n]+|TIN\s*HỌC\s*TRẺ[^\n]+)(?:\n[^\n]+)?/i);
  if (titleMatch) {
    contest.title = titleMatch[0].replace(/\s+/g, ' ').trim();
  }

  const durationMatch = normalizedText.match(/Thời\s*gian(?:\s*làm\s*bài)?\s*[:\s\-–—]?\s*(\d+)\s*phút/i);
  if (durationMatch) {
    contest.durationMinutes = parseInt(durationMatch[1], 10);
  }

  const codeMatch = normalizedText.match(/Mã\s*đề\s*[:]\s*([A-Za-z0-9_-]+)/i);
  if (codeMatch) {
    contest.examCode = codeMatch[1].trim();
  }

  // 2. Overview table (TỔNG QUAN ĐỀ THI)
  const overviewMap = parseOverviewTable(normalizedText, tables);

  // 3. Problem splits
  const problemSplits = [];
  const probHeaderRegex = /(?:^|\n)\s*(?:###?\s*)?((?:Bài|Câu|Problem)\s*([0-9]+|[IVXLCDM]+))\s*(?:\(([\d,\.]+)\s*(?:điểm|đ|pts?)\))?[\.:\-–—\s]*([^\n\r]*)(?=\r?\n|$)/gi;
  let pMatch;
  const indices = [];

  while ((pMatch = probHeaderRegex.exec(normalizedText)) !== null) {
    const fullHeader = pMatch[0];
    const parsed = extractProblemHeader(fullHeader);
    if (parsed) {
      indices.push({
        order: parsed.order,
        rawTitle: parsed.title,
        points: parsed.points !== undefined ? parsed.points : 5.0,
        isInlineDesc: parsed.isInlineDesc,
        descLine: parsed.descLine,
        index: pMatch.index
      });
    }
  }

  for (let i = 0; i < indices.length; i++) {
    const current = indices[i];
    const nextIndex = (i + 1 < indices.length) ? indices[i + 1].index : normalizedText.length;
    let block = normalizedText.slice(current.index, nextIndex).trim();

    if (i === indices.length - 1) {
      block = block.replace(/-+\s*(?:HẾT|THE\s*END)\s*-+[\s\S]*$/i, '').trim();
    }

    const ov = overviewMap.get(current.order) || {};
    const code = ov.code;
    const title = ov.title || current.rawTitle || `Bài ${current.order}`;
    const inputFile = ov.inputFile;
    const outputFile = ov.outputFile;
    const points = ov.points !== undefined ? ov.points : current.points;

    const problem = parseProblemContent(block, {
      order: current.order,
      title,
      code,
      points,
      inputFile,
      outputFile,
      isInlineDesc: current.isInlineDesc,
      descLine: current.descLine,
      spaceMap
    }, tables);

    problem.source = source;
    problemSplits.push(problem);
  }

  if (problemSplits.length > 0) {
    contest.totalScore = problemSplits.reduce((acc, p) => acc + (p.points || 0), 0);
  }

  return {
    contest,
    problems: problemSplits,
    source
  };
}

/**
 * Parse a single problem (when user imports or pastes a single problem statement)
 */
async function parseSingleProblem(options = {}) {
  const { text: rawText, tables, source = 'text', spaceMap = null } = await extractRawData(options);
  let normalizedText = normalizeMath(rawText);

  // Preprocess: ensure every problem header (Bài/Câu/Problem X) is on a clean newline,
  // even if glued to the end of a previous sentence (e.g. "...NamL17”.Câu 1: Tìm cặp số")
  normalizedText = normalizedText.replace(/([^\n])\s*(?=(?:Bài|Câu|Problem)\s*(?:[0-9]+|[IVXLCDM]+)[\s\(\.\:\-–—])/gi, '$1\n\n');

  // If text contains multiple problems or overview table, parse as exam and return the first one
  if (/TỔNG QUAN ĐỀ THI/i.test(normalizedText) || (normalizedText.match(/(?:Bài|Câu|Problem)\s*(?:[0-9]+|[IVXLCDM]+)[\s\(\.\:\-–—]/gi) || []).length > 1) {
    const exam = await parseExam(options);
    return exam.problems[0] || null;
  }

  const problem = parseProblemContent(normalizedText, { spaceMap }, tables);
  if (problem) problem.source = source;
  return problem;
}

module.exports = {
  extractRawData,
  extractRawText,
  normalizeMath,
  formatMathInText,
  parseSubtasks,
  parseOverviewTable,
  parseExam,
  parseSingleProblem
};
