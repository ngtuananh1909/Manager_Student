/**
 * Code::Blocks-Grade C++17 Contextual IntelliSense Provider for Monaco Editor
 * Provides:
 *  1. Contextual CompletionItemProvider (`.` / `->` / `::` STL & user struct members, `#include <...>` / `"..."`, workspace symbols, C++17 algorithms & essential control-flow snippets)
 *  2. SignatureHelpProvider (parameter hints & active parameter highlighting for STL functions, STL methods, and user functions/methods)
 *  3. HoverProvider (inferred variable types, user function/struct signatures, and STL docs with complexity)
 */

import {
  CPP17_HEADERS,
  STL_GLOBAL_FUNCTIONS,
  STL_MEMBER_CATALOG,
  type CppWorkspaceSymbolIndex,
  extractLeftHandExpression,
  getContextualMembers,
  inferExpressionType,
  mergeCppSymbolIndices,
  scanCppSymbols,
  stripCommentsAndStrings
} from './cppWorkspaceSymbols';

export interface CppWorkspaceFileInput {
  name: string;
  content: string;
  folder?: string;
}

type WorkspaceContextGetter = () => CppWorkspaceFileInput[];

const registeredMonacoInstances = new WeakSet<object>();
let workspaceContextProvider: WorkspaceContextGetter | null = null;

interface CachedIndexEntry {
  versionId: number;
  workspaceSig: string;
  index: CppWorkspaceSymbolIndex;
}

const modelIndexCache = new WeakMap<object, CachedIndexEntry>();

const STL_CONTAINER_DESCRIPTIONS: Record<string, string> = {
  vector: 'Mảng động liên tiếp std::vector<T> — truy cập O(1), push_back O(1) amortized',
  string: 'Chuỗi ký tự động std::string — hỗ trợ substr, find, c_str',
  pair: 'Cặp hai giá trị std::pair<T1, T2> (.first, .second)',
  tuple: 'Bộ nhiều phần tử std::tuple<Types...> (truy cập bằng std::get<I>(t))',
  array: 'Mảng kích thước cố định std::array<T, N>',
  map: 'Cây đỏ-đen khóa-giá trị có thứ tự std::map<K, V> — thao tác O(log N)',
  unordered_map: 'Bảng băm khóa-giá trị std::unordered_map<K, V> — O(1) trung bình',
  multimap: 'Cây khóa-giá trị cho phép trùng khóa std::multimap<K, V>',
  set: 'Tập hợp phần tử duy nhất có thứ tự std::set<T> — O(log N)',
  unordered_set: 'Bảng băm tập hợp std::unordered_set<T> — O(1) trung bình',
  multiset: 'Tập hợp có thứ tự cho phép trùng lặp std::multiset<T> — O(log N)',
  priority_queue: 'Hàng đợi ưu tiên (Heap) std::priority_queue<T> — push/pop O(log N), top O(1)',
  queue: 'Hàng đợi FIFO std::queue<T> — push/pop/front O(1)',
  stack: 'Ngăn xếp LIFO std::stack<T> — push/pop/top O(1)',
  deque: 'Hàng đợi hai đầu std::deque<T> — thêm/xóa hai đầu O(1)',
  list: 'Danh sách liên kết đôi std::list<T> — chèn/xóa tại iterator O(1)',
  bitset: 'Mảng bit cố định std::bitset<N> — thao tác bit tăng tốc 64 lần',
  mt19937: 'Bộ sinh số ngẫu nhiên 32-bit Mersenne Twister (<random>)',
  mt19937_64: 'Bộ sinh số ngẫu nhiên 64-bit Mersenne Twister (<random>)',
  istream: 'Luồng nhập chuẩn std::istream (cin)',
  ostream: 'Luồng xuất chuẩn std::ostream (cout, cerr)',
  ifstream: 'Luồng đọc tệp std::ifstream (<fstream>)',
  ofstream: 'Luồng ghi tệp std::ofstream (<fstream>)',
  stringstream: 'Luồng phân tích/tạo chuỗi std::stringstream (<sstream>)'
};

const STL_CONTAINER_SNIPPETS: Record<string, string> = {
  vector: 'vector<${1:int}> ${2:v}',
  string: 'string ${1:s}',
  pair: 'pair<${1:int}, ${2:int}> ${3:p}',
  tuple: 'tuple<${1:int}, ${2:int}, ${3:int}> ${4:t}',
  array: 'array<${1:int}, ${2:N}> ${3:a}',
  map: 'map<${1:int}, ${2:int}> ${3:mp}',
  unordered_map: 'unordered_map<${1:int}, ${2:int}> ${3:mp}',
  multimap: 'multimap<${1:int}, ${2:int}> ${3:mp}',
  set: 'set<${1:int}> ${2:st}',
  unordered_set: 'unordered_set<${1:int}> ${2:st}',
  multiset: 'multiset<${1:int}> ${2:ms}',
  priority_queue: 'priority_queue<${1:int}> ${2:pq}',
  queue: 'queue<${1:int}> ${2:q}',
  stack: 'stack<${1:int}> ${2:stk}',
  deque: 'deque<${1:int}> ${2:dq}',
  list: 'list<${1:int}> ${2:lst}',
  bitset: 'bitset<${1:1005}> ${2:bs}',
  mt19937: 'mt19937 ${1:rng}(${2:seed})',
  mt19937_64: 'mt19937_64 ${1:rng}(${2:seed})',
  ifstream: 'ifstream ${1:fin}("${2:input.inp}")',
  ofstream: 'ofstream ${1:fout}("${2:output.out}")',
  stringstream: 'stringstream ${1:ss}(${2:line})'
};

