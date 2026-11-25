'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL, fileURLToPath } = require('node:url');
const nodeModule = require('node:module');

// Resolve extensionless relative TS imports (e.g. './cppWorkspaceSymbols') natively in Node 24
nodeModule.registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && context.parentURL && !path.extname(specifier)) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const tsCandidate = path.resolve(parentDir, `${specifier}.ts`);
      if (fs.existsSync(tsCandidate)) {
        return { url: pathToFileURL(tsCandidate).href, shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  }
});

const cppSymbols = require('../src/lib/cppWorkspaceSymbols.ts');
const monacoSuggestions = require('../src/lib/monacoCppSuggestions.ts');
const cppCpLint = require('../src/lib/cppCpLint.ts');

const {
  CPP17_HEADERS,
  STL_GLOBAL_FUNCTIONS,
  STL_MEMBER_CATALOG,
  stripCommentsAndStrings,
  scanCppSymbols,
  inferExpressionType,
  getContextualMembers,
  scanWorkspaceCppSymbols
} = cppSymbols;

const { registerCppSuggestions, setCppWorkspaceContextProvider } = monacoSuggestions;
const { analyzeCppCpLint, detectFreopenInCode } = cppCpLint;

function createMockModel(code, fileName = 'solution.cpp') {
  const lines = code.split('\n');
  let version = 1;
  return {
    uri: { path: `/${fileName}`, toString: () => `inmemory://model/${fileName}` },
    getVersionId: () => version,
    bumpVersion: () => { version++; },
    getValue: () => code,
    getLineContent: (ln) => lines[ln - 1] ?? '',
    getLineMaxColumn: (ln) => (lines[ln - 1] ?? '').length + 1,
    getValueInRange: (r) => {
      const out = [];
      for (let ln = r.startLineNumber; ln <= r.endLineNumber; ln++) {
        const line = lines[ln - 1] ?? '';
        const s = ln === r.startLineNumber ? r.startColumn - 1 : 0;
        const e = ln === r.endLineNumber ? r.endColumn - 1 : line.length;
        out.push(line.slice(s, e));
      }
      return out.join('\n');
    },
    getWordUntilPosition: (pos) => {
      const line = lines[pos.lineNumber - 1] ?? '';
      const before = line.slice(0, pos.column - 1);
      const m = before.match(/([A-Za-z_][A-Za-z0-9_]*)$/);
      const word = m ? m[1] : '';
      return {
        word,
        startColumn: pos.column - word.length,
        endColumn: pos.column
      };
    },
    getWordAtPosition: (pos) => {
      const line = lines[pos.lineNumber - 1] ?? '';
      const idx = pos.column - 1;
      let start = idx;
      let end = idx;
      while (start > 0 && /[A-Za-z0-9_]/.test(line[start - 1])) start--;
      while (end < line.length && /[A-Za-z0-9_]/.test(line[end])) end++;
      const word = line.slice(start, end);
      if (!word) return null;
      return { word, startColumn: start + 1, endColumn: end + 1 };
    }
  };
}

function createMockMonaco() {
  const providers = { completion: null, signature: null, hover: null };
  const monaco = {
    languages: {
      CompletionItemKind: {
        Method: 0, Function: 1, Field: 3, Variable: 4, Class: 5,
        Struct: 6, Property: 9, Constant: 14, Keyword: 17, File: 20, TypeParameter: 24, Snippet: 27
      },
      CompletionItemInsertTextRule: { InsertAsSnippet: 4 },
      registerCompletionItemProvider: (_lang, provider) => { providers.completion = provider; },
      registerSignatureHelpProvider: (_lang, provider) => { providers.signature = provider; },
      registerHoverProvider: (_lang, provider) => { providers.hover = provider; }
    }
  };
  return { monaco, providers };
}

