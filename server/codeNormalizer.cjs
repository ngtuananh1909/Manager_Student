'use strict';

const crypto = require('crypto');
const pool = require('./database/pool.cjs');

/**
 * Danh sách từ khóa C++, thư viện chuẩn và các hàm phổ biến trong lập trình thi đấu.
 * Các định danh này được GIỮ NGUYÊN khi chuẩn hóa (không đổi tên).
 */
const PRESERVED_IDENTIFIERS = new Set([
  // C++ Keywords
  'alignas', 'alignof', 'and', 'and_eq', 'asm', 'atomic_cancel', 'atomic_commit', 'atomic_noexcept',
  'auto', 'bitand', 'bitor', 'bool', 'break', 'case', 'catch', 'char', 'char8_t', 'char16_t', 'char32_t',
  'class', 'compl', 'concept', 'const', 'consteval', 'constexpr', 'constinit', 'const_cast',
  'continue', 'co_await', 'co_return', 'co_yield', 'decltype', 'default', 'delete', 'do',
  'double', 'dynamic_cast', 'else', 'enum', 'explicit', 'export', 'extern', 'false', 'float',
  'for', 'friend', 'goto', 'if', 'inline', 'int', 'int8_t', 'int16_t', 'int32_t', 'int64_t',
  'uint8_t', 'uint16_t', 'uint32_t', 'uint64_t', 'size_t', 'long', 'mutable', 'namespace', 'new',
  'noexcept', 'not', 'not_eq', 'nullptr', 'operator', 'or', 'or_eq', 'private', 'protected',
  'public', 'reflexpr', 'register', 'reinterpret_cast', 'requires', 'return', 'short', 'signed',
  'sizeof', 'static', 'static_assert', 'static_cast', 'struct', 'switch', 'template', 'this',
  'thread_local', 'throw', 'true', 'try', 'typedef', 'typeid', 'typename', 'union', 'unsigned',
  'using', 'virtual', 'void', 'volatile', 'wchar_t', 'while', 'xor', 'xor_eq',

  // Entry point
  'main',

  // Standard C / C++ IO
  'cin', 'cout', 'cerr', 'endl', 'ios_base', 'ios', 'std', 'sync_with_stdio', 'tie',
  'printf', 'scanf', 'puts', 'getchar', 'putchar', 'sscanf', 'sprintf', 'getline',

  // Standard Containers & Types
  'string', 'vector', 'pair', 'tuple', 'set', 'multiset', 'map', 'multimap',
  'unordered_set', 'unordered_map', 'queue', 'deque', 'priority_queue', 'stack', 'bitset',
  'array', 'list', 'iterator', 'const_iterator',

  // Standard Container Methods
  'push_back', 'pop_back', 'emplace_back', 'push', 'pop', 'top', 'front', 'back',
  'insert', 'erase', 'find', 'count', 'size', 'empty', 'clear', 'begin', 'end',
  'rbegin', 'rend', 'first', 'second', 'make_pair', 'make_tuple', 'get',

  // Algorithms & Math
  'lower_bound', 'upper_bound', 'binary_search', 'sort', 'stable_sort', 'reverse', 'fill', 'memset', 'memcpy',
  'min', 'max', 'abs', 'swap', 'gcd', 'lcm', 'sqrt', 'pow', 'log', 'sin', 'cos', 'floor', 'ceil',
  'LLONG_MAX', 'LLONG_MIN', 'INT_MAX', 'INT_MIN', 'INFINITY', 'NAN'
]);

const BUILTIN_TYPES = new Set([
  'int', 'long', 'double', 'float', 'char', 'bool', 'void', 'short', 'signed', 'unsigned',
  'int8_t', 'int16_t', 'int32_t', 'int64_t', 'uint8_t', 'uint16_t', 'uint32_t', 'uint64_t', 'size_t',
  'auto', 'string', 'vector', 'set', 'map', 'multiset', 'multimap', 'unordered_set', 'unordered_map',
  'queue', 'priority_queue', 'stack', 'deque', 'pair', 'tuple', 'bitset', 'array', 'list'
]);

