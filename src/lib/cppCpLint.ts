/**
 * Pure TypeScript Competitive Programming Static Lint & Freopen Detector
 * Zero DOM dependencies — runs identically in Vite/Renderer and Node 24 test runner.
 */

import { stripCommentsAndStrings } from './cppWorkspaceSymbols';

export interface CppCpLintMarker {
  line: number;
  startCol: number;
  endCol: number;
  severity: 'warning' | 'info';
  code: string;
  message: string;
}

const STACK_ARRAY_THRESHOLD_BYTES = 2_000_000; // 2 MB

const NON_TYPE_LEADING_KEYWORDS = new Set([
  'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default', 'break', 'continue',
  'return', 'goto', 'try', 'catch', 'throw', 'delete', 'new', 'sizeof', 'alignof',
  'decltype', 'typeid', 'static_assert', 'public', 'private', 'protected', 'friend',
  'namespace', 'using', 'typedef', 'template', 'typename', 'class', 'struct', 'enum',
  'union', 'operator', 'true', 'false', 'nullptr', 'this', 'cin', 'cout', 'cerr', 'clog'
]);

const STORAGE_EXCLUSION_QUALIFIERS = new Set([
  'static', 'extern', 'thread_local', 'constexpr', 'constinit'
]);

const PURE_TYPE_QUALIFIERS = new Set([
  'const', 'volatile', 'mutable', 'register', 'struct', 'class'
]);

const PRIMITIVE_MODIFIER_WORDS = new Set([
  'unsigned', 'signed', 'short', 'long'
]);

const PRIMITIVE_CONTINUATION_WORDS = new Set([
  'unsigned', 'signed', 'short', 'long', 'int', 'char', 'double', 'const', 'volatile'
]);

function buildLineStarts(text: string): number[] {
  const starts = [0];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\n') starts.push(i + 1);
  }
  return starts;
}

function offsetToLineCol(lineStarts: number[], offset: number): { line: number; col: number } {
  let lo = 0;
  let hi = lineStarts.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lineStarts[mid] <= offset) {
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  const lineIdx = Math.max(0, hi);
  return {
    line: lineIdx + 1,
    col: offset - lineStarts[lineIdx] + 1
  };
}