test('Catalog completeness: all 24 STL types, 41+ global functions, and sorted C++17 headers', () => {
  const requiredStl = [
    'vector', 'string', 'pair', 'tuple', 'array', 'map', 'unordered_map', 'multimap',
    'set', 'unordered_set', 'multiset', 'priority_queue', 'queue', 'stack', 'deque',
    'list', 'bitset', 'mt19937', 'mt19937_64', 'istream', 'ostream', 'ifstream', 'ofstream', 'stringstream'
  ];
  for (const name of requiredStl) {
    assert.ok(Array.isArray(STL_MEMBER_CATALOG[name]) && STL_MEMBER_CATALOG[name].length > 0, `Missing STL catalog for ${name}`);
  }

  const requiredGlobals = [
    'sort', 'stable_sort', 'lower_bound', 'upper_bound', 'binary_search', 'reverse',
    'next_permutation', 'prev_permutation', 'unique', 'fill', 'memset', 'max', 'min',
    'max_element', 'min_element', 'accumulate', 'swap', 'gcd', '__gcd', 'lcm',
    'sqrt', 'pow', 'abs', 'ceil', 'floor', 'log2', 'stoi', 'stoll', 'to_string',
    'getline', 'printf', 'scanf', 'freopen', 'make_pair', 'make_tuple', 'shuffle',
    'iota', 'uniform_int_distribution', '__builtin_popcount', '__builtin_popcountll',
    '__builtin_clz', '__builtin_ctz'
  ];
  const globalNames = new Set(STL_GLOBAL_FUNCTIONS.map((f) => f.name));
  for (const fn of requiredGlobals) {
    assert.ok(globalNames.has(fn), `Missing STL global function ${fn}`);
  }

  const headerNames = CPP17_HEADERS.map((h) => h.name);
  assert.ok(headerNames.includes('bits/stdc++.h'));
  assert.ok(headerNames.includes('random'));
  const sorted = [...headerNames].sort((a, b) => a.localeCompare(b));
  assert.deepEqual(headerNames, sorted, 'CPP17_HEADERS must be sorted');
});

test('stripCommentsAndStrings preserves exact 1-based line numbers', () => {
  const code = [
    '#include <bits/stdc++.h>',
    '// struct Fake { int x; };',
    '/* multi-line',
    '   struct Fake2 { int y; };',
    '*/',
    'string s = "struct Fake3 { int z; };";',
    'struct Real { int ok; };'
  ].join('\n');

  const stripped = stripCommentsAndStrings(code);
  assert.equal(stripped.split('\n').length, code.split('\n').length);

  const idx = scanCppSymbols(code, 'test.cpp');
  assert.equal(idx.structs.length, 1);
  assert.equal(idx.structs[0].name, 'Real');
  assert.equal(idx.structs[0].line, 7);
});

test('scanCppSymbols extracts structs, functions, globals, locals, macros, and ignores control keywords', () => {
  const code = `
#include <bits/stdc++.h>
using namespace std;

#define MOD 1000000007
using pii = pair<int, int>;
typedef vector<int> vi;

struct Edge {
    int u, v;
    long long w;
    bool operator<(const Edge& o) const {
        return w < o.w;
    }
    long long doubled() const {
        return w * 2;
    }
};

struct Node {
    int val;
    Node* left;
    Node* right;
};

const int N = 200005;
vector<Edge> adj[N];
long long dp[1005][1005];
int n, m;
mt19937_64 rng(42);

void dfs(int u, int parent) {
    int a, b, c;
    Node* ptr = nullptr;
    if (u == 0) return;
    for (int i = 0; i < n; ++i) {
        while (a > 0) --a;
    }
    for (auto& e : adj[u]) {
        if (e.v == parent) continue;
    }
}

int main() {
    vi v;
    pii p = {1, 2};
    vector<Edge> edges;
    for (const Edge& ed : edges) {
        cout << ed.w;
    }
    return 0;
}
`;

  const idx = scanCppSymbols(code, 'main.cpp');

  // Structs
  const edgeStruct = idx.structs.find((s) => s.name === 'Edge');
  assert.ok(edgeStruct, 'Should find struct Edge');
  assert.deepEqual(edgeStruct.fields.map((f) => f.name), ['u', 'v', 'w']);
  assert.ok(edgeStruct.methods.some((m) => m.name === 'doubled'), 'Should find method doubled()');

  const nodeStruct = idx.structs.find((s) => s.name === 'Node');
  assert.ok(nodeStruct, 'Should find struct Node');
  assert.deepEqual(nodeStruct.fields.map((f) => f.name), ['val', 'left', 'right']);

  // Functions (no control keywords!)
  const fnNames = idx.functions.map((f) => f.name);
  assert.ok(fnNames.includes('dfs'));
  assert.ok(fnNames.includes('main'));
  for (const bad of ['if', 'for', 'while', 'switch', 'return']) {
    assert.ok(!fnNames.includes(bad), `Control keyword ${bad} must not appear in functions`);
  }

  // Globals
  const globalNames = new Set(idx.globals.map((g) => g.name));
  assert.ok(globalNames.has('N'));
  assert.ok(globalNames.has('adj'));
  assert.ok(globalNames.has('dp'));
  assert.ok(globalNames.has('n'));
  assert.ok(globalNames.has('m'));
  assert.ok(globalNames.has('rng'));

  // Locals (multi-declarator, pointer, params, range-for)
  const localNames = new Set(idx.locals.map((l) => l.name));
  for (const expected of ['u', 'parent', 'a', 'b', 'c', 'ptr', 'i', 'e', 'v', 'p', 'edges', 'ed']) {
    assert.ok(localNames.has(expected), `Missing local variable ${expected}`);
  }

  // Macros & aliases
  assert.equal(idx.typeAliases.pii, 'pair<int, int>');
  assert.equal(idx.typeAliases.vi, 'vector<int>');
  assert.ok(idx.macros.some((mc) => mc.name === 'MOD' && mc.kind === 'define'));
});