const TYPE_MODIFIERS = new Set([
  'const', 'static', 'constexpr', 'inline', 'virtual', 'volatile', 'mutable', 'unsigned', 'signed'
]);

/**
 * Loại bỏ comment (// và /* *\/) cùng các chỉ thị tiền xử lý (#include, #define, #pragma...)
 * Đồng thời bảo toàn chuỗi ký tự ("...") và ký tự ('...') không bị ảnh hưởng.
 */
function stripCommentsAndDirectives(source) {
  if (!source) return '';

  const regex = /("([^"\\]|\\.)*")|('([^'\\]|\\.)*')|(\/\*[\s\S]*?\*\/)|(\/\/[^\r\n]*)|(^[ \t]*#[^\r\n]*)/gm;
  return source.replace(regex, (match, str, _, ch, __, blockComment, lineComment, directive) => {
    if (str) return str;
    if (ch) return ch;
    if (blockComment || lineComment) return ' ';
    if (directive) return ' ';
    return match;
  });
}

/**
 * Trích xuất các định danh được học sinh KHAI BÁO trong mã nguồn (biến, tham số, hàm, struct, typedef).
 * Mọi định danh không do học sinh khai báo sẽ KHÔNG bị đổi tên (được giữ nguyên).
 */
function extractDeclaredIdentifiers(rawTokens) {
  const declared = new Set();
  const userTypes = new Set();

  function isTypeToken(t) {
    return BUILTIN_TYPES.has(t) || userTypes.has(t);
  }

  for (let i = 0; i < rawTokens.length; i++) {
    const t = rawTokens[i];

    // struct X { ... } hoặc class X { ... }
    if (t === 'struct' || t === 'class') {
      if (i + 1 < rawTokens.length && /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(rawTokens[i + 1])) {
        userTypes.add(rawTokens[i + 1]);
        declared.add(rawTokens[i + 1]);
      }
      continue;
    }

    // typedef <type...> <alias>;
    if (t === 'typedef') {
      let j = i + 1;
      while (j < rawTokens.length && rawTokens[j] !== ';') j++;
      if (j > i + 1 && rawTokens[j] === ';' && /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(rawTokens[j - 1])) {
        userTypes.add(rawTokens[j - 1]);
        declared.add(rawTokens[j - 1]);
      }
      continue;
    }

    // using <alias> = ...;
    if (t === 'using') {
      if (i + 2 < rawTokens.length && rawTokens[i + 2] === '=' && /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(rawTokens[i + 1])) {
        userTypes.add(rawTokens[i + 1]);
        declared.add(rawTokens[i + 1]);
      }
      continue;
    }

    // Range-based for loop: for (auto x : vec) hoặc for (int i : arr)
    if (t === 'for' && i + 1 < rawTokens.length && rawTokens[i + 1] === '(') {
      let p = i + 2;
      let depth = 1;
      let colonIdx = -1;
      while (p < rawTokens.length && depth > 0) {
        if (rawTokens[p] === '(') depth++;
        else if (rawTokens[p] === ')') depth--;
        else if (depth === 1 && rawTokens[p] === ':') {
          colonIdx = p;
          break;
        }
        p++;
      }
      if (colonIdx !== -1 && colonIdx > i + 2) {
        const varIdx = colonIdx - 1;
        if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(rawTokens[varIdx])) {
          declared.add(rawTokens[varIdx]);
        }
      }
    }

    // Khai báo chuẩn: [modifiers] <type> [*&] id [ [size] ] [ = val ], id2 ...
    let p = i;
    while (p < rawTokens.length && TYPE_MODIFIERS.has(rawTokens[p])) p++;

    if (p < rawTokens.length && isTypeToken(rawTokens[p])) {
      p++;
      // Xử lý các kiểu ghép: 'long long', 'unsigned int'
      while (p < rawTokens.length && isTypeToken(rawTokens[p])) p++;

      // Xử lý template: vector<int, vector<int>>
      if (p < rawTokens.length && rawTokens[p] === '<') {
        let depth = 1;
        p++;
        while (p < rawTokens.length && depth > 0) {
          if (rawTokens[p] === '<') depth++;
          else if (rawTokens[p] === '>') depth--;
          p++;
        }
      }

      // Bỏ qua con trỏ / tham chiếu
      while (p < rawTokens.length && (rawTokens[p] === '*' || rawTokens[p] === '&')) p++;

      // Quét các định danh được khai báo
      while (p < rawTokens.length) {
        while (p < rawTokens.length && (rawTokens[p] === '*' || rawTokens[p] === '&')) p++;
        const id = rawTokens[p];
        if (!id || !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(id) || BUILTIN_TYPES.has(id) || TYPE_MODIFIERS.has(id)) {
          break;
        }

        declared.add(id);
        p++;

        // Ngoặc mảng: [ ... ]
        while (p < rawTokens.length && rawTokens[p] === '[') {
          let bDepth = 1;
          p++;
          while (p < rawTokens.length && bDepth > 0) {
            if (rawTokens[p] === '[') bDepth++;
            else if (rawTokens[p] === ']') bDepth--;
            p++;
          }
        }

        // Danh sách tham số hàm: ( ... )
        if (p < rawTokens.length && rawTokens[p] === '(') {
          break;
        }

        // Khởi tạo: = ... hoặc { ... }
        if (p < rawTokens.length && (rawTokens[p] === '=' || rawTokens[p] === '{')) {
          let pDepth = 0;
          let bDepth = 0;
          let cDepth = rawTokens[p] === '{' ? 1 : 0;
          p++;
          while (p < rawTokens.length) {
            if (rawTokens[p] === '(') pDepth++;
            else if (rawTokens[p] === ')') pDepth--;
            else if (rawTokens[p] === '[') bDepth++;
            else if (rawTokens[p] === ']') bDepth--;
            else if (rawTokens[p] === '{') cDepth++;
            else if (rawTokens[p] === '}') cDepth--;
            else if (pDepth === 0 && bDepth === 0 && cDepth === 0 && (rawTokens[p] === ',' || rawTokens[p] === ';')) {
              break;
            }
            p++;
          }
        }

        if (p < rawTokens.length && rawTokens[p] === ',') {
          p++;
          continue;
        }
        break;
      }
    }
  }

  return declared;
}

