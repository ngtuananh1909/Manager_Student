// Pure text repair for imported exam statements (Word/PDF -> Markdown/HTML) whose math was damaged:
//   "(1 \\le N <=$10^{5}$, 1 \\le M <=$10^{14}$)"  ->  "($1 \le N \le 10^{5}$, $1 \le M \le 10^{14}$)"
// No imports on purpose, so it can be unit-tested with plain `node`.

const OP_SRC = String.raw`(?:\\{1,2}(?:le|leq|ge|geq|ne)(?![A-Za-z])|&lt;=|&gt;=|<=|>=|≤|≥|=)`;
const ATOM_SRC = String.raw`(?:\d+(?:\^\{[^{}]+\}|\^\d+)?|[A-Za-z](?:_\{[^{}]+\}|_[A-Za-z0-9]|\^\{[^{}]+\}|\^[A-Za-z0-9])*)`;
const LB = String.raw`(?<![\p{L}\p{N}_\\^{}$])`;

function opToLatex(op: string): string {
  const o = op.replace(/\\+/g, '');
  if (o === 'le' || o === 'leq' || o === '&lt;=' || o === '<=' || o === '≤') return '\\le';
  if (o === 'ge' || o === 'geq' || o === '&gt;=' || o === '>=' || o === '≥') return '\\ge';
  if (o === 'ne') return '\\ne';
  return '=';
}

const R1 = new RegExp(`${LB}(${ATOM_SRC})\\s*(${OP_SRC})\\s*\\$([^$\\n]+?)\\$`, 'gu');
const R2 = new RegExp(`\\$([^$\\n]+?)\\$\\s*(${OP_SRC})\\s*(${ATOM_SRC})(?![\\p{L}\\p{N}$])`, 'gu');
const R3 = new RegExp(`\\$([^$\\n]+?)\\$\\s*(${OP_SRC})\\s*\\$([^$\\n]+?)\\$`, 'gu');
const R0 = new RegExp(
  `${LB}(${ATOM_SRC}(?:\\s*(?:${OP_SRC})\\s*${ATOM_SRC})+)(?![\\p{L}\\p{N}$])`,
  'gu'
);

