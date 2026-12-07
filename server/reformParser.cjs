'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const util = require('util');
const { pathToFileURL } = require('url');
const { execFile } = require('child_process');
const execFileAsync = util.promisify(execFile);
const {
  isSymbolFont,
  isTcvn3Font,
  isVniFont,
  decodeWordSymbolChar,
  decodeSymbolFontRun,
  tcvn3ToUnicode,
  vniToUnicode,
  normalizeExamText
} = require('./textNormalizer.cjs');

let JSZip = null;
try {
  JSZip = require('jszip');
} catch {
  JSZip = null;
}

let PDFParse = null;
try {
  const pdfModule = require('pdf-parse');
  PDFParse = pdfModule.PDFParse || pdfModule;
} catch {
  PDFParse = null;
}

let mammoth = null;
try {
  mammoth = require('mammoth');
} catch {
  mammoth = null;
}

let _pdfjsPromise = null;
async function loadPdfJs() {
  if (!_pdfjsPromise) {
    _pdfjsPromise = import('pdfjs-dist/legacy/build/pdf.mjs').catch(() => null);
  }
  return _pdfjsPromise;
}

// ============================================================================
// XML / OMML PARSER FOR DIRECT .DOCX ZIP EXTRACTION (ZERO EXTERNAL BINARIES)
// ============================================================================

function decodeXmlEntities(str) {
  if (!str) return '';
  return str
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      try { return String.fromCodePoint(parseInt(hex, 16)); } catch { return ''; }
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      try { return String.fromCodePoint(parseInt(dec, 10)); } catch { return ''; }
    })
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function parseXmlAttributes(attrStr) {
  const attrs = {};
  if (!attrStr) return attrs;
  const re = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(attrStr)) !== null) {
    attrs[m[1]] = decodeXmlEntities(m[2] !== undefined ? m[2] : m[3]);
  }
  return attrs;
}

/**
 * Lightweight stack-based XML tree parser supporting nested same-name tags
 * (nested <m:f>, <w:tbl>, <m:oMath>, etc.) without external XML libraries.
 */
function parseXmlTree(xml) {
  const root = { tag: '#root', attrs: {}, children: [] };
  if (!xml || typeof xml !== 'string') return root;

  const stack = [root];
  const tokenRe = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<(\/)?([a-zA-Z0-9_:-]+)([^>]*?)(\/)?>|([^<]+)/g;
  let m;

  while ((m = tokenRe.exec(xml)) !== null) {
    const current = stack[stack.length - 1];
    if (m[1] !== undefined) {
      current.children.push({ tag: '#text', text: m[1] });
    } else if (m[6] !== undefined) {
      current.children.push({ tag: '#text', text: decodeXmlEntities(m[6]) });
    } else if (m[3] !== undefined) {
      const isClose = Boolean(m[2]);
      const tag = m[3];
      const attrStr = m[4] || '';
      const isSelfClosing = Boolean(m[5]);

      if (isClose) {
        for (let i = stack.length - 1; i >= 1; i--) {
          if (stack[i].tag === tag) {
            stack.length = i;
            break;
          }
        }
      } else {
        const node = {
          tag,
          attrs: parseXmlAttributes(attrStr),
          children: []
        };
        current.children.push(node);
        if (!isSelfClosing) {
          stack.push(node);
        }
      }
    }
  }
  return root;
}

function findChild(node, tagName) {
  if (!node || !Array.isArray(node.children)) return null;
  return node.children.find(c => c.tag === tagName) || null;
}

function findChildren(node, tagName) {
  if (!node || !Array.isArray(node.children)) return [];
  return node.children.filter(c => c.tag === tagName);
}

function findDescendant(node, tagName) {
  if (!node || !Array.isArray(node.children)) return null;
  for (const child of node.children) {
    if (child.tag === tagName) return child;
    const nested = findDescendant(child, tagName);
    if (nested) return nested;
  }
  return null;
}

function collectText(node) {
  if (!node) return '';
  if (node.tag === '#text') return node.text || '';
  if (!Array.isArray(node.children)) return '';
  let out = '';
  for (const ch of node.children) {
    out += collectText(ch);
  }
  return out;
}

const UNICODE_MATH_MAP = [
  [/≤/g, '\\le '],
  [/≥/g, '\\ge '],
  [/≠/g, '\\neq '],
  [/×/g, '\\times '],
  [/[·⋅]/g, '\\cdot '],
  [/∞/g, '\\infty '],
  [/±/g, '\\pm '],
  [/∓/g, '\\mp '],
  [/∈/g, '\\in '],
  [/∉/g, '\\notin '],
  [/∀/g, '\\forall '],
  [/∃/g, '\\exists '],
  [/∑/g, '\\sum '],
  [/∏/g, '\\prod '],
  [/∫/g, '\\int '],
  [/→/g, '\\to '],
  [/⇒/g, '\\Rightarrow '],
  [/⇔/g, '\\Leftrightarrow '],
  [/…/g, '\\dots '],
  [/[−–]/g, '-']
];

function convertMathRunText(text) {
  if (!text) return '';
  let out = text;
  for (const [re, rep] of UNICODE_MATH_MAP) {
    out = out.replace(re, rep);
  }
  return out;
}

function normalizeDelimiter(ch) {
  if (!ch) return '';
  if (ch === '{') return '\\{';
  if (ch === '}') return '\\}';
  if (ch === '⟨' || ch === '〈') return '\\langle';
  if (ch === '⟩' || ch === '〉') return '\\rangle';
  if (ch === '⌊') return '\\lfloor';
  if (ch === '⌋') return '\\rfloor';
  if (ch === '⌈') return '\\lceil';
  if (ch === '⌉') return '\\rceil';
  return ch;
}

/**
 * Convert an OMML XML node (<m:oMath>, <m:oMathPara>, or child) to LaTeX string
 */
function ommlNodeToLatex(node) {
  if (!node) return '';
  if (node.tag === '#text') return convertMathRunText(node.text || '');

  const tag = node.tag;
  const renderChildren = (n) => (n && n.children ? n.children.map(ommlNodeToLatex).join('') : '');

  if (tag === 'm:rPr' || tag === 'w:rPr' || tag === 'm:fPr' || tag === 'm:sSupPr' ||
      tag === 'm:sSubPr' || tag === 'm:sSubSupPr' || tag === 'm:radPr' || tag === 'm:naryPr' ||
      tag === 'm:dPr' || tag === 'm:mPr' || tag === 'm:funcPr' || tag === 'm:oMathParaPr' ||
      tag === 'm:barPr' || tag === 'm:accPr' || tag === 'm:ctrlPr') {
    return '';
  }

  if (tag === 'm:t' || tag === 'w:t') {
    return convertMathRunText(collectText(node));
  }

  if (tag === 'm:r') {
    return renderChildren(node);
  }

  if (tag === 'm:f') {
    const num = renderChildren(findChild(node, 'm:num')).trim();
    const den = renderChildren(findChild(node, 'm:den')).trim();
    return `\\frac{${num}}{${den}}`;
  }

  if (tag === 'm:sSup') {
    const base = renderChildren(findChild(node, 'm:e')).trim();
    const sup = renderChildren(findChild(node, 'm:sup')).trim();
    return `${base}^{${sup}}`;
  }

  if (tag === 'm:sSub') {
    const base = renderChildren(findChild(node, 'm:e')).trim();
    const sub = renderChildren(findChild(node, 'm:sub')).trim();
    return `${base}_{${sub}}`;
  }

  if (tag === 'm:sSubSup') {
    const base = renderChildren(findChild(node, 'm:e')).trim();
    const sub = renderChildren(findChild(node, 'm:sub')).trim();
    const sup = renderChildren(findChild(node, 'm:sup')).trim();
    return `${base}_{${sub}}^{${sup}}`;
  }

  if (tag === 'm:rad') {
    const deg = renderChildren(findChild(node, 'm:deg')).trim();
    const body = renderChildren(findChild(node, 'm:e')).trim();
    return deg ? `\\sqrt[${deg}]{${body}}` : `\\sqrt{${body}}`;
  }

  if (tag === 'm:nary') {
    const naryPr = findChild(node, 'm:naryPr');
    const chrNode = naryPr ? findChild(naryPr, 'm:chr') : null;
    const rawChr = (chrNode && chrNode.attrs['m:val']) || '∫';
    const opMap = {
      '∑': '\\sum',
      '∏': '\\prod',
      '∫': '\\int',
      '∬': '\\iint',
      '⋃': '\\bigcup',
      '⋂': '\\bigcap',
      '⋁': '\\bigvee',
      '⋀': '\\bigwedge'
    };
    const op = opMap[rawChr] || convertMathRunText(rawChr).trim() || '\\sum';
    const sub = renderChildren(findChild(node, 'm:sub')).trim();
    const sup = renderChildren(findChild(node, 'm:sup')).trim();
    const body = renderChildren(findChild(node, 'm:e')).trim();
    let res = op;
    if (sub) res += `_{${sub}}`;
    if (sup) res += `^{${sup}}`;
    if (body) res += ` ${body}`;
    return res;
  }

  if (tag === 'm:d') {
    const dPr = findChild(node, 'm:dPr');
    const begNode = dPr ? findChild(dPr, 'm:begChr') : null;
    const endNode = dPr ? findChild(dPr, 'm:endChr') : null;
    const sepNode = dPr ? findChild(dPr, 'm:sepChr') : null;
    const beg = begNode ? normalizeDelimiter(begNode.attrs['m:val']) : '(';
    const end = endNode ? normalizeDelimiter(endNode.attrs['m:val']) : ')';
    const sep = sepNode ? normalizeDelimiter(sepNode.attrs['m:val']) : '|';
    const elems = findChildren(node, 'm:e').map(el => renderChildren(el).trim());
    return `${beg}${elems.join(sep)}${end}`;
  }

  if (tag === 'm:m') {
    const rows = findChildren(node, 'm:mr').map(mr =>
      findChildren(mr, 'm:e').map(el => renderChildren(el).trim()).join(' & ')
    );
    return `\\begin{matrix}${rows.join(' \\\\ ')}\\end{matrix}`;
  }

  if (tag === 'm:func') {
    const fName = renderChildren(findChild(node, 'm:fName')).trim();
    const arg = renderChildren(findChild(node, 'm:e')).trim();
    const knownFuncs = new Set(['sin', 'cos', 'tan', 'log', 'ln', 'lim', 'gcd', 'max', 'min', 'exp']);
    const latexFunc = knownFuncs.has(fName.toLowerCase()) ? `\\${fName.toLowerCase()}` : fName;
    return `${latexFunc}(${arg})`;
  }

  if (tag === 'm:bar') {
    const body = renderChildren(findChild(node, 'm:e')).trim();
    return `\\overline{${body}}`;
  }

  if (tag === 'm:acc') {
    const body = renderChildren(findChild(node, 'm:e')).trim();
    return `\\hat{${body}}`;
  }

  if (tag === 'm:limLow') {
    const base = renderChildren(findChild(node, 'm:e')).trim();
    const lim = renderChildren(findChild(node, 'm:lim')).trim();
    return `${base}_{${lim}}`;
  }

  if (tag === 'm:limUpp') {
    const base = renderChildren(findChild(node, 'm:e')).trim();
    const lim = renderChildren(findChild(node, 'm:lim')).trim();
    return `${base}^{${lim}}`;
  }

  if (tag === 'm:eqArr') {
    const rows = findChildren(node, 'm:e').map(el => renderChildren(el).trim());
    return rows.join(' \\\\ ');
  }

  return renderChildren(node);
}

