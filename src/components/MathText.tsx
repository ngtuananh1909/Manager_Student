import React, { useMemo } from 'react';
import katex from 'katex';
import DOMPurify from 'dompurify';

interface MathTextProps {
  content?: string | null;
  className?: string;
  style?: React.CSSProperties;
}

// Comprehensive Word Symbol / Wingdings Private Use Area (U+F000–U+F0FF) decode table
const WORD_PUA_SYMBOL_MAP: Record<number, string> = {
  // Basic operators & comparisons
  0xf020: ' ',
  0xf021: '!',
  0xf022: '∀',
  0xf024: '∃',
  0xf025: '%',
  0xf026: '&',
  0xf028: '(',
  0xf029: ')',
  0xf02a: '*',
  0xf02b: '+',
  0xf02c: ',',
  0xf02d: '-',
  0xf02e: '.',
  0xf02f: '/',
  0xf03a: ':',
  0xf03b: ';',
  0xf03c: '<',
  0xf03d: '=',
  0xf03e: '>',
  0xf03f: '?',
  0xf040: '≅',
  0xf05b: '[',
  0xf05c: '∴',
  0xf05d: ']',
  0xf05e: '⊥',
  0xf05f: '_',
  0xf07b: '{',
  0xf07c: '|',
  0xf07d: '}',
  0xf07e: '~',

  // Greek uppercase (Symbol font)
  0xf041: 'Α',
  0xf042: 'Β',
  0xf043: 'Χ',
  0xf044: 'Δ',
  0xf045: 'Ε',
  0xf046: 'Φ',
  0xf047: 'Γ',
  0xf048: 'Η',
  0xf049: 'Ι',
  0xf04b: 'Κ',
  0xf04c: 'Λ',
  0xf04d: 'Μ',
  0xf04e: 'Ν',
  0xf04f: 'Ο',
  0xf050: 'Π',
  0xf051: 'Θ',
  0xf052: 'Ρ',
  0xf053: 'Σ',
  0xf054: 'Τ',
  0xf055: 'Υ',
  0xf057: 'Ω',
  0xf058: 'Ξ',
  0xf059: 'Ψ',
  0xf05a: 'Ζ',

  // Greek lowercase (Symbol font)
  0xf061: 'α',
  0xf062: 'β',
  0xf063: 'χ',
  0xf064: 'δ',
  0xf065: 'ε',
  0xf066: 'φ',
  0xf067: 'γ',
  0xf068: 'η',
  0xf069: 'ι',
  0xf06b: 'κ',
  0xf06c: 'λ',
  0xf06d: 'μ',
  0xf06e: 'ν',
  0xf06f: 'ο',
  0xf070: 'π',
  0xf071: 'θ',
  0xf072: 'ρ',
  0xf073: 'σ',
  0xf074: 'τ',
  0xf075: 'υ',
  0xf077: 'ω',
  0xf078: 'ξ',
  0xf079: 'ψ',
  0xf07a: 'ζ',

  // Math, set theory, arrows & bullets
  0xf0a3: '≤',
  0xf0a4: '/',
  0xf0a5: '∞',
  0xf0a7: '•',
  0xf0a8: '•',
  0xf0ab: '↔',
  0xf0ac: '←',
  0xf0ad: '↑',
  0xf0ae: '→',
  0xf0af: '↓',
  0xf0b0: '°',
  0xf0b1: '±',
  0xf0b2: '″',
  0xf0b3: '≥',
  0xf0b4: '×',
  0xf0b5: '∝',
  0xf0b6: '∂',
  0xf0b7: '•',
  0xf0b8: '÷',
  0xf0b9: '≠',
  0xf0ba: '≡',
  0xf0bb: '≈',
  0xf0bc: '…',
  0xf0be: '─',
  0xf0c4: '⊗',
  0xf0c5: '⊕',
  0xf0c6: '∅',
  0xf0c7: '∩',
  0xf0c8: '∪',
  0xf0c9: '⊃',
  0xf0ca: '⊇',
  0xf0cb: '⊄',
  0xf0cc: '⊂',
  0xf0cd: '⊆',
  0xf0ce: '∈',
  0xf0cf: '∉',
  0xf0d0: '∠',
  0xf0d1: '∇',
  0xf0d5: '∏',
  0xf0d6: '√',
  0xf0d7: '·',
  0xf0d8: '¬',
  0xf0d9: '∧',
  0xf0da: '∨',
  0xf0db: '⇔',
  0xf0dc: '⇐',
  0xf0dd: '⇑',
  0xf0de: '⇒',
  0xf0df: '⇓',
  0xf0e1: '⟨',
  0xf0e5: '∑',
  0xf0f1: '⟩',
  0xf0f2: '∫',
  0xf076: '•',
  0xf0fc: '✓',
  0xf0fe: '☑',
};

