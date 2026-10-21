import React, { useMemo } from 'react';
import katex from 'katex';

interface MathTextProps {
  content?: string | null;
  className?: string;
  style?: React.CSSProperties;
}

// Clean and normalize LaTeX formulas before passing to KaTeX
function cleanMath(raw: string): string {
  let expr = raw.trim();
  // If string contains escaped backslashes like "\\le", convert to single "\le"
  expr = expr.replace(/\\\\([a-zA-Z]+)/g, '\\$1');
  // Handle unescaped % inside math expressions e.g. "50%" -> "50\%"
  expr = expr.replace(/([0-9])%(?![a-zA-Z])/g, '$1\\%');
  return expr;
}

function renderMathToString(latex: string, displayMode: boolean): string {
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

// Tokenize text into chunks: code blocks, block math, inline math, markdown elements
export const MathText: React.FC<MathTextProps> = ({ content, className = '', style = {} }) => {
  const elements = useMemo(() => {
    if (!content) return null;

    const text = String(content);
    // Regular expression matching:
    // 1. Code blocks: ```...```
    // 2. Display math: $$...$$
    // 3. Inline math: $...$ (at least 1 char, no newlines inside)
    // 4. Inline code: `...`
    // 5. Bold text: **...**
    const regex = /(```[\s\S]*?```|\$\$[\s\S]*?\$\$|\$[^$\n\r]+?\$|`[^`\n\r]+?`|\*\*[^*]+?\*\*)/g;

    const parts = text.split(regex);

    return parts.map((part, index) => {
      if (!part) return null;

      // 1. Code block
      if (part.startsWith('```') && part.endsWith('```')) {
        const inner = part.slice(3, -3);
        const firstLineEnd = inner.indexOf('\n');
        const code = firstLineEnd !== -1 ? inner.slice(firstLineEnd + 1) : inner;
        return (
          <pre
            key={index}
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
            key={index}
            style={{ textAlign: 'center', margin: '12px 0', overflowX: 'auto' }}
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
            key={index}
            style={{ display: 'inline-block', verticalAlign: 'middle', margin: '0 2px' }}
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      }

      // 4. Inline code: `...`
      if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
        return (
          <code
            key={index}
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
          <strong key={index} style={{ fontWeight: 700, color: 'var(--text-main, inherit)' }}>
            {part.slice(2, -2)}
          </strong>
        );
      }

      // 6. Regular text: preserve linebreaks
      return (
        <span key={index} style={{ whiteSpace: 'pre-wrap' }}>
          {part}
        </span>
      );
    });
  }, [content]);

  return (
    <div className={`math-text-container ${className}`} style={{ lineHeight: 1.7, ...style }}>
      {elements}
    </div>
  );
};

export default MathText;