function ommlToLatex(ommlXmlOrNode) {
  const node = typeof ommlXmlOrNode === 'string' ? parseXmlTree(ommlXmlOrNode) : ommlXmlOrNode;
  return ommlNodeToLatex(node).replace(/\s{2,}/g, ' ').trim();
}

/**
 * Attach a superscript/subscript value cleanly onto the preceding base token in a paragraph.
 * Example: "... N ≤ 10" + sup("5") -> "... N ≤ $10^{5}$"
 * Example: "... a" + sub("i") -> "... $a_{i}$"
 */
function attachScriptToken(bufferText, kind, scriptVal) {
  const cleanScript = String(scriptVal || '').trim();
  if (!cleanScript) return bufferText;
  const op = kind === 'superscript' ? '^' : '_';

  // If immediately preceded by an inline math block `$...$`, merge inside it!
  const mathTail = bufferText.match(/\$([^$]+)\$$/);
  if (mathTail) {
    const prefix = bufferText.slice(0, bufferText.length - mathTail[0].length);
    return `${prefix}$${mathTail[1]}${op}{${cleanScript}}$`;
  }

  // Match preceding base token (number like 10, variable like a/n/x, or closing paren)
  const baseTail = bufferText.match(/([A-Za-z0-9)\]]+)$/);
  if (baseTail) {
    const base = baseTail[1];
    const prefix = bufferText.slice(0, bufferText.length - base.length);
    return `${prefix}$${base}${op}{${cleanScript}}$`;
  }

  return `${bufferText}$${op}{${cleanScript}}$`;
}

function extractDocxParagraph(pNode) {
  const pPr = findChild(pNode, 'w:pPr');
  const pStyleNode = pPr ? findChild(pPr, 'w:pStyle') : null;
  const styleVal = (pStyleNode && pStyleNode.attrs['w:val']) || '';
  const isHeading = /^heading\d*$/i.test(styleVal) || /^title$/i.test(styleVal);

  // Coalesce runs & math elements in document order
  const segments = [];
  let nonEmptyRuns = 0;
  let boldRuns = 0;

  const walkParagraphNode = (node) => {
    if (!node || !Array.isArray(node.children)) return;
    for (const child of node.children) {
      if (child.tag === 'w:pPr' || child.tag === 'w:bookmarkStart' || child.tag === 'w:bookmarkEnd') {
        continue;
      }
      if (child.tag === 'm:oMathPara') {
        const innerMath = findChildren(child, 'm:oMath');
        const latex = innerMath.length > 0
          ? innerMath.map(mNode => ommlNodeToLatex(mNode).replace(/\s{2,}/g, ' ').trim()).filter(Boolean).join(' \\\\ ')
          : ommlNodeToLatex(child).replace(/\s{2,}/g, ' ').trim();
        if (latex) segments.push({ kind: 'mathDisplay', text: `$$${latex}$$` });
        continue;
      }
      if (child.tag === 'm:oMath') {
        const latex = ommlNodeToLatex(child).replace(/\s{2,}/g, ' ').trim();
        if (latex) segments.push({ kind: 'mathInline', text: `$${latex}$` });
        continue;
      }
      if (child.tag === 'w:t') {
        const directText = collectText(child);
        if (directText) segments.push({ kind: 'run', vertAlign: 'baseline', text: directText });
        continue;
      }
      if (child.tag === 'w:r') {
        const rPr = findChild(child, 'w:rPr');
        const vertAlignNode = rPr ? findChild(rPr, 'w:vertAlign') : null;
        const vertAlign = (vertAlignNode && vertAlignNode.attrs['w:val']) || 'baseline';
        const boldNode = rPr ? findChild(rPr, 'w:b') : null;
        const isRunBold = Boolean(boldNode && boldNode.attrs['w:val'] !== '0' && boldNode.attrs['w:val'] !== 'false');
        const rFontsNode = rPr ? findChild(rPr, 'w:rFonts') : null;
        const runFont = (rFontsNode && (
          rFontsNode.attrs['w:ascii'] ||
          rFontsNode.attrs['w:hAnsi'] ||
          rFontsNode.attrs['w:cs'] ||
          rFontsNode.attrs['w:eastAsia']
        )) || '';

        let runText = '';
        for (const rChild of child.children) {
          if (rChild.tag === 'w:t') {
            let chunk = collectText(rChild);
            if (chunk && runFont) {
              if (isSymbolFont(runFont)) {
                chunk = decodeSymbolFontRun(chunk, runFont);
              } else if (isTcvn3Font(runFont)) {
                chunk = tcvn3ToUnicode(chunk, runFont);
              } else if (isVniFont(runFont)) {
                chunk = vniToUnicode(chunk);
              }
            }
            runText += chunk;
          } else if (rChild.tag === 'w:sym') {
            const symFont = rChild.attrs['w:font'] || runFont || 'Symbol';
            const symChar = rChild.attrs['w:char'] || '';
            runText += decodeWordSymbolChar(symChar, symFont);
          } else if (rChild.tag === 'w:tab') {
            runText += '\t';
          } else if (rChild.tag === 'w:br' || rChild.tag === 'w:cr') {
            runText += '\n';
          }
        }
        if (runText.length > 0) {
          if (runText.trim()) {
            nonEmptyRuns++;
            if (isRunBold) boldRuns++;
          }
          const prev = segments[segments.length - 1];
          if (prev && prev.kind === 'run' && prev.vertAlign === vertAlign) {
            prev.text += runText;
          } else {
            segments.push({ kind: 'run', vertAlign, text: runText });
          }
        }
        continue;
      }
      if (child.tag === 'w:hyperlink' || child.tag === 'w:smartTag' || child.tag === 'w:ins' ||
          child.tag === 'w:sdt' || child.tag === 'w:sdtContent') {
        walkParagraphNode(child);
      }
    }
  };

  walkParagraphNode(pNode);

  let out = '';
  for (const seg of segments) {
    if (seg.kind === 'mathDisplay' || seg.kind === 'mathInline') {
      out += seg.text;
    } else if (seg.vertAlign === 'superscript' || seg.vertAlign === 'subscript') {
      if (seg.text.trim()) {
        out = attachScriptToken(out, seg.vertAlign, seg.text);
      } else {
        out += seg.text;
      }
    } else {
      out += seg.text;
    }
  }

  return {
    type: 'paragraph',
    text: normalizeExamText(out),
    isHeading,
    isBold: nonEmptyRuns > 0 && boldRuns === nonEmptyRuns
  };
}

function extractDocxTable(tblNode) {
  const rows = [];
  const trNodes = findChildren(tblNode, 'w:tr');
  for (const tr of trNodes) {
    const cells = [];
    const tcNodes = findChildren(tr, 'w:tc');
    for (const tc of tcNodes) {
      const cellLines = [];
      for (const ch of tc.children) {
        if (ch.tag === 'w:p') {
          cellLines.push(extractDocxParagraph(ch).text.trimEnd());
        } else if (ch.tag === 'w:tbl') {
          const nested = extractDocxTable(ch);
          for (const nr of nested.rows) cellLines.push(nr.join(' | '));
        }
      }
      // Preserve intentional multi-line paragraphs inside a cell while trimming outer empty lines
      while (cellLines.length > 0 && cellLines[0].trim() === '') cellLines.shift();
      while (cellLines.length > 0 && cellLines[cellLines.length - 1].trim() === '') cellLines.pop();
      cells.push(cellLines.join('\n').trim());
    }
    if (cells.length > 0) rows.push(cells);
  }
  return { type: 'table', rows };
}

/**
 * Direct .docx ZIP -> ordered <w:body> blocks ({ type: 'paragraph' | 'table' })
 */
async function extractDocxBlocks(fileBuf) {
  if (!JSZip || !fileBuf) return null;
  const zip = await JSZip.loadAsync(fileBuf);
  const docFile = zip.file('word/document.xml');
  if (!docFile) return null;
  const xml = await docFile.async('string');
  const tree = parseXmlTree(xml);
  const body = findDescendant(tree, 'w:body');
  if (!body) return null;

  const blocks = [];
  const walkBody = (container) => {
    for (const child of container.children) {
      if (child.tag === 'w:p') {
        blocks.push(extractDocxParagraph(child));
      } else if (child.tag === 'w:tbl') {
        const tbl = extractDocxTable(child);
        if (tbl.rows.length > 0) blocks.push(tbl);
      } else if (child.tag === 'w:sdt') {
        const content = findChild(child, 'w:sdtContent');
        if (content) walkBody(content);
      }
    }
  };
  walkBody(body);

  return blocks;
}

