import React, { useMemo } from 'react';
import katex from 'katex';

interface MathTextProps {
  content?: string | null;
  className?: string;
  style?: React.CSSProperties;
}

// Clean and normalize LaTeX formulas before passing to KaTeX
export function cleanMath(raw: string): string {
  let expr = raw.trim();
  // If string contains literal tab or space followed by imes, convert to \times
  expr = expr.replace(/(\t|\b)imes\b/g, '\\times');
  // If string contains unescaped comparison words like le, ge, ne between math terms
  expr = expr.replace(/\ble\b/g, '\\le');
  expr = expr.replace(/\bge\b/g, '\\ge');
  expr = expr.replace(/\bne\b/g, '\\ne');
  expr = expr.replace(/\bdots\b/g, '\\dots');
  expr = expr.replace(/\bin\b/g, '\\in');
  // If string contains escaped backslashes like "\\le", convert to single "\le"
  expr = expr.replace(/\\\\([a-zA-Z]+)/g, '\\$1');
  // Handle unescaped % inside math expressions e.g. "50%" -> "50\%"
  expr = expr.replace(/([0-9])%(?![a-zA-Z])/g, '$1\\%');
  return expr;
}

export function renderMathToString(latex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(cleanMath(latex), {
      displayMode,
      throwOnError: false,
      strict: false,
      output: 'htmlAndMathml'
    });
  } catch (err) {
    return latex;
  }
}

// Auto-repair corrupted LaTeX words (e.g. from TSV tab parsing or unescaped backslashes)
export function fixCorruptedMath(text: string): string {
  if (!text) return '';
  let s = text;
  // 1. Fix literal tab or spacing followed by imes (corrupted \times)
  s = s.replace(/\t\s*imes\b/g, ' \\times ');
  s = s.replace(/(\$[^$]*?)\bimes\b([^$]*?\$)/g, '$1\\times$2');

  // 2. Fix corrupted 'le', 'ge', 'ne', 'dots', 'in' inside math or between variables
  s = s.replace(/(\$[^$]*?)\ble\b([^$]*?\$)/g, '$1\\le$2');
  s = s.replace(/(\$[^$]*?)\bge\b([^$]*?\$)/g, '$1\\ge$2');
  s = s.replace(/(\$[^$]*?)\bne\b([^$]*?\$)/g, '$1\\ne$2');
  s = s.replace(/(\$[^$]*?)\bdots\b([^$]*?\$)/g, '$1\\dots$2');
  s = s.replace(/(\$[^$]*?)\bin\b([^$]*?\$)/g, '$1\\in$2');

  // 3. Fix unescaped comparison operators between identifiers/numbers: "1 le N le 10^9"
  s = s.replace(/(?<=[0-9a-zA-Z\^_\)])\s+le\s+(?=[0-9a-zA-Z\^_\(-])/g, ' \\le ');
  s = s.replace(/(?<=[0-9a-zA-Z\^_\)])\s+ge\s+(?=[0-9a-zA-Z\^_\(-])/g, ' \\ge ');
  s = s.replace(/(?<=[0-9a-zA-Z\^_\)])\s+ne\s+(?=[0-9a-zA-Z\^_\(-])/g, ' \\ne ');
  s = s.replace(/(?<=[0-9a-zA-Z\^_\)])\s+dots\s+(?=[0-9a-zA-Z\^_\(-])/g, ' \\dots ');

  return s;
}

// Parse and render all math formulas inside an HTML string with KaTeX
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