/**
 * Registers a callback returning all open/saved files in the active problem workspace
 * so `#include "..."`, symbol completion, Signature Help, and Hover include workspace headers.
 */
export function setCppWorkspaceContextProvider(getter: WorkspaceContextGetter | null): void {
  workspaceContextProvider = typeof getter === 'function' ? getter : null;
}

function getWorkspaceFilesSafe(): CppWorkspaceFileInput[] {
  if (!workspaceContextProvider) return [];
  try {
    const files = workspaceContextProvider();
    if (!Array.isArray(files)) return [];
    return files.filter(
      (f): f is CppWorkspaceFileInput =>
        Boolean(f) && typeof f.name === 'string' && typeof f.content === 'string'
    );
  } catch {
    return [];
  }
}

function normalizeHeaderPath(file: CppWorkspaceFileInput): {
  relativePath: string;
  baseName: string;
  folder: string;
} {
  const cleanName = file.name.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+|\/+$/g, '');
  const cleanFolder = typeof file.folder === 'string'
    ? file.folder.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+|\/+$/g, '')
    : '';
  const hasDirInName = cleanName.includes('/');
  const relativePath = !hasDirInName && cleanFolder ? `${cleanFolder}/${cleanName}` : cleanName;
  const slashIdx = relativePath.lastIndexOf('/');
  const baseName = slashIdx >= 0 ? relativePath.slice(slashIdx + 1) : relativePath;
  const folder = slashIdx >= 0 ? relativePath.slice(0, slashIdx) : '';
  return { relativePath, baseName, folder };
}

function normalizeIncludeTarget(rawInclude: string): { relativePath: string; baseName: string } {
  const normalized = rawInclude
    .trim()
    .replace(/\\/g, '/')
    .replace(/^(?:\.\/)+/, '')
    .replace(/^\/+|\/+$/g, '');
  const slashIdx = normalized.lastIndexOf('/');
  const baseName = slashIdx >= 0 ? normalized.slice(slashIdx + 1) : normalized;
  return { relativePath: normalized, baseName };
}

function extractLocalIncludePaths(code: string): string[] {
  const commentFree = stripCommentsAndStrings(code, { keepStrings: true });
  const includes: string[] = [];
  const re = /^\s*#\s*include\s*"([^"]+)"/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(commentFree)) !== null) {
    const target = m[1].trim();
    if (target) includes.push(target);
  }
  return includes;
}

function getWorkspaceHeaderFiles(): CppWorkspaceFileInput[] {
  return getWorkspaceFilesSafe().filter((f) => /\.(h|hpp|hh|hxx)$/i.test(f.name));
}

function getModelFileName(model: any): string {
  try {
    const rawPath = model?.uri?.path || model?.uri?.toString?.() || '';
    const normalized = String(rawPath).replace(/\\/g, '/').replace(/^\/+/, '');
    return normalized || 'main.cpp';
  } catch {
    return 'main.cpp';
  }
}

function getSymbolIndexForModel(model: any): CppWorkspaceSymbolIndex {
  const versionId = typeof model.getVersionId === 'function' ? model.getVersionId() : -1;
  const headerFiles = getWorkspaceHeaderFiles();
  const normalizedHeaders = headerFiles.map((file) => ({
    file,
    ...normalizeHeaderPath(file)
  }));
  const workspaceSig = normalizedHeaders
    .map((h) => `${h.relativePath}:${h.file.content.length}`)
    .join('|');

  if (typeof model === 'object' && model !== null && versionId >= 0) {
    const cached = modelIndexCache.get(model);
    if (cached && cached.versionId === versionId && cached.workspaceSig === workspaceSig) {
      return cached.index;
    }
  }

  const activeName = getModelFileName(model);
  const activeBaseName = activeName.split('/').pop() || activeName;
  const activeCode = typeof model.getValue === 'function' ? model.getValue() : '';
  const indices: CppWorkspaceSymbolIndex[] = [scanCppSymbols(activeCode, activeBaseName)];

  const includedRaw = extractLocalIncludePaths(activeCode).map(normalizeIncludeTarget);
  const addedPaths = new Set<string>();

  const appendHeader = (h: { file: CppWorkspaceFileInput; relativePath: string; baseName: string }) => {
    const key = h.relativePath.toLowerCase();
    if (addedPaths.has(key)) return;
    if (h.relativePath === activeName || h.baseName === activeBaseName) {
      if (h.relativePath === activeName || (!activeName.includes('/') && h.baseName === activeName)) {
        return;
      }
    }
    addedPaths.add(key);
    indices.push(scanCppSymbols(h.file.content, h.relativePath));
  };

  // 1. Prioritize headers explicitly referenced by `#include "folder/name"` or `#include "name"`
  for (const inc of includedRaw) {
    const incRelLower = inc.relativePath.toLowerCase();
    const incBaseLower = inc.baseName.toLowerCase();
    const exactPathMatch = normalizedHeaders.find(
      (h) => h.relativePath.toLowerCase() === incRelLower
    );
    if (exactPathMatch) {
      appendHeader(exactPathMatch);
      continue;
    }
    const suffixOrBaseMatch = normalizedHeaders.find(
      (h) =>
        h.relativePath.toLowerCase().endsWith(`/${incRelLower}`) ||
        h.baseName.toLowerCase() === incBaseLower
    );
    if (suffixOrBaseMatch) {
      appendHeader(suffixOrBaseMatch);
    }
  }

  // 2. Merge any remaining workspace header files
  for (const h of normalizedHeaders) {
    appendHeader(h);
  }

  const merged = mergeCppSymbolIndices(indices);
  if (typeof model === 'object' && model !== null && versionId >= 0) {
    modelIndexCache.set(model, { versionId, workspaceSig, index: merged });
  }
  return merged;
}