test('inferExpressionType & getContextualMembers: STL containers, arrays, structs, pointers, aliases, RNG', () => {
  const code = `
using pii = pair<int, int>;
typedef vector<int> vi;

struct Edge {
    int u, v;
    long long w;
    int score(int k) { return k; }
};

struct Node {
    int val;
    Node* next;
};

vector<Edge> adj[200005];
vector<Edge> vecEdges;
mt19937_64 rng;

void solve() {
    vi v;
    pii p;
    Edge e;
    Node* ptr = nullptr;
    for (auto& item : adj[1]) {
    }
}
`;

  const idx = scanCppSymbols(code, 'solve.cpp');

  // 1. v. (vi -> vector<int>) -> push_back, NOT first
  const vMembers = getContextualMembers('v', '.', idx).map((m) => m.name);
  assert.ok(vMembers.includes('push_back'));
  assert.ok(vMembers.includes('emplace_back'));
  assert.ok(vMembers.includes('size'));
  assert.ok(!vMembers.includes('first'), 'vector must NOT suggest pair::first');

  // 2. p. (pii -> pair<int, int>) -> first, second, NOT push_back
  const pMembers = getContextualMembers('p', '.', idx).map((m) => m.name);
  assert.ok(pMembers.includes('first'));
  assert.ok(pMembers.includes('second'));
  assert.ok(!pMembers.includes('push_back'), 'pair must NOT suggest vector::push_back');

  // 3. e. (struct Edge) -> exact fields u, v, w + method score
  const eMembers = getContextualMembers('e', '.', idx).map((m) => m.name);
  assert.deepEqual(eMembers, ['u', 'v', 'w', 'score']);

  // 4. adj[u]. (vector<Edge> adj[N]) -> vector methods!
  const adjUMembers = getContextualMembers('adj[u]', '.', idx).map((m) => m.name);
  assert.ok(adjUMembers.includes('push_back'));
  assert.ok(adjUMembers.includes('size'));
  assert.ok(!adjUMembers.includes('w'));

  // 5. adj[u][0]. -> Edge fields!
  const adjU0Members = getContextualMembers('adj[u][0]', '.', idx).map((m) => m.name);
  assert.deepEqual(adjU0Members, ['u', 'v', 'w', 'score']);

  // 6. vecEdges[i]. -> Edge fields!
  const vecEdgeIdx = getContextualMembers('vecEdges[i]', '.', idx).map((m) => m.name);
  assert.deepEqual(vecEdgeIdx, ['u', 'v', 'w', 'score']);

  // 7. Range-for inferred variable `item.` -> Edge fields!
  const rangeItemMembers = getContextualMembers('item', '.', idx).map((m) => m.name);
  assert.deepEqual(rangeItemMembers, ['u', 'v', 'w', 'score']);

  // 8. ptr-> (Node* ptr) -> Node fields (val, next), and ptr. -> []
  const ptrArrow = getContextualMembers('ptr', '->', idx).map((m) => m.name);
  assert.deepEqual(ptrArrow, ['val', 'next']);
  const ptrDot = getContextualMembers('ptr', '.', idx);
  assert.deepEqual(ptrDot, [], 'Raw pointer with dot operator must return no members');

  // 9. Chained pointer access ptr->next-> -> Node fields
  const chainedPtr = getContextualMembers('ptr->next', '->', idx).map((m) => m.name);
  assert.deepEqual(chainedPtr, ['val', 'next']);

  // 10. rng. (mt19937_64) -> seed, min, max, discard
  const rngMembers = getContextualMembers('rng', '.', idx).map((m) => m.name);
  assert.ok(rngMembers.includes('seed'));
  assert.ok(rngMembers.includes('min'));
  assert.ok(rngMembers.includes('max'));

  // 11. cin. / cout. -> istream / ostream
  assert.ok(getContextualMembers('cin', '.', idx).some((m) => m.name === 'tie'));
  assert.ok(getContextualMembers('cout', '.', idx).some((m) => m.name === 'precision'));

  // 12. std:: namespace
  const stdMembers = getContextualMembers('std', '::', idx).map((m) => m.name);
  assert.ok(stdMembers.includes('vector'));
  assert.ok(stdMembers.includes('sort'));
  assert.ok(stdMembers.includes('mt19937_64'));

  // 13. inferExpressionType with isArrow=true
  const deref = inferExpressionType('ptr', idx, true);
  assert.equal(deref?.baseType, 'Node');
  assert.equal(deref?.pointerDepth, 0);
});

