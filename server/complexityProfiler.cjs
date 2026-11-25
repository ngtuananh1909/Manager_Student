'use strict';

const { stripCppCommentsAndStringsPreserveLines } = require('./codeSimulator.cjs');

const SCHEMA_N_LADDERS = Object.freeze({
  n_only: [100, 500, 2000, 10000, 50000, 100000],
  array_1d: [200, 1000, 4000, 15000, 50000, 100000],
  grid_2d: [20, 50, 120, 250, 500],
  string_len: [200, 1000, 4000, 15000, 50000, 100000],
  tree_edges: [200, 1000, 4000, 15000, 50000, 100000],
  graph_sparse: [200, 1000, 4000, 15000, 50000, 100000]
});

const SUBTASK_NS = Object.freeze([
  { n: 1000, label: 'N = 10³' },
  { n: 10000, label: 'N = 10⁴' },
  { n: 100000, label: 'N = 10⁵' },
  { n: 1000000, label: 'N = 10⁶' }
]);

const COMPLEXITY_MODELS = Object.freeze([
  { name: 'O(1)', rank: 1, fn: () => 1 },
  { name: 'O(log N)', rank: 2, fn: (n) => Math.log2(Math.max(2, n)) },
  { name: 'O(sqrt(N))', rank: 3, fn: (n) => Math.sqrt(Math.max(1, n)) },
  { name: 'O(N)', rank: 4, fn: (n) => Math.max(1, n) },
  { name: 'O(N log N)', rank: 5, fn: (n) => Math.max(1, n) * Math.log2(Math.max(2, n)) },
  { name: 'O(N sqrt(N))', rank: 6, fn: (n) => Math.max(1, n) * Math.sqrt(Math.max(1, n)) },
  { name: 'O(N^2)', rank: 7, fn: (n) => Math.max(1, n) * Math.max(1, n) },
  { name: 'O(N^3)', rank: 8, fn: (n) => Math.max(1, n) * Math.max(1, n) * Math.max(1, n) },
  { name: 'O(2^N)', rank: 9, fn: (n) => (n <= 40 ? Math.pow(2, n) : Number.POSITIVE_INFINITY) }
]);