function isInsideCommentOnLine(lineContent: string, cursorCol0: number): boolean {
  let inDouble = false;
  let inSingle = false;
  for (let i = 0; i < cursorCol0 && i < lineContent.length; i++) {
    const ch = lineContent[i];
    const next = i + 1 < lineContent.length ? lineContent[i + 1] : '';
    if (inDouble) {
      if (ch === '\\') {
        i++;
      } else if (ch === '"') {
        inDouble = false;
      }
      continue;
    }
    if (inSingle) {
      if (ch === '\\') {
        i++;
      } else if (ch === '\'') {
        inSingle = false;
      }
      continue;
    }
    if (ch === '/' && next === '/') return true;
    if (ch === '/' && next === '*') {
      const closeIdx = lineContent.indexOf('*/', i + 2);
      if (closeIdx === -1 || closeIdx + 2 > cursorCol0) return true;
      i = closeIdx + 1;
      continue;
    }
    if (ch === '"') inDouble = true;
    else if (ch === '\'') inSingle = true;
  }
  return false;
}

function isInsideBlockCommentBeforeLine(model: any, lineNumber: number): boolean {
  if (lineNumber <= 1 || typeof model.getValueInRange !== 'function') return false;
  try {
    const prefix = model.getValueInRange({
      startLineNumber: Math.max(1, lineNumber - 200),
      startColumn: 1,
      endLineNumber: lineNumber - 1,
      endColumn: model.getLineMaxColumn(lineNumber - 1)
    });
    let inBlock = false;
    let inDouble = false;
    let inSingle = false;
    for (let i = 0; i < prefix.length; i++) {
      const ch = prefix[i];
      const next = prefix[i + 1] || '';
      if (inBlock) {
        if (ch === '*' && next === '/') {
          inBlock = false;
          i++;
        }
        continue;
      }
      if (inDouble) {
        if (ch === '\\') i++;
        else if (ch === '"' || ch === '\n') inDouble = false;
        continue;
      }
      if (inSingle) {
        if (ch === '\\') i++;
        else if (ch === '\'' || ch === '\n') inSingle = false;
        continue;
      }
      if (ch === '/' && next === '/') {
        const nl = prefix.indexOf('\n', i + 2);
        if (nl === -1) break;
        i = nl;
        continue;
      }
      if (ch === '/' && next === '*') {
        inBlock = true;
        i++;
        continue;
      }
      if (ch === '"') inDouble = true;
      else if (ch === '\'') inSingle = true;
    }
    return inBlock;
  } catch {
    return false;
  }
}

function detectMemberAccessContext(
  textBefore: string
): { expr: string; operator: '.' | '->' | '::'; partial: string } | null {
  // Match optional partial identifier after '.', '->', or '::'
  const m = textBefore.match(/^(.*?)(\.|->|::)\s*([A-Za-z_][A-Za-z0-9_]*)?$/);
  if (!m) return null;

  const beforeOp = m[1];
  const operator = m[2] as '.' | '->' | '::';
  const partial = m[3] || '';

  // Ignore floating-point numbers like `3.14` or `10.` or `1e9.`
  if (operator === '.' && /(?:^|[^A-Za-z0-9_)\]])\d+$/.test(beforeOp.trimEnd())) {
    return null;
  }

  // Ignore `...` variadic token
  if (operator === '.' && beforeOp.endsWith('.')) {
    return null;
  }

  const expr = extractLeftHandExpression(beforeOp);
  if (!expr) return null;

  return { expr, operator, partial };
}

function mapMemberKindToMonaco(kind: string, CompletionItemKind: any): number {
  switch (kind) {
    case 'method':
      return CompletionItemKind.Method;
    case 'property':
      return CompletionItemKind.Field;
    case 'function':
      return CompletionItemKind.Function;
    case 'type':
      return CompletionItemKind.Class;
    case 'constant':
      return CompletionItemKind.Constant;
    default:
      return CompletionItemKind.Property;
  }
}

function formatDocumentation(detail: string, signature?: string, complexity?: string): { value: string } {
  const parts: string[] = [];
  if (signature) {
    parts.push(`\`\`\`cpp\n${signature}\n\`\`\``);
  }
  if (detail) {
    parts.push(detail);
  }
  if (complexity) {
    parts.push(`**Độ phức tạp:** \`${complexity}\``);
  }
  return { value: parts.join('\n\n') };
}

// ─── Signature Help Active Call Scanner ─────────────────────────────────────

interface ActiveCallContext {
  funcName: string;
  receiverExpr: string | null;
  operator: '.' | '->' | null;
  activeParameter: number;
}