test('Workspace multi-file scanning merges header structs & functions', () => {
  const merged = scanWorkspaceCppSymbols(
    [
      { name: 'main.cpp', content: '#include "geo.h"\nint main() { Point pt; }' },
      { name: 'geo.h', content: 'struct Point { double x, y; double norm() const { return x*x + y*y; } };\ndouble dist(Point a, Point b);' }
    ],
    'main.cpp'
  );

  const ptMembers = getContextualMembers('pt', '.', merged).map((m) => m.name);
  assert.deepEqual(ptMembers, ['x', 'y', 'norm']);
  assert.ok(merged.functions.some((f) => f.name === 'dist'));
});

test('Monaco providers: CompletionItemProvider, SignatureHelpProvider, HoverProvider end-to-end', () => {
  const { monaco, providers } = createMockMonaco();
  setCppWorkspaceContextProvider(() => [
    { name: 'utils.h', content: 'struct Box { int width, height; };\nint addBox(int a, int b);' },
    { name: 'graph.hpp', content: 'struct DSU { int find(int x); };' },
    { name: 'solution.cpp', content: '' }
  ]);

  registerCppSuggestions(monaco);
  assert.ok(providers.completion, 'Completion provider must register');
  assert.ok(providers.signature, 'SignatureHelp provider must register');
  assert.ok(providers.hover, 'Hover provider must register');

  // 1. #include <... -> ONLY CPP17_HEADERS
  const modelIncStd = createMockModel('#include <vec');
  const resIncStd = providers.completion.provideCompletionItems(modelIncStd, { lineNumber: 1, column: 14 });
  assert.equal(resIncStd.suggestions.length, CPP17_HEADERS.length);
  assert.ok(resIncStd.suggestions.some((s) => s.label === 'vector'));
  assert.ok(!resIncStd.suggestions.some((s) => s.label === 'for'));

  // 2. #include "... -> ONLY workspace .h/.hpp headers
  const modelIncLocal = createMockModel('#include "u');
  const resIncLocal = providers.completion.provideCompletionItems(modelIncLocal, { lineNumber: 1, column: 12 });
  assert.deepEqual(resIncLocal.suggestions.map((s) => s.label), ['graph.hpp', 'utils.h']);

  // 3. Contextual member completion `v.` -> ONLY vector members (zero noisy snippets!)
  const code = [
    '#include "utils.h"',
    'int compute(int x, long long y) { return x; }',
    'int main() {',
    '    vector<int> v;',
    '    Box b;',
    '    v.',
    '    b.',
    '    sort(v.begin(), ',
    '    v.assign(10, ',
    '    compute(5, ',
    '    int z = 1;',
    '}'
  ].join('\n');
  const model = createMockModel(code, 'solution.cpp');

  const resVDot = providers.completion.provideCompletionItems(model, { lineNumber: 6, column: 7 });
  const vLabels = resVDot.suggestions.map((s) => s.label);
  assert.ok(vLabels.includes('push_back'));
  assert.ok(!vLabels.includes('for'), 'Dot completion must NOT include generic snippets');
  assert.ok(!vLabels.includes('first'), 'vector dot completion must NOT include pair::first');

  // 4. Header-defined struct `b.` -> ONLY width, height
  const resBDot = providers.completion.provideCompletionItems(model, { lineNumber: 7, column: 7 });
  assert.deepEqual(resBDot.suggestions.map((s) => s.label), ['width', 'height']);

  // 5. SignatureHelp on `sort(v.begin(), ` -> activeParameter 1
  const sigSort = providers.signature.provideSignatureHelp(model, { lineNumber: 8, column: 21 });
  assert.ok(sigSort?.value?.signatures?.length > 0);
  assert.equal(sigSort.value.activeParameter, 1);
  assert.ok(sigSort.value.signatures[0].label.includes('sort('));

  // 6. SignatureHelp on STL method `v.assign(10, ` -> activeParameter 1
  const sigAssign = providers.signature.provideSignatureHelp(model, { lineNumber: 9, column: 18 });
  assert.ok(sigAssign?.value?.signatures?.length > 0);
  assert.equal(sigAssign.value.activeParameter, 1);
  assert.ok(sigAssign.value.signatures[0].label.includes('assign('));

  // 7. SignatureHelp on user function `compute(5, ` -> activeParameter 1
  const sigUser = providers.signature.provideSignatureHelp(model, { lineNumber: 10, column: 16 });
  assert.ok(sigUser?.value?.signatures?.length > 0);
  assert.equal(sigUser.value.activeParameter, 1);
  assert.ok(sigUser.value.signatures[0].label.includes('compute('));

  // 8. Hover on user variable `v`, user struct `Box`, STL function `sort`
  const hoverV = providers.hover.provideHover(model, { lineNumber: 6, column: 5 });
  assert.ok(hoverV?.contents?.[0]?.value.includes('vector<int>'));

  const hoverBox = providers.hover.provideHover(model, { lineNumber: 5, column: 6 });
  assert.ok(hoverBox?.contents?.[0]?.value.includes('struct Box'));

  const hoverSort = providers.hover.provideHover(model, { lineNumber: 8, column: 6 });
  assert.ok(hoverSort?.contents?.[0]?.value.includes('O(N log N)'));

  // Clean up provider state
  setCppWorkspaceContextProvider(null);
});