function makePrng(seed) {
  let s = (Number(seed) >>> 0) || 123456789;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function classifyLoopKind(headerText, bodyWindowText, insideOuterLinearLoop) {
  const h = String(headerText || '');
  const body = String(bodyWindowText || '');

  // 1. Bitmask exponential loop: (1 << n), (1LL << n), (1ULL << n)
  if (/(?:1(?:LL|ULL|U|L)?\s*<<\s*[A-Za-z_][A-Za-z0-9_]*)/.test(h)) {
    return 'bitmask';
  }

  // 2. Square-root loop: i * i <= n, i * i < n, <= sqrt(n)
  if (
    /\b([A-Za-z_][A-Za-z0-9_]*)\s*\*\s*\1\s*<=?\s*[A-Za-z0-9_]+/.test(h) ||
    /<=?\s*(?:std::)?sqrt\s*\(/.test(h)
  ) {
    return 'sqrt';
  }

  // 3. Logarithmic loop: *= 2, /= 2, >>= 1, <<= 1, or binary search (l <= r with mid = (l+r)/2)
  if (
    /(?:\*=\s*(?:2|10|[A-Za-z_]\w*)|\/=\s*(?:2|10|[A-Za-z_]\w*)|>>=\s*1|<<=\s*1)/.test(h) ||
    /(?:\*=\s*2|\/=\s*2|>>=\s*1|<<=\s*1)/.test(body)
  ) {
    return 'log';
  }
  if (
    /\bwhile\s*\([^)]*(?:<=|<)[^)]*\)/.test(h) &&
    /\bmid\s*=/.test(body) &&
    /(?:\/|>>)\s*2|(?:>>\s*1)/.test(body)
  ) {
    return 'log';
  }

  // 4. Amortized two-pointer inner while loop: advances monotonic pointer (l++/r--/j++/p++) without resetting it inside the outer loop
  if (insideOuterLinearLoop && /^\s*while\s*\(/.test(h)) {
    const advancesPtr = /\b(?:l|r|j|p|q|left|right|head|tail|ptr|pos|idx)\s*(?:\+\+|--)|(?:\+\+|--)\s*(?:l|r|j|p|q|left|right|head|tail|ptr|pos|idx)\b/.test(body);
    if (advancesPtr) {
      return 'two_pointer';
    }
  }

  return 'linear';
}

function estimateSpaceBigO(strippedCode, recursionKind) {
  const s = String(strippedCode || '');
  if (/\[\s*1(?:LL|ULL|U|L)?\s*<<\s*[A-Za-z_][A-Za-z0-9_]*\s*\]|\(\s*1(?:LL|ULL|U|L)?\s*<<\s*[A-Za-z_][A-Za-z0-9_]*\s*\)/.test(s)) {
    return 'O(2^N)';
  }
  if (
    /\b(?:std::)?vector\s*<\s*(?:std::)?vector\s*</.test(s) ||
    /\b(?:int|long\s+long|double|float|char|bool|ll|short)\s+[A-Za-z_][A-Za-z0-9_]*\s*\[\s*(?:[A-Za-z_]\w*|[5-9]\d|\d{3,})\s*\]\s*\[\s*(?:[A-Za-z_]\w*|[5-9]\d|\d{3,})\s*\]/.test(s)
  ) {
    return 'O(N^2)';
  }
  if (
    /\b(?:std::)?(?:vector|set|multiset|map|multimap|unordered_map|unordered_set|deque|queue|stack|priority_queue|list)\s*</.test(s) ||
    /\b(?:int|long\s+long|double|float|char|bool|ll|short)\s+[A-Za-z_][A-Za-z0-9_]*\s*\[\s*(?:[A-Za-z_]\w*|[5-9]\d|\d{3,})\s*\]/.test(s) ||
    /\b(?:std::)?string\b/.test(s) ||
    recursionKind !== 'none'
  ) {
    return 'O(N)';
  }
  return 'O(1)';
}

/**
 * Layer 1: Deep Static & Symbolic C++17 Complexity Analyzer
 * Detects loop factors (linear, log, sqrt, bitmask, amortized two-pointer), sort,
 * binary_search/lower_bound, O(log N) containers, recursion, Space Big-O, and hotspots.
 */
function analyzeStaticComplexity(code) {
  const normalized = String(code || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawLines = normalized.split('\n');
  const stripped = stripCppCommentsAndStringsPreserveLines(normalized);
  const strippedLines = stripped.split('\n');

  let maxLoopDepth = 0;
  let maxLinearLoopDepth = 0;
  let hasSort = false;
  let hasUnorderedMap = false;
  let hasLogLoop = false;
  let hasSqrtLoop = false;
  let hasSqrtInsideLinear = false;
  let hasBitmaskLoop = false;
  let hasTwoPointer = false;
  let hasLogOpInLoop = false;
  const logContainerSet = new Set();
  const hotspots = [];

  // Track brace stack: each entry is { isLoop: boolean, loopKind: 'none'|'linear'|'log'|'sqrt'|'bitmask'|'two_pointer' }
  const braceStack = [];
  let pendingLoopKind = null;
  let unbracedLinearDepth = 0;
  let unbracedTotalDepth = 0;

  // Recursion tracking
  let currentFuncName = null;
  let funcStartBraceDepth = -1;
  let funcSelfCalls = 0;
  let maxSelfCallsInAnyFunc = 0;

  const LOG_CONTAINERS = ['priority_queue', 'multiset', 'multimap', 'set', 'map'];
  const NON_FUNC_KW = new Set(['if', 'else', 'for', 'while', 'switch', 'catch', 'main', 'return', 'sizeof', 'decltype']);

  for (let i = 0; i < strippedLines.length; i += 1) {
    const lineNum = i + 1;
    const sLine = strippedLines[i] || '';
    const trimmed = sLine.trim();
    const rawSnippet = (rawLines[i] || '').trim().slice(0, 96);

    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const currentBracedLoops = braceStack.filter((b) => b.isLoop).length;
    const currentBracedLinear = braceStack.filter((b) => b.loopKind === 'linear').length;
    const inAnyLoop = currentBracedLoops + unbracedTotalDepth > 0;

    // Detect std::sort / sort( / stable_sort(
    if (/\b(?:std::)?(?:stable_)?sort\s*\(/.test(trimmed)) {
      hasSort = true;
      hotspots.push({
        line: lineNum,
        depth: Math.max(1, currentBracedLoops + unbracedTotalDepth + 1),
        reason: 'Sắp xếp O(N log N) (std::sort)',
        snippet: rawSnippet
      });
    }

    // Detect binary search / log-N STL algorithms inside loops
    if (inAnyLoop && /\b(?:std::)?(?:lower_bound|upper_bound|binary_search)\s*\(/.test(trimmed)) {
      hasLogOpInLoop = true;
      hotspots.push({
        line: lineNum,
        depth: Math.max(1, currentBracedLoops + unbracedTotalDepth + 1),
        reason: 'Tìm kiếm nhị phân O(log N) trong vòng lặp',
        snippet: rawSnippet
      });
    }

    // Detect O(log N) containers & operations inside loops
    for (const cName of LOG_CONTAINERS) {
      if (new RegExp(`\\b(?:std::)?${cName}\\s*<`).test(trimmed)) {
        logContainerSet.add(cName);
      }
    }
    if (inAnyLoop && logContainerSet.size > 0 && /\.(?:insert|erase|find|lower_bound|upper_bound|push|pop|emplace)\s*\(/.test(trimmed)) {
      hasLogOpInLoop = true;
    }

    // Detect unordered_map / unordered_set CP hash-collision risk
    if (/\b(?:std::)?unordered_(?:map|set)\s*</.test(trimmed)) {
      hasUnorderedMap = true;
    }

    // Track function boundaries for self-recursion detection
    if (braceStack.length === 0) {
      const fnMatch = trimmed.match(
        /^(?:(?:inline|static|constexpr|unsigned|signed|long|short|const)\s+)*(?:(?:std::)?[A-Za-z_][A-Za-z0-9_:]*(?:\s*<[^>]+>)?(?:\s*[*&]+)?)\s+([A-Za-z_][A-Za-z0-9_]*)\s*\([^)]*\)\s*(?:\{)?/
      );
      if (fnMatch && fnMatch[1] && !NON_FUNC_KW.has(fnMatch[1]) && !trimmed.endsWith(';')) {
        currentFuncName = fnMatch[1];
        funcStartBraceDepth = 0;
        funcSelfCalls = 0;
      }
    } else if (currentFuncName) {
      const selfCallRe = new RegExp(`\\b${currentFuncName}\\s*\\(`, 'g');
      const matches = trimmed.match(selfCallRe);
      if (matches) {
        funcSelfCalls += matches.length;
        if (funcSelfCalls > maxSelfCallsInAnyFunc) {
          maxSelfCallsInAnyFunc = funcSelfCalls;
        }
      }
    }

    // Count loops started on this line
    const loopMatches = trimmed.match(/\b(?:for|while)\s*\(|\bdo\b(?=\s*\{|\s*$)/g);
    const loopCountOnLine = loopMatches ? loopMatches.length : 0;

    let openBraces = 0;
    let closeBraces = 0;
    for (let k = 0; k < sLine.length; k += 1) {
      if (sLine[k] === '{') openBraces += 1;
      else if (sLine[k] === '}') closeBraces += 1;
    }

    if (loopCountOnLine > 0) {
      const lookaheadBody = strippedLines.slice(i, Math.min(strippedLines.length, i + 12)).join('\n');
      const loopKind = classifyLoopKind(trimmed, lookaheadBody, currentBracedLinear + unbracedLinearDepth >= 1);

      if (loopKind === 'bitmask') hasBitmaskLoop = true;
      else if (loopKind === 'sqrt') {
        hasSqrtLoop = true;
        if (currentBracedLinear + unbracedLinearDepth >= 1) hasSqrtInsideLinear = true;
      } else if (loopKind === 'log') hasLogLoop = true;
      else if (loopKind === 'two_pointer') hasTwoPointer = true;

      const linearAdd = loopKind === 'linear' ? loopCountOnLine : (loopCountOnLine > 1 ? loopCountOnLine - 1 : 0);
      const effectiveDepth = currentBracedLoops + unbracedTotalDepth + loopCountOnLine;
      const effectiveLinearDepth = currentBracedLinear + unbracedLinearDepth + linearAdd;
      if (effectiveDepth > maxLoopDepth) maxLoopDepth = effectiveDepth;
      if (effectiveLinearDepth > maxLinearLoopDepth) maxLinearLoopDepth = effectiveLinearDepth;

      let reason = effectiveDepth >= 2 ? `Vòng lặp lồng cấp ${effectiveDepth}` : 'Vòng lặp cấp 1';
      if (loopKind === 'sqrt') reason = 'Vòng lặp căn bậc hai O(√N)';
      else if (loopKind === 'log') reason = 'Vòng lặp logarit O(log N)';
      else if (loopKind === 'bitmask') reason = 'Vòng lặp bitmask O(2^N)';
      else if (loopKind === 'two_pointer') reason = 'Hai con trỏ khấu hao (amortized O(N))';

      hotspots.push({
        line: lineNum,
        depth: loopKind === 'two_pointer' ? Math.max(1, effectiveLinearDepth) : effectiveDepth,
        reason,
        snippet: rawSnippet
      });

      if (openBraces > closeBraces) {
        for (let b = 0; b < openBraces - closeBraces; b += 1) {
          braceStack.push({
            isLoop: b < loopCountOnLine,
            loopKind: b === 0 ? loopKind : (b < loopCountOnLine ? 'linear' : 'none')
          });
        }
        pendingLoopKind = null;
        unbracedTotalDepth = 0;
        unbracedLinearDepth = 0;
      } else if (openBraces === 0 && closeBraces === 0) {
        if (trimmed.endsWith(';')) {
          unbracedTotalDepth = 0;
          unbracedLinearDepth = 0;
          pendingLoopKind = null;
        } else {
          pendingLoopKind = loopKind;
          unbracedTotalDepth += loopCountOnLine;
          unbracedLinearDepth += linearAdd;
        }
      }
      continue;
    }

    // Non-loop line: update brace stack
    if (openBraces > 0) {
      for (let b = 0; b < openBraces; b += 1) {
        const isLoop = b === 0 && pendingLoopKind !== null;
        const lk = isLoop ? pendingLoopKind : 'none';
        braceStack.push({ isLoop, loopKind: lk });
        if (isLoop) {
          if (pendingLoopKind === 'linear') unbracedLinearDepth = Math.max(0, unbracedLinearDepth - 1);
          unbracedTotalDepth = Math.max(0, unbracedTotalDepth - 1);
          pendingLoopKind = null;
        }
      }
    }
    if (closeBraces > 0) {
      for (let b = 0; b < closeBraces; b += 1) {
        if (braceStack.length > 0) braceStack.pop();
      }
    }

    if (openBraces === 0 && closeBraces === 0 && trimmed.endsWith(';') && unbracedTotalDepth > 0) {
      const effectiveDepth = braceStack.filter((b) => b.isLoop).length + unbracedTotalDepth;
      const effectiveLinearDepth = braceStack.filter((b) => b.loopKind === 'linear').length + unbracedLinearDepth;
      if (effectiveDepth > maxLoopDepth) maxLoopDepth = effectiveDepth;
      if (effectiveLinearDepth > maxLinearLoopDepth) maxLinearLoopDepth = effectiveLinearDepth;
      unbracedTotalDepth = 0;
      unbracedLinearDepth = 0;
      pendingLoopKind = null;
    }

    if (currentFuncName && braceStack.length <= funcStartBraceDepth && closeBraces > 0) {
      if (funcSelfCalls >= 2) {
        hotspots.push({
          line: lineNum,
          depth: Math.max(3, maxLoopDepth + 1),
          reason: `Đệ quy phân nhánh trong hàm ${currentFuncName}() (nguy cơ O(2^N))`,
          snippet: `${currentFuncName}(...)`
        });
      }
      currentFuncName = null;
      funcStartBraceDepth = -1;
      funcSelfCalls = 0;
    }
  }

  const recursionKind = maxSelfCallsInAnyFunc >= 2 ? 'multi' : (maxSelfCallsInAnyFunc === 1 ? 'single' : 'none');
  const logContainers = Array.from(logContainerSet);
  const estimatedSpaceBigO = estimateSpaceBigO(stripped, recursionKind);

  const warnings = [];
  if (hasUnorderedMap) {
    warnings.push('Phát hiện unordered_map / unordered_set: có nguy cơ bị anti-hash test đẩy lên O(N²) trong kỳ thi HSG/CF (nên dùng custom hash splitmix64 hoặc map/sort).');
  }
  if (recursionKind === 'multi') {
    warnings.push('Phát hiện đệ quy phân nhánh (>= 2 lời gọi đệ quy trong cùng hàm): dễ bị O(2^N) nếu thiếu nhớ (memoization).');
  }
  if (maxLinearLoopDepth >= 3) {
    warnings.push(`Phát hiện vòng lặp lồng cấp ${maxLinearLoopDepth}: nguy cơ TLE khi N >= 1000.`);
  }
  if (hasBitmaskLoop) {
    warnings.push('Phát hiện vòng lặp duyệt tập con bitmask (1 << N): chỉ khả thi với N <= 20..22.');
  }

  let staticHintBigO = 'O(1)';
  if (hasBitmaskLoop || recursionKind === 'multi') {
    staticHintBigO = 'O(2^N)';
  } else if (maxLinearLoopDepth >= 3) {
    staticHintBigO = 'O(N^3)';
  } else if (maxLinearLoopDepth === 2) {
    staticHintBigO = 'O(N^2)';
  } else if (maxLinearLoopDepth === 1 && hasSqrtInsideLinear) {
    staticHintBigO = 'O(N sqrt(N))';
  } else if (
    (maxLinearLoopDepth === 1 && (hasSort || hasLogLoop || hasLogOpInLoop || logContainers.length > 0)) ||
    (maxLinearLoopDepth === 0 && hasSort)
  ) {
    staticHintBigO = 'O(N log N)';
  } else if (maxLinearLoopDepth === 1 || recursionKind === 'single') {
    staticHintBigO = 'O(N)';
  } else if (hasSqrtLoop) {
    staticHintBigO = 'O(sqrt(N))';
  } else if (hasLogLoop) {
    staticHintBigO = 'O(log N)';
  }

  const seenLines = new Set();
  const hotspotLines = hotspots
    .sort((a, b) => (b.depth - a.depth) || (a.line - b.line))
    .filter((h) => {
      if (seenLines.has(h.line)) return false;
      seenLines.add(h.line);
      return true;
    })
    .slice(0, 5);

  return {
    maxLoopDepth: Math.max(maxLinearLoopDepth, hasTwoPointer ? 1 : maxLoopDepth),
    maxLinearLoopDepth,
    hasSort,
    hasLogLoop,
    hasSqrtLoop,
    hasBitmaskLoop,
    hasTwoPointer,
    hasLogOpInLoop,
    recursionKind,
    logContainers,
    hasUnorderedMap,
    estimatedSpaceBigO,
    hotspotLines,
    warnings,
    staticHintBigO
  };
}

/**
 * Automatically infer the student's input format directly from their C++ code
 * (zero manual schema templates required!).
 */
function inferInputSpecFromCode(code) {
  const normalized = String(code || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const normalizedLines = normalized.split('\n');
  const stripped = stripCppCommentsAndStringsPreserveLines(normalized);
  const strippedLines = stripped.split('\n');

  const hasAnyInput = /\b(?:cin\s*>>|scanf\s*\(|getline\s*\(|getchar\s*\(|fgets\s*\()/.test(stripped);
  if (!hasAnyInput) {
    return {
      inferredKind: 'no_input',
      description: 'Tự nhận diện từ code: không đọc input — phân tích trực tiếp từ mã nguồn'
    };
  }

  // Analyze input statements and loop depths around them
  let maxInputLoopDepth = 0;
  let has2DIndexedInput = false;
  let hasEdgePush = /\badj\s*\[|edges\.push_back|g\s*\[\s*\w+\s*\]\s*\.push_back|ke\s*\[/.test(stripped);
  let hasTwoVarEdgeReadInLoop = false;
  let hasTreeBoundLoop = false;
  let readsTwoHeaderDims = false;
  let hasStringVar = /\b(?:std::)?string\s+[A-Za-z_]\w*/.test(stripped);
  let hasStringRead = /\bgetline\s*\(\s*cin\b/.test(stripped);
  let readsNBeforeString = false;

  // Identify string variable names to detect `cin >> s`
  const stringVarNames = new Set();
  const strDeclRe = /\b(?:std::)?string\s+([A-Za-z_][A-Za-z0-9_]*)/g;
  let sm;
  while ((sm = strDeclRe.exec(stripped)) !== null) {
    stringVarNames.add(sm[1]);
  }
  if (stringVarNames.size > 0) {
    for (const sName of stringVarNames) {
      if (new RegExp(`\\bcin\\s*>>[^;]*\\b${sName}\\b`).test(stripped)) {
        hasStringRead = true;
      }
    }
    if (/\b(?:int|long\s+long|size_t)\s+[nN]\b/.test(stripped) && /\bcin\s*>>\s*[nN]\b/.test(stripped)) {
      readsNBeforeString = true;
    }
  }

  // Track brace loop depth when scanning input lines
  const braceStack = [];
  let pendingLoop = false;
  let unbracedLoop = 0;

  for (let i = 0; i < strippedLines.length; i += 1) {
    const line = strippedLines[i] || '';
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;

    const loopMatches = t.match(/\b(?:for|while)\s*\(/g);
    const loopsHere = loopMatches ? loopMatches.length : 0;

    let ob = 0;
    let cb = 0;
    for (let k = 0; k < line.length; k += 1) {
      if (line[k] === '{') ob += 1;
      else if (line[k] === '}') cb += 1;
    }

    const activeLoopDepth = braceStack.filter((x) => x).length + unbracedLoop + loopsHere;

    if (loopsHere > 0 && /\b(?:n\s*-\s*1|N\s*-\s*1)\b/.test(t)) {
      hasTreeBoundLoop = true;
    }

    const isInputLine = /\b(?:cin\s*>>|scanf\s*\(|getline\s*\()/.test(t);
    if (isInputLine) {
      if (activeLoopDepth > maxInputLoopDepth) maxInputLoopDepth = activeLoopDepth;
      if (activeLoopDepth === 0) {
        const rawLine = normalizedLines[i] || '';
        if (
          /\bcin\s*>>\s*[A-Za-z_]\w*\s*>>\s*[A-Za-z_]\w*/.test(t) ||
          /scanf\s*\(\s*"[^"]*%[a-zA-Z]*[du][^"]*%[a-zA-Z]*[du]/.test(rawLine)
        ) {
          readsTwoHeaderDims = true;
        }
      }
      if (/\[\s*[^\]]+\s*\]\s*\[\s*[^\]]+\s*\]/.test(t)) {
        has2DIndexedInput = true;
      }
      if (activeLoopDepth >= 1 && /\bcin\s*>>\s*[A-Za-z_]\w*\s*>>\s*[A-Za-z_]\w*/.test(t)) {
        hasTwoVarEdgeReadInLoop = true;
      }
    }

    if (loopsHere > 0) {
      if (ob > cb) {
        for (let b = 0; b < ob - cb; b += 1) braceStack.push(b < loopsHere);
        pendingLoop = false;
        unbracedLoop = 0;
      } else if (ob === 0 && cb === 0) {
        if (t.endsWith(';')) {
          unbracedLoop = 0;
          pendingLoop = false;
        } else {
          pendingLoop = true;
          unbracedLoop += loopsHere;
        }
      }
      continue;
    }

    if (ob > 0) {
      for (let b = 0; b < ob; b += 1) {
        const isL = b === 0 && pendingLoop;
        braceStack.push(isL);
        if (isL) {
          pendingLoop = false;
          unbracedLoop = Math.max(0, unbracedLoop - 1);
        }
      }
    }
    if (cb > 0) {
      for (let b = 0; b < cb; b += 1) {
        if (braceStack.length > 0) braceStack.pop();
      }
    }
    if (ob === 0 && cb === 0 && t.endsWith(';') && unbracedLoop > 0) {
      unbracedLoop = 0;
      pendingLoop = false;
    }
  }

  // 1. 2D Matrix / Grid
  if (has2DIndexedInput || (maxInputLoopDepth >= 2 && (readsTwoHeaderDims || /\bvector\s*<\s*vector\s*</.test(stripped)))) {
    return {
      inferredKind: 'grid_2d',
      description: 'Tự nhận diện từ code: đọc ma trận 2D (N×M)'
    };
  }

  // 2. Tree / Sparse Graph
  if (hasEdgePush && (hasTwoVarEdgeReadInLoop || maxInputLoopDepth >= 1)) {
    if (hasTreeBoundLoop && !readsTwoHeaderDims) {
      return {
        inferredKind: 'tree_edges',
        description: 'Tự nhận diện từ code: đọc cây (N đỉnh, N-1 cạnh)'
      };
    }
    return {
      inferredKind: 'graph_sparse',
      description: 'Tự nhận diện từ code: đọc đồ thị (N đỉnh, M cạnh)'
    };
  }

  // 3. String input (no array loop)
  if (hasStringVar && hasStringRead && maxInputLoopDepth === 0) {
    return {
      inferredKind: 'string_len',
      readsNBeforeString,
      description: 'Tự nhận diện từ code: đọc xâu ký tự độ dài N'
    };
  }

  // 4. 1D Array (loop reading elements)
  if (maxInputLoopDepth >= 1) {
    return {
      inferredKind: 'array_1d',
      description: 'Tự nhận diện từ code: đọc N và dãy N phần tử'
    };
  }

  // 5. Single scalar N
  return {
    inferredKind: 'n_only',
    description: 'Tự nhận diện từ code: đọc số nguyên N'
  };
}

function getDefaultNsForSchema(schemaType = 'array_1d') {
  return [...(SCHEMA_N_LADDERS[schemaType] || SCHEMA_N_LADDERS.array_1d)];
}

/**
 * Layer 2: Deterministic Input Generator (used transparently in 'auto' and 'schema' modes)
 */
function generateSchemaInput(schemaType, n, options = {}) {
  const N = Math.max(1, Math.min(200000, Math.round(Number(n) || 100)));
  const rand = makePrng(N * 2654435761 + 17);

  if (schemaType === 'n_only') {
    return `${N}\n`;
  }

  if (schemaType === 'grid_2d') {
    const dim = Math.min(600, N);
    const lines = [`${dim} ${dim}`];
    for (let r = 0; r < dim; r += 1) {
      const row = [];
      for (let c = 0; c < dim; c += 1) {
        row.push(Math.floor(rand() * 100));
      }
      lines.push(row.join(' '));
    }
    return `${lines.join('\n')}\n`;
  }

  if (schemaType === 'string_len') {
    const chars = [];
    for (let i = 0; i < N; i += 1) {
      chars.push(String.fromCharCode(97 + Math.floor(rand() * 26)));
    }
    if (options && options.readsNBeforeString === false) {
      return `${chars.join('')}\n`;
    }
    return `${N}\n${chars.join('')}\n`;
  }

  if (schemaType === 'tree_edges') {
    const lines = [`${N}`];
    for (let i = 2; i <= N; i += 1) {
      const p = 1 + Math.floor(rand() * (i - 1));
      lines.push(`${p} ${i}`);
    }
    return `${lines.join('\n')}\n`;
  }

  if (schemaType === 'graph_sparse') {
    const maxEdges = Math.floor((N * (N - 1)) / 2);
    const M = Math.min(maxEdges, Math.max(N - 1, Math.min(2 * N, 250000)));
    const lines = [`${N} ${M}`];
    for (let i = 2; i <= N && lines.length <= M; i += 1) {
      const p = 1 + Math.floor(rand() * (i - 1));
      lines.push(`${p} ${i}`);
    }
    while (lines.length <= M) {
      const u = 1 + Math.floor(rand() * N);
      let v = 1 + Math.floor(rand() * N);
      if (v === u) v = (u % N) + 1;
      lines.push(`${u} ${v}`);
    }
    return `${lines.join('\n')}\n`;
  }

  // Default: array_1d
  const vals = [];
  for (let i = 0; i < N; i += 1) {
    vals.push(1 + Math.floor(rand() * 1000000000));
  }
  return `${N}\n${vals.join(' ')}\n`;
}

/**
 * Wrap a user's gen.cpp so passing "${n}\n" via stdin simultaneously exposes N via:
 *   1) argv[1]
 *   2) getenv("CC_GEN_N")
 *   3) stdin (cin >> n)
 */
function wrapGeneratorCode(genCode) {
  const src = String(genCode || '');
  const mainRe = /\b(int|signed)\s+main\s*\(([^)]*)\)/;
  const match = src.match(mainRe);
  if (!match) {
    return src;
  }

  const retType = match[1];
  const paramsRaw = match[2].trim();
  const hasArgs = paramsRaw.length > 0 && paramsRaw !== 'void';
  const renamed = src.replace(mainRe, `${retType} __cc_user_gen_main(${paramsRaw})`);

  const callStmt = hasArgs
    ? 'return __cc_user_gen_main(2, fake_argv);'
    : 'return __cc_user_gen_main();';

  const footer = `
#include <cstdlib>
#include <cstring>
#include <iostream>
#include <sstream>
#include <string>

int main() {
  std::string __cc_n_tok;
  if (!(std::cin >> __cc_n_tok)) __cc_n_tok = "100";
#ifdef _WIN32
  _putenv_s("CC_GEN_N", __cc_n_tok.c_str());
#else
  setenv("CC_GEN_N", __cc_n_tok.c_str(), 1);
#endif
  std::string __cc_rest;
  std::getline(std::cin, __cc_rest, '\\0');
  std::istringstream __cc_fake_in(__cc_n_tok + "\\n" + __cc_rest);
  std::streambuf* __cc_orig_cin = std::cin.rdbuf(__cc_fake_in.rdbuf());
  char __cc_prog[] = "gen";
  char __cc_arg1[64];
  std::strncpy(__cc_arg1, __cc_n_tok.c_str(), sizeof(__cc_arg1) - 1);
  __cc_arg1[sizeof(__cc_arg1) - 1] = '\\0';
  char* fake_argv[3] = { __cc_prog, __cc_arg1, nullptr };
  int __cc_rc = [&]() -> int { ${callStmt} }();
  std::cin.rdbuf(__cc_orig_cin);
  return __cc_rc;
}
`;

  return `${renamed}\n${footer}`;
}

/**
 * Layer 3: Normalized Least-Squares Curve Fitting + Symbolic Static Tie-Breaker + Subtask Forecasts
 */
function fitComplexityCurve(measurements, staticAnalysis, timeLimitMs = 1000) {
  const tl = Math.max(100, Number(timeLimitMs) || 1000);
  const points = Array.isArray(measurements) ? measurements : [];
  const okPoints = points.filter((p) => p && p.status === 'OK' && Number.isFinite(p.n) && p.n > 0);
  const tlePoints = points.filter((p) => p && p.status === 'TLE' && Number.isFinite(p.n) && p.n > 0);

  const staticHint = (staticAnalysis && staticAnalysis.staticHintBigO) || 'O(N)';
  const fallbackModel = COMPLEXITY_MODELS.find((m) => m.name === staticHint) || COMPLEXITY_MODELS[3];

  if (okPoints.length <= 1 && tlePoints.length === 0) {
    const baseMs = okPoints[0] ? Math.max(0.5, okPoints[0].timeMs || okPoints[0].wallMs || 1) : 1;
    const baseN = okPoints[0] ? Math.max(1, okPoints[0].n) : 100;
    const fBase = fallbackModel.fn(baseN);
    const slope = Number.isFinite(fBase) && fBase > 0 ? baseMs / fBase : 0;
    const pred = (nVal) => {
      if (fallbackModel.name === 'O(1)') return baseMs;
      const fv = fallbackModel.fn(nVal);
      if (!Number.isFinite(fv)) return tl * 1000;
      return Math.max(0.1, slope * fv);
    };
    const enriched = points.map((p) => ({ ...p, fittedMs: Math.round(pred(p.n) * 10) / 10 }));
    const subtaskPredictions = SUBTASK_NS.map((s) => {
      const predictedMs = Math.round(pred(s.n) * 10) / 10;
      let verdict = 'AC';
      if (predictedMs > tl * 1.1) verdict = 'TLE';
      else if (predictedMs > tl * 0.72) verdict = 'BORDERLINE';
      return { n: s.n, label: s.label, predictedMs, verdict };
    });
    return {
      estimatedBigO: fallbackModel.name,
      confidence: 0.72,
      maxSafeN: fallbackModel.name === 'O(1)' ? 10000000 : (fallbackModel.name === 'O(2^N)' ? 20 : 100000),
      measurements: enriched,
      subtaskPredictions
    };
  }

  if (okPoints.length === 0) {
    const enriched = points.map((p) => ({ ...p, fittedMs: p.timeMs || 0 }));
    const subtaskPredictions = SUBTASK_NS.map((s) => ({
      n: s.n,
      label: s.label,
      predictedMs: tlePoints.length > 0 ? Math.round(tl * 2) : 0,
      verdict: tlePoints.length > 0 ? 'TLE' : 'AC'
    }));
    return {
      estimatedBigO: fallbackModel.name,
      confidence: 0.5,
      maxSafeN: tlePoints.length > 0 ? Math.max(1, Math.floor(tlePoints[0].n * 0.5)) : null,
      measurements: enriched,
      subtaskPredictions
    };
  }

  // Build effective signal per point: blend cpuTimeMs and baseline-adjusted wallMs
  const minWall = Math.min(...okPoints.map((p) => (Number.isFinite(p.wallMs) ? p.wallMs : p.timeMs || 0)));
  const baselineWall = Math.max(0, minWall * 0.85);
  const yOf = (p) => {
    const cpu = Number(p.timeMs) || 0;
    const adjWall = Number.isFinite(p.wallMs) ? Math.max(0.1, p.wallMs - baselineWall) : Math.max(0.1, cpu);
    return cpu >= 15 ? cpu : Math.max(cpu, adjWall);
  };

  const ys = okPoints.map(yOf);
  const maxY = Math.max(...ys, 0.1);
  const minY = Math.min(...ys);
  const maxN = Math.max(...okPoints.map((p) => p.n));
  const minN = Math.min(...okPoints.map((p) => p.n));
  const allTiny = maxY < 28 && tlePoints.length === 0;

  let empiricalSlope = 0;
  if (okPoints.length >= 2 && maxN > minN * 2 && maxY > minY + 1) {
    const first = okPoints[0];
    const last = okPoints[okPoints.length - 1];
    const y1 = Math.max(0.2, yOf(first));
    const y2 = Math.max(0.2, yOf(last));
    empiricalSlope = Math.log(y2 / y1) / Math.log(last.n / first.n);
  }

  let bestFit = null;

  for (const model of COMPLEXITY_MODELS) {
    const fsVals = okPoints.map((p) => model.fn(p.n));
    if (fsVals.some((v) => !Number.isFinite(v))) continue;

    const maxF = Math.max(...fsVals, 1e-9);
    const normFs = fsVals.map((v) => v / maxF);

    const weights = okPoints.map((p) => 0.5 + (p.n / maxN));
    let sw = 0;
    let sx = 0;
    let sy = 0;
    let sxx = 0;
    let sxy = 0;
    for (let i = 0; i < okPoints.length; i += 1) {
      const w = weights[i];
      const x = normFs[i];
      const y = ys[i];
      sw += w;
      sx += w * x;
      sy += w * y;
      sxx += w * x * x;
      sxy += w * x * y;
    }

    const denom = sw * sxx - sx * sx;
    let aNorm = 0;
    let b = 0;
    if (model.name === 'O(1)' || Math.abs(denom) < 1e-12) {
      aNorm = 0;
      b = sy / sw;
    } else {
      aNorm = (sw * sxy - sx * sy) / denom;
      b = (sy - aNorm * sx) / sw;
      if (aNorm < 0) {
        aNorm = 0;
        b = sy / sw;
      }
      if (b < 0) {
        b = 0;
        aNorm = sxx > 1e-12 ? Math.max(0, sxy / sxx) : 0;
      }
    }

    const aRaw = aNorm / maxF;
    const predict = (nVal) => {
      const fv = model.fn(nVal);
      if (!Number.isFinite(fv)) return tl * 1000;
      return Math.max(0, aRaw * fv + b);
    };

    let errSq = 0;
    let wSum = 0;
    for (let i = 0; i < okPoints.length; i += 1) {
      const diff = ys[i] - predict(okPoints[i].n);
      errSq += weights[i] * diff * diff;
      wSum += weights[i];
    }
    const nrmse = Math.sqrt(errSq / Math.max(1e-9, wSum)) / Math.max(1, maxY);

    let tlePenalty = 0;
    for (const tp of tlePoints) {
      const predAtTle = predict(tp.n);
      const tleThreshold = Math.max(200, tp.timeMs || Math.min(tl, 800));
      if (predAtTle < tleThreshold * 0.45) {
        tlePenalty += 0.85;
      }
    }

    let priorPenalty = 0;
    if (model.name === staticHint) {
      priorPenalty = allTiny ? -0.42 : -0.08;
    } else if (allTiny) {
      if (model.rank >= 7 && fallbackModel.rank <= 6) {
        priorPenalty += 0.65;
      }
      priorPenalty += Math.abs(model.rank - fallbackModel.rank) * 0.06;
    } else if (empiricalSlope > 1.55 && model.rank <= 5) {
      priorPenalty += 0.35;
    }

    if (model.name === 'O(1)' && (maxY > minY * 3 + 12 || tlePoints.length > 0)) {
      priorPenalty += 0.9;
    }

    const score = nrmse + tlePenalty + priorPenalty;

    if (!bestFit || score < bestFit.score) {
      bestFit = { model, aRaw, b, nrmse, score, predict };
    }
  }

  const chosen = bestFit || {
    model: fallbackModel,
    aRaw: maxY / Math.max(1, fallbackModel.fn(maxN)),
    b: 0,
    nrmse: 0.35,
    predict: (nVal) => (maxY / Math.max(1, fallbackModel.fn(maxN))) * fallbackModel.fn(nVal)
  };

  let calibratedPredict = chosen.predict;
  if (tlePoints.length > 0) {
    const firstTle = tlePoints[0];
    const tleFloor = Math.max(250, firstTle.timeMs || Math.min(tl, 800));
    const predAtFirstTle = chosen.predict(firstTle.n);
    if (predAtFirstTle < tleFloor) {
      const fTle = chosen.model.fn(firstTle.n);
      if (Number.isFinite(fTle) && fTle > 0) {
        const minSlope = tleFloor / fTle;
        calibratedPredict = (nVal) => {
          const fv = chosen.model.fn(nVal);
          if (!Number.isFinite(fv)) return tl * 1000;
          return Math.max(chosen.predict(nVal), minSlope * fv);
        };
      }
    }
  }

  const confidence = Number(
    Math.max(0.45, Math.min(0.99, 1 - Math.min(0.55, chosen.nrmse * 0.85) - (allTiny ? 0.08 : 0))).toFixed(2)
  );

  const enrichedMeasurements = points.map((p) => ({
    ...p,
    fittedMs: Math.round(calibratedPredict(p.n) * 10) / 10
  }));

  const subtaskPredictions = SUBTASK_NS.map((s) => {
    const predictedMs = Math.round(calibratedPredict(s.n) * 10) / 10;
    let verdict = 'AC';
    if (predictedMs > tl * 1.1) verdict = 'TLE';
    else if (predictedMs > tl * 0.72) verdict = 'BORDERLINE';
    return {
      n: s.n,
      label: s.label,
      predictedMs,
      verdict
    };
  });

  let maxSafeN = null;
  if (chosen.model.name === 'O(1)') {
    maxSafeN = 10000000;
  } else {
    const targetMs = tl * 0.85;
    let lo = 1;
    let hi = chosen.model.name === 'O(2^N)' ? 40 : 10000000;
    let ans = 1;
    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (calibratedPredict(mid) <= targetMs) {
        ans = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    maxSafeN = ans;
  }

  return {
    estimatedBigO: chosen.model.name,
    confidence,
    maxSafeN,
    measurements: enrichedMeasurements,
    subtaskPredictions
  };
}

module.exports = {
  SCHEMA_N_LADDERS,
  COMPLEXITY_MODELS,
  analyzeStaticComplexity,
  inferInputSpecFromCode,
  getDefaultNsForSchema,
  generateSchemaInput,
  wrapGeneratorCode,
  fitComplexityCurve
};