function findActiveCallContext(model: any, position: any): ActiveCallContext | null {
  const startLine = Math.max(1, position.lineNumber - 8);
  const chunks: string[] = [];
  for (let ln = startLine; ln <= position.lineNumber; ln++) {
    const raw = model.getLineContent(ln);
    chunks.push(ln === position.lineNumber ? raw.slice(0, position.column - 1) : raw);
  }
  const text = stripCommentsAndStrings(chunks.join('\n'));

  let parenDepth = 0;
  let bracketDepth = 0;
  let braceDepth = 0;
  let commaCount = 0;
  let openParenIdx = -1;

  for (let i = text.length - 1; i >= 0; i--) {
    const ch = text[i];
    if (ch === ')') parenDepth++;
    else if (ch === '(') {
      if (parenDepth === 0) {
        openParenIdx = i;
        break;
      }
      parenDepth--;
    } else if (ch === ']') bracketDepth++;
    else if (ch === '[' && bracketDepth > 0) bracketDepth--;
    else if (ch === '}') braceDepth++;
    else if (ch === '{' && braceDepth > 0) braceDepth--;
    else if (ch === ',' && parenDepth === 0 && bracketDepth === 0 && braceDepth === 0) {
      commaCount++;
    } else if (ch === ';' && parenDepth === 0 && braceDepth === 0) {
      break;
    }
  }

  if (openParenIdx === -1) return null;

  const beforeOpen = text.slice(0, openParenIdx).trimEnd();
  const nameMatch = beforeOpen.match(/([A-Za-z_][A-Za-z0-9_]*)$/);
  if (!nameMatch) return null;

  const funcName = nameMatch[1];
  const beforeNameRaw = beforeOpen.slice(0, beforeOpen.length - funcName.length);
  const trailingWs = beforeNameRaw.slice(beforeNameRaw.trimEnd().length);
  const beforeName = beforeNameRaw.trimEnd();
  const hasNewlineBeforeName = trailingWs.includes('\n');

  // Check if preceded by `.` or `->` on the same statement line (ignore incomplete `.` on a prior line)
  if (!hasNewlineBeforeName && beforeName.endsWith('->')) {
    const receiverExpr = extractLeftHandExpression(beforeName.slice(0, -2));
    return {
      funcName,
      receiverExpr: receiverExpr || null,
      operator: '->',
      activeParameter: commaCount
    };
  }
  if (!hasNewlineBeforeName && beforeName.endsWith('.') && !beforeName.endsWith('..')) {
    const receiverExpr = extractLeftHandExpression(beforeName.slice(0, -1));
    return {
      funcName,
      receiverExpr: receiverExpr || null,
      operator: '.',
      activeParameter: commaCount
    };
  }

  return {
    funcName,
    receiverExpr: null,
    operator: null,
    activeParameter: commaCount
  };
}

// ─── Main Registration Entry Point ──────────────────────────────────────────