test('Edge cases: nested map/priority_queue chains, iterator arrow, member hover, comment/float guards, zero stress-gen snippets', () => {
  const code = `
struct Edge { int u, v; long long w; };
int main() {
    map<string, vector<Edge>> mp;
    priority_queue<Edge> pq;
    auto it = mp.find("abc");
    double pi = 3.14;
    // mp.
    mp["abc"].
    mp["abc"][0].
    pq.top().
    it->
    vector<int> v;
    v.push_back(1);
    double x = 3.
    fo
}
`;
  const idx = scanCppSymbols(code, 'edge.cpp');

  // map<string, vector<Edge>> indexing -> vector -> Edge
  assert.ok(getContextualMembers('mp["abc"]', '.', idx).some((m) => m.name === 'push_back'));
  assert.deepEqual(getContextualMembers('mp["abc"][0]', '.', idx).map((m) => m.name), ['u', 'v', 'w']);

  // priority_queue<Edge>.top(). -> Edge
  assert.deepEqual(getContextualMembers('pq.top()', '.', idx).map((m) => m.name), ['u', 'v', 'w']);

  // auto it = mp.find(...) -> it->first, it->second
  const itMembers = getContextualMembers('it', '->', idx).map((m) => m.name);
  assert.ok(itMembers.includes('first'));
  assert.ok(itMembers.includes('second'));

  // Monaco provider edge cases
  const { monaco, providers } = createMockMonaco();
  registerCppSuggestions(monaco);
  const model = createMockModel(code, 'edge.cpp');

  // Inside // comment -> no suggestions
  const inComment = providers.completion.provideCompletionItems(model, { lineNumber: 8, column: 11 });
  assert.equal(inComment.suggestions.length, 0);

  // Floating point `3.` -> no suggestions
  const afterFloat = providers.completion.provideCompletionItems(model, { lineNumber: 15, column: 18 });
  assert.equal(afterFloat.suggestions.length, 0);

  // Hover on member `v.push_back`
  const hoverMember = providers.hover.provideHover(model, { lineNumber: 14, column: 10 });
  assert.ok(hoverMember?.contents?.[0]?.value.includes('push_back'));
  assert.ok(hoverMember?.contents?.[0]?.value.includes('O(1)'));

  // General context: has essential control-flow (`for`, `main`), has user symbol `mp`, ZERO stress-test generator templates
  const general = providers.completion.provideCompletionItems(model, { lineNumber: 16, column: 7 });
  const labels = general.suggestions.map((s) => s.label);
  assert.ok(labels.includes('for'));
  assert.ok(labels.includes('main'));
  assert.ok(labels.includes('mp'));
  for (const s of general.suggestions) {
    assert.ok(
      !/gen\.cpp|stress|brute\.cpp/i.test(`${s.label} ${s.insertText || ''}`),
      `General snippets must NOT contain stress-test generator templates (found: ${s.label})`
    );
  }
});