/**
 * Chuẩn hóa code C++:
 * 1. Bỏ comment và chỉ thị tiền xử lý (#include, #define, #pragma...)
 * 2. Phân tích từ vựng (tokenization)
 * 3. Trích xuất các định danh ĐƯỢC HỌC SINH KHAI BÁO trong code (biến, hàm, struct, tham số).
 *    Chỉ đổi tên các định danh này thành dạng chuẩn v0, v1, v2... theo thứ tự xuất hiện.
 * 4. Mọi tên KHÔNG do học sinh khai báo (hàm thư viện chuẩn, kiểu chuẩn, hằng chuẩn) GIỮ NGUYÊN.
 * 5. Đếm số token để lọc bài dưới ngưỡng minTokenThreshold.
 */
function normalizeCppCode(source, minTokenThreshold = 25) {
  if (!source || typeof source !== 'string') {
    return {
      normalizedCode: '',
      tokenCount: 0,
      isBelowThreshold: true,
      codeHash: null,
      codeHashRaw: null
    };
  }

  const rawTrimmed = source.trim();
  const codeHashRaw = crypto.createHash('sha256').update(rawTrimmed).digest('hex');

  const stripped = stripCommentsAndDirectives(rawTrimmed);

  // Regex nhận diện các thành phần từ vựng:
  // 1: String literals ("...")
  // 3: Char literals ('...')
  // 5: Numbers (thập phân, thực, khoa học, hex)
  // 6: Multi-character operators
  // 7: Identifiers & Keywords
  // 8: Single-character operators & delimiters
  const tokenRegex = /("([^"\\]|\\.)*")|('([^'\\]|\\.)*')|([0-9]+(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?\b|0x[0-9a-fA-F]+\b)|(>>=|<<=|->\*|\+\+|--|==|!=|<=|>=|&&|\|\||<<|>>|\+=|-=|\*=|\/=|%=|&=|\|=|\^=|->|::)|([a-zA-Z_][a-zA-Z0-9_]*)|([{}()\[\];,?:+\-*/%&|^~!=<>.])/g;

  const rawTokens = [];
  let match;
  while ((match = tokenRegex.exec(stripped)) !== null) {
    rawTokens.push(match[0]);
  }

  // Trích xuất các định danh được học sinh khai báo trong code
  const declaredIdentifiers = extractDeclaredIdentifiers(rawTokens);

  const tokens = [];
  const varMap = new Map();
  let varCounter = 0;

  for (const t of rawTokens) {
    // Nếu là định danh (từ vựng chữ cái/gạch dưới)
    if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(t)) {
      // Chỉ đổi tên nếu định danh này NẰM TRONG danh sách được học sinh khai báo VÀ KHÔNG thuộc danh mục giữ nguyên
      if (declaredIdentifiers.has(t) && !PRESERVED_IDENTIFIERS.has(t)) {
        if (!varMap.has(t)) {
          varMap.set(t, `v${varCounter++}`);
        }
        tokens.push(varMap.get(t));
      } else {
        // Tên thư viện chuẩn, từ khóa hoặc hàm/hằng không khai báo -> GIỮ NGUYÊN
        tokens.push(t);
      }
    } else {
      tokens.push(t);
    }
  }

  const tokenCount = tokens.length;
  const isBelowThreshold = tokenCount < minTokenThreshold;
  const normalizedCode = tokens.join(' ');

  // Chỉ tạo codeHash chuẩn hóa khi đủ ngưỡng token (tránh trùng các mẫu quá ngắn)
  const codeHash = !isBelowThreshold && tokenCount > 0
    ? crypto.createHash('sha256').update(normalizedCode).digest('hex')
    : null;

  return {
    normalizedCode,
    tokenCount,
    isBelowThreshold,
    codeHash,
    codeHashRaw,
    declaredIdentifiers: Array.from(declaredIdentifiers)
  };
}

