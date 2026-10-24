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
  'LLONG_MAX', 'LLONG_MIN', 'INT_MAX', 'INT_MIN', 'INFINITY'
]);

/**
 * Loại bỏ comment (// và /* *\/) cùng các chỉ thị tiền xử lý (#include, #define...)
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
 * Chuẩn hóa code C++:
 * 1. Bỏ comment và chỉ thị tiền xử lý
 * 2. Phân tích từ vựng (tokenization)
 * 3. Đổi tên biến/hàm người dùng thành dạng chuẩn v0, v1, v2... theo thứ tự xuất hiện
 * 4. Giữ nguyên từ khóa, cấu trúc điều khiển, kiểu dữ liệu, thư viện chuẩn và toán tử
 * 5. Đếm số token để lọc bài quá ngắn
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

  const tokens = [];
  const varMap = new Map();
  let varCounter = 0;

  let match;
  while ((match = tokenRegex.exec(stripped)) !== null) {
    const [
      fullMatch,
      strLiteral, ,
      charLiteral, ,
      numLiteral,
      multiOp,
      identifier,
      singleOp
    ] = match;

    if (strLiteral || charLiteral || numLiteral || multiOp || singleOp) {
      tokens.push(fullMatch);
    } else if (identifier) {
      if (PRESERVED_IDENTIFIERS.has(identifier)) {
        tokens.push(identifier);
      } else {
        if (!varMap.has(identifier)) {
          varMap.set(identifier, `v${varCounter++}`);
        }
        tokens.push(varMap.get(identifier));
      }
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
    codeHashRaw
  };
}

/**
 * Phát hiện bài nộp AC của học sinh khác trong cùng problem có trùng mã hash chuẩn hóa
 */
async function detectDuplicateAcHash(problemId, userId, codeHash) {
  if (!problemId || !codeHash) return null;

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
  stripCommentsAndDirectives,
  normalizeCppCode,
  detectDuplicateAcHash
};