test('Deep C++17 CP type inference: multi-hop aliases, nested containers, auto iterators & structured bindings', () => {
  const code = `
using ll = long long;
using pii = pair<int, int>;
using vpii = vector<pii>;
using hop1 = pii;
using hop2 = hop1;
using hop3 = hop2;
using hop4 = hop3;
using CycA = CycB;
using CycB = CycA;

struct Edge {
    int to;
    ll weight;
    bool valid() const { return weight >= 0; }
};

int main() {
    vpii a;
    hop4 h;
    CycA cyc;
    vector<vector<int>> adj;
    vector<vpii> adjPairs;
    priority_queue<pii, vector<pii>, greater<pii>> pq;
    priority_queue<pair<ll, Edge>> pqEdge;
    map<string, vector<int>> mp;
    map<string, vector<Edge>> mpEdge;
    set<Edge> st;
    vector<Edge> edges;

    auto itMp = mp.find("key");
    auto itSet = st.lower_bound(Edge{});
    auto itVec = edges.begin();
    auto lastItem = a.back();
    auto topItem = pq.top();
    auto [bestDist, bestEdge] = pqEdge.top();

    for (auto &e : edges) {
    }
    for (auto &[u, w] : adjPairs[1]) {
    }
    for (const auto& [nameKey, edgeList] : mpEdge) {
    }
    for (auto itLoop = edges.begin(); itLoop != edges.end(); ++itLoop) {
    }
}
`;
  const idx = scanCppSymbols(code, 'cp_deep.cpp');

  // 1. Multi-hop using/typedef aliases: vpii -> vector<pair<int, int>>
  const aMembers = getContextualMembers('a', '.', idx).map((m) => m.name);
  assert.ok(aMembers.includes('push_back'));
  assert.ok(aMembers.includes('emplace_back'));
  assert.ok(aMembers.includes('size'));
  assert.ok(!aMembers.includes('first'));

  // a[i]., a.back()., a.front(). -> pair<int, int> -> first, second (and pair::swap, NOT vector::push_back)
  const expectPairMembers = (expr, op = '.') => {
    const names = getContextualMembers(expr, op, idx).map((m) => m.name);
    assert.ok(names.includes('first'), `${expr}${op} must include first`);
    assert.ok(names.includes('second'), `${expr}${op} must include second`);
    assert.ok(!names.includes('push_back'), `${expr}${op} must NOT include push_back`);
  };
  expectPairMembers('a[i]');
  expectPairMembers('a.back()');
  expectPairMembers('a.front()');

  // 4-hop alias & cycle guard
  expectPairMembers('h');
  assert.deepEqual(getContextualMembers('cyc', '.', idx), []);

  // 2. vector<vector<int>> adj -> adj[u]. gives vector<int> methods
  const adjUMembers = getContextualMembers('adj[u]', '.', idx).map((m) => m.name);
  assert.ok(adjUMembers.includes('push_back'));
  assert.ok(adjUMembers.includes('emplace_back'));
  assert.ok(adjUMembers.includes('size'));

  // 3. priority_queue<pii, vector<pii>, greater<pii>> pq -> pq.top(). gives first, second; pq.top().second -> int
  expectPairMembers('pq.top()');
  assert.equal(inferExpressionType('pq.top().second', idx)?.baseType, 'int');

  // 4. map<string, vector<int>> mp -> mp[k]. gives vector<int> methods
  const mpKMembers = getContextualMembers('mp[k]', '.', idx).map((m) => m.name);
  assert.ok(mpKMembers.includes('push_back'));
  assert.ok(mpKMembers.includes('size'));

  // 5. auto iterators: mp.find -> pair<string, vector<int>>; st.lower_bound / edges.begin -> Edge
  expectPairMembers('itMp', '->');
  assert.ok(getContextualMembers('itMp->second', '.', idx).some((m) => m.name === 'push_back'));
  assert.deepEqual(getContextualMembers('itSet', '->', idx).map((m) => m.name), ['to', 'weight', 'valid']);
  assert.deepEqual(getContextualMembers('itVec', '->', idx).map((m) => m.name), ['to', 'weight', 'valid']);
  assert.deepEqual(getContextualMembers('itLoop', '->', idx).map((m) => m.name), ['to', 'weight', 'valid']);

  // 6. auto value inference: a.back(), pq.top()
  expectPairMembers('lastItem');
  expectPairMembers('topItem');

  // 7. Range-based for & structured bindings
  assert.deepEqual(getContextualMembers('e', '.', idx).map((m) => m.name), ['to', 'weight', 'valid']);
  assert.equal(inferExpressionType('u', idx)?.baseType, 'int');
  assert.equal(inferExpressionType('w', idx)?.baseType, 'int');
  assert.ok(getContextualMembers('nameKey', '.', idx).some((m) => m.name === 'substr'));
  assert.ok(getContextualMembers('edgeList', '.', idx).some((m) => m.name === 'push_back'));
  assert.deepEqual(getContextualMembers('edgeList[0]', '.', idx).map((m) => m.name), ['to', 'weight', 'valid']);

  // 8. Standalone structured binding: auto [bestDist, bestEdge] = pqEdge.top();
  assert.equal(inferExpressionType('bestDist', idx)?.baseType, 'long long');
  assert.deepEqual(getContextualMembers('bestEdge', '.', idx).map((m) => m.name), ['to', 'weight', 'valid']);
});