/**
 * Phát hiện bài nộp AC của học sinh khác trong cùng problem có trùng mã hash chuẩn hóa.
 * 
 * Bỏ qua nếu mã hash thuộc "lời giải chuẩn" (canonical solution):
 * Nếu >= 30% (canonical_hash_ratio) học sinh đã AC bài đó có cùng mã hash này,
 * thì đây được coi là lời giải ngắn chuẩn/phổ biến của bài tập, không coi là chép bài.
 */
async function detectDuplicateAcHash(problemId, userId, codeHash, config = {}) {
  if (!problemId || !codeHash) return null;

  const canonicalRatio = config.canonical_hash_ratio !== undefined ? Number(config.canonical_hash_ratio) : 0.30;

  // 1. Tính tổng số học sinh duy nhất đã đạt AC ở bài này
  const totalAcSql = `
    SELECT count(DISTINCT user_id)::int as count
    FROM submissions
    WHERE problem_id = $1 AND status = 'AC'
  `;
  const totalRes = await pool.query(totalAcSql, [problemId]);
  const totalAcStudents = totalRes.rows[0]?.count || 0;

  // 2. Tính số học sinh duy nhất đã đạt AC có cùng mã hash này
  const hashAcSql = `
    SELECT count(DISTINCT user_id)::int as count
    FROM submissions
    WHERE problem_id = $1 AND status = 'AC' AND code_hash = $2
  `;
  const hashRes = await pool.query(hashAcSql, [problemId, codeHash]);
  const sameHashStudents = hashRes.rows[0]?.count || 0;

  // 3. Nếu tỷ lệ học sinh cùng nộp hash này >= canonical_hash_ratio (và có ít nhất 3 học sinh AC để có ý nghĩa thống kê)
  // thì coi đây là "lời giải chuẩn" phổ biến, bỏ qua không báo trùng.
  if (totalAcStudents >= 3 && (sameHashStudents / totalAcStudents) >= canonicalRatio) {
    return null; // Bỏ qua lời giải chuẩn
  }

  // 4. Nếu không phải lời giải chuẩn, tìm bài AC của học sinh khác
  const sql = `
    SELECT id, user_id AS "userId", problem_id AS "problemId",
           code_hash AS "codeHash", code_hash_raw AS "codeHashRaw",
           submitted_at AS "submittedAt"
    FROM submissions
    WHERE status = 'AC'
      AND problem_id = $1
      AND user_id != $2
      AND code_hash = $3
      AND code_hash IS NOT NULL
    ORDER BY submitted_at ASC
    LIMIT 1
  `;

  const res = await pool.query(sql, [problemId, userId, codeHash]);
  return res.rows[0] || null;
}