const MATH_SPLIT = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/;
const CODE_SPLIT = /(```[\s\S]*?```|`[^`\n]+`)/;

function mapOutsideMath(text: string, fn: (plain: string) => string): string {
  return text
    .split(MATH_SPLIT)
    .map((part, i) => (i % 2 === 1 ? part : fn(part)))
    .join('');
}

function mapOutsideCode(text: string, fn: (plain: string) => string): string {
  return text
    .split(CODE_SPLIT)
    .map((part, i) => (i % 2 === 1 ? part : fn(part)))
    .join('');
}

function mergeMath(plain: string): string {
  let s = plain;
  for (let i = 0; i < 6; i++) {
    const before = s;
    s = s.replace(R3, (_m, a: string, op: string, b: string) => `$${a.trim()} ${opToLatex(op)} ${b.trim()}$`);
    s = s.replace(R1, (_m, a: string, op: string, b: string) => `$${a} ${opToLatex(op)} ${b.trim()}$`);
    s = s.replace(R2, (_m, a: string, op: string, b: string) => `$${a.trim()} ${opToLatex(op)} ${b}$`);
    if (s === before) break;
  }
  // Plain chains such as "1 <= N <= 10^5" with no math delimiters at all
  s = mapOutsideMath(s, (seg) =>
    seg.replace(R0, (m) => {
      if (!/\\{1,2}(?:le|leq|ge|geq|ne)|&lt;=|&gt;=|<=|>=|≤|≥/.test(m)) return m;
      const rebuilt = m.replace(new RegExp(`\\s*(${OP_SRC})\\s*`, 'gu'), (_x, op: string) => ` ${opToLatex(op)} `);
      return `$${rebuilt}$`;
    })
  );
  return s;
}

const BARE_CMD: [RegExp, string][] = [
  [/\\(?:le|leq)(?![A-Za-z])/g, '≤'],
  [/\\(?:ge|geq)(?![A-Za-z])/g, '≥'],
  [/\\ne(?![A-Za-z])/g, '≠'],
  [/\\times(?![A-Za-z])/g, '×'],
  [/\\cdot(?![A-Za-z])/g, '·'],
  [/\\(?:ldots|dots)(?![A-Za-z])/g, '…'],
  [/(?<=\s)(?:<=|&lt;=)(?=\s)/g, '≤'],
  [/(?<=\s)(?:>=|&gt;=)(?=\s)/g, '≥'],
];

/** Repair damaged inline math. Safe to call repeatedly (idempotent on already-correct text). */
export function repairStatementMath(raw: string): string {
  if (!raw) return '';
  return mapOutsideCode(raw, (plain) => {
    // "\\le" (double backslash from JSON/TSV round-trips) -> "\le" everywhere outside code
    let s = plain.replace(/\\\\(le|leq|ge|geq|ne|times|cdot|dots|ldots|in|sum|infty|lt|gt)(?![A-Za-z])/g, '\\$1');
    s = mergeMath(s);
    // Anything LaTeX-ish that still sits in prose becomes plain Unicode
    s = mapOutsideMath(s, (seg) => BARE_CMD.reduce((acc, [re, to]) => acc.replace(re, to), seg));
    return s;
  });
}

const EMOJI_LEAD = /^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u;

export function stripLeadingEmoji(title: string): string {
  return title.replace(EMOJI_LEAD, '').trim();
}

const SECTION_LINE =
  /^\s*(\d{1,2})\.\s+((?:Bài toán|Dữ liệu vào|Dữ liệu ra|Dữ liệu|Kết quả|Yêu cầu|Ràng buộc|Subtasks?|Giới hạn|Ví dụ|Input|Output)(?![\p{L}]).*)$/iu;

function normTitle(t: string): string {
  return stripLeadingEmoji(t)
    .replace(/^\d+\.\s*/, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Structure repair on the Markdown-ish text: section lines -> headings, drop duplicates / orphan rows. */
export function tidyStatementMarkdown(raw: string): string {
  if (!raw) return '';
  const lines = raw.split('\n');
  const out: string[] = [];
  let inFence = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      inFence = !inFence;
      out.push(line);
      continue;
    }
    if (inFence) {
      out.push(line);
      continue;
    }

    // Orphan section-label table rows, e.g. "| **Subtask 5** | - | Ví dụ |"
    if (/^\|.*\|$/.test(trimmed)) {
      const cells = trimmed.slice(1, -1).split('|').map((c) => c.replace(/[*`_]/g, '').trim());
      if (cells.length >= 2 && /^(ví dụ|example|sample)s?(\s+minh họa)?$/i.test(cells[cells.length - 1]) && cells.slice(1, -1).every((c) => c === '-' || c === '')) {
        continue;
      }
    }

    // Markdown bullets / italics / nested code in bold are not rendered by MathText: normalize them.
    if (!/^[-=_*]{3,}$/.test(trimmed) && !trimmed.startsWith('|')) {
      const fixed = mapOutsideMath(line.replace(/^(\s*)[*-]\s+/, '$1• '), (seg) =>
        seg
          .replace(/\*\*([^*\n]+?)\*\*/g, (_m, inner: string) => `**${inner.replace(/`/g, '')}**`)
          .replace(/(?<![*\w])\*(?!\*)([^*\n]+?)(?<![*\s])\*(?![*\w])/g, '**$1**')
      );
      if (fixed !== line) {
        const sec2 = fixed.trim().match(SECTION_LINE);
        if (!sec2) {
          out.push(fixed);
          continue;
        }
      }
    }

    const sec = trimmed.match(SECTION_LINE);
    if (sec && !trimmed.startsWith('#') && !trimmed.startsWith('|')) {
      out.push('', `## ${trimmed}`);
      continue;
    }
    out.push(line);
  }

  // Drop a "### 🎯 Ràng buộc & Subtasks" that merely repeats the numbered "## 4. Ràng buộc & Subtasks" above it.
  const final: string[] = [];
  let lastHeading = '';
  let sinceHeading = 0;
  for (const line of out) {
    const t = line.trim();
    const h = t.match(/^(#{1,4})\s+(.+)$/);
    if (h) {
      const key = normTitle(h[2]);
      if (key && key === lastHeading && sinceHeading === 0) continue;
      lastHeading = key;
      sinceHeading = 0;
    } else if (t) {
      sinceHeading++;
    }
    final.push(line);
  }
  return final.join('\n').replace(/\n[ \t]*\n(?:[ \t]*\n)+/g, '\n\n');
}

/** Remove the trailing "Ví dụ" section (examples) so a structured sample list can be shown instead of raw Markdown. */
export function stripExamplesSection(text: string): string {
  if (!text) return '';
  const lines = text.split('\n');
  let inFence = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.trim().startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    if (/^\s*(?:#{1,4}\s*|\d{1,2}\.\s+)[\p{Extended_Pictographic}\uFE0F\s]*(?:Ví dụ|Sample|Example)(?![\p{L}]).{0,40}$/iu.test(l)) {
      return lines.slice(0, i).join('\n').trimEnd();
    }
  }
  return text;
}