export function registerCppSuggestions(monaco: any): void {
  if (!monaco || !monaco.languages) return;
  if (typeof monaco === 'object' && registeredMonacoInstances.has(monaco)) return;
  if (typeof monaco === 'object') registeredMonacoInstances.add(monaco);

  const { CompletionItemKind, CompletionItemInsertTextRule } = monaco.languages;

  // ── 1. Contextual CompletionItemProvider ──────────────────────────────────
  monaco.languages.registerCompletionItemProvider('cpp', {
    triggerCharacters: ['.', '>', ':', '#', '<', '"', '/'],
    provideCompletionItems: (model: any, position: any) => {
      const lineContent: string = model.getLineContent(position.lineNumber);
      const col0 = Math.max(0, position.column - 1);
      const textBefore = lineContent.slice(0, col0);
      const textAfter = lineContent.slice(col0);

      // Ignore comments
      if (isInsideCommentOnLine(lineContent, col0) || isInsideBlockCommentBeforeLine(model, position.lineNumber)) {
        return { suggestions: [] };
      }

      // Context A: `#include <...` -> ONLY C++17 standard headers
      const angleIncludeMatch = textBefore.match(/^\s*#\s*include\s*<([^>]*)$/);
      if (angleIncludeMatch) {
        const typed = angleIncludeMatch[1];
        const startCol = position.column - typed.length;
        const hasClosingAngle = textAfter.startsWith('>');
        const range = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: startCol,
          endColumn: position.column
        };
        return {
          suggestions: CPP17_HEADERS.map((h, idx) => ({
            label: h.name,
            kind: CompletionItemKind.File,
            insertText: hasClosingAngle ? h.name : `${h.name}>`,
            detail: h.detail,
            documentation: { value: `\`#include <${h.name}>\`\n\n${h.detail}` },
            sortText: `0_${String(idx).padStart(3, '0')}_${h.name}`,
            range
          }))
        };
      }

      // Context B: `#include "...` -> ONLY workspace .h / .hpp headers
      const quoteIncludeMatch = textBefore.match(/^\s*#\s*include\s*"([^"]*)$/);
      if (quoteIncludeMatch) {
        const typed = quoteIncludeMatch[1];
        const startCol = position.column - typed.length;
        const hasClosingQuote = textAfter.startsWith('"');
        const range = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: startCol,
          endColumn: position.column
        };
        const seenHeaderPaths = new Set<string>();
        const headers = getWorkspaceHeaderFiles()
          .map((f) => normalizeHeaderPath(f))
          .filter((h) => {
            const key = h.relativePath.toLowerCase();
            if (seenHeaderPaths.has(key)) return false;
            seenHeaderPaths.add(key);
            return true;
          })
          .sort((a, b) => a.relativePath.localeCompare(b.relativePath));
        return {
          suggestions: headers.map((header, idx) => ({
            label: header.relativePath,
            kind: CompletionItemKind.File,
            insertText: hasClosingQuote ? header.relativePath : `${header.relativePath}"`,
            detail: header.folder
              ? `Header trong thư mục ${header.folder}/`
              : 'Header trong Workspace hiện tại',
            documentation: {
              value: `\`#include "${header.relativePath}"\` — Tệp header tự viết trong Workspace`
            },
            sortText: `0_${String(idx).padStart(3, '0')}_${header.relativePath}`,
            range
          }))
        };
      }

      // Context C & D: Member access `expr.` / `expr->` or Scope resolution `std::` / `Struct::`
      const memberCtx = detectMemberAccessContext(textBefore);
      if (memberCtx) {
        const index = getSymbolIndexForModel(model);
        const members = getContextualMembers(memberCtx.expr, memberCtx.operator, index);
        const range = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: position.column - memberCtx.partial.length,
          endColumn: position.column
        };

        return {
          suggestions: members.map((m, idx) => ({
            label: m.name,
            kind: mapMemberKindToMonaco(m.kind, CompletionItemKind),
            insertText: m.insertText,
            insertTextRules: m.isSnippet ? CompletionItemInsertTextRule.InsertAsSnippet : undefined,
            detail: m.returnType ? `${m.returnType} — ${m.detail}` : m.detail,
            documentation: formatDocumentation(m.detail, m.signature, m.complexity),
            sortText: `0_${String(idx).padStart(3, '0')}_${m.name}`,
            range
          }))
        };
      }

      // Do not trigger general popup immediately after statement terminators or closing punctuation
      if (/[;{}(),=\]]\s*$/.test(textBefore)) {
        return { suggestions: [] };
      }

      const word = model.getWordUntilPosition(position);
      const isHashTrigger = textBefore.endsWith('#');
      if (!word.word && !isHashTrigger) {
        return { suggestions: [] };
      }

      const range = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn
      };

      const suggestions: any[] = [];
      const seenLabels = new Set<string>();
      const pushUnique = (item: any) => {
        if (seenLabels.has(item.label)) return;
        seenLabels.add(item.label);
        suggestions.push(item);
      };

      // Preprocessor quick suggestions when typing `#` or `#inc`
      if (/^\s*#\s*[A-Za-z_]*$/.test(textBefore)) {
        const hashIdx = textBefore.lastIndexOf('#');
        const directiveRange = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: hashIdx + 1,
          endColumn: position.column
        };
        pushUnique({
          label: '#include <bits/stdc++.h>',
          kind: CompletionItemKind.Snippet,
          insertText: '#include <bits/stdc++.h>\n',
          detail: 'Gộp toàn bộ thư viện chuẩn C++17',
          sortText: '0_000_include_bits',
          range: directiveRange
        });
        pushUnique({
          label: '#include <...>',
          kind: CompletionItemKind.Snippet,
          insertText: '#include <${1:iostream}>',
          insertTextRules: CompletionItemInsertTextRule.InsertAsSnippet,
          detail: 'Chèn thư viện chuẩn C++17',
          sortText: '0_001_include_std',
          range: directiveRange
        });
        pushUnique({
          label: '#include "..."',
          kind: CompletionItemKind.Snippet,
          insertText: '#include "${1:header.h}"',
          insertTextRules: CompletionItemInsertTextRule.InsertAsSnippet,
          detail: 'Chèn tệp header trong Workspace',
          sortText: '0_002_include_local',
          range: directiveRange
        });
        pushUnique({
          label: '#define',
          kind: CompletionItemKind.Keyword,
          insertText: '#define ${1:NAME} ${2:VALUE}',
          insertTextRules: CompletionItemInsertTextRule.InsertAsSnippet,
          detail: 'Định nghĩa hằng hoặc macro tiền xử lý',
          sortText: '0_003_define',
          range: directiveRange
        });
        return { suggestions };
      }

      // Context E: General C++17 completions
      const index = getSymbolIndexForModel(model);

      // 1. User's own variables (locals -> globals)
      for (let i = index.locals.length - 1; i >= 0; i--) {
        const v = index.locals[i];
        pushUnique({
          label: v.name,
          kind: CompletionItemKind.Variable,
          insertText: v.name,
          detail: `${v.type} (${v.scope === 'param' ? 'tham số' : 'biến cục bộ'}, dòng ${v.line})`,
          sortText: `0_1_${v.name}`,
          range
        });
      }
      for (const g of index.globals) {
        pushUnique({
          label: g.name,
          kind: g.isConst ? CompletionItemKind.Constant : CompletionItemKind.Variable,
          insertText: g.name,
          detail: `${g.type} (biến toàn cục, dòng ${g.line}${g.fileName ? ` · ${g.fileName}` : ''})`,
          sortText: `0_2_${g.name}`,
          range
        });
      }

      // 2. User's own functions
      for (const fn of index.functions) {
        if (fn.name === 'main') continue;
        const hasParams = fn.paramList.length > 0;
        const snippetParams = fn.paramList
          .map((p, idx) => `\${${idx + 1}:${p.name || `arg${idx + 1}`}}`)
          .join(', ');
        pushUnique({
          label: fn.name,
          kind: CompletionItemKind.Function,
          insertText: hasParams ? `${fn.name}(${snippetParams})` : `${fn.name}()`,
          insertTextRules: hasParams ? CompletionItemInsertTextRule.InsertAsSnippet : undefined,
          detail: `${fn.signature} (dòng ${fn.line}${fn.fileName ? ` · ${fn.fileName}` : ''})`,
          documentation: formatDocumentation(`Hàm tự định nghĩa tại dòng ${fn.line}`, fn.signature),
          sortText: `0_3_${fn.name}`,
          range
        });
      }

      // 3. User's own structs/classes
      for (const st of index.structs) {
        pushUnique({
          label: st.name,
          kind: CompletionItemKind.Struct,
          insertText: st.name,
          detail: `${st.keyword} ${st.name} (${st.fields.length} trường, ${st.methods.length} hàm · dòng ${st.line})`,
          sortText: `0_4_${st.name}`,
          range
        });
      }

      // 4. User's own macros / typedef / using aliases
      for (const mc of index.macros) {
        pushUnique({
          label: mc.name,
          kind: mc.kind === 'define' ? CompletionItemKind.Constant : CompletionItemKind.TypeParameter,
          insertText: mc.name,
          detail: `${mc.kind} ${mc.name} = ${mc.value} (dòng ${mc.line})`,
          sortText: `0_5_${mc.name}`,
          range
        });
      }

      // 5. C++17 STL Container Types
      for (const [containerName, desc] of Object.entries(STL_CONTAINER_DESCRIPTIONS)) {
        if (containerName === 'istream' || containerName === 'ostream') continue;
        const snippet = STL_CONTAINER_SNIPPETS[containerName];
        pushUnique({
          label: containerName,
          kind: CompletionItemKind.Class,
          insertText: snippet || containerName,
          insertTextRules: snippet && snippet.includes('${') ? CompletionItemInsertTextRule.InsertAsSnippet : undefined,
          detail: desc,
          documentation: formatDocumentation(desc, `std::${containerName}`),
          sortText: `1_${containerName}`,
          range
        });
      }

      // 6. C++17 Global Algorithms & Math Functions
      for (const fn of STL_GLOBAL_FUNCTIONS) {
        pushUnique({
          label: fn.name,
          kind: fn.name === 'fixed' ? CompletionItemKind.Constant : CompletionItemKind.Function,
          insertText: fn.insertText,
          insertTextRules: fn.insertText.includes('${') ? CompletionItemInsertTextRule.InsertAsSnippet : undefined,
          detail: `<${fn.header}> ${fn.detail}`,
          documentation: formatDocumentation(fn.detail, fn.signature, fn.complexity),
          sortText: `2_${fn.name}`,
          range
        });
      }

      // 7. Essential Control-Flow & Basic Structure Snippets (ZERO stress-test generator templates!)
      const essentialSnippets = [
        {
          label: 'for',
          insertText: 'for (int ${1:i} = 0; ${1:i} < ${2:n}; ++${1:i}) {\n    ${0}\n}',
          detail: 'Vòng lặp for chuẩn (0 -> n-1)'
        },
        {
          label: 'for1',
          insertText: 'for (int ${1:i} = 1; ${1:i} <= ${2:n}; ++${1:i}) {\n    ${0}\n}',
          detail: 'Vòng lặp for 1-based (1 -> n)'
        },
        {
          label: 'forr',
          insertText: 'for (int ${1:i} = ${2:n} - 1; ${1:i} >= 0; --${1:i}) {\n    ${0}\n}',
          detail: 'Vòng lặp for ngược (n-1 -> 0)'
        },
        {
          label: 'fora',
          insertText: 'for (auto& ${1:x} : ${2:container}) {\n    ${0}\n}',
          detail: 'Range-based for loop C++17'
        },
        {
          label: 'while',
          insertText: 'while (${1:condition}) {\n    ${0}\n}',
          detail: 'Vòng lặp while'
        },
        {
          label: 'if',
          insertText: 'if (${1:condition}) {\n    ${0}\n}',
          detail: 'Câu lệnh điều kiện if'
        },
        {
          label: 'ifelse',
          insertText: 'if (${1:condition}) {\n    ${2}\n} else {\n    ${0}\n}',
          detail: 'Câu lệnh if ... else'
        },
        {
          label: 'switch',
          insertText: 'switch (${1:val}) {\n    case ${2:1}:\n        ${0}\n        break;\n    default:\n        break;\n}',
          detail: 'Câu lệnh rẽ nhánh switch'
        },
        {
          label: 'main',
          insertText: 'int main() {\n    ios_base::sync_with_stdio(false);\n    cin.tie(nullptr);\n    ${0}\n    return 0;\n}',
          detail: 'Hàm int main() chuẩn với Fast I/O'
        },
        {
          label: 'cpp',
          insertText: '#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    ios_base::sync_with_stdio(false);\n    cin.tie(nullptr);\n    ${0}\n    return 0;\n}',
          detail: 'Khung chương trình C++17 cơ bản'
        },
        {
          label: 'fastio',
          insertText: 'ios_base::sync_with_stdio(false);\ncin.tie(nullptr);',
          detail: 'Tăng tốc nhập xuất cin/cout'
        },
        {
          label: 'struct',
          insertText: 'struct ${1:Node} {\n    ${2:int id};\n    ${0}\n};',
          detail: 'Khai báo cấu trúc struct'
        },
        {
          label: 'using namespace std;',
          insertText: 'using namespace std;\n',
          detail: 'Sử dụng không gian tên chuẩn std'
        },
        {
          label: 'cin',
          insertText: 'cin >> ${1:x};',
          detail: 'Đọc dữ liệu từ luồng chuẩn stdin'
        },
        {
          label: 'cout',
          insertText: 'cout << ${1:x} << "\\n";',
          detail: 'Xuất dữ liệu ra luồng chuẩn stdout'
        }
      ];

      for (const sn of essentialSnippets) {
        pushUnique({
          label: sn.label,
          filterText: sn.label.includes(' ') ? sn.label.split(' ')[0] : sn.label,
          kind: CompletionItemKind.Snippet,
          insertText: sn.insertText,
          insertTextRules: sn.insertText.includes('${') ? CompletionItemInsertTextRule.InsertAsSnippet : undefined,
          detail: sn.detail,
          sortText: `3_${sn.label}`,
          range
        });
      }

      // 8. C++17 Keywords & Primitive Types
      const keywords = [
        'int', 'long long', 'unsigned long long', 'double', 'long double', 'float',
        'char', 'bool', 'void', 'auto', 'const', 'constexpr', 'static', 'inline',
        'class', 'namespace', 'using', 'typedef', 'template', 'typename',
        'return', 'break', 'continue', 'true', 'false', 'nullptr', 'sizeof', 'endl', 'std'
      ];
      for (const kw of keywords) {
        pushUnique({
          label: kw,
          filterText: kw.includes(' ') ? kw.split(' ')[0] : kw,
          kind: CompletionItemKind.Keyword,
          insertText: kw === 'sizeof' ? 'sizeof(${1:val})' : kw,
          insertTextRules: kw === 'sizeof' ? CompletionItemInsertTextRule.InsertAsSnippet : undefined,
          detail: 'Từ khóa C++17',
          sortText: `4_${kw}`,
          range
        });
      }

      return { suggestions };
    }
  });

  // ── 2. SignatureHelpProvider ──────────────────────────────────────────────
  if (typeof monaco.languages.registerSignatureHelpProvider === 'function') {
    monaco.languages.registerSignatureHelpProvider('cpp', {
      signatureHelpTriggerCharacters: ['(', ','],
      signatureHelpRetriggerCharacters: [','],
      provideSignatureHelp: (model: any, position: any) => {
        const callCtx = findActiveCallContext(model, position);
        if (!callCtx) return null;

        const index = getSymbolIndexForModel(model);
        const signatures: Array<{
          label: string;
          documentation?: { value: string };
          parameters: Array<{ label: string; documentation?: string }>;
        }> = [];

        if (callCtx.receiverExpr && callCtx.operator) {
          // Member method call: e.g. `v.assign(`, `s.substr(`, `e.update(`
          const members = getContextualMembers(callCtx.receiverExpr, callCtx.operator, index);
          const matched = members.find((m) => m.name === callCtx.funcName && m.kind === 'method');
          if (matched) {
            signatures.push({
              label: `${matched.returnType ? `${matched.returnType} ` : ''}${matched.ownerType ? `${matched.ownerType}::` : ''}${matched.signature}`,
              documentation: formatDocumentation(matched.detail, undefined, matched.complexity),
              parameters: (matched.params || []).map((p) => ({
                label: p.label,
                documentation: p.doc || undefined
              }))
            });
          }
        } else {
          // 1. User-defined functions
          const userMatches = index.functions.filter((f) => f.name === callCtx.funcName);
          for (const fn of userMatches) {
            signatures.push({
              label: fn.signature,
              documentation: {
                value: `Hàm tự định nghĩa tại dòng ${fn.line}${fn.fileName ? ` (\`${fn.fileName}\`)` : ''}`
              },
              parameters: fn.paramList.map((p) => ({
                label: p.label,
                documentation: p.type ? `Kiểu \`${p.type}\`` : undefined
              }))
            });
          }

          // 2. STL Global Functions
          const stlMatch = STL_GLOBAL_FUNCTIONS.find((f) => f.name === callCtx.funcName);
          if (stlMatch) {
            signatures.push({
              label: stlMatch.signature,
              documentation: formatDocumentation(`<${stlMatch.header}> — ${stlMatch.detail}`, undefined, stlMatch.complexity),
              parameters: stlMatch.params.map((p) => ({
                label: p.label,
                documentation: p.doc
              }))
            });
          }
        }

        if (signatures.length === 0) return null;

        const maxParamIdx = Math.max(0, (signatures[0].parameters.length || 1) - 1);
        return {
          value: {
            signatures,
            activeSignature: 0,
            activeParameter: Math.min(callCtx.activeParameter, maxParamIdx)
          },
          dispose: () => {}
        };
      }
    });
  }

  // ── 3. HoverProvider ──────────────────────────────────────────────────────
  if (typeof monaco.languages.registerHoverProvider === 'function') {
    monaco.languages.registerHoverProvider('cpp', {
      provideHover: (model: any, position: any) => {
        const wordInfo = model.getWordAtPosition(position);
        if (!wordInfo || !wordInfo.word) return null;

        const lineContent: string = model.getLineContent(position.lineNumber);
        if (isInsideCommentOnLine(lineContent, wordInfo.startColumn - 1)) return null;

        const word = wordInfo.word;
        const range = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: wordInfo.startColumn,
          endColumn: wordInfo.endColumn
        };

        const index = getSymbolIndexForModel(model);
        const beforeWord = lineContent.slice(0, wordInfo.startColumn - 1).trimEnd();

        // 1. Hovering a member right after `.` or `->`
        if (beforeWord.endsWith('->') || (beforeWord.endsWith('.') && !beforeWord.endsWith('..'))) {
          const op: '.' | '->' = beforeWord.endsWith('->') ? '->' : '.';
          const receiver = extractLeftHandExpression(beforeWord.slice(0, -op.length));
          if (receiver) {
            const members = getContextualMembers(receiver, op, index);
            const matched = members.find((m) => m.name === word);
            if (matched) {
              const lines = [
                `\`\`\`cpp\n${matched.signature}\n\`\`\``,
                `${matched.ownerType ? `**Thành viên của** \`${matched.ownerType}\` · ` : ''}${matched.detail}`
              ];
              if (matched.returnType) lines.push(`**Kiểu trả về:** \`${matched.returnType}\``);
              if (matched.complexity) lines.push(`**Độ phức tạp:** \`${matched.complexity}\``);
              return { range, contents: [{ value: lines.join('\n\n') }] };
            }
          }
        }

        // 2. Local / parameter variable
        for (let i = index.locals.length - 1; i >= 0; i--) {
          const v = index.locals[i];
          if (v.name === word) {
            const inferred = inferExpressionType(word, index);
            const resolvedNote =
              inferred && inferred.fullType !== v.type ? ` → \`${inferred.fullType}\`` : '';
            return {
              range,
              contents: [
                {
                  value: `\`\`\`cpp\n${v.type} ${v.name}\n\`\`\`\n\n${v.scope === 'param' ? 'Tham số hàm' : 'Biến cục bộ'}${resolvedNote} · dòng ${v.line}`
                }
              ]
            };
          }
        }

        // 3. Global variable
        const glob = index.globals.find((g) => g.name === word);
        if (glob) {
          const inferred = inferExpressionType(word, index);
          const resolvedNote =
            inferred && inferred.fullType !== glob.type ? ` → \`${inferred.fullType}\`` : '';
          return {
            range,
            contents: [
              {
                value: `\`\`\`cpp\n${glob.isConst ? 'const ' : ''}${glob.type} ${glob.name}\n\`\`\`\n\nBiến toàn cục${resolvedNote} · dòng ${glob.line}${glob.fileName ? ` (\`${glob.fileName}\`)` : ''}`
              }
            ]
          };
        }

        // 4. User function
        const userFn = index.functions.find((f) => f.name === word);
        if (userFn) {
          return {
            range,
            contents: [
              {
                value: `\`\`\`cpp\n${userFn.signature}\n\`\`\`\n\nHàm người dùng · dòng ${userFn.line}${userFn.fileName ? ` (\`${userFn.fileName}\`)` : ''}`
              }
            ]
          };
        }

        // 5. User struct / class
        const userStruct = index.structs.find((s) => s.name === word);
        if (userStruct) {
          const previewFields = userStruct.fields.slice(0, 6).map((f) => `  ${f.type} ${f.name};`).join('\n');
          const previewMethods = userStruct.methods.slice(0, 4).map((m) => `  ${m.signature || m.name};`).join('\n');
          const bodyPreview = [previewFields, previewMethods].filter(Boolean).join('\n');
          return {
            range,
            contents: [
              {
                value: `\`\`\`cpp\n${userStruct.keyword} ${userStruct.name} {\n${bodyPreview || '  ...'}\n};\n\`\`\`\n\nĐịnh nghĩa tại dòng ${userStruct.line}${userStruct.fileName ? ` (\`${userStruct.fileName}\`)` : ''}`
              }
            ]
          };
        }

        // 6. User macro / typedef / using
        const macro = index.macros.find((m) => m.name === word);
        if (macro) {
          const decl =
            macro.kind === 'define'
              ? `#define ${macro.name}${macro.params || ''} ${macro.value}`
              : macro.kind === 'using'
              ? `using ${macro.name} = ${macro.value};`
              : `typedef ${macro.value} ${macro.name};`;
          return {
            range,
            contents: [{ value: `\`\`\`cpp\n${decl}\n\`\`\`\n\nKhai báo tại dòng ${macro.line}` }]
          };
        }

        // 7. STL Global Functions
        const stlFn = STL_GLOBAL_FUNCTIONS.find((f) => f.name === word);
        if (stlFn) {
          const lines = [
            `\`\`\`cpp\n${stlFn.signature}\n\`\`\``,
            `**Header:** \`<${stlFn.header}>\` — ${stlFn.detail}`
          ];
          if (stlFn.complexity) lines.push(`**Độ phức tạp:** \`${stlFn.complexity}\``);
          return { range, contents: [{ value: lines.join('\n\n') }] };
        }

        // 8. STL Container Type
        if (STL_CONTAINER_DESCRIPTIONS[word]) {
          const topMethods = (STL_MEMBER_CATALOG[word] || [])
            .slice(0, 8)
            .map((m) => `\`${m.name}\``)
            .join(', ');
          return {
            range,
            contents: [
              {
                value: `\`\`\`cpp\nstd::${word}\n\`\`\`\n\n${STL_CONTAINER_DESCRIPTIONS[word]}${topMethods ? `\n\n**Thành viên phổ biến:** ${topMethods}` : ''}`
              }
            ]
          };
        }

        return null;
      }
    });
  }
}