module.exports = {
  PRESERVED_IDENTIFIERS,
  BUILTIN_TYPES,
  stripCommentsAndDirectives,
  extractDeclaredIdentifiers,
  normalizeCppCode,
  detectDuplicateAcHash
};

// >>> fast-anything: verifying server.codeNormalizer.normalizeCppCode >>>
if (globalThis.__fastAnythingOriginal) globalThis.__fastAnythingOriginal(normalizeCppCode);
// <<< fast-anything: verifying server.codeNormalizer.normalizeCppCode <<<

// >>> fast-anything: server.codeNormalizer.normalizeCppCode >>>
// Uses the verified Rust port. FAST_ANYTHING_DISABLE=1 runs the JavaScript above instead.
// Undo with:  fast-anything disable server.codeNormalizer.normalizeCppCode
if (!process.env.FAST_ANYTHING_DISABLE) {
  try {
    const _faOrig = normalizeCppCode;
    normalizeCppCode = require("../.fast/lib/fa_server_codenormalizer_normalizecppcode.node").normalizeCppCode;
    if (typeof module === "object" && module !== null) {
      const _faMod = Object.getOwnPropertyDescriptor(module, "exports");
      const _faExp = _faMod && "value" in _faMod ? _faMod.value : undefined;
      if (_faExp === _faOrig) {
        if (_faMod.writable) {
          if (typeof normalizeCppCode === "function" && Object.isExtensible(normalizeCppCode)) {
            for (const _faKey of Object.keys(_faOrig)) {
              if (Object.hasOwn(normalizeCppCode, _faKey)) continue;
              const _faDesc = Object.getOwnPropertyDescriptor(_faOrig, _faKey);
              if (!_faDesc) continue;
              if ("value" in _faDesc && _faDesc.value === _faOrig) {
                Object.defineProperty(normalizeCppCode, _faKey, { ..._faDesc, value: normalizeCppCode });
              } else {
                Object.defineProperty(normalizeCppCode, _faKey, _faDesc);
              }
            }
          }
          module.exports = normalizeCppCode;
        }
      } else if (_faExp && (typeof _faExp === "object" || typeof _faExp === "function")) {
        for (const _faKey of Object.keys(_faExp)) {
          const _faDesc = Object.getOwnPropertyDescriptor(_faExp, _faKey);
          if (_faDesc && _faDesc.writable && _faDesc.value === _faOrig) _faExp[_faKey] = normalizeCppCode;
        }
      }
    }
  } catch {}
}
// <<< fast-anything: server.codeNormalizer.normalizeCppCode <<<