test('Folder-aware #include "..." header lookup & Expanded CP STL Catalog', () => {
  const { monaco, providers } = createMockMonaco();
  setCppWorkspaceContextProvider(() => [
    {
      name: 'math.h',
      folder: 'utils',
      content: 'struct BigInt { int sign; int digits() const { return 1; } };\nlong long fastPow(long long a, long long b);'
    },
    {
      name: 'helper.h',
      content: 'using MyPair = pair<long long, int>;\nint helperSum(int a, int b);'
    },
    { name: 'main.cpp', content: '' }
  ]);

  registerCppSuggestions(monaco);

  // 1. `#include "` completion returns full relative folder path `utils/math.h` and root `helper.h`
  const modelInc = createMockModel('#include "u');
  const resInc = providers.completion.provideCompletionItems(modelInc, { lineNumber: 1, column: 12 });
  assert.deepEqual(resInc.suggestions.map((s) => s.label), ['helper.h', 'utils/math.h']);

  // 2. `#include "utils/math.h"` & `#include "helper.h"` resolve structs, functions, and typedefs
  const code = [
    '#include "utils/math.h"',
    '#include "helper.h"',
    'int main() {',
    '    BigInt num;',
    '    MyPair pr;',
    '    num.',
    '    pr.',
    '    fastPow(2, ',
    '    partial_sum(a, b, ',
    '    __builtin_clzll(',
    '    nth_element(a, ',
    '    setprecision(',
    '}'
  ].join('\n');
  const model = createMockModel(code, 'main.cpp');

  const numDot = providers.completion.provideCompletionItems(model, { lineNumber: 6, column: 9 });
  assert.deepEqual(numDot.suggestions.map((s) => s.label), ['sign', 'digits']);

  const prDot = providers.completion.provideCompletionItems(model, { lineNumber: 7, column: 8 });
  const prLabels = prDot.suggestions.map((s) => s.label);
  assert.ok(prLabels.includes('first'));
  assert.ok(prLabels.includes('second'));
  assert.ok(!prLabels.includes('push_back'));

  const sigFastPow = providers.signature.provideSignatureHelp(model, { lineNumber: 8, column: 16 });
  assert.ok(sigFastPow?.value?.signatures?.[0]?.label.includes('fastPow('));
  assert.equal(sigFastPow.value.activeParameter, 1);

  // 3. Expanded CP STL Catalog: verify all 19 required symbols have detail + complexity + SignatureHelp
  const requiredCpSymbols = [
    '__builtin_popcount',
    '__builtin_popcountll',
    '__builtin_clz',
    '__builtin_clzll',
    '__builtin_ctz',
    'gcd',
    'lcm',
    'accumulate',
    'iota',
    'partial_sum',
    'setprecision',
    'fixed',
    'next_permutation',
    'prev_permutation',
    'nth_element',
    'unique',
    'fill',
    'memset',
    'minmax'
  ];
  const catalogByName = new Map(STL_GLOBAL_FUNCTIONS.map((fn) => [fn.name, fn]));
  for (const name of requiredCpSymbols) {
    const entry = catalogByName.get(name);
    assert.ok(entry, `Missing required CP STL symbol: ${name}`);
    assert.ok(entry.detail && entry.detail.length > 5, `Missing Vietnamese detail for ${name}`);
    assert.ok(entry.complexity && entry.complexity.length > 0, `Missing complexity for ${name}`);
  }

  const sigPartialSum = providers.signature.provideSignatureHelp(model, { lineNumber: 9, column: 23 });
  assert.ok(sigPartialSum?.value?.signatures?.[0]?.label.includes('partial_sum('));
  assert.equal(sigPartialSum.value.activeParameter, 2);

  const sigClzll = providers.signature.provideSignatureHelp(model, { lineNumber: 10, column: 21 });
  assert.ok(sigClzll?.value?.signatures?.[0]?.label.includes('__builtin_clzll('));

  const sigNth = providers.signature.provideSignatureHelp(model, { lineNumber: 11, column: 20 });
  assert.ok(sigNth?.value?.signatures?.[0]?.label.includes('nth_element('));
  assert.equal(sigNth.value.activeParameter, 1);

  const sigPrec = providers.signature.provideSignatureHelp(model, { lineNumber: 12, column: 18 });
  assert.ok(sigPrec?.value?.signatures?.[0]?.label.includes('setprecision('));

  // Basename lookup `#include "math.h"` also matches nested `utils/math.h`
  const baseOnlyModel = createMockModel('#include "math.h"\nint main() {\n    BigInt b;\n    b.\n}', 'other.cpp');
  const baseDot = providers.completion.provideCompletionItems(baseOnlyModel, { lineNumber: 4, column: 7 });
  assert.deepEqual(baseDot.suggestions.map((s) => s.label), ['sign', 'digits']);

  setCppWorkspaceContextProvider(null);
});