// ============================================================================
// PDF COORDINATE (x, y) EXTRACTOR USING pdfjs-dist (ZERO EXTERNAL BINARIES)
// ============================================================================

let _cachedPdfAssetUrls = null;
function resolvePdfJsAssetUrls() {
  if (_cachedPdfAssetUrls) return _cachedPdfAssetUrls;
  const urls = { cMapUrl: undefined, standardFontDataUrl: undefined };
  try {
    const pkgDir = path.dirname(require.resolve('pdfjs-dist/package.json'));
    const cmapsDir = path.join(pkgDir, 'cmaps');
    const fontsDir = path.join(pkgDir, 'standard_fonts');
    if (fs.existsSync(cmapsDir)) {
      urls.cMapUrl = pathToFileURL(cmapsDir + path.sep).href;
    }
    if (fs.existsSync(fontsDir)) {
      urls.standardFontDataUrl = pathToFileURL(fontsDir + path.sep).href;
    }
  } catch {
    // Fallback gracefully if pdfjs-dist is unavailable in minimal environments
  }
  _cachedPdfAssetUrls = urls;
  return urls;
}

async function extractPdfWithPdfjs(fileBuf) {
  const pdfjs = await loadPdfJs();
  if (!pdfjs || typeof pdfjs.getDocument !== 'function') return null;

  let pdfDoc = null;
  try {
    const { cMapUrl, standardFontDataUrl } = resolvePdfJsAssetUrls();
    const docOpts = {
      data: new Uint8Array(fileBuf),
      verbosity: 0,
      disableFontFace: true,
      useSystemFonts: false,
      isEvalSupported: false
    };
    if (cMapUrl) {
      docOpts.cMapUrl = cMapUrl;
      docOpts.cMapPacked = true;
    }
    if (standardFontDataUrl) {
      docOpts.standardFontDataUrl = standardFontDataUrl;
    }
    const loadingTask = pdfjs.getDocument(docOpts);
    pdfDoc = await loadingTask.promise;

    const allLines = [];
    const plainLines = [];

    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const tc = await page.getTextContent();
      const rawItems = (tc.items || [])
        .filter(it => typeof it.str === 'string' && it.str.length > 0)
        .map(it => {
          const tr = Array.isArray(it.transform) ? it.transform : [10, 0, 0, 10, 0, 0];
          const height = Math.hypot(tr[2], tr[3]) || Math.abs(tr[0]) || it.height || 10;
          return {
            str: it.str,
            x: Number(tr[4]) || 0,
            y: Number(tr[5]) || 0,
            width: Number(it.width) || (it.str.length * height * 0.5),
            height
          };
        });

      if (rawItems.length === 0) continue;

      // Sort top-to-bottom (higher y first), then left-to-right (lower x first)
      rawItems.sort((a, b) => (b.y - a.y) || (a.x - b.x));

      const rows = [];
      for (const item of rawItems) {
        let bestRow = null;
        let bestDy = Infinity;

        for (let r = rows.length - 1; r >= Math.max(0, rows.length - 8); r--) {
          const row = rows[r];
          const dy = item.y - row.y;
          const absDy = Math.abs(dy);
          const sameLineTol = Math.max(3.0, row.height * 0.42);
          const scriptTol = Math.max(6.5, row.height * 0.92);

          if (absDy <= sameLineTol && absDy < bestDy) {
            bestRow = row;
            bestDy = absDy;
          } else if (
            absDy <= scriptTol &&
            (item.height <= row.height * 0.88 || item.str.trim().length <= 4) &&
            absDy < bestDy
          ) {
            // Check horizontal adjacency to an existing item on this row
            const nearItem = row.items.some(
              other => item.x >= other.x && item.x <= other.x + other.width + row.height * 1.4
            );
            if (nearItem) {
              bestRow = row;
              bestDy = absDy;
            }
          }
        }

        if (bestRow) {
          bestRow.items.push(item);
        } else {
          rows.push({ y: item.y, height: item.height, items: [item] });
        }
      }

      // Sort rows top-to-bottom and assemble each line with superscript/subscript & column gutters
      rows.sort((a, b) => b.y - a.y);

      for (const row of rows) {
        row.items.sort((a, b) => a.x - b.x);
        const baseY = row.y;
        const baseH = row.height || 10;
        const avgCharW = Math.max(3.5, baseH * 0.48);

        let layoutLine = '';
        let plainLine = '';
        let prevEndX = null;

        for (const it of row.items) {
          const dy = it.y - baseY;
          const isSmallOrShort = it.height <= baseH * 0.88 || it.str.trim().length <= 4;
          const isSup = isSmallOrShort && dy > baseH * 0.18 && dy < baseH * 0.95;
          const isSub = isSmallOrShort && dy < -baseH * 0.12 && dy > -baseH * 0.65;

          const textVal = it.str;
          const trimmed = textVal.trim();

          if (prevEndX !== null) {
            const gap = it.x - prevEndX;
            if ((isSup || isSub) && trimmed && gap <= baseH * 1.2) {
              layoutLine = attachScriptToken(layoutLine, isSup ? 'superscript' : 'subscript', trimmed);
              plainLine += trimmed;
              prevEndX = Math.max(prevEndX, it.x + it.width);
              continue;
            }
            if (gap > avgCharW * 2.4) {
              const spaces = Math.min(40, Math.max(3, Math.round(gap / avgCharW)));
              layoutLine += ' '.repeat(spaces);
              plainLine += ' ';
            } else if (gap > avgCharW * 0.25 && !layoutLine.endsWith(' ') && !textVal.startsWith(' ')) {
              layoutLine += ' ';
              plainLine += ' ';
            }
          }

          layoutLine += textVal;
          plainLine += textVal;
          prevEndX = Math.max(prevEndX || 0, it.x + it.width);
        }

        const cleanLayout = layoutLine.trimEnd();
        if (cleanLayout.trim()) {
          allLines.push(cleanLayout);
          plainLines.push(plainLine.trim());
        }
      }
    }

    const layoutText = normalizeExamText(allLines.join('\n'));
    const plainText = normalizeExamText(plainLines.join('\n'));
    if (layoutText.trim().length < 50) return null;
    return { layoutText, plainText };
  } catch {
    return null;
  } finally {
    if (pdfDoc && typeof pdfDoc.destroy === 'function') {
      try { await pdfDoc.destroy(); } catch {}
    }
  }
}

// ============================================================================
// MATH NORMALIZATION & FORMATTING
// ============================================================================

function normalizeMathSegment(segment) {
  if (!segment) return '';
  let res = segment;

  // Remove page markers and watermarks
  res = res.replace(/--\s*\d+\s*of\s*\d+\s*--/gi, '');
  res = res.replace(/\n\s*Trang\s*\d+\s*\/\s*\d+\s*\n/gi, '\n');
  res = res.replace(/\n\s*\(Đề\s*có\s*\d+\s*trang\)\s*\n/gi, '\n');

  // Convert Mammoth HTML superscripts / subscripts
  res = res.replace(/<sup>(\d+)<\/sup>/gi, '^{$1}');
  res = res.replace(/<sub>([^<]+)<\/sub>/gi, '_{$1}');

  // Mathematical comparison & multiplication operators ONLY between genuine math operands
  // (preserves clean Unicode symbols in Vietnamese prose like "ký hiệu ≤ là" and bullets like "· Chuỗi")
  const leftMathToken = '(?<![A-Za-zÀ-ỹ])([A-Za-z0-9_|}\\])^]+)';
  const rightMathToken = '([A-Za-z0-9(|{\\[+-][A-Za-z0-9_|\\])^\\{\\}]*)(?![À-ỹ])';
  const isMathOperandPair = (lhs, rhs) => {
    if (/[À-ỹ]/.test(lhs) || /[À-ỹ]/.test(rhs)) return false;
    // Reject obvious multi-letter prose words on both sides when neither has digits/math punctuation
    if (/^[A-Za-z]{4,}$/.test(lhs) && /^[A-Za-z]{4,}$/.test(rhs)) return false;
    return true;
  };
  const replaceMathOp = (str, opPattern, latexOp) =>
    str.replace(new RegExp(`${leftMathToken}\\s*(?:${opPattern})\\s*${rightMathToken}`, 'g'), (m, lhs, rhs) => {
      if (!isMathOperandPair(lhs, rhs)) return m;
      return `${lhs} ${latexOp} ${rhs}`;
    });

  for (let pass = 0; pass < 2; pass += 1) {
    res = replaceMathOp(res, '≤|<=', '\\le');
    res = replaceMathOp(res, '≥|>=', '\\ge');
    res = replaceMathOp(res, '≠|!=', '\\ne');
    res = replaceMathOp(res, '×', '\\times');
    res = replaceMathOp(res, '·', '\\cdot');
  }

  // Superscripts
  res = res.replace(/10¹⁸/g, '10^{18}');
  res = res.replace(/10¹⁴/g, '10^{14}');
  res = res.replace(/10¹²/g, '10^{12}');
  res = res.replace(/10¹⁰/g, '10^{10}');
  res = res.replace(/10⁹/g, '10^{9}');
  res = res.replace(/10⁶/g, '10^{6}');
  res = res.replace(/10⁵/g, '10^{5}');
  res = res.replace(/10⁴/g, '10^{4}');
  res = res.replace(/10³/g, '10^{3}');
  res = res.replace(/10²/g, '10^{2}');
  res = res.replace(/a²/g, 'a^2');
  res = res.replace(/b²/g, 'b^2');
  res = res.replace(/c²/g, 'c^2');
  res = res.replace(/n²/g, 'n^2');
  res = res.replace(/x²/g, 'x^2');
  res = res.replace(/y²/g, 'y^2');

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
  const constraintPrefixRegex = /((\\le|\\ge|≤|≥|<|>|=|không\s*vượt\s*quá|tối\s*đa|nhỏ\s*hơn|lớn\s*hơn|giới\s*hạn|phạm\s*vi)\s*)10([4-9])\b/gi;
  res = res.replace(constraintPrefixRegex, '$110^{$3}');

  const constraint1018Regex = /((\\le|\\ge|≤|≥|<|>|=|không\s*vượt\s*quá|tối\s*đa|nhỏ\s*hơn|lớn\s*hơn|giới\s*hạn|phạm\s*vi)\s*)1018\b/gi;
  res = res.replace(constraint1018Regex, '$110^{18}');

  res = res.replace(/10\^(\d+)/g, '10^{$1}');

  // Delimit standalone powers like "giới hạn 10^{9}" as "$10^{9}$" when not part of an operator expression
  res = res.replace(
    /(^|[\s(,;:])(10\^\{\d+\})(?=[\s).,;:]|$)/g,
    (match, lead, pow, offset, fullStr) => {
      const before = fullStr.slice(Math.max(0, offset - 12), offset + lead.length);
      const after = fullStr.slice(offset + match.length, offset + match.length + 12);
      if (/(?:\\le|\\ge|\\ne|\\neq|\\times|\\cdot|[<>=+\-*/])\s*$/.test(before)) return match;
      if (/^\s*(?:\\le|\\ge|\\ne|\\neq|\\times|\\cdot|[<>=+\-*/])/.test(after)) return match;
      return `${lead}$${pow}$`;
    }
  );

  return res;
}

