'use strict';

const fs = require('fs');

const MAX_STEPS = 400;
const MAX_TRACE_BYTES = 1024 * 1024; // 1 MB
const MAX_ARRAY_1D = 30;
const MAX_GRID_2D = 12;
const MAX_TIME_LIMIT_MS = 1500;
const TRACE_LINE_PREFIX = '__CC_TRACE__:';

const CPP_KEYWORDS = new Set([
  'alignas', 'alignof', 'and', 'and_eq', 'asm', 'auto', 'bitand', 'bitor', 'bool', 'break',
  'case', 'catch', 'char', 'char16_t', 'char32_t', 'class', 'compl', 'const', 'constexpr',
  'const_cast', 'continue', 'decltype', 'default', 'delete', 'do', 'double', 'dynamic_cast',
  'else', 'enum', 'explicit', 'export', 'extern', 'false', 'float', 'for', 'friend', 'goto',
  'if', 'inline', 'int', 'long', 'mutable', 'namespace', 'new', 'noexcept', 'not', 'not_eq',
  'nullptr', 'operator', 'or', 'or_eq', 'private', 'protected', 'public', 'register',
  'reinterpret_cast', 'return', 'short', 'signed', 'sizeof', 'static', 'static_assert',
  'static_cast', 'struct', 'switch', 'template', 'this', 'thread_local', 'throw', 'true',
  'try', 'typedef', 'typeid', 'typename', 'union', 'unsigned', 'using', 'virtual', 'void',
  'volatile', 'wchar_t', 'while', 'xor', 'xor_eq', 'cin', 'cout', 'cerr', 'clog', 'endl',
  'std', 'string', 'vector', 'pair', 'map', 'set', 'multiset', 'multimap', 'unordered_map',
  'unordered_set', 'queue', 'stack', 'deque', 'priority_queue', 'bitset', 'array', 'tuple',
  'ifstream', 'ofstream', 'fstream', 'stringstream', 'size_t', 'int64_t', 'uint64_t', 'int32_t',
  'uint32_t', 'll', 'ull', 'ld', 'pii', 'pll', 'vi', 'vll', 'main', 'stdin', 'stdout', 'stderr'
]);