test('Static CP Lint Engine (`analyzeCppCpLint`): stack array, endl-in-loop, gets, fast-io & comment/negative guards', () => {
  const buggyCode = [
    '#include <bits/stdc++.h>',
    'using namespace std;',
    'const int MAXN = 1000000;',
    'long long globalDp[1005][1005]; // global -> safe!',
    'int main() {',
    '    int a[1000000];',
    '    long long dp[1005][1005];',
    '    int arr[MAXN];',
    '    static int staticBuf[1000000]; // static -> safe!',
    '    int small[1000];',
    '    char s[100];',
    '    gets(s);',
    '    int n; cin >> n;',
    '    for (int i = 0; i < n; ++i) {',
    '        cout << i << endl;',
    '    }',
    '    while (n--)',
    '        cout << n << std::endl;',
    '    cout << "done" << endl; // outside loop -> safe!',
    '    // int commentedHuge[2000000]; gets(s); for (int k=0;k<5;k++) cout << endl;',
    '    return 0;',
    '}'
  ].join('\n');

  const markers = analyzeCppCpLint(buggyCode);

  // 1. cp-stack-array: lines 6, 7, 8 ONLY (NOT global line 4, NOT static line 9, NOT small line 10, NOT comment line 20)
  const stackMarkers = markers.filter((m) => m.code === 'cp-stack-array');
  assert.deepEqual(stackMarkers.map((m) => m.line), [6, 7, 8]);
  assert.ok(stackMarkers.every((m) => m.severity === 'warning'));

  // 2. cp-unsafe-gets: line 12 ONLY (NOT comment line 20)
  const getsMarkers = markers.filter((m) => m.code === 'cp-unsafe-gets');
  assert.deepEqual(getsMarkers.map((m) => m.line), [12]);
  assert.equal(getsMarkers[0].severity, 'warning');

  // 3. cp-endl-in-loop: lines 15 and 18 ONLY (NOT outside-loop line 19, NOT comment line 20)
  const endlMarkers = markers.filter((m) => m.code === 'cp-endl-in-loop');
  assert.deepEqual(endlMarkers.map((m) => m.line), [15, 18]);
  assert.ok(endlMarkers.every((m) => m.severity === 'warning'));

  // 4. cp-fast-io: info marker anchored on `int main()` (line 5)
  const fastIoMarkers = markers.filter((m) => m.code === 'cp-fast-io');
  assert.equal(fastIoMarkers.length, 1);
  assert.equal(fastIoMarkers[0].line, 5);
  assert.equal(fastIoMarkers[0].severity, 'info');

  // 5. Clean CP solution with fast I/O, global arrays, '\n', getline, fgets -> ZERO markers
  const cleanCode = [
    '#include <bits/stdc++.h>',
    'using namespace std;',
    'long long dp[1005][1005];',
    'int main() {',
    '    ios::sync_with_stdio(false);',
    '    cin.tie(nullptr);',
    '    string line;',
    '    getline(cin, line);',
    '    char buf[128];',
    '    fgets(buf, sizeof(buf), stdin);',
    '    for (int i = 0; i < 10; ++i) {',
    '        cout << i << "\\n";',
    '    }',
    '    return 0;',
    '}'
  ].join('\n');
  assert.deepEqual(analyzeCppCpLint(cleanCode), []);

  // 6. `#define endl '\n'` suppresses cp-endl-in-loop, and `scanf`/`printf` suppresses cp-fast-io
  const macroEndlAndPrintf = [
    '#include <bits/stdc++.h>',
    '#define endl \'\\n\'',
    'using namespace std;',
    'int main() {',
    '    int n; scanf("%d", &n);',
    '    for (int i = 0; i < n; ++i) cout << i << endl;',
    '}'
  ].join('\n');
  assert.deepEqual(analyzeCppCpLint(macroEndlAndPrintf), []);
});

test('Freopen detector (`detectFreopenInCode`): active calls, macro concatenation, and comment exclusion', () => {
  // 1. Standard active freopen pair
  const activeCode = `
#include <bits/stdc++.h>
using namespace std;
int main() {
    freopen("BAI1.INP", "r", stdin);
    freopen("BAI1.OUT", "w", stdout);
    return 0;
}
`;
  assert.deepEqual(detectFreopenInCode(activeCode), {
    inputFile: 'BAI1.INP',
    outputFile: 'BAI1.OUT'
  });

  // 2. Commented-out freopen -> must return null
  const commentedCode = `
#include <bits/stdc++.h>
int main() {
    // freopen("TEST.INP", "r", stdin);
    /*
     * freopen("TEST.OUT", "w", stdout);
     */
    return 0;
}
`;
  assert.equal(detectFreopenInCode(commentedCode), null);

  // 3. Macro-concatenated freopen: #define TASK "GRAPH"
  const macroCode = `
#define TASK "GRAPH"
int main() {
    freopen(TASK ".INP", "r", stdin);
    freopen(TASK ".OUT", "w", stdout);
}
`;
  assert.deepEqual(detectFreopenInCode(macroCode), {
    inputFile: 'GRAPH.INP',
    outputFile: 'GRAPH.OUT'
  });

  // 4. Plain stdin/stdout code without freopen -> null
  assert.equal(detectFreopenInCode('int main() { int x; cin >> x; cout << x; }'), null);
});