function findMatchingDelimiter(text: string, openIdx: number, openCh: string, closeCh: string): number {
  let depth = 0;
  for (let i = openIdx; i < text.length; i++) {
    if (text[i] === openCh) depth++;
    else if (text[i] === closeCh) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

// ─── Safe Numeric Constant Expression Evaluator (No eval) ───────────────────

interface NumToken {
  kind: 'num' | 'op' | 'lparen' | 'rparen';
  value: string;
}

function tokenizeNumericExpr(expr: string, constants: Map<string, number>): NumToken[] | null {
  const tokens: NumToken[] = [];
  let i = 0;
  const n = expr.length;

  while (i < n) {
    if (/\s/.test(expr[i])) {
      i++;
      continue;
    }

    if (expr[i] === '(') {
      tokens.push({ kind: 'lparen', value: '(' });
      i++;
      continue;
    }
    if (expr[i] === ')') {
      tokens.push({ kind: 'rparen', value: ')' });
      i++;
      continue;
    }

    if ((expr[i] === '<' && expr[i + 1] === '<') || (expr[i] === '>' && expr[i + 1] === '>')) {
      tokens.push({ kind: 'op', value: expr.slice(i, i + 2) });
      i += 2;
      continue;
    }

    if (expr[i] === '+' || expr[i] === '-' || expr[i] === '*' || expr[i] === '/') {
      tokens.push({ kind: 'op', value: expr[i] });
      i++;
      continue;
    }

    // Numeric literal (decimal, scientific 1e6, hex 0x..., digit separators 1'000'000, U/L suffixes)
    if (/[0-9]/.test(expr[i])) {
      const start = i;
      if (expr[i] === '0' && (expr[i + 1] === 'x' || expr[i + 1] === 'X')) {
        i += 2;
        while (i < n && /[0-9a-fA-F']/.test(expr[i])) i++;
        while (i < n && /[uUlL]/.test(expr[i])) i++;
        const cleaned = expr.slice(start, i).replace(/['uUlL]+$/g, '').replace(/'/g, '');
        const parsed = Number.parseInt(cleaned, 16);
        if (!Number.isFinite(parsed)) return null;
        tokens.push({ kind: 'num', value: String(parsed) });
        continue;
      }

      while (i < n && /[0-9.']/.test(expr[i])) i++;
      if (i < n && (expr[i] === 'e' || expr[i] === 'E')) {
        i++;
        if (i < n && (expr[i] === '+' || expr[i] === '-')) i++;
        while (i < n && /[0-9']/.test(expr[i])) i++;
      }
      while (i < n && /[uUlLfF]/.test(expr[i])) i++;
      const cleaned = expr.slice(start, i).replace(/[uUlLfF]+$/g, '').replace(/'/g, '');
      const parsed = Number(cleaned);
      if (!Number.isFinite(parsed)) return null;
      tokens.push({ kind: 'num', value: String(parsed) });
      continue;
    }

    // Identifier constant lookup
    if (/[A-Za-z_]/.test(expr[i])) {
      const start = i;
      while (i < n && /[A-Za-z0-9_]/.test(expr[i])) i++;
      const ident = expr.slice(start, i);
      const resolved = constants.get(ident);
      if (resolved === undefined) return null;
      tokens.push({ kind: 'num', value: String(resolved) });
      continue;
    }

    return null;
  }

  return tokens;
}

function evaluateNumericExpr(expr: string, constants: Map<string, number>): number | null {
  const tokens = tokenizeNumericExpr(expr.trim(), constants);
  if (!tokens || tokens.length === 0) return null;

  let pos = 0;
  const peek = () => tokens[pos];

  const parseShift = (): number | null => {
    let left = parseAddSub();
    if (left === null) return null;
    while (peek()?.kind === 'op' && (peek()!.value === '<<' || peek()!.value === '>>')) {
      const op = tokens[pos++].value;
      const right = parseAddSub();
      if (right === null || right < 0 || right > 30) return null;
      left = op === '<<' ? left * (2 ** right) : Math.floor(left / (2 ** right));
    }
    return left;
  };

  const parseAddSub = (): number | null => {
    let left = parseMulDiv();
    if (left === null) return null;
    while (peek()?.kind === 'op' && (peek()!.value === '+' || peek()!.value === '-')) {
      const op = tokens[pos++].value;
      const right = parseMulDiv();
      if (right === null) return null;
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseMulDiv = (): number | null => {
    let left = parseUnary();
    if (left === null) return null;
    while (peek()?.kind === 'op' && (peek()!.value === '*' || peek()!.value === '/')) {
      const op = tokens[pos++].value;
      const right = parseUnary();
      if (right === null) return null;
      if (op === '/') {
        if (right === 0) return null;
        left = Math.trunc(left / right);
      } else {
        left *= right;
      }
    }
    return left;
  };

  const parseUnary = (): number | null => {
    if (peek()?.kind === 'op' && (peek()!.value === '+' || peek()!.value === '-')) {
      const op = tokens[pos++].value;
      const val = parseUnary();
      if (val === null) return null;
      return op === '-' ? -val : val;
    }
    return parsePrimary();
  };

  const parsePrimary = (): number | null => {
    const tok = peek();
    if (!tok) return null;
    if (tok.kind === 'num') {
      pos++;
      return Number(tok.value);
    }
    if (tok.kind === 'lparen') {
      pos++;
      const inner = parseShift();
      if (inner === null || peek()?.kind !== 'rparen') return null;
      pos++;
      return inner;
    }
    return null;
  };

  const value = parseShift();
  if (value === null || pos !== tokens.length || !Number.isFinite(value)) return null;
  return value;
}

// ─── Constant & Type Alias Extraction for Stack Array Sizing ────────────────

function collectConstantsAndAliases(
  commentFree: string,
  stripped: string
): { constants: Map<string, number>; typeAliases: Map<string, string> } {
  const constants = new Map<string, number>();
  const typeAliases = new Map<string, string>();
  const pendingConstExprs: Array<{ name: string; expr: string }> = [];

  // #define NAME VALUE
  const lines = commentFree.split('\n');
  for (const line of lines) {
    const m = line.match(/^\s*#\s*define\s+([A-Za-z_][A-Za-z0-9_]*)(?:\s+(.*))?$/);
    if (!m) continue;
    const name = m[1];
    const value = (m[2] || '').trim();
    if (!value) continue;
    // Skip function-like macros if line had `NAME(`
    if (new RegExp(`#\\s*define\\s+${name}\\(`).test(line)) continue;
    pendingConstExprs.push({ name, expr: value });
    if (/^(?:const\s+|unsigned\s+|signed\s+|long\s+|short\s+|std::)?[A-Za-z_][A-Za-z0-9_:<>,\s*]*$/.test(value)) {
      typeAliases.set(name, value);
    }
  }

  // using Name = Type;
  const usingRe = /\busing\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*([^;{}]+);/g;
  let um: RegExpExecArray | null;
  while ((um = usingRe.exec(stripped)) !== null) {
    typeAliases.set(um[1].trim(), um[2].replace(/\s+/g, ' ').trim());
  }

  // typedef Type Name;
  const typedefRe = /\btypedef\s+([^;{}]+?)\s+([A-Za-z_][A-Za-z0-9_]*)\s*;/g;
  let tm: RegExpExecArray | null;
  while ((tm = typedefRe.exec(stripped)) !== null) {
    typeAliases.set(tm[2].trim(), tm[1].replace(/\s+/g, ' ').trim());
  }

  // const / constexpr numeric constants: const int MAXN = 1e6 + 5;
  const constVarRe = /\b(?:const|constexpr)\s+(?:unsigned\s+|signed\s+|long\s+|short\s+)*(?:int|long|short|size_t|int32_t|int64_t|uint32_t|uint64_t|[A-Za-z_][A-Za-z0-9_]*)\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*([^;,{}]+);/g;
  let cm: RegExpExecArray | null;
  while ((cm = constVarRe.exec(stripped)) !== null) {
    pendingConstExprs.push({ name: cm[1].trim(), expr: cm[2].trim() });
  }

  // Multi-pass constant resolution (up to 4 passes for chained constants)
  for (let pass = 0; pass < 4; pass++) {
    let progressed = false;
    for (const item of pendingConstExprs) {
      if (constants.has(item.name)) continue;
      const val = evaluateNumericExpr(item.expr, constants);
      if (val !== null && val > 0) {
        constants.set(item.name, val);
        progressed = true;
      }
    }
    if (!progressed) break;
  }

  return { constants, typeAliases };
}

function estimateTypeByteSize(
  rawType: string,
  typeAliases: Map<string, string>,
  depth = 0,
  visited = new Set<string>()
): number {
  let t = rawType.replace(/\s+/g, ' ').trim();
  t = t.replace(/^(?:const|volatile|mutable|register|struct|class)\s+/g, '').trim();
  if (t.startsWith('std::')) t = t.slice(5).trim();

  if (depth < 6 && typeAliases.has(t) && !visited.has(t)) {
    const nextVisited = new Set(visited);
    nextVisited.add(t);
    return estimateTypeByteSize(typeAliases.get(t)!, typeAliases, depth + 1, nextVisited);
  }

  // Pointer types
  if (t.endsWith('*')) return 8;

  // pair<T1, T2>
  if (t.startsWith('pair<') && t.endsWith('>')) {
    const inner = t.slice(5, -1);
    const commaIdx = findTopLevelComma(inner);
    if (commaIdx !== -1) {
      const s1 = estimateTypeByteSize(inner.slice(0, commaIdx), typeAliases, depth + 1, visited);
      const s2 = estimateTypeByteSize(inner.slice(commaIdx + 1), typeAliases, depth + 1, visited);
      return Math.max(8, s1 + s2);
    }
    return 8;
  }

  const normalized = t.replace(/\s+/g, ' ').trim();
  switch (normalized) {
    case 'bool':
    case 'char':
    case 'signed char':
    case 'unsigned char':
    case 'int8_t':
    case 'uint8_t':
      return 1;
    case 'short':
    case 'short int':
    case 'signed short':
    case 'unsigned short':
    case 'unsigned short int':
    case 'int16_t':
    case 'uint16_t':
      return 2;
    case 'int':
    case 'signed':
    case 'signed int':
    case 'unsigned':
    case 'unsigned int':
    case 'long':
    case 'long int':
    case 'unsigned long':
    case 'unsigned long int':
    case 'float':
    case 'int32_t':
    case 'uint32_t':
      return 4;
    case 'long long':
    case 'long long int':
    case 'signed long long':
    case 'unsigned long long':
    case 'unsigned long long int':
    case 'double':
    case 'int64_t':
    case 'uint64_t':
    case 'size_t':
    case 'ptrdiff_t':
      return 8;
    case 'long double':
    case '__int128':
    case '__int128_t':
      return 16;
    default:
      // Conservative estimate for user structs or STL containers like vector/string
      if (/^(?:vector|string|deque|set|map|unordered_map|unordered_set)</.test(normalized) || normalized === 'string') {
        return 24;
      }
      return 8;
  }
}

function findTopLevelComma(text: string): number {
  let angle = 0;
  let paren = 0;
  let bracket = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '<') angle++;
    else if (ch === '>' && angle > 0) angle--;
    else if (ch === '(') paren++;
    else if (ch === ')' && paren > 0) paren--;
    else if (ch === '[') bracket++;
    else if (ch === ']' && bracket > 0) bracket--;
    else if (ch === ',' && angle === 0 && paren === 0 && bracket === 0) return i;
  }
  return -1;
}

function splitTopLevelCommas(text: string): Array<{ text: string; offset: number }> {
  const parts: Array<{ text: string; offset: number }> = [];
  let angle = 0;
  let paren = 0;
  let bracket = 0;
  let brace = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '<') angle++;
    else if (ch === '>' && angle > 0) angle--;
    else if (ch === '(') paren++;
    else if (ch === ')' && paren > 0) paren--;
    else if (ch === '[') bracket++;
    else if (ch === ']' && bracket > 0) bracket--;
    else if (ch === '{') brace++;
    else if (ch === '}' && brace > 0) brace--;
    else if (ch === ',' && angle === 0 && paren === 0 && bracket === 0 && brace === 0) {
      parts.push({ text: text.slice(start, i), offset: start });
      start = i + 1;
    }
  }
  parts.push({ text: text.slice(start), offset: start });
  return parts;
}

// ─── Rule 1: Large Local Stack Arrays (`cp-stack-array`) ────────────────────

function detectLargeLocalStackArrays(
  stripped: string,
  lineStarts: number[],
  constants: Map<string, number>,
  typeAliases: Map<string, string>,
  markers: CppCpLintMarker[]
): void {
  type ScopeKind = 'namespace' | 'struct' | 'function' | 'block';
  const scopeStack: ScopeKind[] = [];

  const isInsideFunctionStack = (): boolean => {
    if (scopeStack.length === 0) return false;
    const top = scopeStack[scopeStack.length - 1];
    return top === 'function' || top === 'block';
  };

  let stmtStart = 0;
  let parenDepth = 0;
  let angleDepth = 0;

  const inspectLocalStatement = (rawStmt: string, rawStmtOffset: number) => {
    const leadingWs = rawStmt.length - rawStmt.trimStart().length;
    const trimmed = rawStmt.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('[')) return;
    const absOffset = rawStmtOffset + leadingWs;

    // Parse leading qualifiers & base type
    let i = 0;
    const len = trimmed.length;
    const tokens: Array<{ tok: string; end: number }> = [];

    while (i < len) {
      while (i < len && /\s/.test(trimmed[i])) i++;
      if (i >= len) break;
      const start = i;
      if (!/[A-Za-z_]/.test(trimmed[i])) break;
      while (i < len && /[A-Za-z0-9_:]/.test(trimmed[i])) i++;
      const tok = trimmed.slice(start, i);

      if (tokens.length === 0 && NON_TYPE_LEADING_KEYWORDS.has(tok)) return;
      if (STORAGE_EXCLUSION_QUALIFIERS.has(tok)) return;

      // Consume template arguments <...>
      let k = i;
      while (k < len && /\s/.test(trimmed[k])) k++;
      if (k < len && trimmed[k] === '<') {
        const closeGt = findMatchingDelimiter(trimmed, k, '<', '>');
        if (closeGt !== -1) {
          tokens.push({ tok: trimmed.slice(start, closeGt + 1), end: closeGt + 1 });
          i = closeGt + 1;
          break;
        }
      }

      tokens.push({ tok, end: i });

      if (PURE_TYPE_QUALIFIERS.has(tok)) {
        // Pure qualifier (e.g. `const`, `volatile`) is always followed by the actual type token
        continue;
      }

      // Check if next token continues a multi-word primitive type (e.g. `unsigned long long`, `long double`)
      let peek = i;
      while (peek < len && /\s/.test(trimmed[peek])) peek++;
      if (peek < len && /[A-Za-z_]/.test(trimmed[peek])) {
        let pEnd = peek;
        while (pEnd < len && /[A-Za-z0-9_]/.test(trimmed[pEnd])) pEnd++;
        const nextTok = trimmed.slice(peek, pEnd);
        if (
          (PRIMITIVE_MODIFIER_WORDS.has(tok) && PRIMITIVE_CONTINUATION_WORDS.has(nextTok)) ||
          nextTok === 'const' ||
          nextTok === 'volatile'
        ) {
          continue;
        }
      }
      break;
    }

    if (tokens.length === 0) return;
    const typeEnd = tokens[tokens.length - 1].end;
    const typeStr = trimmed.slice(0, typeEnd).replace(/\s+/g, ' ').trim();
    const restOffsetInTrimmed = typeEnd;
    const declaratorsStr = trimmed.slice(restOffsetInTrimmed);
    if (!declaratorsStr.trim()) return;

    // Reject expressions like `arr[i] = 5` (where `arr` got eaten as type token and rest starts with `[`)
    if (/^\s*\[/.test(declaratorsStr)) return;
    if (/^\s*(?:<<|>>|=|\+=|-=|\*=|\/=|%=|\+\+|--|\.|->|\()/.test(declaratorsStr)) return;

    const elemBytes = estimateTypeByteSize(typeStr, typeAliases);
    const declarators = splitTopLevelCommas(declaratorsStr);

    for (const decl of declarators) {
      const declLeadWs = decl.text.length - decl.text.trimStart().length;
      const d = decl.text.trim();
      if (!d || !d.includes('[')) continue;

      const declMatch = d.match(/^([*&]*\s*)([A-Za-z_][A-Za-z0-9_]*)(\s*(?:\[[^\]]+\])+)/);
      if (!declMatch) continue;

      const ptrPrefix = declMatch[1].trim();
      const varName = declMatch[2];
      if (NON_TYPE_LEADING_KEYWORDS.has(varName)) continue;

      const dimsPart = declMatch[3];
      const dimRe = /\[([^\]]+)\]/g;
      let dm: RegExpExecArray | null;
      let totalElements = 1;
      let validDims = true;
      let dimCount = 0;

      while ((dm = dimRe.exec(dimsPart)) !== null) {
        const dimVal = evaluateNumericExpr(dm[1], constants);
        if (dimVal === null || dimVal <= 0) {
          validDims = false;
          break;
        }
        totalElements *= dimVal;
        dimCount++;
      }

      if (!validDims || dimCount === 0) continue;

      const effectiveElemBytes = ptrPrefix.includes('*') ? 8 : elemBytes;
      const totalBytes = totalElements * effectiveElemBytes;
      if (totalBytes >= STACK_ARRAY_THRESHOLD_BYTES) {
        const mb = totalBytes / (1024 * 1024);
        const mbText = mb >= 10 ? mb.toFixed(0) : mb.toFixed(1);
        const startOff = absOffset + restOffsetInTrimmed + decl.offset + declLeadWs;
        const endOff = startOff + declMatch[0].length;
        const startPos = offsetToLineCol(lineStarts, startOff);
        const endPos = offsetToLineCol(lineStarts, endOff);
        markers.push({
          line: startPos.line,
          startCol: startPos.col,
          endCol: endPos.line === startPos.line ? Math.max(startPos.col + 1, endPos.col) : startPos.col + declMatch[0].length,
          severity: 'warning',
          code: 'cp-stack-array',
          message: `Mảng cục bộ \`${varName}\` (~${mbText} MB) dễ tràn Stack (Stack Overflow). Nên khai báo toàn cục hoặc dùng std::vector.`
        });
      }
    }
  };

  for (let i = 0; i < stripped.length; i++) {
    const ch = stripped[i];
    if (ch === '(') parenDepth++;
    else if (ch === ')' && parenDepth > 0) parenDepth--;
    else if (ch === '<' && parenDepth === 0) angleDepth++;
    else if (ch === '>' && angleDepth > 0) angleDepth--;
    else if (parenDepth === 0 && ch === '{') {
      const header = stripped.slice(stmtStart, i).trim();

      // Check if this is an initializer brace `{0}` / `= {...}` rather than a block scope
      const closeBrace = findMatchingDelimiter(stripped, i, '{', '}');
      const afterClose = closeBrace !== -1 ? stripped.slice(closeBrace + 1).trimStart() : '';
      const isInitializerBrace =
        closeBrace !== -1 &&
        (header.endsWith('=') ||
          (isInsideFunctionStack() &&
            header.length > 0 &&
            !/^(?:if|else|for|while|do|switch|try|catch|struct|class|union|enum|namespace)\b/.test(header) &&
            !header.endsWith(')') &&
            (afterClose.startsWith(';') || afterClose.startsWith(','))));

      if (isInitializerBrace) {
        i = closeBrace;
        continue;
      }

      if (/\bnamespace\b/.test(header)) {
        scopeStack.push('namespace');
      } else if (/\b(?:struct|class|union|enum)\b/.test(header) && !/\)\s*(?:const|noexcept)?\s*$/.test(header)) {
        scopeStack.push('struct');
      } else if (isInsideFunctionStack()) {
        scopeStack.push('block');
      } else {
        scopeStack.push('function');
      }

      stmtStart = i + 1;
      angleDepth = 0;
    } else if (parenDepth === 0 && ch === '}') {
      if (scopeStack.length > 0) scopeStack.pop();
      stmtStart = i + 1;
      angleDepth = 0;
    } else if (parenDepth === 0 && ch === ';') {
      if (isInsideFunctionStack()) {
        inspectLocalStatement(stripped.slice(stmtStart, i), stmtStart);
      }
      stmtStart = i + 1;
      angleDepth = 0;
    }
  }
}

// ─── Rule 2: `endl` Inside Loops (`cp-endl-in-loop`) ────────────────────────

function findLoopBodyRanges(stripped: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  const len = stripped.length;

  const findSingleStatementEnd = (startIdx: number): number => {
    let i = startIdx;
    let paren = 0;
    while (i < len) {
      while (i < len && /\s/.test(stripped[i])) i++;
      if (i >= len) return len;
      if (stripped[i] === '{') {
        const close = findMatchingDelimiter(stripped, i, '{', '}');
        return close === -1 ? len : close + 1;
      }
      // Nested control header: `if (...) stmt`, `for (...) stmt`, `while (...) stmt`
      const nestedCtrl = stripped.slice(i).match(/^(?:if|for|while|switch)\s*\(/);
      if (nestedCtrl) {
        const openP = i + nestedCtrl[0].length - 1;
        const closeP = findMatchingDelimiter(stripped, openP, '(', ')');
        if (closeP === -1) return len;
        i = closeP + 1;
        continue;
      }
      // Scan until ';' at parenDepth 0
      while (i < len) {
        const ch = stripped[i];
        if (ch === '(') paren++;
        else if (ch === ')' && paren > 0) paren--;
        else if (paren === 0 && (ch === ';' || ch === '}')) {
          return ch === ';' ? i + 1 : i;
        }
        i++;
      }
      return len;
    }
    return len;
  };

  // for (...) / while (...)
  const loopRe = /\b(?:for|while)\s*\(/g;
  let m: RegExpExecArray | null;
  while ((m = loopRe.exec(stripped)) !== null) {
    const openParen = m.index + m[0].length - 1;
    const closeParen = findMatchingDelimiter(stripped, openParen, '(', ')');
    if (closeParen === -1) continue;

    let bodyStart = closeParen + 1;
    while (bodyStart < len && /\s/.test(stripped[bodyStart])) bodyStart++;
    if (bodyStart >= len || stripped[bodyStart] === ';') continue;

    if (stripped[bodyStart] === '{') {
      const closeBrace = findMatchingDelimiter(stripped, bodyStart, '{', '}');
      if (closeBrace !== -1) {
        ranges.push([bodyStart, closeBrace]);
      }
    } else {
      const stmtEnd = findSingleStatementEnd(bodyStart);
      if (stmtEnd > bodyStart) {
        ranges.push([bodyStart, stmtEnd]);
      }
    }
  }

  // do { ... } while (...)
  const doRe = /\bdo\b\s*\{/g;
  while ((m = doRe.exec(stripped)) !== null) {
    const openBrace = m.index + m[0].length - 1;
    const closeBrace = findMatchingDelimiter(stripped, openBrace, '{', '}');
    if (closeBrace !== -1) {
      ranges.push([openBrace, closeBrace]);
    }
  }

  return ranges;
}

function detectEndlInLoops(
  commentFree: string,
  stripped: string,
  lineStarts: number[],
  markers: CppCpLintMarker[]
): void {
  // Respect `#define endl '\n'` (common CP idiom that disables flushing)
  if (/^\s*#\s*define\s+endl\b/m.test(commentFree)) return;

  const loopRanges = findLoopBodyRanges(stripped);
  if (loopRanges.length === 0) return;

  const endlRe = /\b(?:std::)?endl\b/g;
  let m: RegExpExecArray | null;
  while ((m = endlRe.exec(stripped)) !== null) {
    const offset = m.index;
    const inLoop = loopRanges.some(([start, end]) => offset >= start && offset < end);
    if (!inLoop) continue;

    const pos = offsetToLineCol(lineStarts, offset);
    markers.push({
      line: pos.line,
      startCol: pos.col,
      endCol: pos.col + m[0].length,
      severity: 'warning',
      code: 'cp-endl-in-loop',
      message: 'Dùng `endl` trong vòng lặp làm flush bộ đệm liên tục (dễ TLE). Nên thay bằng `\'\\n\'`.'
    });
  }
}

// ─── Rule 3: Unsafe `gets(` (`cp-unsafe-gets`) ──────────────────────────────

function detectUnsafeGets(
  stripped: string,
  lineStarts: number[],
  markers: CppCpLintMarker[]
): void {
  const getsRe = /\bgets\s*\(/g;
  let m: RegExpExecArray | null;
  while ((m = getsRe.exec(stripped)) !== null) {
    // Ignore member calls like `obj.gets(` or `ptr->gets(`
    let prev = m.index - 1;
    while (prev >= 0 && /\s/.test(stripped[prev])) prev--;
    if (prev >= 0 && (stripped[prev] === '.' || stripped[prev] === '>')) continue;

    const pos = offsetToLineCol(lineStarts, m.index);
    markers.push({
      line: pos.line,
      startCol: pos.col,
      endCol: pos.col + m[0].length,
      severity: 'warning',
      code: 'cp-unsafe-gets',
      message: 'Hàm `gets()` đã bị xóa từ chuẩn C++14/17 (dễ lỗi biên dịch và tràn bộ đệm). Hãy dùng `getline(cin, s)`.'
    });
  }
}

// ─── Rule 4: Fast I/O Hint (`cp-fast-io`) ───────────────────────────────────

function detectMissingFastIo(
  stripped: string,
  lineStarts: number[],
  markers: CppCpLintMarker[]
): void {
  const usesCinCout = /\b(?:std::)?(?:cin|cout)\b/.test(stripped);
  if (!usesCinCout) return;

  const hasLoop = /\b(?:for|while)\s*\(/.test(stripped);
  if (!hasLoop) return;

  if (/\bsync_with_stdio\b/.test(stripped)) return;
  if (/\b(?:scanf|printf)\b/.test(stripped)) return;

  const mainMatch = /\b(?:int|signed|int32_t)\s+main\s*\(/.exec(stripped);
  if (mainMatch) {
    const pos = offsetToLineCol(lineStarts, mainMatch.index);
    const labelLen = mainMatch[0].replace(/\s*\($/, '').length;
    markers.push({
      line: pos.line,
      startCol: pos.col,
      endCol: pos.col + Math.max(4, labelLen),
      severity: 'info',
      code: 'cp-fast-io',
      message: 'Gợi ý bật `ios::sync_with_stdio(false); cin.tie(nullptr);` trong main() khi I/O lớn để tránh TLE.'
    });
    return;
  }

  const ioMatch = /\b(?:std::)?(?:cin|cout)\b/.exec(stripped);
  if (ioMatch) {
    const pos = offsetToLineCol(lineStarts, ioMatch.index);
    markers.push({
      line: pos.line,
      startCol: pos.col,
      endCol: pos.col + ioMatch[0].length,
      severity: 'info',
      code: 'cp-fast-io',
      message: 'Gợi ý bật `ios::sync_with_stdio(false); cin.tie(nullptr);` trong main() khi I/O lớn để tránh TLE.'
    });
  }
}

// ─── Public API: analyzeCppCpLint ───────────────────────────────────────────

export function analyzeCppCpLint(code: string): CppCpLintMarker[] {
  if (typeof code !== 'string' || !code.trim()) return [];

  const commentFree = stripCommentsAndStrings(code, { keepStrings: true });
  const stripped = stripCommentsAndStrings(code);
  const lineStarts = buildLineStarts(stripped);
  const markers: CppCpLintMarker[] = [];

  const { constants, typeAliases } = collectConstantsAndAliases(commentFree, stripped);

  detectLargeLocalStackArrays(stripped, lineStarts, constants, typeAliases, markers);
  detectEndlInLoops(commentFree, stripped, lineStarts, markers);
  detectUnsafeGets(stripped, lineStarts, markers);
  detectMissingFastIo(stripped, lineStarts, markers);

  markers.sort((a, b) => a.line - b.line || a.startCol - b.startCol);
  return markers;
}

// ─── Public API: detectFreopenInCode ────────────────────────────────────────

function resolveFreopenFilenameExpr(rawExpr: string, stringMacros: Map<string, string>): string | null {
  const tokens: string[] = [];
  const tokenRe = /"((?:\\.|[^"\\])*)"|([A-Za-z_][A-Za-z0-9_]*)/g;
  let m: RegExpExecArray | null;
  let lastEnd = 0;

  while ((m = tokenRe.exec(rawExpr)) !== null) {
    const gap = rawExpr.slice(lastEnd, m.index).trim();
    if (gap.length > 0) return null;
    lastEnd = m.index + m[0].length;

    if (m[1] !== undefined) {
      tokens.push(m[1]);
    } else if (m[2] !== undefined) {
      const macroVal = stringMacros.get(m[2]);
      if (macroVal === undefined) return null;
      tokens.push(macroVal);
    }
  }

  if (rawExpr.slice(lastEnd).trim().length > 0) return null;
  const combined = tokens.join('').trim();
  return combined.length > 0 ? combined : null;
}

/**
 * Extracts active (non-commented) `freopen("...", "r", stdin)` and `freopen("...", "w", stdout)`
 * filenames from C++ source code.
 */
export function detectFreopenInCode(code: string): { inputFile: string; outputFile: string } | null {
  if (typeof code !== 'string' || !code.trim()) return null;

  // Strip ONLY comments so commented-out `// freopen(...)` or `/* freopen(...) */` are ignored
  const commentFree = stripCommentsAndStrings(code, { keepStrings: true });

  // Collect string-literal `#define TASK "BAI1"` macros for patterns like `freopen(TASK ".INP", "r", stdin)`
  const stringMacros = new Map<string, string>();
  const defineStrRe = /^\s*#\s*define\s+([A-Za-z_][A-Za-z0-9_]*)\s+"((?:\\.|[^"\\])*)"\s*$/gm;
  let dm: RegExpExecArray | null;
  while ((dm = defineStrRe.exec(commentFree)) !== null) {
    stringMacros.set(dm[1], dm[2]);
  }

  let inputFile = '';
  let outputFile = '';

  const freopenRe = /\b(?:std::)?freopen\s*\(\s*([^,()]+?)\s*,\s*"([^"]*)"\s*,\s*(?:std::)?(stdin|stdout)\s*\)/g;
  let fm: RegExpExecArray | null;
  while ((fm = freopenRe.exec(commentFree)) !== null) {
    const filename = resolveFreopenFilenameExpr(fm[1].trim(), stringMacros);
    if (!filename) continue;
    const mode = fm[2].trim().toLowerCase();
    const stream = fm[3].trim();

    if (stream === 'stdin' || (!stream && mode.startsWith('r'))) {
      if (!inputFile) inputFile = filename;
    } else if (stream === 'stdout' || (!stream && (mode.startsWith('w') || mode.startsWith('a')))) {
      if (!outputFile) outputFile = filename;
    }
  }

  if (!inputFile && !outputFile) return null;
  return { inputFile, outputFile };
}