const FORBIDDEN_WATCH_RE = /[;{}\n\r\\#]|\b(?:system|popen|exec|asm|fopen|freopen|remove|rename|exit|_Exit|abort|__cc|goto|delete|new|throw)\b/i;

function generateTraceHeader() {
  return `#ifndef __CHAUCAO_TRACE_H__
#define __CHAUCAO_TRACE_H__

#ifdef int
#pragma push_macro("int")
#undef int
#define __CC_RESTORE_INT_MACRO__
#endif

#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <cstdint>
#include <cmath>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>
#include <type_traits>
#include <streambuf>
#include <algorithm>
#include <iomanip>

namespace __cc {

constexpr int MAX_STEPS = ${MAX_STEPS};
constexpr std::size_t MAX_TRACE_BYTES = ${MAX_TRACE_BYTES};
constexpr std::size_t MAX_ARRAY_1D = ${MAX_ARRAY_1D};
constexpr std::size_t MAX_GRID_2D = ${MAX_GRID_2D};

struct State {
  int step_count = 0;
  std::size_t bytes_written = 0;
  bool truncated = false;
  std::vector<std::string> call_stack;
  std::string pending_out;
  std::string pending_err;
  std::streambuf* orig_cout = nullptr;
  std::streambuf* orig_cerr = nullptr;
};

inline State& st() {
  static State s;
  return s;
}

class TeeBuf : public std::streambuf {
  std::streambuf* target_;
  std::string* capture_;
public:
  TeeBuf(std::streambuf* target, std::string* capture) : target_(target), capture_(capture) {}
protected:
  int overflow(int c) override {
    if (c == EOF) return !EOF;
    if (capture_ && capture_->size() < 4096) {
      capture_->push_back(static_cast<char>(c));
    }
    return target_ ? target_->sputc(static_cast<char>(c)) : c;
  }
  std::streamsize xsputn(const char* s, std::streamsize n) override {
    if (capture_ && s && n > 0 && capture_->size() < 4096) {
      std::size_t avail = 4096 - capture_->size();
      std::size_t take = static_cast<std::size_t>(n) < avail ? static_cast<std::size_t>(n) : avail;
      capture_->append(s, take);
    }
    return target_ ? target_->sputn(s, n) : n;
  }
  int sync() override {
    return target_ ? target_->pubsync() : 0;
  }
};

struct TeeInstaller {
  TeeBuf* out_buf = nullptr;
  TeeBuf* err_buf = nullptr;
  TeeInstaller() {
    auto& s = st();
    s.orig_cout = std::cout.rdbuf();
    s.orig_cerr = std::cerr.rdbuf();
    out_buf = new TeeBuf(s.orig_cout, &s.pending_out);
    err_buf = new TeeBuf(s.orig_cerr, &s.pending_err);
    std::cout.rdbuf(out_buf);
    std::cerr.rdbuf(err_buf);
  }
  ~TeeInstaller() {
    auto& s = st();
    if (s.orig_cout) std::cout.rdbuf(s.orig_cout);
    if (s.orig_cerr) std::cerr.rdbuf(s.orig_cerr);
    delete out_buf;
    delete err_buf;
  }
};

inline TeeInstaller __tee_installer_instance;

inline std::string json_escape(const std::string& raw, std::size_t max_len = 2048) {
  std::string out;
  std::size_t lim = raw.size() < max_len ? raw.size() : max_len;
  out.reserve(lim + 16);
  for (std::size_t i = 0; i < lim; ++i) {
    unsigned char ch = static_cast<unsigned char>(raw[i]);
    switch (ch) {
      case '"': out += "\\\\\\""; break;
      case '\\\\': out += "\\\\\\\\"; break;
      case '\\b': out += "\\\\b"; break;
      case '\\f': out += "\\\\f"; break;
      case '\\n': out += "\\\\n"; break;
      case '\\r': out += "\\\\r"; break;
      case '\\t': out += "\\\\t"; break;
      default:
        if (ch < 0x20) {
          char buf[8];
          std::snprintf(buf, sizeof(buf), "\\\\u%04x", static_cast<unsigned int>(ch));
          out += buf;
        } else {
          out.push_back(static_cast<char>(ch));
        }
    }
  }
  return out;
}

template <typename T>
struct is_scalar_or_string {
  using D = std::decay_t<T>;
  static constexpr bool value =
    std::is_arithmetic_v<D> || std::is_same_v<D, std::string>;
};

template <typename T>
inline constexpr bool is_scalar_or_string_v = is_scalar_or_string<T>::value;

template <typename T>
inline std::string format_scalar_json(const T& val) {
  using D = std::decay_t<T>;
  if constexpr (std::is_same_v<D, bool>) {
    return val ? "true" : "false";
  } else if constexpr (std::is_same_v<D, char>) {
    if (val >= 32 && val <= 126) {
      std::string s(1, val);
      return "\\"" + json_escape(s, 8) + "\\"";
    }
    return std::to_string(static_cast<int>(val));
  } else if constexpr (std::is_integral_v<D>) {
    return std::to_string(val);
  } else if constexpr (std::is_floating_point_v<D>) {
    if (!std::isfinite(val)) return "\\"NaN\\"";
    std::ostringstream oss;
    oss << std::setprecision(6) << val;
    return oss.str();
  } else if constexpr (std::is_same_v<D, std::string>) {
    return "\\"" + json_escape(val, 120) + "\\"";
  } else {
    return "null";
  }
}

template <typename T>
inline std::string format_watch_text(const T& val) {
  using D = std::decay_t<T>;
  if constexpr (std::is_same_v<D, bool>) {
    return val ? "true" : "false";
  } else if constexpr (std::is_same_v<D, char>) {
    if (val >= 32 && val <= 126) return std::string("'") + val + "'";
    return std::to_string(static_cast<int>(val));
  } else if constexpr (std::is_integral_v<D>) {
    return std::to_string(val);
  } else if constexpr (std::is_floating_point_v<D>) {
    if (!std::isfinite(val)) return "NaN";
    std::ostringstream oss;
    oss << std::setprecision(6) << val;
    return oss.str();
  } else if constexpr (std::is_same_v<D, std::string>) {
    return val.size() > 80 ? val.substr(0, 80) + "..." : val;
  } else {
    return "";
  }
}

struct StepRecord {
  std::string locals;
  std::string arrays1d;
  std::string grids2d;
  std::string watches;
};

inline void append_field(std::string& dst, const char* name, const std::string& json_val) {
  if (!dst.empty()) dst.push_back(',');
  dst.push_back('"');
  dst += json_escape(name ? std::string(name) : std::string(), 64);
  dst += "\\":";
  dst += json_val;
}

template <typename T, std::enable_if_t<is_scalar_or_string_v<T>, int> = 0>
inline void dump_var(StepRecord& rec, const char* name, const T& val) {
  append_field(rec.locals, name, format_scalar_json(val));
}

template <typename T, std::size_t N, std::enable_if_t<is_scalar_or_string_v<T>, int> = 0>
inline void dump_var(StepRecord& rec, const char* name, const T (&arr)[N]) {
  if constexpr (std::is_same_v<std::decay_t<T>, char>) {
    // Treat char[] as string preview if N <= 128
    std::size_t len = 0;
    while (len < N && arr[len] != '\\0') ++len;
    append_field(rec.locals, name, "\\"" + json_escape(std::string(arr, len), 120) + "\\"");
    return;
  }
  std::string out = "{\\"values\\":[";
  std::size_t lim = N < MAX_ARRAY_1D ? N : MAX_ARRAY_1D;
  for (std::size_t i = 0; i < lim; ++i) {
    if (i > 0) out.push_back(',');
    out += format_scalar_json(arr[i]);
  }
  out += "],\\"totalLength\\":" + std::to_string(N) + "}";
  append_field(rec.arrays1d, name, out);
}

template <typename T, std::size_t R, std::size_t C, std::enable_if_t<is_scalar_or_string_v<T>, int> = 0>
inline void dump_var(StepRecord& rec, const char* name, const T (&grid)[R][C]) {
  std::string out = "{\\"rows\\":[";
  std::size_t rlim = R < MAX_GRID_2D ? R : MAX_GRID_2D;
  std::size_t clim = C < MAX_GRID_2D ? C : MAX_GRID_2D;
  for (std::size_t r = 0; r < rlim; ++r) {
    if (r > 0) out.push_back(',');
    out.push_back('[');
    for (std::size_t c = 0; c < clim; ++c) {
      if (c > 0) out.push_back(',');
      out += format_scalar_json(grid[r][c]);
    }
    out.push_back(']');
  }
  out += "],\\"totalRows\\":" + std::to_string(R) + ",\\"totalCols\\":" + std::to_string(C) + "}";
  append_field(rec.grids2d, name, out);
}

template <typename T, std::enable_if_t<is_scalar_or_string_v<T>, int> = 0>
inline void dump_var(StepRecord& rec, const char* name, const std::vector<T>& vec) {
  std::string out = "{\\"values\\":[";
  std::size_t lim = vec.size() < MAX_ARRAY_1D ? vec.size() : MAX_ARRAY_1D;
  for (std::size_t i = 0; i < lim; ++i) {
    if (i > 0) out.push_back(',');
    out += format_scalar_json(vec[i]);
  }
  out += "],\\"totalLength\\":" + std::to_string(vec.size()) + "}";
  append_field(rec.arrays1d, name, out);
}

template <typename T, std::enable_if_t<is_scalar_or_string_v<T>, int> = 0>
inline void dump_var(StepRecord& rec, const char* name, const std::vector<std::vector<T>>& grid) {
  std::string out = "{\\"rows\\":[";
  std::size_t rlim = grid.size() < MAX_GRID_2D ? grid.size() : MAX_GRID_2D;
  std::size_t max_cols = 0;
  for (std::size_t r = 0; r < grid.size(); ++r) {
    if (grid[r].size() > max_cols) max_cols = grid[r].size();
  }
  for (std::size_t r = 0; r < rlim; ++r) {
    if (r > 0) out.push_back(',');
    out.push_back('[');
    std::size_t clim = grid[r].size() < MAX_GRID_2D ? grid[r].size() : MAX_GRID_2D;
    for (std::size_t c = 0; c < clim; ++c) {
      if (c > 0) out.push_back(',');
      out += format_scalar_json(grid[r][c]);
    }
    out.push_back(']');
  }
  out += "],\\"totalRows\\":" + std::to_string(grid.size()) + ",\\"totalCols\\":" + std::to_string(max_cols) + "}";
  append_field(rec.grids2d, name, out);
}

inline void dump_var(StepRecord&, const char*, ...) {}

template <typename T, std::enable_if_t<is_scalar_or_string_v<T>, int> = 0>
inline void dump_watch(StepRecord& rec, const char* expr, const T& val) {
  append_field(rec.watches, expr, "\\"" + json_escape(format_watch_text(val), 120) + "\\"");
}

inline void dump_watch(StepRecord&, const char*, ...) {}

struct FrameGuard {
  explicit FrameGuard(const char* fn, int) {
    st().call_stack.push_back(fn ? std::string(fn) : std::string("main"));
  }
  ~FrameGuard() {
    if (!st().call_stack.empty()) st().call_stack.pop_back();
  }
};

inline void emit(StepRecord& rec, int line, const char* fn) {
  auto& s = st();
  if (s.truncated) return;

  if (std::cout.rdbuf()) std::cout.rdbuf()->pubsync();
  if (std::cerr.rdbuf()) std::cerr.rdbuf()->pubsync();

  if (s.step_count >= MAX_STEPS || s.bytes_written >= MAX_TRACE_BYTES) {
    s.truncated = true;
    std::fprintf(stderr, "\\n${TRACE_LINE_PREFIX}{\\"__truncated\\":true,\\"steps\\":%d}\\n", s.step_count);
    std::fflush(stderr);
    std::fflush(stdout);
    std::_Exit(0);
  }

  std::string stack_json = "[";
  for (std::size_t i = 0; i < s.call_stack.size(); ++i) {
    if (i > 0) stack_json.push_back(',');
    stack_json.push_back('"');
    stack_json += json_escape(s.call_stack[i], 64);
    stack_json.push_back('"');
  }
  stack_json.push_back(']');

  std::string out_delta = s.pending_out;
  std::string err_delta = s.pending_err;
  s.pending_out.clear();
  s.pending_err.clear();

  std::string payload;
  payload.reserve(256 + rec.locals.size() + rec.arrays1d.size() + rec.grids2d.size() + rec.watches.size());
  payload += "{\\"stepIndex\\":" + std::to_string(s.step_count);
  payload += ",\\"line\\":" + std::to_string(line);
  payload += ",\\"funcName\\":\\"" + json_escape(fn ? std::string(fn) : std::string("main"), 64) + "\\"";
  payload += ",\\"callDepth\\":" + std::to_string(s.call_stack.size());
  payload += ",\\"callStack\\":" + stack_json;
  payload += ",\\"locals\\":{" + rec.locals + "}";
  payload += ",\\"arrays1D\\":{" + rec.arrays1d + "}";
  payload += ",\\"grids2D\\":{" + rec.grids2d + "}";
  payload += ",\\"watches\\":{" + rec.watches + "}";
  payload += ",\\"stdoutDelta\\":\\"" + json_escape(out_delta, 1024) + "\\"";
  payload += ",\\"cerrDelta\\":\\"" + json_escape(err_delta, 1024) + "\\"}";

  if (s.bytes_written + payload.size() + 32 >= MAX_TRACE_BYTES) {
    s.truncated = true;
    std::fprintf(stderr, "\\n${TRACE_LINE_PREFIX}{\\"__truncated\\":true,\\"steps\\":%d}\\n", s.step_count);
    std::fflush(stderr);
    std::fflush(stdout);
    std::_Exit(0);
  }

  std::fprintf(stderr, "\\n${TRACE_LINE_PREFIX}%s\\n", payload.c_str());
  std::fflush(stderr);
  s.bytes_written += payload.size() + 20;
  s.step_count += 1;
}

} // namespace __cc

#ifdef __CC_RESTORE_INT_MACRO__
#pragma pop_macro("int")
#undef __CC_RESTORE_INT_MACRO__
#endif

#endif // __CHAUCAO_TRACE_H__
`;
}

function sanitizeWatchExpressions(rawWatches) {
  if (!Array.isArray(rawWatches)) return [];
  const result = [];
  const seen = new Set();
  for (const raw of rawWatches) {
    if (result.length >= 8) break;
    if (typeof raw !== 'string') continue;
    const expr = raw.trim();
    if (!expr || expr.length > 80) continue;
    if (FORBIDDEN_WATCH_RE.test(expr)) continue;
    if (seen.has(expr)) continue;
    seen.add(expr);
    result.push(expr);
  }
  return result;
}

/**
 * Strip C++ comments and string/char literals while preserving exact line count
 * (replaces stripped content with spaces so line indices stay 1:1 with original code).
 */
function stripCppCommentsAndStringsPreserveLines(code) {
  let out = '';
  let i = 0;
  const n = code.length;
  while (i < n) {
    const ch = code[i];
    const next = i + 1 < n ? code[i + 1] : '';
    if (ch === '/' && next === '/') {
      while (i < n && code[i] !== '\n') {
        out += ' ';
        i += 1;
      }
      continue;
    }
    if (ch === '/' && next === '*') {
      out += '  ';
      i += 2;
      while (i < n && !(code[i] === '*' && code[i + 1] === '/')) {
        out += code[i] === '\n' ? '\n' : ' ';
        i += 1;
      }
      if (i + 1 < n) {
        out += '  ';
        i += 2;
      }
      continue;
    }
    // Raw string literal R"delim(...)delim"
    if (ch === 'R' && next === '"') {
      const openParen = code.indexOf('(', i + 2);
      if (openParen !== -1 && openParen - (i + 2) <= 16) {
        const delim = code.slice(i + 2, openParen);
        const closeToken = `)${delim}"`;
        const closePos = code.indexOf(closeToken, openParen + 1);
        if (closePos !== -1) {
          const endIdx = closePos + closeToken.length;
          for (let k = i; k < endIdx; k += 1) {
            out += code[k] === '\n' ? '\n' : ' ';
          }
          i = endIdx;
          continue;
        }
      }
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      out += ' ';
      i += 1;
      while (i < n) {
        if (code[i] === '\\' && i + 1 < n) {
          out += code[i + 1] === '\n' ? '\n' : '  ';
          i += 2;
          continue;
        }
        if (code[i] === quote) {
          out += ' ';
          i += 1;
          break;
        }
        out += code[i] === '\n' ? '\n' : ' ';
        i += 1;
      }
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

/**
 * Extract newly declared variable identifiers from a stripped C++ declaration statement.
 * Supports: int a = 0, b[10], dp[3][3]; vector<int> v(n); long long x, y; auto mid = ...;
 */
function extractDeclaredVarNames(strippedLine) {
  const s = strippedLine.trim();
  if (!s || s.startsWith('#') || s.startsWith('return') || s.startsWith('using') || s.startsWith('typedef')) {
    return [];
  }
  if (/^(?:if|else|while|switch|case|default|struct|class|enum|union|namespace|template|public|private|protected)\b/.test(s)) {
    return [];
  }
  // Remove trailing semicolon
  const noSemi = s.replace(/;\s*$/, '').trim();
  if (!noSemi) return [];

  // Match type prefix: optional qualifiers + base type (with optional template <...>) + optional * / &
  const typePrefixRe = /^(?:(?:const|constexpr|static|unsigned|signed|long|short|inline|mutable|volatile)\s+)*(?:(?:std::)?(?:int|long|short|char|bool|float|double|string|vector|auto|size_t|int64_t|uint64_t|int32_t|uint32_t|ll|ull|ld|vi|vll|pii|pll)|[A-Za-z_][A-Za-z0-9_]*)(?:\s*<[^>]+(?:\s*<[^>]+>)*[^>]*>)?(?:\s*[*&]+)?\s+(.+)$/;
  const match = noSemi.match(typePrefixRe);
  if (!match) return [];

  const rest = match[1];
  // Avoid false positives like "cout << x" or "x = y" where operator precedes rest
  if (/^(?:<<|>>|=|\+=|-=|\*=|\/=|==|!=|<=|>=|\(|\.|->)/.test(rest.trim())) {
    return [];
  }

  // Split declarators at top-level commas (outside (), {}, [], <>)
  const parts = [];
  let cur = '';
  let dParen = 0;
  let dBrace = 0;
  let dBrack = 0;
  let dAngle = 0;
  for (let i = 0; i < rest.length; i += 1) {
    const c = rest[i];
    if (c === '(') dParen += 1;
    else if (c === ')') dParen = Math.max(0, dParen - 1);
    else if (c === '{') dBrace += 1;
    else if (c === '}') dBrace = Math.max(0, dBrace - 1);
    else if (c === '[') dBrack += 1;
    else if (c === ']') dBrack = Math.max(0, dBrack - 1);
    else if (c === '<') dAngle += 1;
    else if (c === '>') dAngle = Math.max(0, dAngle - 1);
    else if (c === ',' && dParen === 0 && dBrace === 0 && dBrack === 0 && dAngle === 0) {
      parts.push(cur.trim());
      cur = '';
      continue;
    }
    cur += c;
  }
  if (cur.trim()) parts.push(cur.trim());

  const names = [];
  for (const part of parts) {
    const m = part.match(/^(?:[*&\s]*)([A-Za-z_][A-Za-z0-9_]*)\s*(?:$|\[|=|\(|\{)/);
    if (m && m[1] && !CPP_KEYWORDS.has(m[1]) && !m[1].startsWith('__cc')) {
      names.push(m[1]);
    }
  }
  return names;
}

/**
 * Extract parameter names from a function header parameter list "(int l, int r, vector<int>& a)"
 */
function extractFunctionParams(paramStr) {
  if (!paramStr || !paramStr.trim() || paramStr.trim() === 'void') return [];
  const parts = [];
  let cur = '';
  let dAngle = 0;
  let dParen = 0;
  for (let i = 0; i < paramStr.length; i += 1) {
    const c = paramStr[i];
    if (c === '<') dAngle += 1;
    else if (c === '>') dAngle = Math.max(0, dAngle - 1);
    else if (c === '(') dParen += 1;
    else if (c === ')') dParen = Math.max(0, dParen - 1);
    else if (c === ',' && dAngle === 0 && dParen === 0) {
      parts.push(cur.trim());
      cur = '';
      continue;
    }
    cur += c;
  }
  if (cur.trim()) parts.push(cur.trim());

  const names = [];
  for (const p of parts) {
    const noDefault = p.split('=')[0].trim();
    const m = noDefault.match(/([A-Za-z_][A-Za-z0-9_]*)(?:\s*\[[^\]]*\])*$/);
    if (m && m[1] && !CPP_KEYWORDS.has(m[1]) && !m[1].startsWith('__cc')) {
      names.push(m[1]);
    }
  }
  return names;
}

function escapeCppString(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function buildProbeSnippet(lineNum, funcName, varsInScope, watchExpressions) {
  const parts = ['{ __cc::StepRecord __cc_r;'];
  const uniqueVars = Array.from(new Set(varsInScope)).slice(0, 28);
  for (const v of uniqueVars) {
    parts.push(`__cc::dump_var(__cc_r, "${escapeCppString(v)}", ${v});`);
  }
  if (watchExpressions.length > 0) {
    const varSet = new Set(uniqueVars);
    for (const expr of watchExpressions) {
      const idents = expr.match(/[A-Za-z_][A-Za-z0-9_]*/g) || [];
      const allKnown = idents.every((id) => CPP_KEYWORDS.has(id) || varSet.has(id));
      if (allKnown) {
        parts.push(`__cc::dump_watch(__cc_r, "${escapeCppString(expr)}", (${expr}));`);
      }
    }
  }
  parts.push(`__cc::emit(__cc_r, ${lineNum}, "${escapeCppString(funcName)}"); }`);
  return parts.join(' ');
}

/**
 * Instrument a C++17 source file cleanly while preserving 1-based original line numbers.
 */
function instrumentCppSource(code, options = {}) {
  const normalized = String(code || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const watchExpressions = sanitizeWatchExpressions(options.watchExpressions || []);
  const rawLines = normalized.split('\n');
  const stripped = stripCppCommentsAndStringsPreserveLines(normalized);
  const strippedLines = stripped.split('\n');

  // Decide where to inject `#include "__chaucao_trace.h"` (right after `#include <bits/stdc++.h>` if present so PCH hits!)
  let includeInsertAfter = -1;
  for (let i = 0; i < rawLines.length; i += 1) {
    const trimmed = rawLines[i].trim();
    if (/^#\s*include\s*<\s*bits\/stdc\+\+\.h\s*>/.test(trimmed)) {
      includeInsertAfter = i;
      break;
    }
    if (/^#\s*include\b/.test(trimmed)) {
      includeInsertAfter = i;
    } else if (trimmed && !trimmed.startsWith('//') && !trimmed.startsWith('/*') && !trimmed.startsWith('#pragma')) {
      break;
    }
  }

  const outLines = [];
  if (includeInsertAfter === -1) {
    outLines.push('#include "__chaucao_trace.h"');
  }

  let braceDepth = 0;
  let inPreprocCont = false;
  let typeDefBraceDepth = -1; // inside struct/class/enum/union
  let inFunc = false;
  let funcStartDepth = 0;
  let currentFuncName = 'main';
  let pendingFuncHeader = null; // when '{' is on next line
  let parenDepth = 0;

  const globalVars = [];
  const scopeStack = []; // array of Set<string> per brace depth inside current function
  let pendingLoopVars = []; // loop-header vars like `for (int i = 0; ...)` for next '{'
  let prevWasUnbracedControl = false;

  const getAllVarsInScope = () => {
    const list = [...globalVars];
    for (const s of scopeStack) {
      for (const v of s) list.push(v);
    }
    return list;
  };

  for (let i = 0; i < rawLines.length; i += 1) {
    const lineNum = i + 1;
    const rawLine = rawLines[i];
    const sLine = strippedLines[i] || '';
    const trimmedS = sLine.trim();
    const trimmedRaw = rawLine.trim();

    if (includeInsertAfter === i) {
      outLines.push(rawLine);
      outLines.push('#include "__chaucao_trace.h"');
      continue;
    }

    // Handle preprocessor lines & continuations cleanly
    if (inPreprocCont || trimmedRaw.startsWith('#')) {
      outLines.push(rawLine);
      inPreprocCont = trimmedRaw.endsWith('\\');
      continue;
    }

    // Count braces & parens on stripped line
    let openBraces = 0;
    let closeBraces = 0;
    let openParens = 0;
    let closeParens = 0;
    for (let k = 0; k < sLine.length; k += 1) {
      const c = sLine[k];
      if (c === '{') openBraces += 1;
      else if (c === '}') closeBraces += 1;
      else if (c === '(') openParens += 1;
      else if (c === ')') closeParens += 1;
    }

    // Detect struct/class/enum/union entry at top level or inside function
    if (typeDefBraceDepth === -1 && /^(?:template\s*<[^>]*>\s*)?(?:struct|class|enum|union)\b/.test(trimmedS) && !trimmedS.endsWith(';')) {
      if (openBraces > closeBraces) {
        typeDefBraceDepth = braceDepth;
      }
    }

    // Inside struct/class/enum/union definition: copy verbatim
    if (typeDefBraceDepth !== -1) {
      outLines.push(rawLine);
      braceDepth = Math.max(0, braceDepth + openBraces - closeBraces);
      if (braceDepth <= typeDefBraceDepth) {
        typeDefBraceDepth = -1;
      }
      continue;
    }

    // Top-level (outside functions)
    if (!inFunc && braceDepth === 0) {
      // Check if this completes a pending function header with '{' on its own line
      if (pendingFuncHeader && trimmedS.startsWith('{')) {
        inFunc = true;
        funcStartDepth = 0;
        currentFuncName = pendingFuncHeader.name;
        scopeStack.length = 0;
        scopeStack.push(new Set(pendingFuncHeader.params));
        pendingFuncHeader = null;
        const bracePos = rawLine.indexOf('{');
        const guard = `__cc::FrameGuard __cc_fg("${escapeCppString(currentFuncName)}", ${lineNum});`;
        outLines.push(`${rawLine.slice(0, bracePos + 1)} ${guard} ${rawLine.slice(bracePos + 1)}`);
        braceDepth = Math.max(0, braceDepth + openBraces - closeBraces);
        if (braceDepth <= funcStartDepth) {
          inFunc = false;
          scopeStack.length = 0;
        }
        continue;
      }

      // Check for function definition on this line
      const funcMatch = trimmedS.match(
        /^(?:(?:inline|static|constexpr|virtual|unsigned|signed|long|short|const)\s+)*(?:(?:std::)?[A-Za-z_][A-Za-z0-9_:]*(?:\s*<[^>]+>)?(?:\s*[*&]+)?)\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)\s*(?:const\s*)?(?:noexcept\s*)?(\{)?/
      );
      const isControlKw = funcMatch && CPP_KEYWORDS.has(funcMatch[1]) && funcMatch[1] !== 'main';
      const isDeclInit = trimmedS.includes('=') && !trimmedS.includes('(');
      if (funcMatch && !isControlKw && !isDeclInit && !trimmedS.endsWith(';')) {
        const fnName = funcMatch[1];
        const params = extractFunctionParams(funcMatch[2]);
        if (openBraces > 0) {
          inFunc = true;
          funcStartDepth = 0;
          currentFuncName = fnName;
          scopeStack.length = 0;
          scopeStack.push(new Set(params));
          const bracePos = rawLine.indexOf('{');
          const guard = `__cc::FrameGuard __cc_fg("${escapeCppString(currentFuncName)}", ${lineNum});`;
          if (openBraces === closeBraces) {
            // Single-line function body e.g. `int add(int a, int b) { return a + b; }`
            const closePos = rawLine.lastIndexOf('}');
            const body = rawLine.slice(bracePos + 1, closePos).trim();
            const probe = buildProbeSnippet(lineNum, currentFuncName, getAllVarsInScope(), watchExpressions);
            outLines.push(`${rawLine.slice(0, bracePos + 1)} ${guard} ${probe} ${body} ${rawLine.slice(closePos)}`);
            inFunc = false;
            scopeStack.length = 0;
          } else {
            outLines.push(`${rawLine.slice(0, bracePos + 1)} ${guard} ${rawLine.slice(bracePos + 1)}`);
          }
          braceDepth = Math.max(0, braceDepth + openBraces - closeBraces);
          continue;
        } else if (openParens === closeParens && trimmedS.endsWith(')')) {
          pendingFuncHeader = { name: fnName, params };
          outLines.push(rawLine);
          continue;
        }
      }

      // Global variable declaration
      if (trimmedS.endsWith(';') && openBraces === 0 && closeBraces === 0) {
        const declared = extractDeclaredVarNames(trimmedS);
        for (const v of declared) {
          if (!globalVars.includes(v)) globalVars.push(v);
        }
      }

      pendingFuncHeader = null;
      outLines.push(rawLine);
      braceDepth = Math.max(0, braceDepth + openBraces - closeBraces);
      continue;
    }

    // Inside a function body
    const prevParenDepth = parenDepth;
    parenDepth = Math.max(0, parenDepth + openParens - closeParens);

    // Track `for (int i = 0; ...)` header variables
    const forHeaderMatch = trimmedS.match(/^for\s*\(([^;]*);/);
    if (forHeaderMatch) {
      pendingLoopVars = extractDeclaredVarNames(forHeaderMatch[1]);
    } else if (/^for\s*\([^:]+:/.test(trimmedS)) {
      const rangeHead = trimmedS.match(/^for\s*\(([^:]+):/);
      if (rangeHead) pendingLoopVars = extractDeclaredVarNames(rangeHead[1]);
    }

    // Handle single-line braced loop like `while (true) { x++; }`
    if (
      prevParenDepth === 0 &&
      parenDepth === 0 &&
      /^(?:while|for)\s*\(/.test(trimmedS) &&
      openBraces === 1 &&
      closeBraces === 1
    ) {
      const openPos = rawLine.indexOf('{');
      const closePos = rawLine.lastIndexOf('}');
      if (openPos !== -1 && closePos > openPos) {
        const vars = [...getAllVarsInScope(), ...pendingLoopVars];
        const probe = buildProbeSnippet(lineNum, currentFuncName, vars, watchExpressions);
        outLines.push(`${rawLine.slice(0, closePos)} ${probe} ${rawLine.slice(closePos)}`);
        pendingLoopVars = [];
        prevWasUnbracedControl = false;
        continue;
      }
    }

    // Handle single-line unbraced loop like `while (true) x++;` or `for (int i=0; i<n; ++i) sum += a[i];`
    if (
      prevParenDepth === 0 &&
      parenDepth === 0 &&
      /^(?:while|for)\s*\(/.test(trimmedS) &&
      openBraces === 0 &&
      closeBraces === 0 &&
      trimmedS.endsWith(';')
    ) {
      // Find matching closing paren of while/for header
      const startP = rawLine.indexOf('(');
      let d = 0;
      let endP = -1;
      for (let k = startP; k < rawLine.length; k += 1) {
        if (rawLine[k] === '(') d += 1;
        else if (rawLine[k] === ')') {
          d -= 1;
          if (d === 0) {
            endP = k;
            break;
          }
        }
      }
      if (endP !== -1) {
        const header = rawLine.slice(0, endP + 1);
        const body = rawLine.slice(endP + 1).trim();
        if (body && body !== ';') {
          const vars = [...getAllVarsInScope(), ...pendingLoopVars];
          const probe = buildProbeSnippet(lineNum, currentFuncName, vars, watchExpressions);
          outLines.push(`${header} { ${body} ${probe} }`);
          pendingLoopVars = [];
          prevWasUnbracedControl = false;
          continue;
        }
      }
    }

    // Handle single-line unbraced `if (cond) stmt;` (only if not ending with else)
    if (
      prevParenDepth === 0 &&
      parenDepth === 0 &&
      /^(?:else\s+)?if\s*\(/.test(trimmedS) &&
      openBraces === 0 &&
      closeBraces === 0 &&
      trimmedS.endsWith(';') &&
      !prevWasUnbracedControl
    ) {
      const startP = rawLine.indexOf('(');
      let d = 0;
      let endP = -1;
      for (let k = startP; k < rawLine.length; k += 1) {
        if (rawLine[k] === '(') d += 1;
        else if (rawLine[k] === ')') {
          d -= 1;
          if (d === 0) {
            endP = k;
            break;
          }
        }
      }
      if (endP !== -1) {
        const header = rawLine.slice(0, endP + 1);
        const body = rawLine.slice(endP + 1).trim();
        if (body && !body.startsWith('if')) {
          const isJump = /^(?:return\b|break\b|continue\b)/.test(body);
          const probe = buildProbeSnippet(lineNum, currentFuncName, getAllVarsInScope(), watchExpressions);
          outLines.push(isJump ? `${header} { ${probe} ${body} }` : `${header} { ${body} ${probe} }`);
          prevWasUnbracedControl = false;
          continue;
        }
      }
    }

    // Determine if this line starts an unbraced control flow header (e.g. `if (cond)` or `for (...)` with body on next line)
    const isControlHeaderOnly =
      openBraces === 0 &&
      closeBraces === 0 &&
      /^(?:(?:else\s+)?if\s*\(|else\b|for\s*\(|while\s*\(|do\b)/.test(trimmedS) &&
      !trimmedS.endsWith(';');

    // Push/pop scope stack for braces
    const nextBraceDepth = Math.max(0, braceDepth + openBraces - closeBraces);

    // Decide whether we can safely inject a step probe on this line
    // Allow balanced single-line initializer braces like `vector<int> a = {1, 2, 3};` or `int dp[3][3] = {};`
    const isLabel = /^(?:case\b|default\s*:|[A-Za-z_][A-Za-z0-9_]*\s*:)/.test(trimmedS);
    const isEmptyOrBraceOnly = !trimmedS || /^[{}]+;?$/.test(trimmedS);
    const isLambdaLine = trimmedS.includes('[') && trimmedS.includes('](');
    const isBalancedSingleLineInit =
      openBraces === closeBraces &&
      !/^(?:if|else|for|while|switch|do|try|catch|struct|class|enum|union)\b/.test(trimmedS);
    const isSafeCompleteStmt =
      prevParenDepth === 0 &&
      parenDepth === 0 &&
      isBalancedSingleLineInit &&
      trimmedS.endsWith(';') &&
      !isLabel &&
      !isEmptyOrBraceOnly &&
      !isLambdaLine &&
      !prevWasUnbracedControl &&
      !/^(?:typedef|using|static_assert)\b/.test(trimmedS);

    if (isSafeCompleteStmt) {
      const isJumpStmt = /^(?:return\b|break\b|continue\b|throw\b)/.test(trimmedS);
      const mayCrashBefore = /(?:\/|%|\[\s*[A-Za-z0-9_+\-*/ ]+\s*\])/.test(trimmedS) && !/^(?:int|long|double|float|char|bool|string|vector)\b/.test(trimmedS);

      if (isJumpStmt) {
        const probe = buildProbeSnippet(lineNum, currentFuncName, getAllVarsInScope(), watchExpressions);
        outLines.push(`${probe} ${rawLine}`);
      } else {
        const newlyDeclared = extractDeclaredVarNames(trimmedS);
        if (newlyDeclared.length > 0 && scopeStack.length > 0) {
          const topScope = scopeStack[scopeStack.length - 1];
          for (const v of newlyDeclared) topScope.add(v);
        }
        const probe = buildProbeSnippet(lineNum, currentFuncName, getAllVarsInScope(), watchExpressions);
        if (mayCrashBefore) {
          outLines.push(`${probe} ${rawLine} ${probe}`);
        } else {
          outLines.push(`${rawLine} ${probe}`);
        }
      }
    } else {
      outLines.push(rawLine);
    }

    // Update scope stack based on net braces
    if (openBraces > closeBraces) {
      for (let b = 0; b < openBraces - closeBraces; b += 1) {
        const newScope = new Set(b === 0 ? pendingLoopVars : []);
        scopeStack.push(newScope);
      }
      pendingLoopVars = [];
    } else if (closeBraces > openBraces) {
      for (let b = 0; b < closeBraces - openBraces; b += 1) {
        if (scopeStack.length > 0) scopeStack.pop();
      }
    }

    braceDepth = nextBraceDepth;
    if (inFunc && braceDepth <= funcStartDepth) {
      inFunc = false;
      scopeStack.length = 0;
      pendingLoopVars = [];
    }

    prevWasUnbracedControl = isControlHeaderOnly;
  }

  return {
    instrumentedCode: outLines.join('\n'),
    watchExpressions
  };
}

/**
 * Parse trace JSONL from either a file path on disk OR raw stderr stream containing `__CC_TRACE__:` lines.
 * Computes `changedLocals`, `changedIndices` (1D arrays), and `changedCells` (2D grids).
 */
function parseTraceJsonl(tracePathOrStream) {
  let rawText = '';
  let isFileMode = false;
  if (typeof tracePathOrStream === 'string' && tracePathOrStream.length > 0) {
    if (!tracePathOrStream.includes('\n') && !tracePathOrStream.includes(TRACE_LINE_PREFIX) && fs.existsSync(tracePathOrStream)) {
      rawText = fs.readFileSync(tracePathOrStream, 'utf8');
      isFileMode = true;
    } else {
      rawText = tracePathOrStream;
    }
  }

  const lines = rawText.split(/\r?\n/);
  const rawSteps = [];
  const cleanStderrLines = [];
  let truncated = false;

  for (const line of lines) {
    if (!line) continue;
    let jsonPart = null;
    const prefixIdx = line.indexOf(TRACE_LINE_PREFIX);
    if (prefixIdx !== -1) {
      const before = line.slice(0, prefixIdx);
      if (before) cleanStderrLines.push(before);
      jsonPart = line.slice(prefixIdx + TRACE_LINE_PREFIX.length).trim();
    } else if (isFileMode && line.trim().startsWith('{')) {
      jsonPart = line.trim();
    } else {
      cleanStderrLines.push(line);
      continue;
    }

    if (!jsonPart) continue;
    try {
      const parsed = JSON.parse(jsonPart);
      if (parsed && parsed.__truncated) {
        truncated = true;
        continue;
      }
      if (parsed && typeof parsed.line === 'number') {
        rawSteps.push(parsed);
      }
    } catch {
      // Ignore partial line if program crashed mid-write
    }
  }

  const steps = [];
  let prevStep = null;

  for (let i = 0; i < rawSteps.length; i += 1) {
    const rec = rawSteps[i];
    const locals = rec.locals && typeof rec.locals === 'object' ? rec.locals : {};
    const changedLocals = [];
    if (prevStep) {
      for (const [k, v] of Object.entries(locals)) {
        if (!Object.prototype.hasOwnProperty.call(prevStep.locals, k) || prevStep.locals[k] !== v) {
          changedLocals.push(k);
        }
      }
    } else {
      for (const k of Object.keys(locals)) changedLocals.push(k);
    }

    const arrays1D = {};
    const rawArrays = rec.arrays1D && typeof rec.arrays1D === 'object' ? rec.arrays1D : {};
    for (const [name, arrObj] of Object.entries(rawArrays)) {
      const values = Array.isArray(arrObj.values) ? arrObj.values : [];
      const totalLength = Number.isFinite(Number(arrObj.totalLength)) ? Number(arrObj.totalLength) : values.length;
      const changedIndices = [];
      const prevArr = prevStep && prevStep.arrays1D ? prevStep.arrays1D[name] : null;
      if (prevArr) {
        for (let idx = 0; idx < values.length; idx += 1) {
          if (idx >= prevArr.values.length || prevArr.values[idx] !== values[idx]) {
            changedIndices.push(idx);
          }
        }
      }
      arrays1D[name] = { values, totalLength, changedIndices };
    }

    const grids2D = {};
    const rawGrids = rec.grids2D && typeof rec.grids2D === 'object' ? rec.grids2D : {};
    for (const [name, gridObj] of Object.entries(rawGrids)) {
      const rows = Array.isArray(gridObj.rows) ? gridObj.rows : [];
      const totalRows = Number.isFinite(Number(gridObj.totalRows)) ? Number(gridObj.totalRows) : rows.length;
      const totalCols = Number.isFinite(Number(gridObj.totalCols)) ? Number(gridObj.totalCols) : (rows[0]?.length || 0);
      const changedCells = [];
      const prevGrid = prevStep && prevStep.grids2D ? prevStep.grids2D[name] : null;
      if (prevGrid) {
        for (let r = 0; r < rows.length; r += 1) {
          const row = Array.isArray(rows[r]) ? rows[r] : [];
          const prevRow = Array.isArray(prevGrid.rows[r]) ? prevGrid.rows[r] : [];
          for (let c = 0; c < row.length; c += 1) {
            if (c >= prevRow.length || prevRow[c] !== row[c]) {
              changedCells.push([r, c]);
            }
          }
        }
      }
      grids2D[name] = { rows, totalRows, totalCols, changedCells };
    }

    const stepObj = {
      stepIndex: i,
      line: Number(rec.line) || 1,
      funcName: typeof rec.funcName === 'string' ? rec.funcName : 'main',
      callDepth: Number(rec.callDepth) || 1,
      callStack: Array.isArray(rec.callStack) && rec.callStack.length > 0 ? rec.callStack : ['main'],
      locals,
      changedLocals,
      arrays1D,
      grids2D,
      watches: rec.watches && typeof rec.watches === 'object' ? rec.watches : {},
      stdoutDelta: typeof rec.stdoutDelta === 'string' ? rec.stdoutDelta : '',
      cerrDelta: typeof rec.cerrDelta === 'string' ? rec.cerrDelta : ''
    };
    steps.push(stepObj);
    prevStep = stepObj;
  }

  return {
    steps,
    truncated,
    cleanStderr: cleanStderrLines.join('\n').trim()
  };
}

module.exports = {
  MAX_STEPS,
  MAX_TRACE_BYTES,
  MAX_ARRAY_1D,
  MAX_GRID_2D,
  MAX_TIME_LIMIT_MS,
  TRACE_LINE_PREFIX,
  generateTraceHeader,
  sanitizeWatchExpressions,
  stripCppCommentsAndStringsPreserveLines,
  instrumentCppSource,
  parseTraceJsonl
};