const KNOWN_LATEX_CMDS =
  'le|ge|ne|neq|leq|geq|times|cdot|dots|ldots|cdots|in|notin|frac|sqrt|sum|prod|to|rightarrow|leftarrow|Rightarrow|Leftrightarrow|infty|pm|approx|forall|exists|alpha|beta|gamma|delta|epsilon|lambda|mu|pi|sigma|Sigma|Delta|Omega|bmod|pmod|mod|left|right|text|mathbf|mathrm|mathbb|lfloor|rfloor|lceil|rceil';

const DOUBLE_BACKSLASH_CMD_RE = new RegExp(`(?<!\\\\)\\\\\\\\(${KNOWN_LATEX_CMDS})\\b`, 'g');

const SAFE_HTML_TAG_DETECT_RE =
  /<(?:p|div|br|b|strong|i|em|u|ul|ol|li|table|tr|td|th|thead|tbody|sup|sub|h[1-6]|span|pre|code|hr|blockquote)\b[^>]*>/i;

const STATEMENT_ALLOWED_TAGS = [
  'p',
  'div',
  'br',
  'b',
  'strong',
  'i',
  'em',
  'u',
  'ul',
  'ol',
  'li',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'td',
  'th',
  'sup',
  'sub',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'span',
  'pre',
  'code',
  'hr',
  'blockquote',
];

const STATEMENT_ALLOWED_ATTR = ['colspan', 'rowspan', 'class'];

/**
 * Normalize statement typography across legacy DB records, Word imports & PDF extractions:
 * - Decodes Word Private Use Area symbols (U+F000–U+F0FF) so zero tofu boxes render.
 * - Replaces PDF ligatures (ﬁ, ﬂ, ﬀ, ﬃ, ﬄ), non-breaking spaces, and strips control/replacement chars.
 * - Normalizes Vietnamese diacritics to canonical NFC.
 */
export function normalizeStatementTypography(raw: string): string {
  if (!raw) return '';
  let s = String(raw);

  // 1. Decode Word Symbol/Wingdings Private Use Area glyphs (U+F000–U+F0FF)
  if (/[\uF000-\uF0FF]/.test(s)) {
    s = s.replace(/[\uF000-\uF0FF]/g, (ch) => {
      const code = ch.charCodeAt(0);
      if (code in WORD_PUA_SYMBOL_MAP) {
        return WORD_PUA_SYMBOL_MAP[code];
      }
      return ' ';
    });
  }

  // 2. Fix common PDF ligatures
  s = s
    .replace(/\uFB00/g, 'ff')
    .replace(/\uFB01/g, 'fi')
    .replace(/\uFB02/g, 'fl')
    .replace(/\uFB03/g, 'ffi')
    .replace(/\uFB04/g, 'ffl');

  // 3. Normalize whitespace, strip soft hyphens / zero-width / BOM / replacement tofu
  s = s
    .replace(/\r\n?/g, '\n')
    .replace(/\u00A0/g, ' ')
    .replace(/[\u00AD\u200B\uFEFF\uFFFD]/g, '');

  // 4. Canonical NFC for crisp Vietnamese diacritics
  return s.normalize('NFC');
}