const SMART_DISMISS_BOUNDARY_CHARS = new Set([' ', ';', ',', ')', ']', '}', '{', '=']);
const attachedDismissEditors = new WeakSet<object>();

/**
 * Dismisses Monaco's open suggest widget immediately when the user types a
 * token/statement delimiter (space, `;`, `,`, `)`, `]`, `}`, `{`, `=`),
 * preventing stale completion popups from lingering and hijacking the next Enter key.
 */
export function attachSmartSuggestDismiss(editor: any): { dispose: () => void } {
  if (!editor || typeof editor.onDidChangeModelContent !== 'function') {
    return { dispose: () => {} };
  }
  if (typeof editor === 'object' && attachedDismissEditors.has(editor)) {
    return { dispose: () => {} };
  }
  if (typeof editor === 'object') {
    attachedDismissEditors.add(editor);
  }

  let pendingTimer: ReturnType<typeof setTimeout> | null = null;

  const hideIfStillAtBoundary = () => {
    try {
      const model = editor.getModel?.();
      const pos = editor.getPosition?.();
      if (!model || !pos || pos.column <= 1) return;
      const line: string = model.getLineContent(pos.lineNumber);
      const prevChar = line[pos.column - 2];
      if (prevChar && SMART_DISMISS_BOUNDARY_CHARS.has(prevChar)) {
        editor.trigger('ccj-smart-dismiss', 'hideSuggestWidget', {});
      }
    } catch {
      // Ignore disposed editor race
    }
  };

  const contentDisposable = editor.onDidChangeModelContent((e: any) => {
    if (!e || !Array.isArray(e.changes) || e.changes.length !== 1) return;
    const text = e.changes[0]?.text;
    if (typeof text !== 'string' || text.length === 0 || text.length > 2) return;
    if (!SMART_DISMISS_BOUNDARY_CHARS.has(text[0])) return;

    try {
      editor.trigger('ccj-smart-dismiss', 'hideSuggestWidget', {});
    } catch {
      // Ignore
    }

    if (pendingTimer !== null) {
      clearTimeout(pendingTimer);
    }
    pendingTimer = setTimeout(() => {
      pendingTimer = null;
      hideIfStillAtBoundary();
    }, 20);
  });

  const disposeAll = () => {
    if (pendingTimer !== null) {
      clearTimeout(pendingTimer);
      pendingTimer = null;
    }
    contentDisposable?.dispose?.();
  };

  if (typeof editor.onDidDispose === 'function') {
    editor.onDidDispose(disposeAll);
  }

  return { dispose: disposeAll };
}
