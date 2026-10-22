'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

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

  // Fix common cases in raw text where powers lost superscript (e.g. "\le 105", "\le 106", "1018")
  res = res.replace(/(\\le|\b)\s*10([4-9])\b/g, '$1 10^{$2}');
  res = res.replace(/(\\le|\b)\s*1018\b/g, '$1 10^{18}');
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
 * Extract raw layout text, HTML, and structured tables from a file (PDF, DOCX, TXT)
 */
async function extractRawData(options = {}) {
  const { filePath, buffer, rawText, fileName = '' } = options;

  if (rawText && typeof rawText === 'string') {
    return { text: rawText, html: '', tables: [] };
  }

  const effectiveName = fileName || (filePath ? path.basename(filePath) : '');
  const ext = path.extname(effectiveName).toLowerCase();
  const fileBuf = buffer || (filePath && fs.existsSync(filePath) ? fs.readFileSync(filePath) : null);

  if (!fileBuf) {
    return { text: '', html: '', tables: [] };
  }

  if ((ext === '.docx' || ext === '.doc') && mammoth) {
    try {
      const [htmlRes, rawRes] = await Promise.all([
        mammoth.convertToHtml({ buffer: fileBuf }),
        mammoth.extractRawText({ buffer: fileBuf })
      ]);
      const html = htmlRes?.value || '';
      const text = rawRes?.value || '';
      const tables = parseHtmlTables(html);
      return { text, html, tables };
    } catch (e) {
      console.warn('Mammoth docx parse error:', e.message);
    }
  }

  if (ext === '.pdf') {
    if (filePath && fs.existsSync(filePath)) {
      try {
        const txt = execFileSync('pdftotext', ['-layout', filePath, '-'], { encoding: 'utf8' });
        if (txt && txt.trim().length > 50) {
          return { text: txt, html: '', tables: [] };
        }
      } catch (e) {}
    }

    if (PDFParse) {
      try {
        const parser = new PDFParse(new Uint8Array(fileBuf));
        const res = await parser.getText();
        return { text: res.text || '', html: '', tables: [] };
      } catch (e) {
        console.warn('PDFParse error:', e.message);
      }
    }
  }

  const text = fileBuf.toString('utf8');
  return { text, html: '', tables: [] };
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
      const points = colPoints !== -1 ? parseFloat(row[colPoints].replace(',', '.')) : 5.0;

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
        points: isNaN(points) ? 5.0 : points
      });
    }
  }

  if (map.size > 0) return map;

  // 2. Fallback: Parse single-line overview table from raw text
  const overviewRegex = /(\d+)\s+([^\n\r]+?)\s+([A-Za-z0-9_]+)\.(?:\*|CPP|PAS|PY)\s+([A-Za-z0-9_]+)\.INP\s+([A-Za-z0-9_]+)\.OUT(?:\s+([\d,\.]+))?/gi;
  let match;
  while ((match = overviewRegex.exec(normalizedText)) !== null) {
    const num = parseInt(match[1], 10);
    const code = match[3].trim().toUpperCase();
    const points = match[6] ? parseFloat(match[6].replace(',', '.')) : 5.0;
    map.set(num, {
      order: num,
      title: match[2].trim(),
      code: code,
      sourceFile: `${code}.CPP`,
      inputFile: `${match[4].trim().toUpperCase()}.INP`,
      outputFile: `${match[5].trim().toUpperCase()}.OUT`,
      points: isNaN(points) ? 5.0 : points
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
 * Parse sample tests from raw text when HTML table is not available
 */
function parseSampleTestsFromText(exampleText, probCode) {
  if (!exampleText || !exampleText.trim()) return [];
  const samples = [];
  const lines = exampleText.split('\n').map(l => l.trimEnd());

  // Find header line of example table
  const headerIdx = lines.findIndex(l => 
    l.includes('.INP') || l.includes('INP') || l.includes('Dữ liệu vào') || l.includes('Input')
  );

  if (headerIdx === -1) {
    return samples;
  }

  const tableLines = lines.slice(headerIdx + 1);
  let currentInput = [];
  let currentOutput = [];
  let currentExplanation = [];
  let inTest = false;

  for (const line of tableLines) {
    if (!line.trim()) continue;
    if (/^(?:Subtask|Bài|Câu|Problem)/i.test(line.trim())) break;

    const parts = line.trim().split(/\s{2,}|\t+|\|/);
    if (parts.length >= 2) {
      if (inTest && currentInput.length > 0 && currentOutput.length > 0) {
        samples.push({
          input: currentInput.join('\n').trim(),
          output: currentOutput.join('\n').trim(),
          explanation: currentExplanation.join('\n').trim()
        });
        currentInput = [];
        currentOutput = [];
        currentExplanation = [];
      }
      inTest = true;
      currentInput.push(parts[0].trim());
      currentOutput.push(parts[1].trim());
      if (parts[2]) currentExplanation.push(parts[2].trim());
    } else if (inTest) {
      const single = line.trim();
      currentExplanation.push(single);
    }
  }

  if (inTest && currentInput.length > 0) {
    samples.push({
      input: currentInput.join('\n').trim(),
      output: currentOutput.join('\n').trim(),
      explanation: currentExplanation.join('\n').trim()
    });
  }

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
 * Parse inside a problem block
 */
function parseProblemContent(block, meta = {}, docTables = []) {
  let text = block;

  // Header extraction if meta is incomplete
  const pMatch = text.match(/(?:^|\n)\s*(?:###?\s*)?(?:Bài|Câu|Problem)\s*([0-9]+|[IVX]+)[\.:\-–—\s]*((?:\(([\d,\.]+)\s*(?:điểm|đ|pts?)\)[\s:\-–—]*([^\n\r]+))|([^\n\r\(\)]+?)(?:\s*\(([\d,\.]+)\s*(?:điểm|đ|pts?)\))?)\s*(?=\r?\n|$)/i);
  
  let order = meta.order;
  if (!order && pMatch) {
    const rawNum = pMatch[1];
    order = /^\d+$/.test(rawNum) ? parseInt(rawNum, 10) : 1;
  }
  order = order || 1;

  const rawTitle = meta.title || (pMatch ? (pMatch[4] || pMatch[5] || '').trim() : `Bài ${order}`);
  let points = meta.points;
  if (points === undefined && pMatch) {
    const ptStr = pMatch[3] || pMatch[6];
    points = ptStr ? parseFloat(ptStr.replace(',', '.')) : 5.0;
  }
  points = (points !== undefined && !isNaN(points)) ? points : 5.0;

  // Strip header line
  text = text.replace(/^[^\n]*\n?/, '').trim();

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
  const subtaskMatch = text.match(/(?:^|\n)\s*(?:###?\s*)?(Subtasks?|Giới\s*hạn|Ràng\s*buộc|Thang\s*điểm|Điểm\s*và\s*thời\s*gian)[\s\.:\-–—]*/i);
  const exampleMatch = text.match(/(?:^|\n)\s*(?:###?\s*)?(Ví\s*dụ|Example|Test\s*ví\s*dụ|Sample)[\s\.:\-–—]*/i);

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
    samples = parseSampleTestsFromText(exampleArea, detectedCode);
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
  const { text: rawText, tables } = await extractRawData(options);
  let normalizedText = normalizeMath(rawText);

  // Preprocess: ensure every problem header (Bài/Câu/Problem X:) is on a clean newline,
  // even if glued to the end of a previous sentence (e.g. "...NamL17”.Câu 1: Tìm cặp số")
  normalizedText = normalizedText.replace(/([^\n])\s*(?=(?:Bài|Câu|Problem)\s*(?:[0-9]+|[IVX]+)\s*[\.:\-–—])/gi, '$1\n\n');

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
  const probHeaderRegex = /(?:^|\n)\s*(?:###?\s*)?((?:Bài|Câu|Problem)\s*([0-9]+|[IVX]+)[\.:\-–—\s]*((?:\(([\d,\.]+)\s*(?:điểm|đ|pts?)\)[\s:\-–—]*([^\n\r]+))|([^\n\r\(\)]+?)(?:\s*\(([\d,\.]+)\s*(?:điểm|đ|pts?)\))?))\s*(?=\r?\n|$)/gi;
  let pMatch;
  const indices = [];

  while ((pMatch = probHeaderRegex.exec(normalizedText)) !== null) {
    const rawNum = pMatch[2];
    const orderNum = /^\d+$/.test(rawNum) ? parseInt(rawNum, 10) : indices.length + 1;
    const ptStr = pMatch[4] || pMatch[7];
    const points = ptStr ? parseFloat(ptStr.replace(',', '.')) : 5.0;
    const rawTitle = (pMatch[5] || pMatch[6] || '').trim();

    indices.push({
      order: orderNum,
      rawTitle: rawTitle || `Bài ${orderNum}`,
      points: isNaN(points) ? 5.0 : points,
      index: pMatch.index
    });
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
      outputFile
    }, tables);

    problemSplits.push(problem);
  }

  if (problemSplits.length > 0) {
    contest.totalScore = problemSplits.reduce((acc, p) => acc + (p.points || 0), 0);
  }

  return {
    contest,
    problems: problemSplits
  };
}

/**
 * Parse a single problem (when user imports or pastes a single problem statement)
 */
async function parseSingleProblem(options = {}) {
  const { text: rawText, tables } = await extractRawData(options);
  let normalizedText = normalizeMath(rawText);

  // Preprocess: ensure every problem header (Bài/Câu/Problem X:) is on a clean newline,
  // even if glued to the end of a previous sentence (e.g. "...NamL17”.Câu 1: Tìm cặp số")
  normalizedText = normalizedText.replace(/([^\n])\s*(?=(?:Bài|Câu|Problem)\s*(?:[0-9]+|[IVX]+)\s*[\.:\-–—])/gi, '$1\n\n');

  // If text contains multiple problems or overview table, parse as exam and return the first one
  if (/TỔNG QUAN ĐỀ THI/i.test(normalizedText) || (normalizedText.match(/(?:Bài|Câu|Problem)\s*[0-9IVX]+[\.:\-–—]?/gi) || []).length > 1) {
    const exam = await parseExam(options);
    return exam.problems[0] || null;
  }

  return parseProblemContent(normalizedText, {}, tables);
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