/**
 * Standardize mathematical and Vietnamese typography to KaTeX / Markdown
 * while preserving existing `$...$` / `$$...$$` segments untouched.
 */
function normalizeMath(text) {
  if (!text) return '';
  const cleaned = normalizeExamText(String(text));
  const parts = cleaned.split(/(\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/g);
  return parts
    .map((part, idx) => (idx % 2 === 1 ? part : normalizeMathSegment(part)))
    .join('');
}

/**
 * Format mathematical inequalities and variable constraints into KaTeX ($ ... $)
 * Fixes the broken character class `[\\le|\\ge|...]` by using proper alternation `(?:\\le|\\ge|...)`
 * and skips regions already wrapped in `$...$` / `$$...$$`.
 */
function formatMathInText(text) {
  if (!text) return '';
  // Split around existing $...$ or $$...$$ math blocks so we never double-wrap existing KaTeX
  const parts = String(text).split(/(\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/g);
  const mathOperatorRe = /(?:\\le|\\ge|\\ne|\\neq|\\times|\\cdot|\\lt|\\gt|<|>|=)/;
  const exprRe = /(?:^|(?<=\s))([a-zA-Z0-9_|[\],^\\{}]+(?:\s*(?:\\le|\\ge|\\ne|\\neq|\\times|\\cdot|<|>|=|\+|-|\*|\/)\s*[a-zA-Z0-9_|[\],^\\{}]+)+)(?=\s|[.,;:]|$)/g;

  return parts
    .map((part, idx) => {
      if (idx % 2 === 1) return part; // Already inside $...$ or $$...$$
      return part.replace(exprRe, (m, expr) => {
        if (expr.startsWith('$') || !mathOperatorRe.test(expr)) return m;
        return `$${expr.trim()}$`;
      });
    })
    .join('');
}

/**
 * Extract HTML tables from mammoth HTML output (fallback for legacy .doc)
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
        const text = cMatch[1]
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

function findPdftotextCommand() {
  if (process.env.PDFTOTEXT_PATH && fs.existsSync(process.env.PDFTOTEXT_PATH)) {
    return process.env.PDFTOTEXT_PATH;
  }
  return 'pdftotext';
}

// ============================================================================
// TABLE CLASSIFIERS (OVERVIEW / SAMPLE / SUBTASK)
// ============================================================================

function isOverviewTableRows(table) {
  if (!Array.isArray(table) || table.length < 2) return false;
  const headerRow = table[0].map(c => String(c || '').toLowerCase().trim());
  if (headerRow.length < 3) return false;

  const hasOrderOrTitle = headerRow.some(c =>
    c.includes('bài') || c.includes('tên bài') || c.includes('tên đề') || c.includes('stt') || c === '#'
  );
  const hasMetaCol = headerRow.some(c =>
    c.includes('file ct') || c.includes('chương trình') || c.includes('mã nguồn') ||
    c.includes('điểm') || c.includes('thời gian') || c.includes('giới hạn') ||
    c.includes('input') || c.includes('output') || c.includes('file vào') || c.includes('file ra') ||
    c.includes('dữ liệu vào') || c.includes('kết quả')
  );
  if (!hasOrderOrTitle || !hasMetaCol) return false;

  // Verify at least one data row looks like an overview row (has problem number/title/code)
  let validDataRows = 0;
  for (let r = 1; r < table.length; r++) {
    const row = table[r];
    if (row.length >= 3 && /\d+/.test(String(row[0] || ''))) {
      validDataRows++;
    }
  }
  return validDataRows > 0;
}

function isSampleTableRows(table) {
  if (!Array.isArray(table) || table.length < 2) return false;
  if (isOverviewTableRows(table)) return false;
  const headerRow = table[0].map(c => String(c || '').toUpperCase().trim());
  const hasInp = headerRow.some(c =>
    c.includes('.INP') || c.includes('INPUT') || c.includes('DỮ LIỆU VÀO') ||
    c.includes('ĐẦU VÀO') || c === 'VÀO' || /^VÀO\b/.test(c)
  );
  const hasOut = headerRow.some(c =>
    c.includes('.OUT') || c.includes('OUTPUT') || c.includes('KẾT QUẢ') ||
    c.includes('DỮ LIỆU RA') || c.includes('ĐẦU RA') || c === 'RA' || /^RA\b/.test(c)
  );
  return hasInp && hasOut;
}

function extractSamplesFromTableRows(table) {
  if (!Array.isArray(table) || table.length < 2) return [];
  const headerRow = table[0].map(c => String(c || '').toUpperCase().trim());
  const colInp = headerRow.findIndex(c =>
    c.includes('.INP') || c.includes('INPUT') || c.includes('DỮ LIỆU VÀO') ||
    c.includes('ĐẦU VÀO') || c === 'VÀO' || /^VÀO\b/.test(c)
  );
  const colOut = headerRow.findIndex(c =>
    c.includes('.OUT') || c.includes('OUTPUT') || c.includes('KẾT QUẢ') ||
    c.includes('DỮ LIỆU RA') || c.includes('ĐẦU RA') || c === 'RA' || /^RA\b/.test(c)
  );
  const colExp = headerRow.findIndex(c =>
    c.includes('GIẢI THÍCH') || c.includes('GHI CHÚ') || c.includes('EXPLANATION')
  );

  const samples = [];
  for (let r = 1; r < table.length; r++) {
    const row = table[r];
    if (row.length < 2) continue;
    const inp = colInp !== -1 ? row[colInp] : row[0];
    const out = colOut !== -1 ? row[colOut] : row[1];
    const exp = colExp !== -1 ? (row[colExp] || '') : (row[2] || '');
    if ((inp && inp.trim()) || (out && out.trim())) {
      samples.push({
        input: String(inp || '').trim(),
        output: String(out || '').trim(),
        explanation: String(exp || '').trim()
      });
    }
  }
  return samples;
}

function isSubtaskTableRows(table) {
  if (!Array.isArray(table) || table.length < 2) return false;
  if (isOverviewTableRows(table) || isSampleTableRows(table)) return false;
  const header = table[0].map(c => String(c || '').toLowerCase()).join(' ');
  return header.includes('subtask') || (header.includes('điểm') && (header.includes('giới hạn') || header.includes('ràng buộc') || header.includes('điều kiện')));
}

function formatSubtaskTableToLines(table) {
  const lines = ['Subtasks:'];
  const headerRow = table[0].map(c => String(c || '').toLowerCase());
  const colName = headerRow.findIndex(c => c.includes('subtask') || c.includes('stt'));
  const colWeight = headerRow.findIndex(c => c.includes('điểm') || c.includes('%') || c.includes('tỉ lệ') || c.includes('phân bổ'));
  const colCond = headerRow.findIndex(c => c.includes('giới hạn') || c.includes('ràng buộc') || c.includes('điều kiện') || c.includes('mô tả'));

  for (let r = 1; r < table.length; r++) {
    const row = table[r];
    const nameRaw = colName !== -1 ? row[colName] : `Subtask ${r}`;
    const name = /subtask/i.test(nameRaw) ? nameRaw : `Subtask ${nameRaw || r}`;
    const weight = colWeight !== -1 ? row[colWeight] : '';
    const cond = colCond !== -1 ? row[colCond] : row.slice(1).join(' ');
    const weightPart = weight ? ` (${weight.replace(/\s+/g, ' ').trim()})` : '';
    lines.push(`${name.trim()}${weightPart}: ${String(cond || '').replace(/\s+/g, ' ').trim()}`);
  }
  return lines.join('\n');
}

// ============================================================================
// RAW EXTRACTION PIPELINE (DOCX ZIP XML -> PDFJS COORDS -> FALLBACKS)
// ============================================================================

async function extractRawData(options = {}) {
  const { filePath, buffer, rawText, fileName = '' } = options;

  if (rawText && typeof rawText === 'string') {
    let text = normalizeExamText(rawText);
    text = text.replace(/([a-zA-ZÀ-ỹ0-9]+)-\r?\n\s*([a-zA-ZÀ-ỹ0-9]+)/g, '$1$2');
    return { text, html: '', tables: [], blocks: null, source: 'text', spaceMap: null };
  }

  const effectiveName = fileName || (filePath ? path.basename(filePath) : '');
  const ext = path.extname(effectiveName).toLowerCase();
  const fileBuf = buffer || (filePath && fs.existsSync(filePath) ? fs.readFileSync(filePath) : null);

  if (!fileBuf) {
    return { text: '', html: '', tables: [], blocks: null, source: 'none', spaceMap: null };
  }

  // 1. DOCX: Direct ZIP word/document.xml Parser (OMML + vertAlign + exact block order)
  if (ext === '.docx' && JSZip) {
    try {
      const blocks = await extractDocxBlocks(fileBuf);
      if (blocks && blocks.length > 0) {
        const tables = blocks.filter(b => b.type === 'table').map(b => b.rows);
        const textLines = [];
        for (const blk of blocks) {
          if (blk.type === 'paragraph') {
            textLines.push(blk.text);
          } else if (blk.type === 'table') {
            if (!isOverviewTableRows(blk.rows)) {
              for (const row of blk.rows) {
                textLines.push(row.join('\t'));
              }
            }
          }
        }
        return {
          text: textLines.join('\n'),
          html: '',
          tables,
          blocks,
          source: 'docx-xml',
          spaceMap: null
        };
      }
    } catch (e) {
      console.warn('[DocxXmlParser warning]:', e.message);
    }
  }

  // 1b. Legacy .doc / fallback mammoth
  if ((ext === '.docx' || ext === '.doc') && mammoth) {
    try {
      const [htmlRes, rawRes] = await Promise.all([
        mammoth.convertToHtml({ buffer: fileBuf }),
        mammoth.extractRawText({ buffer: fileBuf })
      ]);
      const html = htmlRes?.value || '';
      const text = normalizeExamText(rawRes?.value || '');
      const tables = parseHtmlTables(html);
      return { text, html, tables, blocks: null, source: 'docx', spaceMap: null };
    } catch (e) {
      console.warn('Mammoth docx parse error:', e.message);
    }
  }

  // 2. PDF: Coordinate (x, y) extractor using pdfjs-dist (ZERO external binaries!)
  if (ext === '.pdf') {
    let rawPdfText = '';
    let plainPdfText = '';

    // Primary: pure-JS pdfjs-dist coordinate extractor
    const pdfjsRes = await extractPdfWithPdfjs(fileBuf);
    if (pdfjsRes && pdfjsRes.layoutText && pdfjsRes.layoutText.trim().length >= 50) {
      rawPdfText = pdfjsRes.layoutText;
      plainPdfText = pdfjsRes.plainText || '';
    }

    // Secondary fallback: pdftotext -layout (only if pdfjs failed AND user configured PDFTOTEXT_PATH)
    if ((!rawPdfText || rawPdfText.trim().length < 50) && process.env.PDFTOTEXT_PATH) {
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
          } catch {}
        }
      } finally {
        if (tempPdfFile && fs.existsSync(tempPdfFile)) {
          try { fs.unlinkSync(tempPdfFile); } catch {}
        }
      }
    }

    // Tertiary fallback: pdf-parse library (also helps build spaceMap)
    if (PDFParse && (!rawPdfText || rawPdfText.trim().length < 50 || !plainPdfText)) {
      let parser = null;
      try {
        if (typeof PDFParse === 'function' && PDFParse.prototype && PDFParse.prototype.getText) {
          parser = new PDFParse({ data: fileBuf });
          const res = await parser.getText();
          if (res?.text) plainPdfText = plainPdfText || res.text;
        } else if (typeof PDFParse === 'function') {
          const res = await PDFParse(fileBuf);
          if (res?.text) plainPdfText = plainPdfText || res.text;
        }
      } catch {
        // Ignore invalid/scanned PDF warnings cleanly
      } finally {
        if (parser && typeof parser.destroy === 'function') {
          try { await parser.destroy(); } catch {}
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

    if (!rawPdfText || rawPdfText.trim().length < 50) {
      const err = new Error('PDF_NO_TEXT: không đọc được chữ, có thể là PDF scan');
      err.code = 'PDF_NO_TEXT';
      throw err;
    }

    let cleanText = normalizeExamText(rawPdfText.replace(/\f/g, '\n'));
    cleanText = cleanText.replace(/([a-zA-ZÀ-ỹ0-9]+)-\n\s*([a-zA-ZÀ-ỹ0-9]+)/g, '$1$2');
    cleanText = cleanText.replace(/^[ \t]{30,}\d{1,3}[ \t]*$/gm, '');
    cleanText = cleanText.replace(/^\s*--\s*\d+\s*of\s*\d+\s*--\s*$/gim, '');

    return { text: cleanText, html: '', tables: [], blocks: null, source: 'pdf', spaceMap };
  }

  // 3. Plain text / Markdown
  const text = normalizeExamText(fileBuf.toString('utf8'));
  return { text, html: '', tables: [], blocks: null, source: 'text', spaceMap: null };
}

async function extractRawText(options = {}) {
  const data = await extractRawData(options);
  return data.text;
}

// ============================================================================
// CONSTRAINTS EXTRACTION (TIME LIMIT, MEMORY LIMIT, IO MODE / FREOPEN)
// ============================================================================

function parseDurationToMs(valStr, unitStr) {
  const num = parseFloat(String(valStr || '').replace(',', '.'));
  if (!Number.isFinite(num) || num <= 0) return null;
  const u = String(unitStr || '').toLowerCase().trim();
  const ms = (u === 'ms' || u.startsWith('mili')) ? Math.round(num) : Math.round(num * 1000);
  if (ms < 50 || ms > 60000) return null;
  return ms;
}

function parseMemoryToMb(valStr, unitStr) {
  const num = parseFloat(String(valStr || '').replace(',', '.'));
  if (!Number.isFinite(num) || num <= 0) return null;
  const u = String(unitStr || '').toUpperCase().trim();
  let mb = num;
  if (u.startsWith('G')) mb = num * 1024;
  else if (u.startsWith('K')) mb = num / 1024;
  mb = Math.round(mb);
  if (mb < 8 || mb > 4096) return null;
  return mb;
}

function extractConstraintsFromText(text, overviewMeta = {}) {
  let timeLimit = overviewMeta.timeLimit || null;
  let timeLimitDetected = Boolean(overviewMeta.timeLimit);
  let memoryLimit = overviewMeta.memoryLimit || null;
  let memoryLimitDetected = Boolean(overviewMeta.memoryLimit);

  if (!timeLimit && text) {
    const tMatch = text.match(
      /(?:Thời\s*gian(?:\s*chạy|\s*giới\s*hạn)?|Giới\s*hạn\s*thời\s*gian|Time\s*limit)\s*[:\-–—]?\s*(\d+(?:[.,]\d+)?)\s*(giây|seconds?|secs?|ms|s)\b/i
    );
    if (tMatch) {
      const parsed = parseDurationToMs(tMatch[1], tMatch[2]);
      if (parsed) {
        timeLimit = parsed;
        timeLimitDetected = true;
      }
    }
  }

  if (!memoryLimit && text) {
    const mMatch = text.match(
      /(?:Bộ\s*nhớ(?:\s*tối\s*đa)?|Giới\s*hạn\s*bộ\s*nhớ|Memory\s*limit)\s*[:\-–—]?\s*(\d+(?:[.,]\d+)?)\s*(GB|MB|KB)\b/i
    );
    if (mMatch) {
      const parsed = parseMemoryToMb(mMatch[1], mMatch[2]);
      if (parsed) {
        memoryLimit = parsed;
        memoryLimitDetected = true;
      }
    }
  }

  const inpFileMatch = text ? text.match(/\b([A-Za-z0-9_]+)\.INP\b/i) : null;
  const outFileMatch = text ? text.match(/\b([A-Za-z0-9_]+)\.OUT\b/i) : null;
  const mentionsFreopen = Boolean(
    overviewMeta.inputFile ||
    overviewMeta.outputFile ||
    inpFileMatch ||
    outFileMatch ||
    (text && /\bfreopen\b/i.test(text))
  );
  const explicitlyStdio = Boolean(
    !mentionsFreopen &&
    text &&
    /(?:nhập\s*(?:từ\s*)?bàn\s*phím|luồng\s*vào\s*chuẩn|\bstdin\b|standard\s*input)/i.test(text)
  );

  const requireFreopen = mentionsFreopen && !explicitlyStdio;
  const ioMode = requireFreopen ? 'file' : 'stdio';

  return {
    timeLimit: timeLimit || 1000,
    timeLimitDetected,
    memoryLimit: memoryLimit || 256,
    memoryLimitDetected,
    ioMode,
    requireFreopen,
    detectedInputFile: overviewMeta.inputFile || (inpFileMatch ? `${inpFileMatch[1].toUpperCase()}.INP` : null),
    detectedOutputFile: overviewMeta.outputFile || (outFileMatch ? `${outFileMatch[1].toUpperCase()}.OUT` : null)
  };
}

// ============================================================================
// OVERVIEW TABLE PARSER
// ============================================================================

function parseOverviewTable(normalizedText, tables = []) {
  const map = new Map();

  // 1. Parse from structured tables first (100% accurate for Word .docx)
  for (const table of tables) {
    if (!isOverviewTableRows(table)) continue;
    const headerRow = table[0].map(c => String(c || '').toLowerCase().trim());

    const colOrder = headerRow.findIndex(c => c.includes('bài') || c.includes('stt') || c === '#');
    const colTitle = headerRow.findIndex(c => c.includes('tên bài') || c.includes('tên đề'));
    const colSource = headerRow.findIndex(c => c.includes('file ct') || c.includes('chương trình') || c.includes('mã nguồn') || c.includes('mã bài'));
    const colInput = headerRow.findIndex(c => c.includes('input') || c.includes('dữ liệu vào') || c.includes('file vào'));
    const colOutput = headerRow.findIndex(c => c.includes('output') || c.includes('kết quả') || c.includes('file ra'));
    const colPoints = headerRow.findIndex(c => c.includes('điểm'));
    const colTime = headerRow.findIndex(c => c.includes('thời gian') || c.includes('time'));
    const colMem = headerRow.findIndex(c => c.includes('bộ nhớ') || c.includes('memory'));

    for (let r = 1; r < table.length; r++) {
      const row = table[r];
      if (row.length < 3) continue;
      const orderStr = colOrder !== -1 ? row[colOrder] : row[0];
      const numMatch = String(orderStr || '').match(/(\d+)/);
      if (!numMatch) continue;
      const order = parseInt(numMatch[1], 10);
      const title = (colTitle !== -1 ? row[colTitle] : (colSource !== 1 ? row[1] : '') || '').trim();
      const source = (colSource !== -1 ? row[colSource] : '').trim();
      const input = (colInput !== -1 ? row[colInput] : '').trim();
      const output = (colOutput !== -1 ? row[colOutput] : '').trim();
      const rawPoints = colPoints !== -1 && row[colPoints] ? parseFloat(String(row[colPoints]).replace(',', '.')) : undefined;
      const points = (rawPoints !== undefined && !Number.isNaN(rawPoints)) ? rawPoints : undefined;

      let timeLimit;
      if (colTime !== -1 && row[colTime]) {
        const tm = String(row[colTime]).match(/(\d+(?:[.,]\d+)?)\s*(giây|ms|s)?/i);
        if (tm) timeLimit = parseDurationToMs(tm[1], tm[2] || 's');
      }
      let memoryLimit;
      if (colMem !== -1 && row[colMem]) {
        const mm = String(row[colMem]).match(/(\d+(?:[.,]\d+)?)\s*(GB|MB|KB)?/i);
        if (mm) memoryLimit = parseMemoryToMb(mm[1], mm[2] || 'MB');
      }

      let code = '';
      if (source) code = source.replace(/\.[a-zA-Z0-9*]+$/i, '').toUpperCase();
      else if (input && /\.INP$/i.test(input)) code = input.replace(/\.[a-zA-Z0-9*]+$/i, '').toUpperCase();
      else if (row[1] && /^[A-Z0-9_]{2,20}$/.test(row[1].trim())) code = row[1].trim().toUpperCase();
      else code = `BAI${order}`;

      map.set(order, {
        order,
        title: title && title.toUpperCase() !== code ? title : '',
        code,
        sourceFile: source,
        inputFile: input || (code && !/^BAI\d+$/.test(code) ? `${code}.INP` : ''),
        outputFile: output || (code && !/^BAI\d+$/.test(code) ? `${code}.OUT` : ''),
        points,
        ...(timeLimit ? { timeLimit } : {}),
        ...(memoryLimit ? { memoryLimit } : {})
      });
    }
  }

  if (map.size > 0) return map;

  // 2. Fallback: Parse single-line overview table from raw text
  const overviewRegex = /(?:^|\n)[ \t]*(\d+)[ \t]+([^\n\r]*?)[ \t]+([A-Za-z0-9_]+)\.(?:\*|CPP|PAS|PY)[ \t]+([A-Za-z0-9_]+)\.INP[ \t]+([A-Za-z0-9_]+)\.OUT(?:[ \t]+([\d,.]+))?/gi;
  let match;
  while ((match = overviewRegex.exec(normalizedText)) !== null) {
    const num = parseInt(match[1], 10);
    const code = match[3].trim().toUpperCase();
    const rawPoints = match[6] ? parseFloat(match[6].replace(',', '.')) : undefined;
    const points = (rawPoints !== undefined && !Number.isNaN(rawPoints)) ? rawPoints : undefined;
    map.set(num, {
      order: num,
      title: match[2].trim(),
      code,
      sourceFile: `${code}.CPP`,
      inputFile: `${match[4].trim().toUpperCase()}.INP`,
      outputFile: `${match[5].trim().toUpperCase()}.OUT`,
      points
    });
  }

  return map;
}

// ============================================================================
// SAMPLE TESTS EXTRACTION (SCOPED TABLES + LAYOUT TEXT)
// ============================================================================

function findSampleTableForProblem(tables, code, inputFile, outputFile, isScopedToProblem = false) {
  const normInp = (inputFile || '').toUpperCase();
  const normOut = (outputFile || '').toUpperCase();
  const normCode = (code || '').toUpperCase();

  for (const table of tables) {
    if (!isSampleTableRows(table)) continue;
    const headerRow = table[0].map(c => String(c || '').toUpperCase());

    const matchesThisProblem = isScopedToProblem || headerRow.some(c =>
      (normInp && c.includes(normInp)) ||
      (normOut && c.includes(normOut)) ||
      (normCode && !/^BAI\d+$/.test(normCode) && c.includes(normCode))
    );

    if (matchesThisProblem) {
      const samples = extractSamplesFromTableRows(table);
      if (samples.length > 0) return samples;
    }
  }
  return [];
}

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

function parseSampleTestsFromText(exampleText, probCode, spaceMap = null) {
  if (!exampleText || !exampleText.trim()) return [];
  const samples = [];
  const lines = exampleText.split(/\r?\n/).map(l => l.trimEnd());

  const headerIdx = lines.findIndex(l =>
    /(?:\.INP\b|INP\b|Dữ\s*liệu\s*vào|Đầu\s*vào|Input)/i.test(l)
  );
  if (headerIdx === -1) return samples;

  const headerLine = lines[headerIdx];
  const tableLines = lines.slice(headerIdx + 1);

  const inpMatch = headerLine.match(/(?:[A-Za-z0-9_]+\.INP\b|\.INP\b|Dữ\s*liệu\s*vào|Đầu\s*vào|Input)/i);
  const outMatch = headerLine.match(/(?:[A-Za-z0-9_]+\.OUT\b|\.OUT\b|Kết\s*quả|Dữ\s*liệu\s*ra|Đầu\s*ra|Output)/i);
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
    outColIdx = detectColumnSplitIndex(tableLines);
  }

  let currentInput = [];
  let currentOutput = [];
  let currentExplanation = [];
  let prevLineHadOut = false;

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
      prevLineHadOut = false;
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

    if (/^[ \t]{30,}\d{1,3}[ \t]*$/.test(line)) continue;
    if (/^(?:###?\s*)?(?:Subtask|Bài|Câu|Problem|Ràng\s*buộc|Giới\s*hạn)/i.test(line.trim())) {
      break;
    }
    if (/^[=\-–—\s]{3,}$/.test(line.trim()) || /^(?:Ví\s*dụ|Example)\s*\d+/i.test(line.trim())) {
      pushCurrentSample();
      continue;
    }

    if (outColIdx > 0) {
      let partInp = line.slice(0, outColIdx).trim();
      const partOut = expColIdx > 0
        ? line.slice(outColIdx, expColIdx).trim()
        : (line.length >= outColIdx ? line.slice(outColIdx).trim() : '');
      const partExp = expColIdx > 0 ? line.slice(expColIdx).trim() : '';

      if (spaceMap && partInp) {
        const key = partInp.replace(/\s+/g, '');
        if (spaceMap.has(key)) partInp = spaceMap.get(key);
      }

      // Preserve multi-line output when partInp === '' && partOut !== '';
      // start a new sample only when BOTH new input and new output appear after a prior complete sample
      if (partInp !== '' && partOut !== '' && currentInput.length > 0 && currentOutput.length > 0 && !prevLineHadOut) {
        pushCurrentSample();
      }

      if (partInp) currentInput.push(partInp);
      if (partOut) currentOutput.push(partOut);
      if (partExp) currentExplanation.push(partExp);
      prevLineHadOut = Boolean(partOut);
    } else {
      const parts = line.trim().split(/\s{2,}|\t+|\|/);
      if (parts.length >= 2) {
        if (currentInput.length > 0 && currentOutput.length > 0 && !prevLineHadOut) {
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
        prevLineHadOut = Boolean(parts[1].trim());
      } else if (parts.length === 1 && line.trim()) {
        const trimmedSingle = line.trim();
        // Skip stacked column header lines (e.g. TONG.OUT / Giải thích on separate lines)
        if (/^(?:[A-Za-z0-9_]+\.(?:INP|OUT)|Output|Dữ\s*liệu\s*ra|Kết\s*quả|Giải\s*thích|Ghi\s*chú|Explanation)$/i.test(trimmedSingle)) {
          continue;
        }
        let pInp = trimmedSingle;
        if (spaceMap && currentOutput.length === 0) {
          const key = pInp.replace(/\s+/g, '');
          if (spaceMap.has(key)) pInp = spaceMap.get(key);
        }
        if (currentOutput.length === 0) {
          currentInput.push(pInp);
        } else {
          currentExplanation.push(pInp);
        }
        prevLineHadOut = false;
      }
    }
  }

  pushCurrentSample();

  // If a single sample swallowed both input and output with empty output, attempt line-pair split
  if (samples.length === 1 && !samples[0].output && samples[0].input) {
    const rawLines = samples[0].input
      .split('\n')
      .map(l => l.trim())
      .filter(Boolean);
    if (rawLines.length >= 2 && rawLines.length % 2 === 0) {
      samples.length = 0;
      for (let i = 0; i < rawLines.length; i += 2) {
        samples.push({
          input: rawLines[i],
          output: rawLines[i + 1],
          explanation: ''
        });
      }
    } else if (rawLines.length >= 2) {
      samples[0] = {
        input: rawLines.slice(0, -1).join('\n'),
        output: rawLines[rawLines.length - 1],
        explanation: samples[0].explanation || ''
      };
    }
  }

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

// ============================================================================
// SUBTASKS & MARKDOWN FORMATTER
// ============================================================================

function parseSubtasks(rawSubtasksText, totalProblemPoints = 5.0) {
  if (!rawSubtasksText || !rawSubtasksText.trim()) {
    return { markdown: '', structured: [] };
  }

  const lines = rawSubtasksText.split('\n')
    .map(l => l.trim())
    .filter(l => l && !/^(?:Subtasks?|Giới\s*hạn|Ràng\s*buộc)[\s.:]*$/i.test(l));

  const items = [];
  let currentItem = null;

  for (const line of lines) {
    const mStandard = line.match(/^Subtask\s*(\d+|[IVX]+)\s*(?:\(([^)]+)\))?[\s.:\-–—]*(.*)/i);
    const mBullet = line.match(/^[•\-*]?\s*(?:Có\s*)?(\d+(?:[,.]\d+)?\s*%(?:\s*số\s*(?:điểm|test))?(?:\s*tương\s*ứng)?(?:[^\n:]*?))(?:\s*[:\-–—]|\s+có\s+|\s+với\s+)(.*)/i);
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
        text: line.replace(/^[•\-*]\s*/, '').trim()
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
      const pMatch = item.weightStr.match(/(\d+(?:[,.]\d+)?)\s*%/);
      if (pMatch) {
        percent = parseFloat(pMatch[1].replace(',', '.'));
        points = +(totalProblemPoints * (percent / 100)).toFixed(2);
      }
      const ptMatch = item.weightStr.match(/(\d+(?:[,.]\d+)?)\s*(?:điểm|đ|pts?)/i);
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
      points,
      weight: item.weightStr || (percent ? `${percent}%` : ''),
      constraints: cleanConstraints
    };
  });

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