/**
 * Clean and normalize a single LaTeX math expression (ONLY called on content inside $...$ / $$...$$).
 * Strict negative lookbehind (?<!\\) guarantees \le NEVER turns into \\le.
 */
export function cleanMath(raw: string): string {
  let expr = normalizeStatementTypography(raw).trim();
  if (!expr) return '';

  // 1. Recover double-escaped LaTeX commands (e.g. \\le -> \le, \\times -> \times)
  expr = expr.replace(DOUBLE_BACKSLASH_CMD_RE, '\\$1');

  // 2. Repair corrupted \t + imes (from TSV tab parsing) or bare imes
  expr = expr.replace(/(?<!\\)(?:\t|\b)imes\b/g, '\\times');

  // 3. Repair bare comparison/set keywords strictly WITHOUT a leading backslash
  expr = expr.replace(/(?<!\\)\ble\b/g, '\\le');
  expr = expr.replace(/(?<!\\)\bge\b/g, '\\ge');
  expr = expr.replace(/(?<!\\)\bne\b/g, '\\ne');
  expr = expr.replace(/(?<!\\)\bdots\b/g, '\\dots');
  expr = expr.replace(/(?<!\\)\bin\b/g, '\\in');

  // 4. Escape unescaped % after numbers (e.g. "50%" -> "50\%")
  expr = expr.replace(/(?<!\\)([0-9])%(?![a-zA-Z])/g, '$1\\%');

  return expr;
}

export function renderMathToString(latex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(cleanMath(latex), {
      displayMode,
      throwOnError: false,
      strict: false,
      output: 'htmlAndMathml',
    });
  } catch {
    return latex;
  }
}

/**
 * Auto-repair corrupted LaTeX tokens strictly inside $...$ / $$...$$ blocks and obvious bare
 * math comparisons (e.g. "1 le N le 10^9"), NEVER touching Vietnamese prose like "in ra".
 */
export function fixCorruptedMath(text: string): string {
  if (!text) return '';
  let s = normalizeStatementTypography(text);

  // 1. Fix literal tab + imes anywhere (corrupted \times from TSV)
  s = s.replace(/\t\s*imes\b/g, ' \\times ');

  // 2. Process math segments individually so we NEVER match across two separate $ blocks
  const mathParts: string[] = [];
  s = s.replace(/(\$\$[\s\S]+?\$\$|\$[^$\n\r]+?\$)/g, (match) => {
    const isDisplay = match.startsWith('$$') && match.endsWith('$$') && match.length >= 4;
    const inner = isDisplay ? match.slice(2, -2) : match.slice(1, -1);
    const cleaned = cleanMath(inner);
    const rebuilt = isDisplay ? `$$${cleaned}$$` : `$${cleaned}$`;
    mathParts.push(rebuilt);
    return `___FIXMATH_${mathParts.length - 1}___`;
  });

  // 3. Outside $...$: fix double-escaped LaTeX commands & obvious bare math comparisons (NEVER bare "in" in prose!)
  s = s.replace(DOUBLE_BACKSLASH_CMD_RE, '\\$1');
  s = s.replace(/(?<=[0-9a-zA-Z^_)])\s+(?<!\\)le\s+(?=[0-9a-zA-Z^_(-])/g, ' \\le ');
  s = s.replace(/(?<=[0-9a-zA-Z^_)])\s+(?<!\\)ge\s+(?=[0-9a-zA-Z^_(-])/g, ' \\ge ');
  s = s.replace(/(?<=[0-9a-zA-Z^_)])\s+(?<!\\)ne\s+(?=[0-9a-zA-Z^_(-])/g, ' \\ne ');
  s = s.replace(/(?<=[0-9a-zA-Z^_)])\s+(?<!\\)dots\s+(?=[0-9a-zA-Z^_(-])/g, ' \\dots ');

  // 4. Restore repaired math segments
  s = s.replace(/___FIXMATH_(\d+)___/g, (_, idx) => mathParts[Number(idx)] ?? '');

  return s;
}

