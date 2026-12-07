// Editor-side helpers that make the Olympic sandbox IDEs behave like the real Code::Blocks / Dev-C++:
// a symbols browser (functions / structs / globals / macros) and word + keyword + STL code completion.

export interface IdeSymbol {
  name: string;
  kind: 'function' | 'struct' | 'variable' | 'macro';
  line: number;
  detail: string;
}

const NOT_FUNCTION = /^(if|for|while|switch|return|else|do|catch|sizeof|new|delete|case|using|typedef|namespace)$/;

export function parseSymbols(code: string): IdeSymbol[] {
  if (!code) return [];
  const out: IdeSymbol[] = [];
  const lines = code.split(/\r?\n/);
  let depth = 0;
  let inBlockComment = false;
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    if (inBlockComment) {
      const end = line.indexOf('*/');
      if (end < 0) continue;
      line = line.slice(end + 2);
      inBlockComment = false;
    }
    line = line.replace(/\/\*.*?\*\//g, ' ');
    const open = line.indexOf('/*');
    if (open >= 0) {
      line = line.slice(0, open);
      inBlockComment = true;
    }
    line = line.replace(/\/\/.*$/, '').replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/'(?:[^'\\]|\\.)'/g, "''");
    const t = line.trim();
    if (t && depth === 0) {
      let m: RegExpMatchArray | null;
      if ((m = t.match(/^#\s*define\s+([A-Za-z_]\w*)/))) {
        out.push({ name: m[1], kind: 'macro', line: i + 1, detail: t });
      } else if ((m = t.match(/^(?:typedef\s+.+\s+([A-Za-z_]\w*)\s*;|using\s+([A-Za-z_]\w*)\s*=)/))) {
        out.push({ name: m[1] || m[2], kind: 'struct', line: i + 1, detail: t });
      } else if ((m = t.match(/^(?:struct|class|enum|union)\s+([A-Za-z_]\w*)/)) && (t.includes('{') || !/;\s*$/.test(t))) {
        out.push({ name: m[1], kind: 'struct', line: i + 1, detail: t.replace(/\s*\{.*$/, '') });
      } else if (
        !t.endsWith(';') &&
        !t.startsWith('#') &&
        (m = t.match(/^(?:template\s*<[^>]*>\s*)?(?:[A-Za-z_][\w:<>,]*[\s*&]+)+([A-Za-z_]\w*)\s*\(([^)]*)\)?/)) &&
        !NOT_FUNCTION.test(m[1])
      ) {
        out.push({ name: m[1], kind: 'function', line: i + 1, detail: t.replace(/\s*\{.*$/, '') });
      } else if (
        (m = t.match(
          /^(?:static\s+|const\s+|constexpr\s+|extern\s+)*(?:int|long long|long|unsigned|bool|char|double|float|string|vector\s*<[^>]+>|map\s*<[^>]+>|set\s*<[^>]+>|pair\s*<[^>]+>|size_t|int64_t|ll)\s+[*&]?([A-Za-z_]\w*)\s*(?:\[[^\]]*\])*\s*(?:=|;|,)/
        ))
      ) {
        out.push({ name: m[1], kind: 'variable', line: i + 1, detail: t });
      }
    }
    for (const ch of line) {
      if (ch === '{') depth++;
      else if (ch === '}') depth = Math.max(0, depth - 1);
    }
  }
  return out;
}

const CPP_KEYWORDS =
  'alignas alignof and asm auto bool break case catch char class const constexpr continue decltype default delete do double else enum explicit extern false float for friend goto if inline int long mutable namespace new noexcept nullptr operator private protected public register return short signed sizeof static static_assert struct switch template this throw true try typedef typename union unsigned using virtual void volatile while'.split(
    ' '
  );

const STD_NAMES =
  'cin cout cerr endl string vector map set multiset unordered_map unordered_set queue priority_queue stack deque pair make_pair array bitset list tuple sort stable_sort reverse unique lower_bound upper_bound binary_search min max swap abs gcd lcm accumulate fill memset memcpy printf scanf puts gets fgets getchar putchar sprintf sscanf freopen fopen fclose fscanf fprintf strlen strcmp strcpy strcat sqrt pow floor ceil round log exp sin cos tan atan2 rand srand time clock sync_with_stdio tie getline to_string stoi stoll stod ifstream ofstream fstream istringstream ostringstream stringstream iterator begin end size empty push_back pop_back emplace_back front back insert erase clear find count first second INT_MAX INT_MIN LLONG_MAX numeric_limits int64_t uint64_t size_t nth_element next_permutation prev_permutation iota fixed setprecision setw main'.split(
    ' '
  );

const HEADERS =
  'iostream cstdio cstdlib cstring cmath algorithm vector string map set queue stack deque bitset numeric fstream sstream iomanip climits cctype ctime cassert unordered_map unordered_set bits/stdc++.h functional utility array list tuple limits'.split(
    ' '
  );

let completionEnabled = true;
export function setCppCompletionEnabled(on: boolean) {
  completionEnabled = on;
}

/** Registers (once per Monaco instance) a C++ completion provider limited to what the real IDEs offer. */
const registeredMonaco = new WeakSet<object>();

export function registerCppCompletion(monaco: any) {
  if (!monaco || registeredMonaco.has(monaco)) return;
  registeredMonaco.add(monaco);
  const Kind = monaco.languages.CompletionItemKind;
  for (const lang of ['cpp', 'c']) {
    monaco.languages.registerCompletionItemProvider(lang, {
      triggerCharacters: ['<', '"', '/'],
      provideCompletionItems(model: any, position: any) {
        if (!completionEnabled) return { suggestions: [] };
        const word = model.getWordUntilPosition(position);
        const range = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: word.startColumn,
          endColumn: word.endColumn,
        };
        const prefix = model.getValueInRange({
          startLineNumber: position.lineNumber,
          startColumn: 1,
          endLineNumber: position.lineNumber,
          endColumn: position.column,
        });
        if (/^\s*#\s*include\s*[<"][\w/+.]*$/.test(prefix)) {
          return {
            suggestions: HEADERS.map((h) => ({ label: h, kind: Kind.File, insertText: h, range })),
          };
        }
        if (/\/\/|^\s*#/.test(prefix) || word.word.length < 1) return { suggestions: [] };
        const seen = new Set<string>();
        const suggestions: any[] = [];
        const push = (label: string, kind: number, sortPrefix: string) => {
          if (seen.has(label) || label === word.word) return;
          seen.add(label);
          suggestions.push({ label, kind, insertText: label, range, sortText: sortPrefix + label });
        };
        for (const k of CPP_KEYWORDS) push(k, Kind.Keyword, '1');
        for (const s of STD_NAMES) push(s, Kind.Function, '2');
        const text: string = model.getValue();
        const words = text.match(/[A-Za-z_]\w{2,}/g) || [];
        for (const w of words) push(w, Kind.Text, '3');
        return { suggestions };
      },
    });
  }
}