function sanitizeParsedMarkdownText(raw) {
  if (!raw) return '';
  return String(raw)
    // Replace private-use-area tofu glyphs (e.g. \ue12c) with clean list bullets
    .replace(/[\uE000-\uF8FF]/g, '•')
    // Drop standalone PDF page numbers and stray punctuation lines
    .replace(/^[ \t]*\d{1,3}[ \t]*$/gm, '')
    .replace(/^[ \t]*[.,;][ \t]*$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function formatDescriptionMarkdown(desc, subtasksMd, samples, meta) {
  let md = sanitizeParsedMarkdownText(desc);

  md = md.replace(/(?:^|\n)\s*(?:###?\s*)?Yêu\s*cầu\s*:\s*/gi, '\n\n### Yêu cầu\n');
  md = md.replace(/(?:^|\n)\s*(?:###?\s*)?(?:Input|Dữ\s*liệu\s*vào)\s*:\s*/gi, '\n\n### Dữ liệu vào\n');
  md = md.replace(/(?:^|\n)\s*(?:###?\s*)?(?:Output|Dữ\s*liệu\s*ra|Kết\s*quả)\s*:\s*/gi, '\n\n### Dữ liệu ra\n');

  if (subtasksMd && subtasksMd.trim()) {
    md += '\n\n### Ràng buộc & Subtasks\n\n' + sanitizeParsedMarkdownText(subtasksMd);
  }

  if (samples && samples.length > 0) {
    md += '\n\n### Ví dụ\n';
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

// ============================================================================
// PROBLEM HEADER DETECTION & FALSE-SPLIT PREVENTION
// ============================================================================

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

function isDescriptionOpening(str) {
  if (!str) return false;
  const s = str.trim();
  if (s.length > 55) return true;
  return /^(?:Cho\b|Xét\b|Một\b|Biết\b|Có\b|Hãy\b|Tìm\b|Trong\b|Để\b|Bạn\b|Giả\s*sử\b|Viết\s*chương\s*trình\b|Nhập\s*vào\b)/i.test(s);
}

/**
 * Determine if a standalone line is a genuine problem header (not prose like "xem lại Bài 1 để...")
 */
function extractProblemHeader(line, blockMeta = null) {
  if (!line) return null;
  const trimmed = line.trim();
  if (!trimmed) return null;

  // Must start at the very beginning of the line with Bài / Câu / Problem
  const m = trimmed.match(/^(?:###?\s*)?(Bài|Câu|Problem)\s*([0-9]+|[IVXLCDM]+)\b(.*)$/i);
  if (!m) return null;

  const rawNum = m[2];
  // Reject bogus single Roman letters like "Bài tập" or "Bài mới" (already guarded by \b and Roman set)
  if (!/^\d+$/.test(rawNum) && !/^(?:I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)$/i.test(rawNum)) {
    return null;
  }

  let tail = (m[3] || '').trim();
  const hasExplicitDelimiter = /^[.:\-–—(]/.test(tail) || tail === '' || Boolean(blockMeta && (blockMeta.isHeading || blockMeta.isBold));

  // If no punctuation delimiter (e.g. "Bài 1 có thể giải bằng..." or "Bài 1 ở trên"), reject as prose!
  if (!hasExplicitDelimiter) {
    // Allow "Bài 1 TÍNH TỔNG" only if tail is short UPPERCASE or contains "(X điểm)"
    const looksLikeUppercaseTitle = tail.length <= 45 && tail === tail.toUpperCase() && /[A-ZĐÀ-Ỹ]/.test(tail);
    const hasScoreParen = /\([\d,.]+\s*(?:điểm|đ|pts?)\)/i.test(tail);
    if (!looksLikeUppercaseTitle && !hasScoreParen) {
      return null;
    }
  }

  // Reject narrative continuation immediately after comma/semicolon (e.g. "Bài 1, ta dễ thấy...")
  if (/^[,;]/.test(tail)) {
    return null;
  }

  const order = romanToInt(rawNum);
  let points;
  const ptMatch = tail.match(/\(([\d,.]+)\s*(?:điểm|đ|pts?)\)/i);
  if (ptMatch) {
    points = parseFloat(ptMatch[1].replace(',', '.'));
    tail = tail.replace(/\(([\d,.]+)\s*(?:điểm|đ|pts?)\)/i, '').trim();
  }

  const rest = tail.replace(/^[.:\-–—\s]+/, '').trim();
  let isInlineDesc = false;
  let title = rest;
  if (!title || isDescriptionOpening(title)) {
    isInlineDesc = Boolean(title && isDescriptionOpening(title));
    title = `Bài ${order}`;
  }

  return {
    order,
    title,
    points: (points !== undefined && !Number.isNaN(points)) ? points : undefined,
    isInlineDesc,
    descLine: isInlineDesc ? rest : ''
  };
}

/**
 * Only split glued headers after terminal punctuation (e.g. `"...NamL17”.Câu 1: Tìm cặp số"`),
 * NEVER splitting narrative prose references like `"như Bài 1"` or `"xem lại Câu 2"`!
 */
function separateGluedProblemHeaders(text) {
  if (!text) return '';
  return text.replace(
    /([”"’.?!;])\s*(?=(?:Bài|Câu|Problem)\s*(?:[0-9]+|[IVX]+)\s*(?:[:.\-–—]\s*\S|\([\d,.]+\s*(?:điểm|đ|pts?)\)))/gi,
    '$1\n\n'
  );
}

// ============================================================================
// SINGLE PROBLEM CONTENT PARSER (+ LIMITS + WARNINGS + CONFIDENCE)
// ============================================================================

function parseProblemContent(block, meta = {}, docTables = []) {
  let text = block;

  const parsedHeader = extractProblemHeader(text.split(/\r?\n/)[0] || '');

  let order = meta.order;
  if (!order && parsedHeader) order = parsedHeader.order;
  order = order || 1;

  const rawTitle = meta.title || (parsedHeader ? parsedHeader.title : `Bài ${order}`);
  let points = meta.points;
  if (points === undefined && parsedHeader) points = parsedHeader.points;
  points = (points !== undefined && !Number.isNaN(points)) ? points : 5.0;

  // Strip header line
  text = text.replace(/^[^\n]*\n?/, '').trim();

  const isInline = meta.isInlineDesc !== undefined ? meta.isInlineDesc : Boolean(parsedHeader?.isInlineDesc);
  const descLine = meta.descLine !== undefined ? meta.descLine : (parsedHeader?.descLine || '');
  if (isInline && descLine) {
    text = descLine + '\n' + text;
  }

  // Extract timeLimit, memoryLimit, ioMode, requireFreopen
  const constraints = extractConstraintsFromText(text, meta);

  // Detect code
  let detectedCode = meta.code;
  let codeWasFallback = false;
  if (!detectedCode) {
    const inpMatch = text.match(/\b([A-Za-z0-9_]+)\.INP\b/i);
    if (inpMatch) {
      detectedCode = inpMatch[1].toUpperCase();
    } else {
      detectedCode = `BAI${order}`;
      codeWasFallback = true;
    }
  }

  const inputFile = meta.inputFile || constraints.detectedInputFile || (constraints.requireFreopen ? `${detectedCode}.INP` : 'stdin');
  const outputFile = meta.outputFile || constraints.detectedOutputFile || (constraints.requireFreopen ? `${detectedCode}.OUT` : 'stdout');

  // Append scoped subtask tables (from DOCX ordered blocks) if present
  const scopedTables = Array.isArray(meta.scopedTables) ? meta.scopedTables : [];
  let extraSubtaskText = '';
  for (const tbl of scopedTables) {
    if (isSubtaskTableRows(tbl)) {
      extraSubtaskText += '\n' + formatSubtaskTableToLines(tbl);
    }
  }

  // Find section indices: Subtasks and Examples
  const subtaskMatch = text.match(/(?:^|[\r\n\f])[ \t]*(?:###?[ \t]*)?(?:Subtasks?(?:\s*\d+)?|Giới\s*hạn|Ràng\s*buộc|Thang\s*điểm|Điểm\s*và\s*thời\s*gian)[ \t]*[:\-–—]?[ \t]*(?:\r?\n|$|\()/i);
  const exampleMatch = text.match(/(?:^|[\r\n\f])[ \t]*(?:###?[ \t]*)?(?:Ví\s*dụ(?:\s*\d+)?|Example(?:\s*\d+)?|Test\s*ví\s*dụ|Sample|Bảng\s*ví\s*dụ)[ \t]*[:\-–—]?[ \t]*(?:\r?\n|$|[A-Za-z0-9_]+\.INP)/i);

  let subtaskIdx = subtaskMatch ? subtaskMatch.index : -1;
  let exampleIdx = exampleMatch ? exampleMatch.index : -1;

  if (exampleIdx === -1 && !codeWasFallback) {
    const inpHeaderRegex = new RegExp(`(?:^|\\n)\\s*${detectedCode}\\.INP\\b`, 'i');
    const inpHeaderMatch = text.match(inpHeaderRegex);
    if (inpHeaderMatch) exampleIdx = inpHeaderMatch.index;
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

  if (extraSubtaskText.trim()) {
    subtaskArea = (subtaskArea ? `${subtaskArea}\n` : '') + extraSubtaskText.trim();
  }

  // Extract structured samples: scoped DOCX tables first -> matching global tables -> text layout
  let samples = [];
  if (scopedTables.length > 0) {
    samples = findSampleTableForProblem(scopedTables, detectedCode, inputFile, outputFile, true);
  }
  if (samples.length === 0 && docTables.length > 0) {
    samples = findSampleTableForProblem(docTables, detectedCode, inputFile, outputFile, false);
  }
  if (samples.length === 0 && exampleArea) {
    samples = parseSampleTestsFromText(exampleArea, detectedCode, meta.spaceMap);
  }

  const { markdown: subtasksMarkdown, structured: structuredSubtasks } = parseSubtasks(subtaskArea, points);

  const markdownDescription = formatDescriptionMarkdown(descriptionArea, subtasksMarkdown, samples, {
    inputFile,
    outputFile
  });

  // Compute warnings & confidence (0..100)
  const warnings = [];
  let confidence = 100;

  if (samples.length === 0) {
    confidence -= 25;
    warnings.push('Chưa trích xuất được bảng ví dụ (Input/Output)');
  } else if (samples.some(s => !s.output || !String(s.output).trim())) {
    confidence -= 10;
    warnings.push('Một số ví dụ chưa tách được phần Output, giáo viên nên kiểm tra lại');
  }
  if (!constraints.timeLimitDetected) {
    confidence -= 10;
    warnings.push('Chưa thấy giới hạn thời gian rõ ràng (đang dùng mặc định 1000ms)');
  }
  if (!constraints.memoryLimitDetected) {
    confidence -= 5;
    warnings.push('Chưa thấy giới hạn bộ nhớ rõ ràng (đang dùng mặc định 256MB)');
  }
  if (descriptionArea.replace(/\s+/g, '').length < 25) {
    confidence -= 20;
    warnings.push('Nội dung đề bài khá ngắn, giáo viên nên kiểm tra lại');
  }
  if (codeWasFallback) {
    confidence -= 10;
    warnings.push(`Chưa phát hiện tên file .INP / mã bài, đang dùng mã tạm ${detectedCode}`);
  }
  if (structuredSubtasks.length === 0) {
    confidence -= 5;
    warnings.push('Chưa phát hiện mục Ràng buộc / Subtasks');
  }
  confidence = Math.max(0, Math.min(100, confidence));

  const freopenLines = constraints.requireFreopen
    ? `    freopen("${inputFile}", "r", stdin);\n    freopen("${outputFile}", "w", stdout);\n`
    : '';

  const sampleCode = `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);
${freopenLines}
    // TODO: Viết thuật toán cho bài ${rawTitle} (${detectedCode}) tại đây
    return 0;
}
`;

  return {
    order,
    code: detectedCode,
    title: rawTitle,
    points,
    timeLimit: constraints.timeLimit,
    memoryLimit: constraints.memoryLimit,
    ioMode: constraints.ioMode,
    requireFreopen: constraints.requireFreopen,
    difficulty: order <= 1 ? 'Dễ' : (order <= 3 ? 'Trung bình' : 'Khó'),
    description: markdownDescription,
    subtasks: structuredSubtasks,
    inputFile,
    outputFile,
    samples,
    sampleCode,
    warnings,
    confidence
  };
}

// ============================================================================
// FULL EXAM PARSER (DOCX ORDERED BLOCKS + TEXT/PDF PATH)
// ============================================================================

function parseContestHeaderMeta(normalizedText) {
  const contest = {
    title: 'KỲ THI CHỌN HỌC SINH GIỎI',
    durationMinutes: 180,
    totalScore: 20,
    examCode: ''
  };

  const titleMatch = normalizedText.match(/(?:KHẢO\s*SÁT\s*CHẤT\s*LƯỢNG[^\n]+|KỲ\s*THI\s*CHỌN\s*HỌC\s*SINH\s*GIỎI[^\n]+|ĐỀ\s*THI\s*HỌC\s*SINH\s*GIỎI[^\n]+|ĐỀ\s*KIỂM\s*TRA[^\n]+|OLYMPIC[^\n]+|TIN\s*HỌC\s*TRẺ[^\n]+)/i);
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

  return contest;
}

/**
 * Strip raw-text Overview Table rows (when source is plain text/PDF) so lines inside it
 * never confuse problem header splitting.
 */
function stripOverviewTableTextSection(text) {
  if (!text) return text;
  // Remove tabular lines directly under "TỔNG QUAN ĐỀ THI" up to the first real "Bài 1..." header
  return text.replace(
    /((?:TỔNG\s*QUAN\s*ĐỀ\s*THI|BẢNG\s*TỔNG\s*QUAN)[\s\S]{0,1200}?)(?=(?:^|\n)\s*(?:###?\s*)?(?:Bài|Câu|Problem)\s*(?:1|I)\b[.:\-–—\s(])/i,
    (match) => {
      // Keep only the heading line itself; blank out table rows that might contain "Bài 1 | ..."
      const firstLine = match.split('\n')[0] || '';
      return `${firstLine}\n\n`;
    }
  );
}

async function parseExam(options = {}) {
  const { text: rawText, tables, blocks = null, source = 'text', spaceMap = null } = await extractRawData(options);
  let normalizedText = normalizeMath(rawText);
  const contest = parseContestHeaderMeta(normalizedText);
  const overviewMap = parseOverviewTable(normalizedText, tables);

  // Fast, exact path for .docx XML ordered blocks (preserves exact paragraph/table ownership!)
  if (Array.isArray(blocks) && blocks.length > 0) {
    const sections = [];
    let currentSection = null;

    for (const blk of blocks) {
      if (blk.type === 'table') {
        if (isOverviewTableRows(blk.rows)) {
          continue; // Never split or duplicate problems from Overview Table!
        }
        if (currentSection) {
          currentSection.tables.push(blk.rows);
          if (!isSampleTableRows(blk.rows) && !isSubtaskTableRows(blk.rows)) {
            currentSection.lines.push(blk.rows.map(r => r.join(' | ')).join('\n'));
          }
        }
        continue;
      }

      const normLine = normalizeMath(blk.text);
      const header = extractProblemHeader(normLine, blk);
      if (header) {
        if (currentSection) sections.push(currentSection);
        currentSection = {
          header,
          lines: [normLine],
          tables: []
        };
      } else if (currentSection) {
        if (/-+\s*(?:HẾT|THE\s*END)\s*-+/i.test(normLine)) {
          continue;
        }
        currentSection.lines.push(normLine);
      }
    }
    if (currentSection) sections.push(currentSection);

    if (sections.length > 0) {
      const problemSplits = sections.map((sec) => {
        const cur = sec.header;
        const ov = overviewMap.get(cur.order) || {};
        const blockText = sec.lines.join('\n').trim();
        const problem = parseProblemContent(
          blockText,
          {
            order: cur.order,
            title: ov.title || cur.title || `Bài ${cur.order}`,
            code: ov.code,
            points: ov.points !== undefined ? ov.points : (cur.points !== undefined ? cur.points : 5.0),
            inputFile: ov.inputFile,
            outputFile: ov.outputFile,
            timeLimit: ov.timeLimit,
            memoryLimit: ov.memoryLimit,
            isInlineDesc: cur.isInlineDesc,
            descLine: cur.descLine,
            scopedTables: sec.tables,
            spaceMap
          },
          tables
        );
        problem.source = source;
        return problem;
      });

      contest.totalScore = problemSplits.reduce((acc, p) => acc + (p.points || 0), 0);
      return { contest, problems: problemSplits, source };
    }
  }

  // Text / PDF path
  normalizedText = separateGluedProblemHeaders(normalizedText);
  const splitSourceText = stripOverviewTableTextSection(normalizedText);

  const lines = splitSourceText.split(/\r?\n/);
  const lineOffsets = [];
  let cursor = 0;
  for (const line of lines) {
    lineOffsets.push(cursor);
    cursor += line.length + 1;
  }

  const indices = [];
  for (let i = 0; i < lines.length; i++) {
    const parsed = extractProblemHeader(lines[i]);
    if (parsed) {
      indices.push({
        order: parsed.order,
        rawTitle: parsed.title,
        points: parsed.points !== undefined ? parsed.points : 5.0,
        isInlineDesc: parsed.isInlineDesc,
        descLine: parsed.descLine,
        index: lineOffsets[i]
      });
    }
  }

  const problemSplits = [];
  for (let i = 0; i < indices.length; i++) {
    const current = indices[i];
    const nextIndex = (i + 1 < indices.length) ? indices[i + 1].index : splitSourceText.length;
    let block = splitSourceText.slice(current.index, nextIndex).trim();

    if (i === indices.length - 1) {
      block = block.replace(/-+\s*(?:HẾT|THE\s*END)\s*-+[\s\S]*$/i, '').trim();
    }

    const ov = overviewMap.get(current.order) || {};
    const problem = parseProblemContent(
      block,
      {
        order: current.order,
        title: ov.title || current.rawTitle || `Bài ${current.order}`,
        code: ov.code,
        points: ov.points !== undefined ? ov.points : current.points,
        inputFile: ov.inputFile,
        outputFile: ov.outputFile,
        timeLimit: ov.timeLimit,
        memoryLimit: ov.memoryLimit,
        isInlineDesc: current.isInlineDesc,
        descLine: current.descLine,
        spaceMap
      },
      tables
    );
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

async function parseSingleProblem(options = {}) {
  const { text: rawText, tables, blocks = null, source = 'text', spaceMap = null } = await extractRawData(options);
  let normalizedText = normalizeMath(rawText);
  normalizedText = separateGluedProblemHeaders(normalizedText);

  if (
    /TỔNG QUAN ĐỀ THI/i.test(normalizedText) ||
    (Array.isArray(blocks) && blocks.length > 0) ||
    normalizedText.split(/\r?\n/).filter(l => Boolean(extractProblemHeader(l))).length > 1
  ) {
    const exam = await parseExam(options);
    if (exam.problems.length > 0) return exam.problems[0];
  }

  const problem = parseProblemContent(normalizedText, { spaceMap }, tables);
  if (problem) problem.source = source;
  return problem;
}

module.exports = {
  extractRawData,
  extractRawText,
  extractDocxBlocks,
  extractPdfWithPdfjs,
  ommlToLatex,
  normalizeMath,
  formatMathInText,
  parseSubtasks,
  parseOverviewTable,
  parseExam,
  parseSingleProblem
};