/**
 * Strictly sanitize statement HTML (zero XSS: strips script/style/iframe/object/embed/svg,
 * event attributes, and javascript:/data: URLs, preserving only safe formatting tags).
 */
export function sanitizeStatementHtml(rawHtml: string): string {
  if (!rawHtml) return '';
  if (typeof window !== 'undefined' && typeof DOMPurify?.sanitize === 'function') {
    return DOMPurify.sanitize(rawHtml, {
      ALLOWED_TAGS: STATEMENT_ALLOWED_TAGS,
      ALLOWED_ATTR: STATEMENT_ALLOWED_ATTR,
      FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'svg', 'form', 'input', 'button'],
      FORBID_ATTR: ['style', 'onerror', 'onload', 'onclick', 'onmouseover', 'href', 'src'],
      ALLOW_DATA_ATTR: false,
    });
  }
  // Defensive fallback if invoked outside a browser DOM
  return rawHtml
    .replace(/<(script|style|iframe|object|embed|svg)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|svg)\b[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\b(?:javascript|data)\s*:/gi, '');
}

/**
 * Parse and render all math formulas inside an HTML string with KaTeX (after NFC + PUA normalization).
 */
export function renderMathInHtml(html: string): string {
  if (!html) return '';
  let fixed = fixCorruptedMath(html);

  // Render display math: $$...$$
  fixed = fixed.replace(/\$\$([\s\S]+?)\$\$/g, (_, math) => {
    return renderMathToString(math.trim(), true);
  });

  // Render inline math: $...$
  fixed = fixed.replace(/\$([^$\n\r<]+?)\$/g, (_, math) => {
    return renderMathToString(math.trim(), false);
  });

  return fixed;
}

/**
 * Safely sanitize HTML statement while protecting $...$ / $$...$$ math blocks (so `<` inside `$a < b$`
 * is never mangled by the HTML parser) and render all math expressions with KaTeX.
 */
function renderSafeStatementHtml(normalized: string): string {
  const repaired = fixCorruptedMath(normalized);
  const mathTokens: Array<{ display: boolean; expr: string }> = [];

  const withPlaceholders = repaired.replace(/(\$\$[\s\S]+?\$\$|\$[^$\n\r]+?\$)/g, (match) => {
    const isDisplay = match.startsWith('$$') && match.endsWith('$$') && match.length >= 4;
    const expr = isDisplay ? match.slice(2, -2) : match.slice(1, -1);
    const idx = mathTokens.length;
    mathTokens.push({ display: isDisplay, expr });
    return `___STMT_MATH_${idx}___`;
  });

  const cleanHtml = sanitizeStatementHtml(withPlaceholders);

  return cleanHtml.replace(/___STMT_MATH_(\d+)___/g, (_, rawIdx) => {
    const token = mathTokens[Number(rawIdx)];
    if (!token) return '';
    return renderMathToString(token.expr, token.display);
  });
}