// Pre-wrap raw math formulas into $...$ and fix corrupted exponents
function preWrapMath(text: string): string {
  if (!text) return '';

  const repaired = fixCorruptedMath(text);
  const preserved: string[] = [];
  let s = repaired.replace(/(```[\s\S]*?```|\$\$[\s\S]*?\$\$|\$[^$\n\r]+?\$|`[^`\n\r]+?`)/g, (m) => {
    preserved.push(m);
    return `___PRESERVED_${preserved.length - 1}___`;
  });

  // 1. Fix corrupted powers after comparison operators or range (e.g. \le 109 -> \le 10^9)
  s = s.replace(/(\\le|\\ge|<=|>=|<|>|=)\s*109\b/g, '$1 10^9');
  s = s.replace(/(\\le|\\ge|<=|>=|<|>|=)\s*105\b/g, '$1 10^5');
  s = s.replace(/(\\le|\\ge|<=|>=|<|>|=)\s*106\b/g, '$1 10^6');
  s = s.replace(/(\\le|\\ge|<=|>=|<|>|=)\s*2x105\b/g, '$1 2 \\times 10^5');
  s = s.replace(/(\\le|\\ge|<=|>=|<|>|=)\s*1018\b/g, '$1 10^{18}');

  // 2. Auto-wrap unwrapped expressions with LaTeX commands
  s = s.replace(/(?:[0-9a-zA-Z_\\^()]+|[a-zA-Z]\([a-zA-Z0-9_, ]+\))\s*(?:\\le|\\ge|\\ne|\\times|\\approx|\\pm|<|>|=)\s*[^\n\r,;.()]+(?:\s*(?:\\le|\\ge|\\ne|\\times|\\approx|\\pm|<|>|=)\s*[^\n\r,;.()]+)*/g, (m) => {
    if (/\\le|\\ge|\\times|\\ne|\\approx|\^|\_/.test(m)) {
      return `$${m.trim()}$`;
    }
    return m;
  });

  // 3. Standalone math functions/symbols
  s = s.replace(/(?<!\$)\b(gcd\([a-zA-Z0-9_ ,]+\))\b(?!\$)/g, '$$$1$$');
  s = s.replace(/(?<!\$)\b([a-zA-Z]_[a-zA-Z0-9]+)\b(?!\$)/g, '$$$1$$');
  s = s.replace(/(?<!\$)\b(10\^[0-9]+)\b(?!\$)/g, '$$$1$$');

  // Restore preserved blocks
  s = s.replace(/___PRESERVED_(\d+)___/g, (_, i) => preserved[Number(i)]);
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
            background: 'rgba(0, 0, 0, 0.45)',
            padding: '10px 14px',
            borderRadius: '6px',
            overflowX: 'auto',
            fontFamily: 'var(--font-mono, monospace)',
            fontSize: '0.86em',
            margin: '8px 0',
            border: '1px solid var(--border-subtle, #333)'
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
            background: 'rgba(255, 255, 255, 0.08)',
            padding: '2px 5px',
            borderRadius: '4px',
            fontFamily: 'var(--font-mono, monospace)',
            fontSize: '0.9em',
            color: 'var(--accent-cyan, #06b6d4)'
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
    return (
      <span key={key}>
        {part}
      </span>
    );
  });
}

// Tokenize text into blocks: markdown tables, headings, code blocks, dividers, paragraphs
export const MathText: React.FC<MathTextProps> = ({ content, className = '', style = {} }) => {
  const elements = useMemo(() => {
    if (!content) return null;

    const lines = String(content).split(/\r?\n/);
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
          <table style={{
            width: '100%',
            borderCollapse: 'collapse',
            border: '1px solid var(--border-subtle, #374151)',
            borderRadius: '6px',
            overflow: 'hidden',
            fontSize: '0.88em'
          }}>
            <thead>
              <tr style={{ background: 'var(--bg-surface-elevated, #1f2937)', borderBottom: '2px solid var(--border-medium, #4b5563)' }}>
                {headerRow.map((cell, cIdx) => (
                  <th key={cIdx} style={{ padding: '8px 12px', textAlign: 'left', fontWeight: 700, color: 'var(--text-main, #f3f4f6)' }}>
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
                    background: rIdx % 2 === 0 ? 'var(--bg-surface, #111827)' : 'rgba(255, 255, 255, 0.02)',
                    borderBottom: '1px solid var(--border-subtle, #374151)'
                  }}
                >
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} style={{ padding: '8px 12px', color: 'var(--text-secondary, #d1d5db)' }}>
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
      const firstLine = currentCodeLines[0] || '';
      const codeBody = currentCodeLines.slice(1).join('\n');
      currentCodeLines = null;

      blocks.push(
        <pre
          key={codeKey}
          style={{
            background: 'rgba(0, 0, 0, 0.5)',
            padding: '10px 14px',
            borderRadius: '6px',
            overflowX: 'auto',
            fontFamily: 'var(--font-mono, monospace)',
            fontSize: '0.86em',
            margin: '10px 0',
            border: '1px solid var(--border-subtle, #374151)'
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
          // Separator row e.g. |:---|:---|
          continue;
        }
        const cells = trimmed.slice(1, -1).split('|').map(c => c.trim());
        currentTableRows.push(cells);
        continue;
      } else if (currentTableRows) {
        flushTable();
      }

      // 3. Dividers & Exam End Markers
      if (/^[-=_*]{3,}.*(?:HẾT|THE END|HET)?.*[-=_*]{3,}$/i.test(trimmed) || /^[-=_*]{3,}$/.test(trimmed)) {
        flushTextBuffer();
        flushTable();
        blocks.push(
          <div key={`hr-${blocks.length}`} style={{ margin: '18px 0', borderTop: '1px dashed var(--border-subtle, #4b5563)', opacity: 0.6 }} />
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
        } else if (upper.includes('GIỚI HẠN') || upper.includes('SUBTASK') || upper.includes('RÀNG BUỘC')) {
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
              borderBottom: '1px solid rgba(255, 255, 255, 0.08)'
            }}
          >
            <span style={{ fontSize: '0.95em' }}>{icon}</span>
            <span style={{ 
              fontSize: level <= 2 ? '0.95rem' : '0.86rem', 
              fontWeight: 700, 
              color: headingColor, 
              textTransform: 'uppercase', 
              letterSpacing: '0.03em' 
            }}>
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
  }, [content]);

  return (
    <div className={`math-text-container ${className}`} style={{ lineHeight: 1.75, ...style }}>
      {elements}
    </div>
  );
};

export default MathText;