// Pre-wrap raw math formulas into $...$ and fix corrupted exponents
function preWrapMath(text: string): string {
  if (!text) return '';

  const repaired = fixCorruptedMath(text);
  const preserved: string[] = [];
  let s = repaired.replace(
    /(```[\s\S]*?```|\$\$[\s\S]*?\$\$|\$[^$\n\r]+?\$|`[^`\n\r]+?`)/g,
    (m) => {
      preserved.push(m);
      return `___PRESERVED_${preserved.length - 1}___`;
    }
  );

  // 1. Fix corrupted powers after comparison operators or range (e.g. \le 109 -> \le 10^9)
  s = s.replace(/(\\le|\\ge|<=|>=|<|>|=)\s*109\b/g, '$1 10^9');
  s = s.replace(/(\\le|\\ge|<=|>=|<|>|=)\s*105\b/g, '$1 10^5');
  s = s.replace(/(\\le|\\ge|<=|>=|<|>|=)\s*106\b/g, '$1 10^6');
  s = s.replace(/(\\le|\\ge|<=|>=|<|>|=)\s*2x105\b/g, '$1 2 \\times 10^5');
  s = s.replace(/(\\le|\\ge|<=|>=|<|>|=)\s*1018\b/g, '$1 10^{18}');

  // 2. Auto-wrap unwrapped expressions with LaTeX commands
  s = s.replace(
    /(?:[0-9a-zA-Z_\\^()]+|[a-zA-Z]\([a-zA-Z0-9_, ]+\))\s*(?:\\le|\\ge|\\ne|\\times|\\approx|\\pm|<|>|=)\s*[^\n\r,;.()]+(?:\s*(?:\\le|\\ge|\\ne|\\times|\\approx|\\pm|<|>|=)\s*[^\n\r,;.()]+)*/g,
    (m) => {
      if (/\\le|\\ge|\\times|\\ne|\\approx|\^|_/.test(m)) {
        return `$${m.trim()}$`;
      }
      return m;
    }
  );

  // 3. Standalone math functions/symbols
  s = s.replace(/(?<!\$)\b(gcd\([a-zA-Z0-9_ ,]+\))\b(?!\$)/g, '$$$1$$');
  s = s.replace(/(?<!\$)\b([a-zA-Z]_[a-zA-Z0-9]+)\b(?!\$)/g, '$$$1$$');
  s = s.replace(/(?<!\$)\b(10\^[0-9]+)\b(?!\$)/g, '$$$1$$');

  // Restore preserved blocks
  s = s.replace(/___PRESERVED_(\d+)___/g, (_, i) => preserved[Number(i)] ?? '');
  return s;
}

// Render inline elements (math, code, bold, regular text)
function renderInline(raw: string, keyPrefix: string): React.ReactNode[] {
  const prepared = preWrapMath(raw);
  const regex = /(```[\s\S]*?```|\$\$[\s\S]*?\$\$|\$[^$\n\r]+?\$|`[^`\n\r]+?`|\*\*[^*]+?\*\*)/g;
  const parts = prepared.split(regex);

  return parts.map((part, idx) => {
    if (!part) return null;
    const key = `${keyPrefix}-${idx}`;

    // 1. Code block
    if (part.startsWith('```') && part.endsWith('```')) {
      const inner = part.slice(3, -3);
      const firstLineEnd = inner.indexOf('\n');
      const code = firstLineEnd !== -1 ? inner.slice(firstLineEnd + 1) : inner;
      return (
        <pre
          key={key}
          style={{
            background: 'var(--bg-code, rgba(0, 0, 0, 0.45))',
            padding: '10px 14px',
            borderRadius: '6px',
            overflowX: 'auto',
            fontFamily: 'var(--font-mono, monospace)',
            fontSize: '0.86em',
            margin: '8px 0',
            border: '1px solid var(--border-subtle, #333)',
          }}
        >
          <code>{code.trim()}</code>
        </pre>
      );
    }

    // 2. Display math: $$...$$
    if (part.startsWith('$$') && part.endsWith('$$') && part.length >= 4) {
      const math = part.slice(2, -2);
      const html = renderMathToString(math, true);
      return (
        <div
          key={key}
          style={{ textAlign: 'center', margin: '10px 0', overflowX: 'auto' }}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    }

    // 3. Inline math: $...$
    if (part.startsWith('$') && part.endsWith('$') && part.length >= 2) {
      const math = part.slice(1, -1);
      const html = renderMathToString(math, false);
      return (
        <span
          key={key}
          style={{ display: 'inline-block', verticalAlign: 'middle', margin: '0 2px' }}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    }

    // 4. Inline code: `...`
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={key}
          style={{
            background: 'var(--bg-surface-elevated, rgba(255, 255, 255, 0.08))',
            padding: '2px 5px',
            borderRadius: '4px',
            fontFamily: 'var(--font-mono, monospace)',
            fontSize: '0.9em',
            color: 'var(--accent-cyan, #06b6d4)',
          }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    // 5. Bold text: **...**
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return (
        <strong key={key} style={{ fontWeight: 700, color: 'var(--text-main, inherit)' }}>
          {part.slice(2, -2)}
        </strong>
      );
    }

    // 6. Regular text
    return <span key={key}>{part}</span>;
  });
}

// Tokenize text into blocks: Safe HTML OR Markdown tables, headings, code blocks, dividers, paragraphs
export const MathText: React.FC<MathTextProps> = ({ content, className = '', style = {} }) => {
  const normalized = useMemo(
    () => (content ? normalizeStatementTypography(String(content)) : ''),
    [content]
  );

  const isHtmlStatement = useMemo(
    () => Boolean(normalized && SAFE_HTML_TAG_DETECT_RE.test(normalized)),
    [normalized]
  );

  const safeRenderedHtml = useMemo(() => {
    if (!isHtmlStatement || !normalized) return '';
    return renderSafeStatementHtml(normalized);
  }, [isHtmlStatement, normalized]);

  const elements = useMemo(() => {
    if (!normalized || isHtmlStatement) return null;

    const lines = normalized.split(/\r?\n/);
    const blocks: React.ReactNode[] = [];
    let currentTableRows: string[][] | null = null;
    let currentCodeLines: string[] | null = null;
    let textBuffer: string[] = [];

    const flushTextBuffer = () => {
      if (textBuffer.length === 0) return;
      const joined = textBuffer.join('\n');
      textBuffer = [];
      const key = `p-${blocks.length}`;
      blocks.push(
        <div key={key} style={{ margin: '6px 0', whiteSpace: 'pre-wrap' }}>
          {renderInline(joined, key)}
        </div>
      );
    };

    const flushTable = () => {
      if (!currentTableRows || currentTableRows.length === 0) {
        currentTableRows = null;
        return;
      }
      const tableKey = `table-${blocks.length}`;
      const headerRow = currentTableRows[0];
      const bodyRows = currentTableRows.slice(1);
      currentTableRows = null;

      blocks.push(
        <div key={tableKey} style={{ overflowX: 'auto', margin: '14px 0' }}>
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              border: '1px solid var(--border-subtle, #374151)',
              borderRadius: '6px',
              overflow: 'hidden',
              fontSize: '0.88em',
            }}
          >
            <thead>
              <tr
                style={{
                  background: 'var(--bg-surface-elevated, #1f2937)',
                  borderBottom: '2px solid var(--border-medium, #4b5563)',
                }}
              >
                {headerRow.map((cell, cIdx) => (
                  <th
                    key={cIdx}
                    style={{
                      padding: '8px 12px',
                      textAlign: 'left',
                      fontWeight: 700,
                      color: 'var(--text-main, #f3f4f6)',
                    }}
                  >
                    {renderInline(cell, `${tableKey}-th-${cIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bodyRows.map((row, rIdx) => (
                <tr
                  key={rIdx}
                  style={{
                    background:
                      rIdx % 2 === 0 ? 'var(--bg-surface, #111827)' : 'rgba(255, 255, 255, 0.02)',
                    borderBottom: '1px solid var(--border-subtle, #374151)',
                  }}
                >
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      style={{ padding: '8px 12px', color: 'var(--text-secondary, #d1d5db)' }}
                    >
                      {renderInline(cell, `${tableKey}-td-${rIdx}-${cIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    };

    const flushCodeBlock = () => {
      if (!currentCodeLines) return;
      const codeKey = `code-${blocks.length}`;
      const codeBody = currentCodeLines.slice(1).join('\n');
      currentCodeLines = null;

      blocks.push(
        <pre
          key={codeKey}
          style={{
            background: 'var(--bg-code, rgba(0, 0, 0, 0.5))',
            padding: '10px 14px',
            borderRadius: '6px',
            overflowX: 'auto',
            fontFamily: 'var(--font-mono, monospace)',
            fontSize: '0.86em',
            margin: '10px 0',
            border: '1px solid var(--border-subtle, #374151)',
          }}
        >
          <code>{codeBody}</code>
        </pre>
      );
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      // 1. Code blocks ```
      if (trimmed.startsWith('```')) {
        flushTextBuffer();
        flushTable();
        if (currentCodeLines) {
          flushCodeBlock();
        } else {
          currentCodeLines = [trimmed];
        }
        continue;
      }

      if (currentCodeLines) {
        currentCodeLines.push(line);
        continue;
      }

      // 2. Markdown tables (|...|)
      if (trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.length > 2) {
        flushTextBuffer();
        if (!currentTableRows) {
          currentTableRows = [];
        }
        if (/^\|[\s\-:|]+\|$/.test(trimmed)) {
          continue;
        }
        const cells = trimmed.slice(1, -1).split('|').map((c) => c.trim());
        currentTableRows.push(cells);
        continue;
      } else if (currentTableRows) {
        flushTable();
      }

      // 3. Dividers & Exam End Markers
      if (
        /^[-=_*]{3,}.*(?:HẾT|THE END|HET)?.*[-=_*]{3,}$/i.test(trimmed) ||
        /^[-=_*]{3,}$/.test(trimmed)
      ) {
        flushTextBuffer();
        flushTable();
        blocks.push(
          <div
            key={`hr-${blocks.length}`}
            style={{
              margin: '18px 0',
              borderTop: '1px dashed var(--border-subtle, #4b5563)',
              opacity: 0.6,
            }}
          />
        );
        continue;
      }

      // 4. Section headings (#, ##, ###)
      const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (headingMatch) {
        flushTextBuffer();
        flushTable();
        const level = headingMatch[1].length;
        const headingTitle = headingMatch[2].trim();
        const upper = headingTitle.toUpperCase();

        let headingColor = 'var(--accent-cyan, #06b6d4)';
        let icon = '📌';
        if (upper.includes('YÊU CẦU')) {
          headingColor = 'var(--accent-cyan, #06b6d4)';
          icon = '🎯';
        } else if (
          upper.includes('GIỚI HẠN') ||
          upper.includes('SUBTASK') ||
          upper.includes('RÀNG BUỘC')
        ) {
          headingColor = 'var(--accent-amber, #f59e0b)';
          icon = '⚡';
        } else if (upper.includes('INPUT') || upper.includes('DỮ LIỆU VÀO')) {
          headingColor = 'var(--accent-cyan, #38bdf8)';
          icon = '📥';
        } else if (upper.includes('OUTPUT') || upper.includes('DỮ LIỆU RA')) {
          headingColor = 'var(--accent-emerald, #10b981)';
          icon = '📤';
        } else if (upper.includes('VÍ DỤ') || upper.includes('SAMPLE')) {
          headingColor = 'var(--accent-purple, #a855f7)';
          icon = '💡';
        }

        blocks.push(
          <div
            key={`h-${blocks.length}`}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              margin: level <= 2 ? '16px 0 8px 0' : '12px 0 6px 0',
              paddingBottom: '4px',
              borderBottom: '1px solid var(--border-subtle, rgba(255, 255, 255, 0.08))',
            }}
          >
            <span style={{ fontSize: '0.95em' }}>{icon}</span>
            <span
              style={{
                fontSize: level <= 2 ? '0.95rem' : '0.86rem',
                fontWeight: 700,
                color: headingColor,
                textTransform: 'uppercase',
                letterSpacing: '0.03em',
              }}
            >
              {headingTitle}
            </span>
          </div>
        );
        continue;
      }

      // Normal line: buffer into paragraph
      textBuffer.push(line);
    }

    flushTextBuffer();
    flushTable();
    flushCodeBlock();

    return blocks;
  }, [normalized, isHtmlStatement]);

  if (isHtmlStatement) {
    return (
      <div
        className={`math-text-root problem-statement-html math-text-container ${className}`}
        style={{ lineHeight: 1.75, ...style }}
        dangerouslySetInnerHTML={{ __html: safeRenderedHtml }}
      />
    );
  }

  return (
    <div
      className={`math-text-root math-text-container ${className}`}
      style={{ lineHeight: 1.75, ...style }}
    >
      {elements}
    </div>
  );
};

export default MathText;
