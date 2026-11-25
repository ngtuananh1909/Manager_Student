/**
 * Pure TypeScript C++17 Workspace Symbol Scanner & Contextual Type Inference Engine
 * Zero DOM dependencies — shared by Monaco IntelliSense, Signature Help, Hover, and Code::Blocks Symbols view.
 */

export interface CppStructMember {
  name: string;
  kind: 'field' | 'method';
  type: string;
  params?: string;
  signature?: string;
  line: number;
  fileName?: string;
}

export interface CppStructSymbol {
  name: string;
  keyword: 'struct' | 'class';
  fields: CppStructMember[];
  methods: CppStructMember[];
  line: number;
  fileName?: string;
}

export interface CppFunctionParam {
  label: string;
  type: string;
  name: string;
}

export interface CppFunctionSymbol {
  name: string;
  returnType: string;
  params: string;
  paramList: CppFunctionParam[];
  signature: string;
  line: number;
  fileName?: string;
}

export interface CppVariableSymbol {
  name: string;
  type: string;
  baseType: string;
  templateArgs: string[];
  pointerDepth: number;
  arrayDimensions: number;
  isConst?: boolean;
  scope: 'global' | 'local' | 'param';
  line: number;
  fileName?: string;
}

export interface CppMacroSymbol {
  name: string;
  kind: 'define' | 'typedef' | 'using';
  value: string;
  params?: string;
  line: number;
  fileName?: string;
}

export interface CppWorkspaceSymbolIndex {
  fileName?: string;
  structs: CppStructSymbol[];
  functions: CppFunctionSymbol[];
  globals: CppVariableSymbol[];
  locals: CppVariableSymbol[];
  macros: CppMacroSymbol[];
  typeAliases: Record<string, string>;
}

export interface CppStlMemberDef {
  name: string;
  kind: 'method' | 'property';
  signature: string;
  insertText: string;
  returnType: string;
  detail: string;
  complexity?: string;
  params?: Array<{ label: string; doc: string }>;
}

export interface CppFunctionSignatureDef {
  name: string;
  signature: string;
  insertText: string;
  returnType: string;
  header: string;
  detail: string;
  complexity?: string;
  params: Array<{ label: string; doc: string }>;
}

export interface CppHeaderDef {
  name: string;
  detail: string;
}

export interface InferredCppType {
  baseType: string;
  fullType: string;
  templateArgs: string[];
  pointerDepth?: number;
  arrayDimensions?: number;
}

export interface ContextualMemberItem {
  name: string;
  kind: 'method' | 'property' | 'function' | 'type' | 'constant';
  signature: string;
  insertText: string;
  returnType: string;
  detail: string;
  complexity?: string;
  params?: Array<{ label: string; doc: string }>;
  isSnippet?: boolean;
  ownerType?: string;
}

// ─── C++17 Standard Headers (Sorted) ────────────────────────────────────────

export const CPP17_HEADERS: CppHeaderDef[] = [
  { name: 'algorithm', detail: 'Thuật toán STL: sort, binary_search, lower_bound, reverse, next_permutation' },
  { name: 'array', detail: 'Mảng kích thước cố định std::array<T, N>' },
  { name: 'bits/stdc++.h', detail: 'Gộp toàn bộ thư viện chuẩn C++17 (GCC/MinGW)' },
  { name: 'bitset', detail: 'Mảng bit hiệu năng cao std::bitset<N>' },
  { name: 'cassert', detail: 'Kiểm tra điều kiện assert() khi debug' },
  { name: 'chrono', detail: 'Đo thời gian chính xác cao & seed thời gian std::chrono' },
  { name: 'climits', detail: 'Hằng giới hạn kiểu nguyên: INT_MAX, INT_MIN, LLONG_MAX' },
  { name: 'cmath', detail: 'Hàm toán học: sqrt, pow, abs, ceil, floor, log2, hypot' },
  { name: 'complex', detail: 'Số phức std::complex<T> (hữu ích cho FFT / hình học)' },
  { name: 'cstdio', detail: 'Nhập xuất kiểu C: printf, scanf, freopen' },
  { name: 'cstdlib', detail: 'Hàm tiện ích C: abs, llabs, exit, strtoll' },
  { name: 'cstring', detail: 'Thao tác bộ nhớ & chuỗi C: memset, memcpy, strlen' },
  { name: 'deque', detail: 'Hàng đợi hai đầu std::deque<T>' },
  { name: 'fstream', detail: 'Đọc/ghi tệp: ifstream, ofstream' },
  { name: 'functional', detail: 'Hàm so sánh & wrapper: greater, less, std::function' },
  { name: 'iomanip', detail: 'Định dạng xuất: fixed, setprecision, setw' },
  { name: 'iostream', detail: 'Luồng nhập xuất chuẩn: cin, cout, cerr, endl' },
  { name: 'iterator', detail: 'Công cụ iterator: next, prev, distance, back_inserter' },
  { name: 'limits', detail: 'Giới hạn kiểu số: numeric_limits<T>::max()' },
  { name: 'list', detail: 'Danh sách liên kết đôi std::list<T>' },
  { name: 'map', detail: 'Cây cân bằng khóa-giá trị std::map, std::multimap' },
  { name: 'numeric', detail: 'Thuật toán số học: accumulate, gcd, lcm, iota, partial_sum' },
  { name: 'queue', detail: 'Hàng đợi FIFO std::queue và hàng đợi ưu tiên std::priority_queue' },
  { name: 'random', detail: 'Bộ sinh số ngẫu nhiên 64-bit: mt19937, mt19937_64, uniform_int_distribution' },
  { name: 'set', detail: 'Tập hợp có thứ tự std::set, std::multiset' },
  { name: 'sstream', detail: 'Luồng chuỗi: stringstream, istringstream, ostringstream' },
  { name: 'stack', detail: 'Ngăn xếp LIFO std::stack<T>' },
  { name: 'string', detail: 'Chuỗi ký tự std::string, getline, stoi, stoll, to_string' },
  { name: 'tuple', detail: 'Bộ nhiều phần tử std::tuple, make_tuple, tie' },
  { name: 'unordered_map', detail: 'Bảng băm khóa-giá trị std::unordered_map O(1) trung bình' },
  { name: 'unordered_set', detail: 'Bảng băm tập hợp std::unordered_set O(1) trung bình' },
  { name: 'utility', detail: 'Cặp giá trị std::pair, make_pair, swap, move' },
  { name: 'valarray', detail: 'Mảng toán học vectorized std::valarray<T>' },
  { name: 'vector', detail: 'Mảng động std::vector<T>' }
];

// ─── C++17 STL Member Catalog (24 Containers & Streams) ────────────────────

const ORDERED_ASSOC_MEMBERS: CppStlMemberDef[] = [
  {
    name: 'insert',
    kind: 'method',
    signature: 'insert(val)',
    insertText: 'insert(${1:val})',
    returnType: 'pair<iterator, bool>',
    detail: 'Chèn phần tử vào tập/map có thứ tự',
    complexity: 'O(log N)',
    params: [{ label: 'val', doc: 'Giá trị hoặc cặp {key, value} cần chèn' }]
  },
  {
    name: 'emplace',
    kind: 'method',
    signature: 'emplace(args...)',
    insertText: 'emplace(${1:args})',
    returnType: 'pair<iterator, bool>',
    detail: 'Khởi tạo trực tiếp và chèn phần tử',
    complexity: 'O(log N)',
    params: [{ label: 'args...', doc: 'Đối số khởi tạo phần tử' }]
  },
  {
    name: 'erase',
    kind: 'method',
    signature: 'erase(key_or_it)',
    insertText: 'erase(${1:key})',
    returnType: 'size_t',
    detail: 'Xóa phần tử theo khóa hoặc iterator',
    complexity: 'O(log N)',
    params: [{ label: 'key_or_it', doc: 'Khóa hoặc iterator cần xóa' }]
  },
  {
    name: 'find',
    kind: 'method',
    signature: 'find(key)',
    insertText: 'find(${1:key})',
    returnType: 'iterator',
    detail: 'Tìm iterator trỏ tới khóa (trả về end() nếu không thấy)',
    complexity: 'O(log N)',
    params: [{ label: 'key', doc: 'Khóa cần tìm' }]
  },
  {
    name: 'count',
    kind: 'method',
    signature: 'count(key)',
    insertText: 'count(${1:key})',
    returnType: 'size_t',
    detail: 'Đếm số phần tử có khóa bằng key',
    complexity: 'O(log N)',
    params: [{ label: 'key', doc: 'Khóa cần đếm' }]
  },
  {
    name: 'lower_bound',
    kind: 'method',
    signature: 'lower_bound(key)',
    insertText: 'lower_bound(${1:key})',
    returnType: 'iterator',
    detail: 'Iterator tới phần tử đầu tiên >= key',
    complexity: 'O(log N)',
    params: [{ label: 'key', doc: 'Ngưỡng khóa dưới' }]
  },
  {
    name: 'upper_bound',
    kind: 'method',
    signature: 'upper_bound(key)',
    insertText: 'upper_bound(${1:key})',
    returnType: 'iterator',
    detail: 'Iterator tới phần tử đầu tiên > key',
    complexity: 'O(log N)',
    params: [{ label: 'key', doc: 'Ngưỡng khóa trên' }]
  },
  {
    name: 'equal_range',
    kind: 'method',
    signature: 'equal_range(key)',
    insertText: 'equal_range(${1:key})',
    returnType: 'pair<iterator, iterator>',
    detail: 'Trả về cặp [lower_bound(key), upper_bound(key)]',
    complexity: 'O(log N)',
    params: [{ label: 'key', doc: 'Khóa cần tìm khoảng' }]
  },
  { name: 'size', kind: 'method', signature: 'size()', insertText: 'size()', returnType: 'size_t', detail: 'Số lượng phần tử hiện có', complexity: 'O(1)' },
  { name: 'empty', kind: 'method', signature: 'empty()', insertText: 'empty()', returnType: 'bool', detail: 'Kiểm tra container có rỗng không', complexity: 'O(1)' },
  { name: 'clear', kind: 'method', signature: 'clear()', insertText: 'clear()', returnType: 'void', detail: 'Xóa toàn bộ phần tử', complexity: 'O(N)' },
  { name: 'begin', kind: 'method', signature: 'begin()', insertText: 'begin()', returnType: 'iterator', detail: 'Iterator tới phần tử nhỏ nhất', complexity: 'O(1)' },
  { name: 'end', kind: 'method', signature: 'end()', insertText: 'end()', returnType: 'iterator', detail: 'Iterator sau phần tử cuối', complexity: 'O(1)' },
  { name: 'rbegin', kind: 'method', signature: 'rbegin()', insertText: 'rbegin()', returnType: 'reverse_iterator', detail: 'Reverse iterator tới phần tử lớn nhất', complexity: 'O(1)' },
  { name: 'rend', kind: 'method', signature: 'rend()', insertText: 'rend()', returnType: 'reverse_iterator', detail: 'Reverse iterator trước phần tử đầu', complexity: 'O(1)' },
  {
    name: 'swap',
    kind: 'method',
    signature: 'swap(other)',
    insertText: 'swap(${1:other})',
    returnType: 'void',
    detail: 'Hoán đổi nội dung với container khác',
    complexity: 'O(1)',
    params: [{ label: 'other', doc: 'Container cùng kiểu' }]
  }
];

const UNORDERED_ASSOC_MEMBERS: CppStlMemberDef[] = [
  {
    name: 'insert',
    kind: 'method',
    signature: 'insert(val)',
    insertText: 'insert(${1:val})',
    returnType: 'pair<iterator, bool>',
    detail: 'Chèn phần tử vào bảng băm',
    complexity: 'O(1) avg',
    params: [{ label: 'val', doc: 'Giá trị cần chèn' }]
  },
  {
    name: 'emplace',
    kind: 'method',
    signature: 'emplace(args...)',
    insertText: 'emplace(${1:args})',
    returnType: 'pair<iterator, bool>',
    detail: 'Khởi tạo trực tiếp và chèn phần tử',
    complexity: 'O(1) avg',
    params: [{ label: 'args...', doc: 'Đối số khởi tạo' }]
  },
  {
    name: 'erase',
    kind: 'method',
    signature: 'erase(key_or_it)',
    insertText: 'erase(${1:key})',
    returnType: 'size_t',
    detail: 'Xóa phần tử theo khóa hoặc iterator',
    complexity: 'O(1) avg',
    params: [{ label: 'key_or_it', doc: 'Khóa hoặc iterator cần xóa' }]
  },
  {
    name: 'find',
    kind: 'method',
    signature: 'find(key)',
    insertText: 'find(${1:key})',
    returnType: 'iterator',
    detail: 'Tìm iterator theo khóa trong bảng băm',
    complexity: 'O(1) avg',
    params: [{ label: 'key', doc: 'Khóa cần tìm' }]
  },
  {
    name: 'count',
    kind: 'method',
    signature: 'count(key)',
    insertText: 'count(${1:key})',
    returnType: 'size_t',
    detail: 'Kiểm tra sự tồn tại của khóa (0 hoặc 1)',
    complexity: 'O(1) avg',
    params: [{ label: 'key', doc: 'Khóa cần kiểm tra' }]
  },
  {
    name: 'reserve',
    kind: 'method',
    signature: 'reserve(n)',
    insertText: 'reserve(${1:n})',
    returnType: 'void',
    detail: 'Cấp phát trước bucket cho n phần tử (giảm rehash)',
    complexity: 'O(N)',
    params: [{ label: 'n', doc: 'Số phần tử dự kiến' }]
  },
  {
    name: 'rehash',
    kind: 'method',
    signature: 'rehash(bucket_count)',
    insertText: 'rehash(${1:n})',
    returnType: 'void',
    detail: 'Đặt lại số lượng bucket của bảng băm',
    complexity: 'O(N)',
    params: [{ label: 'bucket_count', doc: 'Số bucket tối thiểu' }]
  },
  {
    name: 'max_load_factor',
    kind: 'method',
    signature: 'max_load_factor(ml)',
    insertText: 'max_load_factor(${1:0.25f})',
    returnType: 'float',
    detail: 'Đặt hệ số tải tối đa (giúp tránh collision)',
    complexity: 'O(1)',
    params: [{ label: 'ml', doc: 'Hệ số tải tối đa (vd 0.25f)' }]
  },
  { name: 'bucket_count', kind: 'method', signature: 'bucket_count()', insertText: 'bucket_count()', returnType: 'size_t', detail: 'Số bucket hiện tại', complexity: 'O(1)' },
  { name: 'load_factor', kind: 'method', signature: 'load_factor()', insertText: 'load_factor()', returnType: 'float', detail: 'Số phần tử trung bình mỗi bucket', complexity: 'O(1)' },
  { name: 'size', kind: 'method', signature: 'size()', insertText: 'size()', returnType: 'size_t', detail: 'Số lượng phần tử', complexity: 'O(1)' },
  { name: 'empty', kind: 'method', signature: 'empty()', insertText: 'empty()', returnType: 'bool', detail: 'Kiểm tra rỗng', complexity: 'O(1)' },
  { name: 'clear', kind: 'method', signature: 'clear()', insertText: 'clear()', returnType: 'void', detail: 'Xóa toàn bộ phần tử', complexity: 'O(N)' },
  { name: 'begin', kind: 'method', signature: 'begin()', insertText: 'begin()', returnType: 'iterator', detail: 'Iterator đầu bảng băm', complexity: 'O(1)' },
  { name: 'end', kind: 'method', signature: 'end()', insertText: 'end()', returnType: 'iterator', detail: 'Iterator cuối bảng băm', complexity: 'O(1)' },
  {
    name: 'swap',
    kind: 'method',
    signature: 'swap(other)',
    insertText: 'swap(${1:other})',
    returnType: 'void',
    detail: 'Hoán đổi bảng băm',
    complexity: 'O(1)',
    params: [{ label: 'other', doc: 'Container cùng kiểu' }]
  }
];

const MAP_AT_MEMBER: CppStlMemberDef = {
  name: 'at',
  kind: 'method',
  signature: 'at(key)',
  insertText: 'at(${1:key})',
  returnType: 'V&',
  detail: 'Truy cập giá trị theo khóa (ném ngoại lệ nếu không tồn tại)',
  complexity: 'O(log N)',
  params: [{ label: 'key', doc: 'Khóa cần truy cập' }]
};

const RNG_MEMBERS: CppStlMemberDef[] = [
  {
    name: 'seed',
    kind: 'method',
    signature: 'seed(val)',
    insertText: 'seed(${1:val})',
    returnType: 'void',
    detail: 'Khởi tạo lại hạt giống (seed) cho bộ sinh ngẫu nhiên',
    complexity: 'O(1)',
    params: [{ label: 'val', doc: 'Giá trị seed nguyên dương' }]
  },
  { name: 'min', kind: 'method', signature: 'min()', insertText: 'min()', returnType: 'result_type', detail: 'Giá trị nhỏ nhất bộ sinh có thể tạo (0)', complexity: 'O(1)' },
  { name: 'max', kind: 'method', signature: 'max()', insertText: 'max()', returnType: 'result_type', detail: 'Giá trị lớn nhất bộ sinh có thể tạo', complexity: 'O(1)' },
  {
    name: 'discard',
    kind: 'method',
    signature: 'discard(z)',
    insertText: 'discard(${1:z})',
    returnType: 'void',
    detail: 'Bỏ qua z trạng thái kế tiếp của bộ sinh',
    complexity: 'O(z)',
    params: [{ label: 'z', doc: 'Số bước cần bỏ qua' }]
  }
];

export const STL_MEMBER_CATALOG: Record<string, CppStlMemberDef[]> = {
  vector: [
    {
      name: 'push_back',
      kind: 'method',
      signature: 'push_back(const T& val)',
      insertText: 'push_back(${1:val})',
      returnType: 'void',
      detail: 'Thêm phần tử vào cuối vector',
      complexity: 'O(1) amortized',
      params: [{ label: 'val', doc: 'Giá trị cần thêm vào cuối' }]
    },
    {
      name: 'emplace_back',
      kind: 'method',
      signature: 'emplace_back(args...)',
      insertText: 'emplace_back(${1:args})',
      returnType: 'T&',
      detail: 'Khởi tạo trực tiếp phần tử ở cuối vector (nhanh hơn push_back với struct/pair)',
      complexity: 'O(1) amortized',
      params: [{ label: 'args...', doc: 'Các đối số constructor của T' }]
    },
    { name: 'pop_back', kind: 'method', signature: 'pop_back()', insertText: 'pop_back()', returnType: 'void', detail: 'Xóa phần tử cuối cùng', complexity: 'O(1)' },
    { name: 'size', kind: 'method', signature: 'size()', insertText: 'size()', returnType: 'size_t', detail: 'Số lượng phần tử hiện có', complexity: 'O(1)' },
    { name: 'empty', kind: 'method', signature: 'empty()', insertText: 'empty()', returnType: 'bool', detail: 'Trả về true nếu vector rỗng', complexity: 'O(1)' },
    { name: 'clear', kind: 'method', signature: 'clear()', insertText: 'clear()', returnType: 'void', detail: 'Xóa toàn bộ phần tử (size = 0)', complexity: 'O(N)' },
    {
      name: 'resize',
      kind: 'method',
      signature: 'resize(count, val = T())',
      insertText: 'resize(${1:n})',
      returnType: 'void',
      detail: 'Thay đổi kích thước vector thành count phần tử',
      complexity: 'O(N)',
      params: [
        { label: 'count', doc: 'Kích thước mới' },
        { label: 'val', doc: 'Giá trị điền cho các phần tử mới (tùy chọn)' }
      ]
    },
    {
      name: 'reserve',
      kind: 'method',
      signature: 'reserve(new_cap)',
      insertText: 'reserve(${1:cap})',
      returnType: 'void',
      detail: 'Cấp phát trước bộ nhớ để tránh realloc khi push_back',
      complexity: 'O(N)',
      params: [{ label: 'new_cap', doc: 'Dung lượng bộ nhớ cần giữ trước' }]
    },
    {
      name: 'assign',
      kind: 'method',
      signature: 'assign(count, val)',
      insertText: 'assign(${1:n}, ${2:val})',
      returnType: 'void',
      detail: 'Gán lại toàn bộ vector gồm count phần tử có giá trị val',
      complexity: 'O(N)',
      params: [
        { label: 'count', doc: 'Số lượng phần tử mới' },
        { label: 'val', doc: 'Giá trị gán cho mỗi phần tử' }
      ]
    },
    { name: 'front', kind: 'method', signature: 'front()', insertText: 'front()', returnType: 'T&', detail: 'Tham chiếu tới phần tử đầu tiên', complexity: 'O(1)' },
    { name: 'back', kind: 'method', signature: 'back()', insertText: 'back()', returnType: 'T&', detail: 'Tham chiếu tới phần tử cuối cùng', complexity: 'O(1)' },
    {
      name: 'at',
      kind: 'method',
      signature: 'at(pos)',
      insertText: 'at(${1:i})',
      returnType: 'T&',
      detail: 'Truy cập phần tử tại pos có kiểm tra biên',
      complexity: 'O(1)',
      params: [{ label: 'pos', doc: 'Chỉ số 0-based' }]
    },
    { name: 'begin', kind: 'method', signature: 'begin()', insertText: 'begin()', returnType: 'iterator', detail: 'Iterator đầu vector', complexity: 'O(1)' },
    { name: 'end', kind: 'method', signature: 'end()', insertText: 'end()', returnType: 'iterator', detail: 'Iterator sau phần tử cuối', complexity: 'O(1)' },
    { name: 'rbegin', kind: 'method', signature: 'rbegin()', insertText: 'rbegin()', returnType: 'reverse_iterator', detail: 'Reverse iterator từ cuối về đầu', complexity: 'O(1)' },
    { name: 'rend', kind: 'method', signature: 'rend()', insertText: 'rend()', returnType: 'reverse_iterator', detail: 'Reverse iterator kết thúc', complexity: 'O(1)' },
    { name: 'cbegin', kind: 'method', signature: 'cbegin()', insertText: 'cbegin()', returnType: 'const_iterator', detail: 'Const iterator đầu vector', complexity: 'O(1)' },
    { name: 'cend', kind: 'method', signature: 'cend()', insertText: 'cend()', returnType: 'const_iterator', detail: 'Const iterator cuối vector', complexity: 'O(1)' },
    {
      name: 'insert',
      kind: 'method',
      signature: 'insert(pos, val)',
      insertText: 'insert(${1:pos}, ${2:val})',
      returnType: 'iterator',
      detail: 'Chèn val vào trước iterator pos',
      complexity: 'O(N)',
      params: [
        { label: 'pos', doc: 'Iterator vị trí chèn' },
        { label: 'val', doc: 'Giá trị cần chèn' }
      ]
    },
    {
      name: 'erase',
      kind: 'method',
      signature: 'erase(first, last?)',
      insertText: 'erase(${1:pos})',
      returnType: 'iterator',
      detail: 'Xóa phần tử tại pos hoặc đoạn [first, last)',
      complexity: 'O(N)',
      params: [
        { label: 'first', doc: 'Iterator bắt đầu xóa' },
        { label: 'last', doc: 'Iterator kết thúc đoạn xóa (tùy chọn)' }
      ]
    },
    {
      name: 'swap',
      kind: 'method',
      signature: 'swap(other)',
      insertText: 'swap(${1:other})',
      returnType: 'void',
      detail: 'Hoán đổi 2 vector trong O(1)',
      complexity: 'O(1)',
      params: [{ label: 'other', doc: 'Vector cùng kiểu' }]
    },
    { name: 'data', kind: 'method', signature: 'data()', insertText: 'data()', returnType: 'T*', detail: 'Con trỏ tới mảng liên tiếp bên dưới', complexity: 'O(1)' },
    { name: 'capacity', kind: 'method', signature: 'capacity()', insertText: 'capacity()', returnType: 'size_t', detail: 'Dung lượng bộ nhớ đang cấp phát', complexity: 'O(1)' },
    { name: 'shrink_to_fit', kind: 'method', signature: 'shrink_to_fit()', insertText: 'shrink_to_fit()', returnType: 'void', detail: 'Thu gọn dung lượng bộ nhớ về đúng size()', complexity: 'O(N)' }
  ],

  string: [
    { name: 'size', kind: 'method', signature: 'size()', insertText: 'size()', returnType: 'size_t', detail: 'Độ dài chuỗi (số ký tự)', complexity: 'O(1)' },
    { name: 'length', kind: 'method', signature: 'length()', insertText: 'length()', returnType: 'size_t', detail: 'Độ dài chuỗi (tương đương size())', complexity: 'O(1)' },
    { name: 'empty', kind: 'method', signature: 'empty()', insertText: 'empty()', returnType: 'bool', detail: 'Trả về true nếu chuỗi rỗng', complexity: 'O(1)' },
    { name: 'clear', kind: 'method', signature: 'clear()', insertText: 'clear()', returnType: 'void', detail: 'Xóa toàn bộ ký tự trong chuỗi', complexity: 'O(1)' },
    {
      name: 'push_back',
      kind: 'method',
      signature: 'push_back(char c)',
      insertText: 'push_back(${1:c})',
      returnType: 'void',
      detail: 'Thêm 1 ký tự vào cuối chuỗi',
      complexity: 'O(1) amortized',
      params: [{ label: 'c', doc: 'Ký tự cần thêm' }]
    },
    { name: 'pop_back', kind: 'method', signature: 'pop_back()', insertText: 'pop_back()', returnType: 'void', detail: 'Xóa ký tự cuối cùng', complexity: 'O(1)' },
    {
      name: 'append',
      kind: 'method',
      signature: 'append(const string& str)',
      insertText: 'append(${1:str})',
      returnType: 'string&',
      detail: 'Nối thêm chuỗi str vào cuối',
      complexity: 'O(M)',
      params: [{ label: 'str', doc: 'Chuỗi cần nối' }]
    },
    {
      name: 'substr',
      kind: 'method',
      signature: 'substr(pos = 0, len = npos)',
      insertText: 'substr(${1:pos}, ${2:len})',
      returnType: 'string',
      detail: 'Cắt chuỗi con bắt đầu từ pos gồm len ký tự',
      complexity: 'O(len)',
      params: [
        { label: 'pos', doc: 'Vị trí bắt đầu (0-based)' },
        { label: 'len', doc: 'Độ dài chuỗi con (mặc định tới hết chuỗi)' }
      ]
    },
    {
      name: 'find',
      kind: 'method',
      signature: 'find(str, pos = 0)',
      insertText: 'find(${1:str})',
      returnType: 'size_t',
      detail: 'Tìm vị trí xuất hiện đầu tiên (trả về string::npos nếu không thấy)',
      complexity: 'O(N·M)',
      params: [
        { label: 'str', doc: 'Chuỗi hoặc ký tự cần tìm' },
        { label: 'pos', doc: 'Vị trí bắt đầu tìm (mặc định 0)' }
      ]
    },
    {
      name: 'rfind',
      kind: 'method',
      signature: 'rfind(str, pos = npos)',
      insertText: 'rfind(${1:str})',
      returnType: 'size_t',
      detail: 'Tìm vị trí xuất hiện cuối cùng từ phải sang trái',
      complexity: 'O(N·M)',
      params: [
        { label: 'str', doc: 'Chuỗi hoặc ký tự cần tìm' },
        { label: 'pos', doc: 'Vị trí cuối cùng xét tìm' }
      ]
    },
    {
      name: 'find_first_of',
      kind: 'method',
      signature: 'find_first_of(chars, pos = 0)',
      insertText: 'find_first_of(${1:chars})',
      returnType: 'size_t',
      detail: 'Tìm vị trí đầu tiên khớp bất kỳ ký tự nào trong chars',
      complexity: 'O(N·M)',
      params: [
        { label: 'chars', doc: 'Tập ký tự cần khớp' },
        { label: 'pos', doc: 'Vị trí bắt đầu' }
      ]
    },
    {
      name: 'find_last_of',
      kind: 'method',
      signature: 'find_last_of(chars, pos = npos)',
      insertText: 'find_last_of(${1:chars})',
      returnType: 'size_t',
      detail: 'Tìm vị trí cuối cùng khớp bất kỳ ký tự nào trong chars',
      complexity: 'O(N·M)',
      params: [
        { label: 'chars', doc: 'Tập ký tự cần khớp' },
        { label: 'pos', doc: 'Vị trí kết thúc' }
      ]
    },
    { name: 'c_str', kind: 'method', signature: 'c_str()', insertText: 'c_str()', returnType: 'const char*', detail: 'Chuyển sang chuỗi C kết thúc bằng \\0 (cho printf)', complexity: 'O(1)' },
    { name: 'data', kind: 'method', signature: 'data()', insertText: 'data()', returnType: 'char*', detail: 'Con trỏ tới bộ đệm ký tự bên dưới', complexity: 'O(1)' },
    { name: 'front', kind: 'method', signature: 'front()', insertText: 'front()', returnType: 'char&', detail: 'Ký tự đầu tiên', complexity: 'O(1)' },
    { name: 'back', kind: 'method', signature: 'back()', insertText: 'back()', returnType: 'char&', detail: 'Ký tự cuối cùng', complexity: 'O(1)' },
    {
      name: 'at',
      kind: 'method',
      signature: 'at(pos)',
      insertText: 'at(${1:i})',
      returnType: 'char&',
      detail: 'Truy cập ký tự tại pos có kiểm tra biên',
      complexity: 'O(1)',
      params: [{ label: 'pos', doc: 'Chỉ số ký tự' }]
    },
    { name: 'begin', kind: 'method', signature: 'begin()', insertText: 'begin()', returnType: 'iterator', detail: 'Iterator ký tự đầu', complexity: 'O(1)' },
    { name: 'end', kind: 'method', signature: 'end()', insertText: 'end()', returnType: 'iterator', detail: 'Iterator sau ký tự cuối', complexity: 'O(1)' },
    { name: 'rbegin', kind: 'method', signature: 'rbegin()', insertText: 'rbegin()', returnType: 'reverse_iterator', detail: 'Reverse iterator từ cuối chuỗi', complexity: 'O(1)' },
    { name: 'rend', kind: 'method', signature: 'rend()', insertText: 'rend()', returnType: 'reverse_iterator', detail: 'Reverse iterator kết thúc', complexity: 'O(1)' },
    {
      name: 'insert',
      kind: 'method',
      signature: 'insert(pos, str)',
      insertText: 'insert(${1:pos}, ${2:str})',
      returnType: 'string&',
      detail: 'Chèn chuỗi tại vị trí pos',
      complexity: 'O(N)',
      params: [
        { label: 'pos', doc: 'Vị trí chèn' },
        { label: 'str', doc: 'Chuỗi cần chèn' }
      ]
    },
    {
      name: 'erase',
      kind: 'method',
      signature: 'erase(pos, len = npos)',
      insertText: 'erase(${1:pos}, ${2:len})',
      returnType: 'string&',
      detail: 'Xóa len ký tự bắt đầu từ pos',
      complexity: 'O(N)',
      params: [
        { label: 'pos', doc: 'Vị trí bắt đầu xóa' },
        { label: 'len', doc: 'Số ký tự cần xóa' }
      ]
    },
    {
      name: 'replace',
      kind: 'method',
      signature: 'replace(pos, len, str)',
      insertText: 'replace(${1:pos}, ${2:len}, ${3:str})',
      returnType: 'string&',
      detail: 'Thay thế đoạn [pos, pos+len) bằng chuỗi str',
      complexity: 'O(N)',
      params: [
        { label: 'pos', doc: 'Vị trí bắt đầu' },
        { label: 'len', doc: 'Số ký tự bị thay' },
        { label: 'str', doc: 'Chuỗi thay thế' }
      ]
    },
    {
      name: 'compare',
      kind: 'method',
      signature: 'compare(const string& str)',
      insertText: 'compare(${1:str})',
      returnType: 'int',
      detail: 'So sánh từ điển (<0, 0, >0)',
      complexity: 'O(min(N, M))',
      params: [{ label: 'str', doc: 'Chuỗi so sánh' }]
    },
    {
      name: 'resize',
      kind: 'method',
      signature: 'resize(count, ch?)',
      insertText: 'resize(${1:n})',
      returnType: 'void',
      detail: 'Đổi độ dài chuỗi thành count',
      complexity: 'O(N)',
      params: [
        { label: 'count', doc: 'Độ dài mới' },
        { label: 'ch', doc: 'Ký tự đệm nếu mở rộng' }
      ]
    },
    {
      name: 'reserve',
      kind: 'method',
      signature: 'reserve(cap)',
      insertText: 'reserve(${1:cap})',
      returnType: 'void',
      detail: 'Cấp phát trước bộ đệm chuỗi',
      complexity: 'O(N)',
      params: [{ label: 'cap', doc: 'Dung lượng dự kiến' }]
    },
    {
      name: 'swap',
      kind: 'method',
      signature: 'swap(other)',
      insertText: 'swap(${1:other})',
      returnType: 'void',
      detail: 'Hoán đổi 2 chuỗi',
      complexity: 'O(1)',
      params: [{ label: 'other', doc: 'Chuỗi còn lại' }]
    }
  ],

  pair: [
    { name: 'first', kind: 'property', signature: 'T1 first', insertText: 'first', returnType: 'T1', detail: 'Thành phần thứ nhất của std::pair' },
    { name: 'second', kind: 'property', signature: 'T2 second', insertText: 'second', returnType: 'T2', detail: 'Thành phần thứ hai của std::pair' },
    {
      name: 'swap',
      kind: 'method',
      signature: 'swap(other)',
      insertText: 'swap(${1:other})',
      returnType: 'void',
      detail: 'Hoán đổi nội dung với pair khác',
      complexity: 'O(1)',
      params: [{ label: 'other', doc: 'Pair cùng kiểu' }]
    }
  ],

  tuple: [
    {
      name: 'swap',
      kind: 'method',
      signature: 'swap(other)',
      insertText: 'swap(${1:other})',
      returnType: 'void',
      detail: 'Hoán đổi nội dung với tuple khác (truy cập phần tử bằng std::get<I>(t))',
      complexity: 'O(1)',
      params: [{ label: 'other', doc: 'Tuple cùng kiểu' }]
    }
  ],

  array: [
    { name: 'size', kind: 'method', signature: 'size()', insertText: 'size()', returnType: 'size_t', detail: 'Số phần tử cố định N của std::array', complexity: 'O(1)' },
    { name: 'empty', kind: 'method', signature: 'empty()', insertText: 'empty()', returnType: 'bool', detail: 'Trả về true nếu N == 0', complexity: 'O(1)' },
    {
      name: 'fill',
      kind: 'method',
      signature: 'fill(const T& val)',
      insertText: 'fill(${1:val})',
      returnType: 'void',
      detail: 'Gán tất cả phần tử bằng val',
      complexity: 'O(N)',
      params: [{ label: 'val', doc: 'Giá trị cần gán' }]
    },
    { name: 'front', kind: 'method', signature: 'front()', insertText: 'front()', returnType: 'T&', detail: 'Phần tử đầu tiên', complexity: 'O(1)' },
    { name: 'back', kind: 'method', signature: 'back()', insertText: 'back()', returnType: 'T&', detail: 'Phần tử cuối cùng', complexity: 'O(1)' },
    {
      name: 'at',
      kind: 'method',
      signature: 'at(pos)',
      insertText: 'at(${1:i})',
      returnType: 'T&',
      detail: 'Truy cập phần tử có kiểm tra biên',
      complexity: 'O(1)',
      params: [{ label: 'pos', doc: 'Chỉ số 0-based' }]
    },
    { name: 'begin', kind: 'method', signature: 'begin()', insertText: 'begin()', returnType: 'iterator', detail: 'Iterator đầu mảng', complexity: 'O(1)' },
    { name: 'end', kind: 'method', signature: 'end()', insertText: 'end()', returnType: 'iterator', detail: 'Iterator sau phần tử cuối', complexity: 'O(1)' },
    { name: 'rbegin', kind: 'method', signature: 'rbegin()', insertText: 'rbegin()', returnType: 'reverse_iterator', detail: 'Reverse iterator cuối mảng', complexity: 'O(1)' },
    { name: 'rend', kind: 'method', signature: 'rend()', insertText: 'rend()', returnType: 'reverse_iterator', detail: 'Reverse iterator trước đầu mảng', complexity: 'O(1)' },
    { name: 'data', kind: 'method', signature: 'data()', insertText: 'data()', returnType: 'T*', detail: 'Con trỏ tới mảng gốc', complexity: 'O(1)' },
    {
      name: 'swap',
      kind: 'method',
      signature: 'swap(other)',
      insertText: 'swap(${1:other})',
      returnType: 'void',
      detail: 'Hoán đổi 2 std::array cùng kích thước',
      complexity: 'O(N)',
      params: [{ label: 'other', doc: 'Array cùng kiểu & kích thước' }]
    }
  ],

  map: [MAP_AT_MEMBER, ...ORDERED_ASSOC_MEMBERS],
  unordered_map: [{ ...MAP_AT_MEMBER, complexity: 'O(1) avg' }, ...UNORDERED_ASSOC_MEMBERS],
  multimap: [...ORDERED_ASSOC_MEMBERS],
  set: [...ORDERED_ASSOC_MEMBERS],
  unordered_set: [...UNORDERED_ASSOC_MEMBERS],
  multiset: [...ORDERED_ASSOC_MEMBERS],

  priority_queue: [
    {
      name: 'push',
      kind: 'method',
      signature: 'push(const T& val)',
      insertText: 'push(${1:val})',
      returnType: 'void',
      detail: 'Đẩy phần tử vào heap',
      complexity: 'O(log N)',
      params: [{ label: 'val', doc: 'Giá trị cần đẩy vào heap' }]
    },
    {
      name: 'emplace',
      kind: 'method',
      signature: 'emplace(args...)',
      insertText: 'emplace(${1:args})',
      returnType: 'void',
      detail: 'Khởi tạo trực tiếp và đẩy vào heap',
      complexity: 'O(log N)',
      params: [{ label: 'args...', doc: 'Đối số khởi tạo phần tử' }]
    },
    { name: 'pop', kind: 'method', signature: 'pop()', insertText: 'pop()', returnType: 'void', detail: 'Loại bỏ phần tử ưu tiên cao nhất ở đỉnh heap', complexity: 'O(log N)' },
    { name: 'top', kind: 'method', signature: 'top()', insertText: 'top()', returnType: 'const T&', detail: 'Xem phần tử lớn nhất (Max-Heap) hoặc nhỏ nhất (Min-Heap)', complexity: 'O(1)' },
    { name: 'size', kind: 'method', signature: 'size()', insertText: 'size()', returnType: 'size_t', detail: 'Số phần tử trong heap', complexity: 'O(1)' },
    { name: 'empty', kind: 'method', signature: 'empty()', insertText: 'empty()', returnType: 'bool', detail: 'Kiểm tra heap rỗng', complexity: 'O(1)' },
    {
      name: 'swap',
      kind: 'method',
      signature: 'swap(other)',
      insertText: 'swap(${1:other})',
      returnType: 'void',
      detail: 'Hoán đổi 2 priority_queue',
      complexity: 'O(1)',
      params: [{ label: 'other', doc: 'Priority queue cùng kiểu' }]
    }
  ],

  queue: [
    {
      name: 'push',
      kind: 'method',
      signature: 'push(const T& val)',
      insertText: 'push(${1:val})',
      returnType: 'void',
      detail: 'Thêm phần tử vào cuối hàng đợi FIFO',
      complexity: 'O(1)',
      params: [{ label: 'val', doc: 'Giá trị cần đẩy vào' }]
    },
    {
      name: 'emplace',
      kind: 'method',
      signature: 'emplace(args...)',
      insertText: 'emplace(${1:args})',
      returnType: 'void',
      detail: 'Khởi tạo trực tiếp vào cuối hàng đợi',
      complexity: 'O(1)',
      params: [{ label: 'args...', doc: 'Đối số khởi tạo' }]
    },
    { name: 'pop', kind: 'method', signature: 'pop()', insertText: 'pop()', returnType: 'void', detail: 'Lấy bỏ phần tử ở đầu hàng đợi', complexity: 'O(1)' },
    { name: 'front', kind: 'method', signature: 'front()', insertText: 'front()', returnType: 'T&', detail: 'Phần tử đầu hàng đợi (vào trước ra trước)', complexity: 'O(1)' },
    { name: 'back', kind: 'method', signature: 'back()', insertText: 'back()', returnType: 'T&', detail: 'Phần tử cuối hàng đợi', complexity: 'O(1)' },
    { name: 'size', kind: 'method', signature: 'size()', insertText: 'size()', returnType: 'size_t', detail: 'Số phần tử hiện có', complexity: 'O(1)' },
    { name: 'empty', kind: 'method', signature: 'empty()', insertText: 'empty()', returnType: 'bool', detail: 'Kiểm tra hàng đợi rỗng', complexity: 'O(1)' },
    {
      name: 'swap',
      kind: 'method',
      signature: 'swap(other)',
      insertText: 'swap(${1:other})',
      returnType: 'void',
      detail: 'Hoán đổi 2 queue',
      complexity: 'O(1)',
      params: [{ label: 'other', doc: 'Queue cùng kiểu' }]
    }
  ],

  stack: [
    {
      name: 'push',
      kind: 'method',
      signature: 'push(const T& val)',
      insertText: 'push(${1:val})',
      returnType: 'void',
      detail: 'Đẩy phần tử lên đỉnh ngăn xếp LIFO',
      complexity: 'O(1)',
      params: [{ label: 'val', doc: 'Giá trị cần đẩy' }]
    },
    {
      name: 'emplace',
      kind: 'method',
      signature: 'emplace(args...)',
      insertText: 'emplace(${1:args})',
      returnType: 'void',
      detail: 'Khởi tạo trực tiếp trên đỉnh ngăn xếp',
      complexity: 'O(1)',
      params: [{ label: 'args...', doc: 'Đối số khởi tạo' }]
    },
    { name: 'pop', kind: 'method', signature: 'pop()', insertText: 'pop()', returnType: 'void', detail: 'Xóa phần tử trên đỉnh ngăn xếp', complexity: 'O(1)' },
    { name: 'top', kind: 'method', signature: 'top()', insertText: 'top()', returnType: 'T&', detail: 'Tham chiếu tới phần tử đỉnh ngăn xếp', complexity: 'O(1)' },
    { name: 'size', kind: 'method', signature: 'size()', insertText: 'size()', returnType: 'size_t', detail: 'Số phần tử trong ngăn xếp', complexity: 'O(1)' },
    { name: 'empty', kind: 'method', signature: 'empty()', insertText: 'empty()', returnType: 'bool', detail: 'Kiểm tra ngăn xếp rỗng', complexity: 'O(1)' },
    {
      name: 'swap',
      kind: 'method',
      signature: 'swap(other)',
      insertText: 'swap(${1:other})',
      returnType: 'void',
      detail: 'Hoán đổi 2 stack',
      complexity: 'O(1)',
      params: [{ label: 'other', doc: 'Stack cùng kiểu' }]
    }
  ],

  deque: [
    {
      name: 'push_back',
      kind: 'method',
      signature: 'push_back(const T& val)',
      insertText: 'push_back(${1:val})',
      returnType: 'void',
      detail: 'Thêm phần tử vào cuối deque',
      complexity: 'O(1)',
      params: [{ label: 'val', doc: 'Giá trị thêm cuối' }]
    },
    {
      name: 'push_front',
      kind: 'method',
      signature: 'push_front(const T& val)',
      insertText: 'push_front(${1:val})',
      returnType: 'void',
      detail: 'Thêm phần tử vào đầu deque',
      complexity: 'O(1)',
      params: [{ label: 'val', doc: 'Giá trị thêm đầu' }]
    },
    {
      name: 'emplace_back',
      kind: 'method',
      signature: 'emplace_back(args...)',
      insertText: 'emplace_back(${1:args})',
      returnType: 'T&',
      detail: 'Khởi tạo trực tiếp vào cuối deque',
      complexity: 'O(1)',
      params: [{ label: 'args...', doc: 'Đối số khởi tạo' }]
    },
    {
      name: 'emplace_front',
      kind: 'method',
      signature: 'emplace_front(args...)',
      insertText: 'emplace_front(${1:args})',
      returnType: 'T&',
      detail: 'Khởi tạo trực tiếp vào đầu deque',
      complexity: 'O(1)',
      params: [{ label: 'args...', doc: 'Đối số khởi tạo' }]
    },
    { name: 'pop_back', kind: 'method', signature: 'pop_back()', insertText: 'pop_back()', returnType: 'void', detail: 'Xóa phần tử cuối', complexity: 'O(1)' },
    { name: 'pop_front', kind: 'method', signature: 'pop_front()', insertText: 'pop_front()', returnType: 'void', detail: 'Xóa phần tử đầu', complexity: 'O(1)' },
    { name: 'front', kind: 'method', signature: 'front()', insertText: 'front()', returnType: 'T&', detail: 'Phần tử đầu tiên', complexity: 'O(1)' },
    { name: 'back', kind: 'method', signature: 'back()', insertText: 'back()', returnType: 'T&', detail: 'Phần tử cuối cùng', complexity: 'O(1)' },
    {
      name: 'at',
      kind: 'method',
      signature: 'at(pos)',
      insertText: 'at(${1:i})',
      returnType: 'T&',
      detail: 'Truy cập phần tử có kiểm tra biên',
      complexity: 'O(1)',
      params: [{ label: 'pos', doc: 'Chỉ số 0-based' }]
    },
    { name: 'size', kind: 'method', signature: 'size()', insertText: 'size()', returnType: 'size_t', detail: 'Số phần tử hiện có', complexity: 'O(1)' },
    { name: 'empty', kind: 'method', signature: 'empty()', insertText: 'empty()', returnType: 'bool', detail: 'Kiểm tra deque rỗng', complexity: 'O(1)' },
    { name: 'clear', kind: 'method', signature: 'clear()', insertText: 'clear()', returnType: 'void', detail: 'Xóa toàn bộ phần tử', complexity: 'O(N)' },
    {
      name: 'resize',
      kind: 'method',
      signature: 'resize(count, val?)',
      insertText: 'resize(${1:n})',
      returnType: 'void',
      detail: 'Thay đổi kích thước deque',
      complexity: 'O(N)',
      params: [{ label: 'count', doc: 'Kích thước mới' }, { label: 'val', doc: 'Giá trị mặc định' }]
    },
    { name: 'begin', kind: 'method', signature: 'begin()', insertText: 'begin()', returnType: 'iterator', detail: 'Iterator đầu deque', complexity: 'O(1)' },
    { name: 'end', kind: 'method', signature: 'end()', insertText: 'end()', returnType: 'iterator', detail: 'Iterator cuối deque', complexity: 'O(1)' },
    { name: 'rbegin', kind: 'method', signature: 'rbegin()', insertText: 'rbegin()', returnType: 'reverse_iterator', detail: 'Reverse iterator cuối', complexity: 'O(1)' },
    { name: 'rend', kind: 'method', signature: 'rend()', insertText: 'rend()', returnType: 'reverse_iterator', detail: 'Reverse iterator đầu', complexity: 'O(1)' },
    {
      name: 'insert',
      kind: 'method',
      signature: 'insert(pos, val)',
      insertText: 'insert(${1:pos}, ${2:val})',
      returnType: 'iterator',
      detail: 'Chèn phần tử trước vị trí pos',
      complexity: 'O(N)',
      params: [{ label: 'pos', doc: 'Iterator chèn' }, { label: 'val', doc: 'Giá trị' }]
    },
    {
      name: 'erase',
      kind: 'method',
      signature: 'erase(pos)',
      insertText: 'erase(${1:pos})',
      returnType: 'iterator',
      detail: 'Xóa phần tử tại pos',
      complexity: 'O(N)',
      params: [{ label: 'pos', doc: 'Iterator cần xóa' }]
    },
    {
      name: 'swap',
      kind: 'method',
      signature: 'swap(other)',
      insertText: 'swap(${1:other})',
      returnType: 'void',
      detail: 'Hoán đổi 2 deque',
      complexity: 'O(1)',
      params: [{ label: 'other', doc: 'Deque cùng kiểu' }]
    }
  ],

  list: [
    { name: 'push_back', kind: 'method', signature: 'push_back(val)', insertText: 'push_back(${1:val})', returnType: 'void', detail: 'Thêm vào cuối danh sách liên kết', complexity: 'O(1)', params: [{ label: 'val', doc: 'Giá trị' }] },
    { name: 'push_front', kind: 'method', signature: 'push_front(val)', insertText: 'push_front(${1:val})', returnType: 'void', detail: 'Thêm vào đầu danh sách liên kết', complexity: 'O(1)', params: [{ label: 'val', doc: 'Giá trị' }] },
    { name: 'emplace_back', kind: 'method', signature: 'emplace_back(args...)', insertText: 'emplace_back(${1:args})', returnType: 'T&', detail: 'Khởi tạo trực tiếp vào cuối list', complexity: 'O(1)', params: [{ label: 'args...', doc: 'Đối số khởi tạo' }] },
    { name: 'emplace_front', kind: 'method', signature: 'emplace_front(args...)', insertText: 'emplace_front(${1:args})', returnType: 'T&', detail: 'Khởi tạo trực tiếp vào đầu list', complexity: 'O(1)', params: [{ label: 'args...', doc: 'Đối số khởi tạo' }] },
    { name: 'pop_back', kind: 'method', signature: 'pop_back()', insertText: 'pop_back()', returnType: 'void', detail: 'Xóa phần tử cuối', complexity: 'O(1)' },
    { name: 'pop_front', kind: 'method', signature: 'pop_front()', insertText: 'pop_front()', returnType: 'void', detail: 'Xóa phần tử đầu', complexity: 'O(1)' },
    { name: 'front', kind: 'method', signature: 'front()', insertText: 'front()', returnType: 'T&', detail: 'Phần tử đầu tiên', complexity: 'O(1)' },
    { name: 'back', kind: 'method', signature: 'back()', insertText: 'back()', returnType: 'T&', detail: 'Phần tử cuối cùng', complexity: 'O(1)' },
    { name: 'size', kind: 'method', signature: 'size()', insertText: 'size()', returnType: 'size_t', detail: 'Số phần tử hiện có', complexity: 'O(1)' },
    { name: 'empty', kind: 'method', signature: 'empty()', insertText: 'empty()', returnType: 'bool', detail: 'Kiểm tra danh sách rỗng', complexity: 'O(1)' },
    { name: 'clear', kind: 'method', signature: 'clear()', insertText: 'clear()', returnType: 'void', detail: 'Xóa toàn bộ nút', complexity: 'O(N)' },
    { name: 'begin', kind: 'method', signature: 'begin()', insertText: 'begin()', returnType: 'iterator', detail: 'Iterator đầu list', complexity: 'O(1)' },
    { name: 'end', kind: 'method', signature: 'end()', insertText: 'end()', returnType: 'iterator', detail: 'Iterator cuối list', complexity: 'O(1)' },
    { name: 'rbegin', kind: 'method', signature: 'rbegin()', insertText: 'rbegin()', returnType: 'reverse_iterator', detail: 'Reverse iterator cuối list', complexity: 'O(1)' },
    { name: 'rend', kind: 'method', signature: 'rend()', insertText: 'rend()', returnType: 'reverse_iterator', detail: 'Reverse iterator đầu list', complexity: 'O(1)' },
    { name: 'insert', kind: 'method', signature: 'insert(pos, val)', insertText: 'insert(${1:pos}, ${2:val})', returnType: 'iterator', detail: 'Chèn phần tử trước iterator pos', complexity: 'O(1)', params: [{ label: 'pos', doc: 'Iterator chèn' }, { label: 'val', doc: 'Giá trị' }] },
    { name: 'erase', kind: 'method', signature: 'erase(pos)', insertText: 'erase(${1:pos})', returnType: 'iterator', detail: 'Xóa nút tại iterator pos', complexity: 'O(1)', params: [{ label: 'pos', doc: 'Iterator cần xóa' }] },
    { name: 'splice', kind: 'method', signature: 'splice(pos, other)', insertText: 'splice(${1:pos}, ${2:other})', returnType: 'void', detail: 'Chuyển nút từ list khác sang mà không copy', complexity: 'O(1)', params: [{ label: 'pos', doc: 'Vị trí ghép' }, { label: 'other', doc: 'List nguồn' }] },
    { name: 'remove', kind: 'method', signature: 'remove(val)', insertText: 'remove(${1:val})', returnType: 'void', detail: 'Xóa mọi phần tử bằng val', complexity: 'O(N)', params: [{ label: 'val', doc: 'Giá trị cần xóa' }] },
    { name: 'sort', kind: 'method', signature: 'sort()', insertText: 'sort()', returnType: 'void', detail: 'Sắp xếp danh sách liên kết', complexity: 'O(N log N)' },
    { name: 'unique', kind: 'method', signature: 'unique()', insertText: 'unique()', returnType: 'void', detail: 'Loại bỏ phần tử trùng liên tiếp', complexity: 'O(N)' },
    { name: 'reverse', kind: 'method', signature: 'reverse()', insertText: 'reverse()', returnType: 'void', detail: 'Đảo ngược thứ tự danh sách', complexity: 'O(N)' },
    { name: 'merge', kind: 'method', signature: 'merge(other)', insertText: 'merge(${1:other})', returnType: 'void', detail: 'Trộn 2 danh sách đã sắp xếp', complexity: 'O(N + M)', params: [{ label: 'other', doc: 'List đã sắp xếp' }] },
    { name: 'swap', kind: 'method', signature: 'swap(other)', insertText: 'swap(${1:other})', returnType: 'void', detail: 'Hoán đổi 2 list', complexity: 'O(1)', params: [{ label: 'other', doc: 'List cùng kiểu' }] }
  ],

  bitset: [
    { name: 'set', kind: 'method', signature: 'set(pos?, val = true)', insertText: 'set(${1:pos})', returnType: 'bitset&', detail: 'Đặt bit tại pos (hoặc tất cả bit) thành 1', complexity: 'O(1) / O(N/64)', params: [{ label: 'pos', doc: 'Vị trí bit (bỏ trống = toàn bộ)' }, { label: 'val', doc: 'true/false' }] },
    { name: 'reset', kind: 'method', signature: 'reset(pos?)', insertText: 'reset(${1:pos})', returnType: 'bitset&', detail: 'Đặt bit tại pos (hoặc tất cả bit) về 0', complexity: 'O(1) / O(N/64)', params: [{ label: 'pos', doc: 'Vị trí bit (bỏ trống = toàn bộ)' }] },
    { name: 'flip', kind: 'method', signature: 'flip(pos?)', insertText: 'flip(${1:pos})', returnType: 'bitset&', detail: 'Đảo bit 0↔1 tại pos (hoặc toàn bộ)', complexity: 'O(1) / O(N/64)', params: [{ label: 'pos', doc: 'Vị trí bit' }] },
    { name: 'test', kind: 'method', signature: 'test(pos)', insertText: 'test(${1:pos})', returnType: 'bool', detail: 'Kiểm tra bit thứ pos có kiểm tra biên', complexity: 'O(1)', params: [{ label: 'pos', doc: 'Vị trí bit' }] },
    { name: 'count', kind: 'method', signature: 'count()', insertText: 'count()', returnType: 'size_t', detail: 'Đếm số lượng bit 1', complexity: 'O(N/64)' },
    { name: 'size', kind: 'method', signature: 'size()', insertText: 'size()', returnType: 'size_t', detail: 'Tổng số bit N của bitset', complexity: 'O(1)' },
    { name: 'any', kind: 'method', signature: 'any()', insertText: 'any()', returnType: 'bool', detail: 'Trả về true nếu có ít nhất một bit 1', complexity: 'O(N/64)' },
    { name: 'none', kind: 'method', signature: 'none()', insertText: 'none()', returnType: 'bool', detail: 'Trả về true nếu tất cả bit đều là 0', complexity: 'O(N/64)' },
    { name: 'all', kind: 'method', signature: 'all()', insertText: 'all()', returnType: 'bool', detail: 'Trả về true nếu tất cả bit đều là 1', complexity: 'O(N/64)' },
    { name: 'to_ulong', kind: 'method', signature: 'to_ulong()', insertText: 'to_ulong()', returnType: 'unsigned long', detail: 'Chuyển sang số nguyên 32-bit không dấu', complexity: 'O(1)' },
    { name: 'to_ullong', kind: 'method', signature: 'to_ullong()', insertText: 'to_ullong()', returnType: 'unsigned long long', detail: 'Chuyển sang số nguyên 64-bit không dấu', complexity: 'O(1)' },
    { name: 'to_string', kind: 'method', signature: 'to_string()', insertText: 'to_string()', returnType: 'string', detail: 'Chuyển sang chuỗi nhị phân "0101..."', complexity: 'O(N)' }
  ],

  mt19937: [...RNG_MEMBERS],
  mt19937_64: [...RNG_MEMBERS],

  istream: [
    { name: 'tie', kind: 'method', signature: 'tie(ostream* os)', insertText: 'tie(${1:nullptr})', returnType: 'ostream*', detail: 'Gỡ liên kết cin/cout để tăng tốc nhập xuất (cin.tie(nullptr))', params: [{ label: 'os', doc: 'nullptr để gỡ flush tự động' }] },
    { name: 'get', kind: 'method', signature: 'get(char& c)', insertText: 'get(${1:c})', returnType: 'istream&', detail: 'Đọc 1 ký tự (kể cả khoảng trắng)' },
    { name: 'getline', kind: 'method', signature: 'getline(char* s, streamsize n)', insertText: 'getline(${1:buf}, ${2:n})', returnType: 'istream&', detail: 'Đọc dòng ký tự vào mảng C' },
    { name: 'ignore', kind: 'method', signature: 'ignore(count = 1, delim = EOF)', insertText: 'ignore()', returnType: 'istream&', detail: 'Bỏ qua ký tự thừa (vd newline trước getline)' },
    { name: 'peek', kind: 'method', signature: 'peek()', insertText: 'peek()', returnType: 'int', detail: 'Xem trước ký tự tiếp theo mà không lấy khỏi luồng' },
    { name: 'eof', kind: 'method', signature: 'eof()', insertText: 'eof()', returnType: 'bool', detail: 'Kiểm tra đã chạm cuối tệp (EOF) chưa' },
    { name: 'fail', kind: 'method', signature: 'fail()', insertText: 'fail()', returnType: 'bool', detail: 'Kiểm tra lỗi đọc luồng' },
    { name: 'good', kind: 'method', signature: 'good()', insertText: 'good()', returnType: 'bool', detail: 'Kiểm tra luồng còn hợp lệ' },
    { name: 'bad', kind: 'method', signature: 'bad()', insertText: 'bad()', returnType: 'bool', detail: 'Kiểm tra lỗi nghiêm trọng của luồng' },
    { name: 'clear', kind: 'method', signature: 'clear()', insertText: 'clear()', returnType: 'void', detail: 'Xóa cờ lỗi của luồng' },
    { name: 'sync_with_stdio', kind: 'method', signature: 'sync_with_stdio(bool sync)', insertText: 'sync_with_stdio(${1:false})', returnType: 'bool', detail: 'Tắt đồng bộ với stdio C để tăng tốc cin/cout', params: [{ label: 'sync', doc: 'false để tối ưu tốc độ' }] },
    { name: 'read', kind: 'method', signature: 'read(char* s, streamsize n)', insertText: 'read(${1:buf}, ${2:n})', returnType: 'istream&', detail: 'Đọc nhị phân n byte' },
    { name: 'gcount', kind: 'method', signature: 'gcount()', insertText: 'gcount()', returnType: 'streamsize', detail: 'Số ký tự đọc được ở thao tác unformatted gần nhất' }
  ],

  ostream: [
    { name: 'flush', kind: 'method', signature: 'flush()', insertText: 'flush()', returnType: 'ostream&', detail: 'Đẩy ngay bộ đệm ra thiết bị xuất' },
    { name: 'put', kind: 'method', signature: 'put(char c)', insertText: 'put(${1:c})', returnType: 'ostream&', detail: 'Xuất 1 ký tự' },
    { name: 'write', kind: 'method', signature: 'write(const char* s, streamsize n)', insertText: 'write(${1:buf}, ${2:n})', returnType: 'ostream&', detail: 'Ghi nhị phân n byte' },
    { name: 'precision', kind: 'method', signature: 'precision(streamsize n)', insertText: 'precision(${1:6})', returnType: 'streamsize', detail: 'Đặt số chữ số thập phân khi in số thực', params: [{ label: 'n', doc: 'Số chữ số chính xác' }] },
    { name: 'width', kind: 'method', signature: 'width(streamsize w)', insertText: 'width(${1:w})', returnType: 'streamsize', detail: 'Đặt độ rộng trường xuất kế tiếp' },
    { name: 'setf', kind: 'method', signature: 'setf(fmtflags flags)', insertText: 'setf(${1:ios::fixed})', returnType: 'fmtflags', detail: 'Bật cờ định dạng luồng xuất' },
    { name: 'unsetf', kind: 'method', signature: 'unsetf(fmtflags flags)', insertText: 'unsetf(${1:flags})', returnType: 'void', detail: 'Tắt cờ định dạng luồng xuất' },
    { name: 'good', kind: 'method', signature: 'good()', insertText: 'good()', returnType: 'bool', detail: 'Kiểm tra trạng thái tốt' },
    { name: 'fail', kind: 'method', signature: 'fail()', insertText: 'fail()', returnType: 'bool', detail: 'Kiểm tra lỗi luồng' },
    { name: 'clear', kind: 'method', signature: 'clear()', insertText: 'clear()', returnType: 'void', detail: 'Xóa cờ lỗi luồng' },
    { name: 'tie', kind: 'method', signature: 'tie(ostream* os)', insertText: 'tie(${1:nullptr})', returnType: 'ostream*', detail: 'Truy vấn/gắn luồng liên kết' }
  ],

  ifstream: [
    { name: 'open', kind: 'method', signature: 'open(const string& filename)', insertText: 'open("${1:input.inp}")', returnType: 'void', detail: 'Mở tệp để đọc', params: [{ label: 'filename', doc: 'Đường dẫn tệp nguồn' }] },
    { name: 'close', kind: 'method', signature: 'close()', insertText: 'close()', returnType: 'void', detail: 'Đóng tệp đọc' },
    { name: 'is_open', kind: 'method', signature: 'is_open()', insertText: 'is_open()', returnType: 'bool', detail: 'Kiểm tra tệp đã mở thành công chưa' },
    { name: 'get', kind: 'method', signature: 'get(char& c)', insertText: 'get(${1:c})', returnType: 'istream&', detail: 'Đọc 1 ký tự từ tệp' },
    { name: 'getline', kind: 'method', signature: 'getline(char* s, streamsize n)', insertText: 'getline(${1:buf}, ${2:n})', returnType: 'istream&', detail: 'Đọc dòng từ tệp' },
    { name: 'ignore', kind: 'method', signature: 'ignore(count = 1)', insertText: 'ignore()', returnType: 'istream&', detail: 'Bỏ qua ký tự trong tệp' },
    { name: 'peek', kind: 'method', signature: 'peek()', insertText: 'peek()', returnType: 'int', detail: 'Xem ký tự tiếp theo trong tệp' },
    { name: 'eof', kind: 'method', signature: 'eof()', insertText: 'eof()', returnType: 'bool', detail: 'Kiểm tra hết tệp' },
    { name: 'fail', kind: 'method', signature: 'fail()', insertText: 'fail()', returnType: 'bool', detail: 'Kiểm tra lỗi đọc tệp' },
    { name: 'good', kind: 'method', signature: 'good()', insertText: 'good()', returnType: 'bool', detail: 'Kiểm tra luồng tệp hợp lệ' },
    { name: 'clear', kind: 'method', signature: 'clear()', insertText: 'clear()', returnType: 'void', detail: 'Đặt lại cờ trạng thái luồng' },
    { name: 'seekg', kind: 'method', signature: 'seekg(pos)', insertText: 'seekg(${1:0})', returnType: 'istream&', detail: 'Di chuyển con trỏ đọc tệp' },
    { name: 'tellg', kind: 'method', signature: 'tellg()', insertText: 'tellg()', returnType: 'streampos', detail: 'Lấy vị trí con trỏ đọc hiện tại' },
    { name: 'read', kind: 'method', signature: 'read(char* s, streamsize n)', insertText: 'read(${1:buf}, ${2:n})', returnType: 'istream&', detail: 'Đọc n byte từ tệp' }
  ],

  ofstream: [
    { name: 'open', kind: 'method', signature: 'open(const string& filename)', insertText: 'open("${1:output.out}")', returnType: 'void', detail: 'Mở tệp để ghi', params: [{ label: 'filename', doc: 'Đường dẫn tệp đích' }] },
    { name: 'close', kind: 'method', signature: 'close()', insertText: 'close()', returnType: 'void', detail: 'Đóng tệp ghi và xả bộ đệm' },
    { name: 'is_open', kind: 'method', signature: 'is_open()', insertText: 'is_open()', returnType: 'bool', detail: 'Kiểm tra tệp đã mở chưa' },
    { name: 'flush', kind: 'method', signature: 'flush()', insertText: 'flush()', returnType: 'ostream&', detail: 'Xả bộ đệm xuống tệp ngay lập tức' },
    { name: 'put', kind: 'method', signature: 'put(char c)', insertText: 'put(${1:c})', returnType: 'ostream&', detail: 'Ghi 1 ký tự vào tệp' },
    { name: 'write', kind: 'method', signature: 'write(const char* s, streamsize n)', insertText: 'write(${1:buf}, ${2:n})', returnType: 'ostream&', detail: 'Ghi n byte vào tệp' },
    { name: 'precision', kind: 'method', signature: 'precision(streamsize n)', insertText: 'precision(${1:6})', returnType: 'streamsize', detail: 'Đặt số chữ số thập phân' },
    { name: 'fail', kind: 'method', signature: 'fail()', insertText: 'fail()', returnType: 'bool', detail: 'Kiểm tra lỗi ghi tệp' },
    { name: 'good', kind: 'method', signature: 'good()', insertText: 'good()', returnType: 'bool', detail: 'Kiểm tra luồng ghi hợp lệ' },
    { name: 'clear', kind: 'method', signature: 'clear()', insertText: 'clear()', returnType: 'void', detail: 'Xóa cờ lỗi' },
    { name: 'seekp', kind: 'method', signature: 'seekp(pos)', insertText: 'seekp(${1:0})', returnType: 'ostream&', detail: 'Di chuyển con trỏ ghi tệp' },
    { name: 'tellp', kind: 'method', signature: 'tellp()', insertText: 'tellp()', returnType: 'streampos', detail: 'Lấy vị trí con trỏ ghi' }
  ],

  stringstream: [
    { name: 'str', kind: 'method', signature: 'str(const string& new_str?)', insertText: 'str()', returnType: 'string', detail: 'Lấy hoặc đặt lại nội dung chuỗi của stringstream', params: [{ label: 'new_str', doc: 'Chuỗi mới (tùy chọn)' }] },
    { name: 'clear', kind: 'method', signature: 'clear()', insertText: 'clear()', returnType: 'void', detail: 'Xóa cờ EOF/lỗi để tái sử dụng stringstream' },
    { name: 'eof', kind: 'method', signature: 'eof()', insertText: 'eof()', returnType: 'bool', detail: 'Kiểm tra đã đọc hết chuỗi chưa' },
    { name: 'fail', kind: 'method', signature: 'fail()', insertText: 'fail()', returnType: 'bool', detail: 'Kiểm tra lỗi phân tích' },
    { name: 'good', kind: 'method', signature: 'good()', insertText: 'good()', returnType: 'bool', detail: 'Kiểm tra luồng còn đọc được' },
    { name: 'get', kind: 'method', signature: 'get(char& c)', insertText: 'get(${1:c})', returnType: 'istream&', detail: 'Đọc 1 ký tự' },
    { name: 'getline', kind: 'method', signature: 'getline(char* s, streamsize n)', insertText: 'getline(${1:buf}, ${2:n})', returnType: 'istream&', detail: 'Đọc tới dấu phân tách' },
    { name: 'ignore', kind: 'method', signature: 'ignore(count = 1)', insertText: 'ignore()', returnType: 'istream&', detail: 'Bỏ qua ký tự' },
    { name: 'peek', kind: 'method', signature: 'peek()', insertText: 'peek()', returnType: 'int', detail: 'Xem trước ký tự kế tiếp' },
    { name: 'flush', kind: 'method', signature: 'flush()', insertText: 'flush()', returnType: 'ostream&', detail: 'Xả bộ đệm' },
    { name: 'precision', kind: 'method', signature: 'precision(streamsize n)', insertText: 'precision(${1:6})', returnType: 'streamsize', detail: 'Đặt độ chính xác số thực' }
  ]
};

// ─── C++17 Global Functions Catalog (41+ CP Functions) ──────────────────────

export const STL_GLOBAL_FUNCTIONS: CppFunctionSignatureDef[] = [
  {
    name: 'sort',
    signature: 'void sort(RandomIt first, RandomIt last, Compare comp?)',
    insertText: 'sort(${1:v.begin()}, ${2:v.end()})',
    returnType: 'void',
    header: 'algorithm',
    detail: 'Sắp xếp đoạn [first, last) theo thứ tự tăng dần hoặc bộ so sánh comp',
    complexity: 'O(N log N)',
    params: [
      { label: 'RandomIt first', doc: 'Iterator/con trỏ bắt đầu đoạn cần sắp xếp' },
      { label: 'RandomIt last', doc: 'Iterator/con trỏ kết thúc (không bao gồm)' },
      { label: 'Compare comp?', doc: 'Hàm so sánh tùy chọn, vd greater<int>() hoặc lambda' }
    ]
  },
  {
    name: 'stable_sort',
    signature: 'void stable_sort(RandomIt first, RandomIt last, Compare comp?)',
    insertText: 'stable_sort(${1:v.begin()}, ${2:v.end()})',
    returnType: 'void',
    header: 'algorithm',
    detail: 'Sắp xếp ổn định (giữ nguyên thứ tự tương đối của các phần tử bằng nhau)',
    complexity: 'O(N log N)',
    params: [
      { label: 'RandomIt first', doc: 'Iterator bắt đầu' },
      { label: 'RandomIt last', doc: 'Iterator kết thúc' },
      { label: 'Compare comp?', doc: 'Hàm so sánh tùy chọn' }
    ]
  },
  {
    name: 'lower_bound',
    signature: 'ForwardIt lower_bound(ForwardIt first, ForwardIt last, const T& val, Compare comp?)',
    insertText: 'lower_bound(${1:v.begin()}, ${2:v.end()}, ${3:val})',
    returnType: 'ForwardIt',
    header: 'algorithm',
    detail: 'Tìm nhị phân iterator tới phần tử đầu tiên >= val trên dãy đã sắp xếp',
    complexity: 'O(log N)',
    params: [
      { label: 'ForwardIt first', doc: 'Iterator đầu dãy đã sắp xếp' },
      { label: 'ForwardIt last', doc: 'Iterator cuối dãy' },
      { label: 'const T& val', doc: 'Giá trị cần tìm kiếm' },
      { label: 'Compare comp?', doc: 'Hàm so sánh tùy chọn' }
    ]
  },
  {
    name: 'upper_bound',
    signature: 'ForwardIt upper_bound(ForwardIt first, ForwardIt last, const T& val, Compare comp?)',
    insertText: 'upper_bound(${1:v.begin()}, ${2:v.end()}, ${3:val})',
    returnType: 'ForwardIt',
    header: 'algorithm',
    detail: 'Tìm nhị phân iterator tới phần tử đầu tiên > val trên dãy đã sắp xếp',
    complexity: 'O(log N)',
    params: [
      { label: 'ForwardIt first', doc: 'Iterator đầu dãy đã sắp xếp' },
      { label: 'ForwardIt last', doc: 'Iterator cuối dãy' },
      { label: 'const T& val', doc: 'Giá trị cần tìm kiếm' },
      { label: 'Compare comp?', doc: 'Hàm so sánh tùy chọn' }
    ]
  },
  {
    name: 'binary_search',
    signature: 'bool binary_search(ForwardIt first, ForwardIt last, const T& val)',
    insertText: 'binary_search(${1:v.begin()}, ${2:v.end()}, ${3:val})',
    returnType: 'bool',
    header: 'algorithm',
    detail: 'Kiểm tra val có tồn tại trong dãy đã sắp xếp [first, last) không',
    complexity: 'O(log N)',
    params: [
      { label: 'ForwardIt first', doc: 'Iterator đầu dãy' },
      { label: 'ForwardIt last', doc: 'Iterator cuối dãy' },
      { label: 'const T& val', doc: 'Giá trị cần kiểm tra' }
    ]
  },
  {
    name: 'reverse',
    signature: 'void reverse(BidirIt first, BidirIt last)',
    insertText: 'reverse(${1:v.begin()}, ${2:v.end()})',
    returnType: 'void',
    header: 'algorithm',
    detail: 'Đảo ngược thứ tự các phần tử trong đoạn [first, last)',
    complexity: 'O(N)',
    params: [
      { label: 'BidirIt first', doc: 'Iterator bắt đầu' },
      { label: 'BidirIt last', doc: 'Iterator kết thúc' }
    ]
  },
  {
    name: 'next_permutation',
    signature: 'bool next_permutation(BidirIt first, BidirIt last)',
    insertText: 'next_permutation(${1:v.begin()}, ${2:v.end()})',
    returnType: 'bool',
    header: 'algorithm',
    detail: 'Sinh hoán vị từ điển kế tiếp của đoạn [first, last); trả về false nếu đã là cuối cùng',
    complexity: 'O(N)',
    params: [
      { label: 'BidirIt first', doc: 'Iterator bắt đầu' },
      { label: 'BidirIt last', doc: 'Iterator kết thúc' }
    ]
  },
  {
    name: 'prev_permutation',
    signature: 'bool prev_permutation(BidirIt first, BidirIt last)',
    insertText: 'prev_permutation(${1:v.begin()}, ${2:v.end()})',
    returnType: 'bool',
    header: 'algorithm',
    detail: 'Sinh hoán vị từ điển liền trước của đoạn [first, last)',
    complexity: 'O(N)',
    params: [
      { label: 'BidirIt first', doc: 'Iterator bắt đầu' },
      { label: 'BidirIt last', doc: 'Iterator kết thúc' }
    ]
  },
  {
    name: 'unique',
    signature: 'ForwardIt unique(ForwardIt first, ForwardIt last)',
    insertText: 'unique(${1:v.begin()}, ${2:v.end()})',
    returnType: 'ForwardIt',
    header: 'algorithm',
    detail: 'Dồn phần tử trùng liên tiếp về cuối và trả về iterator cuối mới (thường dùng sau sort)',
    complexity: 'O(N)',
    params: [
      { label: 'ForwardIt first', doc: 'Iterator bắt đầu' },
      { label: 'ForwardIt last', doc: 'Iterator kết thúc' }
    ]
  },
  {
    name: 'fill',
    signature: 'void fill(ForwardIt first, ForwardIt last, const T& val)',
    insertText: 'fill(${1:v.begin()}, ${2:v.end()}, ${3:val})',
    returnType: 'void',
    header: 'algorithm',
    detail: 'Gán tất cả phần tử trong [first, last) bằng val',
    complexity: 'O(N)',
    params: [
      { label: 'ForwardIt first', doc: 'Iterator bắt đầu' },
      { label: 'ForwardIt last', doc: 'Iterator kết thúc' },
      { label: 'const T& val', doc: 'Giá trị cần gán' }
    ]
  },
  {
    name: 'memset',
    signature: 'void* memset(void* dest, int ch, size_t count)',
    insertText: 'memset(${1:arr}, ${2:0}, sizeof(${1:arr}))',
    returnType: 'void*',
    header: 'cstring',
    detail: 'Gán từng byte của vùng nhớ thành ch (an toàn nhất với 0, -1, 0x3f)',
    complexity: 'O(bytes)',
    params: [
      { label: 'void* dest', doc: 'Con trỏ mảng/vùng nhớ đích' },
      { label: 'int ch', doc: 'Giá trị mỗi byte (0, -1, 0x3f)' },
      { label: 'size_t count', doc: 'Số byte cần gán (vd sizeof(arr))' }
    ]
  },
  {
    name: 'max',
    signature: 'const T& max(const T& a, const T& b)',
    insertText: 'max(${1:a}, ${2:b})',
    returnType: 'const T&',
    header: 'algorithm',
    detail: 'Trả về giá trị lớn hơn giữa a và b (hoặc max({a, b, c}))',
    complexity: 'O(1)',
    params: [
      { label: 'const T& a', doc: 'Giá trị thứ nhất' },
      { label: 'const T& b', doc: 'Giá trị thứ hai (phải cùng kiểu với a)' }
    ]
  },
  {
    name: 'min',
    signature: 'const T& min(const T& a, const T& b)',
    insertText: 'min(${1:a}, ${2:b})',
    returnType: 'const T&',
    header: 'algorithm',
    detail: 'Trả về giá trị nhỏ hơn giữa a và b (hoặc min({a, b, c}))',
    complexity: 'O(1)',
    params: [
      { label: 'const T& a', doc: 'Giá trị thứ nhất' },
      { label: 'const T& b', doc: 'Giá trị thứ hai (phải cùng kiểu với a)' }
    ]
  },
  {
    name: 'max_element',
    signature: 'ForwardIt max_element(ForwardIt first, ForwardIt last)',
    insertText: 'max_element(${1:v.begin()}, ${2:v.end()})',
    returnType: 'ForwardIt',
    header: 'algorithm',
    detail: 'Trả về iterator tới phần tử lớn nhất trong [first, last)',
    complexity: 'O(N)',
    params: [
      { label: 'ForwardIt first', doc: 'Iterator đầu' },
      { label: 'ForwardIt last', doc: 'Iterator cuối' }
    ]
  },
  {
    name: 'min_element',
    signature: 'ForwardIt min_element(ForwardIt first, ForwardIt last)',
    insertText: 'min_element(${1:v.begin()}, ${2:v.end()})',
    returnType: 'ForwardIt',
    header: 'algorithm',
    detail: 'Trả về iterator tới phần tử nhỏ nhất trong [first, last)',
    complexity: 'O(N)',
    params: [
      { label: 'ForwardIt first', doc: 'Iterator đầu' },
      { label: 'ForwardIt last', doc: 'Iterator cuối' }
    ]
  },
  {
    name: 'accumulate',
    signature: 'T accumulate(InputIt first, InputIt last, T init)',
    insertText: 'accumulate(${1:v.begin()}, ${2:v.end()}, ${3:0LL})',
    returnType: 'T',
    header: 'numeric',
    detail: 'Tính tổng đoạn [first, last) bắt đầu từ init (dùng 0LL để tránh tràn int!)',
    complexity: 'O(N)',
    params: [
      { label: 'InputIt first', doc: 'Iterator đầu' },
      { label: 'InputIt last', doc: 'Iterator cuối' },
      { label: 'T init', doc: 'Giá trị khởi tạo (nên là 0LL cho tổng lớn)' }
    ]
  },
  {
    name: 'swap',
    signature: 'void swap(T& a, T& b)',
    insertText: 'swap(${1:a}, ${2:b})',
    returnType: 'void',
    header: 'utility',
    detail: 'Hoán đổi giá trị của a và b',
    complexity: 'O(1)',
    params: [
      { label: 'T& a', doc: 'Biến thứ nhất' },
      { label: 'T& b', doc: 'Biến thứ hai' }
    ]
  },
  {
    name: 'gcd',
    signature: 'constexpr common_type_t<M, N> gcd(M a, N b)',
    insertText: 'gcd(${1:a}, ${2:b})',
    returnType: 'long long',
    header: 'numeric',
    detail: 'Ước chung lớn nhất (C++17 std::gcd)',
    complexity: 'O(log min(a, b))',
    params: [
      { label: 'M a', doc: 'Số nguyên thứ nhất' },
      { label: 'N b', doc: 'Số nguyên thứ hai' }
    ]
  },
  {
    name: '__gcd',
    signature: 'T __gcd(T a, T b)',
    insertText: '__gcd(${1:a}, ${2:b})',
    returnType: 'T',
    header: 'algorithm',
    detail: 'Ước chung lớn nhất mở rộng của GCC',
    complexity: 'O(log min(a, b))',
    params: [
      { label: 'T a', doc: 'Số nguyên thứ nhất' },
      { label: 'T b', doc: 'Số nguyên thứ hai' }
    ]
  },
  {
    name: 'lcm',
    signature: 'constexpr common_type_t<M, N> lcm(M a, N b)',
    insertText: 'lcm(${1:a}, ${2:b})',
    returnType: 'long long',
    header: 'numeric',
    detail: 'Bội chung nhỏ nhất (C++17 std::lcm)',
    complexity: 'O(log min(a, b))',
    params: [
      { label: 'M a', doc: 'Số nguyên thứ nhất' },
      { label: 'N b', doc: 'Số nguyên thứ hai' }
    ]
  },
  {
    name: 'sqrt',
    signature: 'double sqrt(double x)',
    insertText: 'sqrt(${1:x})',
    returnType: 'double',
    header: 'cmath',
    detail: 'Căn bậc hai của x (với số nguyên lớn cần kiểm tra lại sai số làm tròn)',
    complexity: 'O(1)',
    params: [{ label: 'double x', doc: 'Số không âm cần khai căn' }]
  },
  {
    name: 'pow',
    signature: 'double pow(double base, double exp)',
    insertText: 'pow(${1:base}, ${2:exp})',
    returnType: 'double',
    header: 'cmath',
    detail: 'Tính lũy thừa số thực base^exp (với số nguyên lớn nên tự viết lũy thừa nhị phân)',
    complexity: 'O(1)',
    params: [
      { label: 'double base', doc: 'Cơ số' },
      { label: 'double exp', doc: 'Số mũ' }
    ]
  },
  {
    name: 'abs',
    signature: 'T abs(T x)',
    insertText: 'abs(${1:x})',
    returnType: 'T',
    header: 'cmath',
    detail: 'Giá trị tuyệt đối của x',
    complexity: 'O(1)',
    params: [{ label: 'T x', doc: 'Giá trị số nguyên hoặc số thực' }]
  },
  {
    name: 'ceil',
    signature: 'double ceil(double x)',
    insertText: 'ceil(${1:x})',
    returnType: 'double',
    header: 'cmath',
    detail: 'Làm tròn lên tới số nguyên gần nhất >= x',
    complexity: 'O(1)',
    params: [{ label: 'double x', doc: 'Giá trị số thực' }]
  },
  {
    name: 'floor',
    signature: 'double floor(double x)',
    insertText: 'floor(${1:x})',
    returnType: 'double',
    header: 'cmath',
    detail: 'Làm tròn xuống tới số nguyên gần nhất <= x',
    complexity: 'O(1)',
    params: [{ label: 'double x', doc: 'Giá trị số thực' }]
  },
  {
    name: 'log2',
    signature: 'double log2(double x)',
    insertText: 'log2(${1:x})',
    returnType: 'double',
    header: 'cmath',
    detail: 'Logarit cơ số 2 của x',
    complexity: 'O(1)',
    params: [{ label: 'double x', doc: 'Số dương x > 0' }]
  },
  {
    name: 'stoi',
    signature: 'int stoi(const string& str, size_t* pos = nullptr, int base = 10)',
    insertText: 'stoi(${1:str})',
    returnType: 'int',
    header: 'string',
    detail: 'Chuyển chuỗi sang int 32-bit',
    complexity: 'O(N)',
    params: [
      { label: 'const string& str', doc: 'Chuỗi số cần chuyển' },
      { label: 'size_t* pos?', doc: 'Vị trí ký tự dừng (tùy chọn)' },
      { label: 'int base?', doc: 'Hệ cơ số (mặc định 10)' }
    ]
  },
  {
    name: 'stoll',
    signature: 'long long stoll(const string& str, size_t* pos = nullptr, int base = 10)',
    insertText: 'stoll(${1:str})',
    returnType: 'long long',
    header: 'string',
    detail: 'Chuyển chuỗi sang long long 64-bit',
    complexity: 'O(N)',
    params: [
      { label: 'const string& str', doc: 'Chuỗi số cần chuyển' },
      { label: 'size_t* pos?', doc: 'Vị trí ký tự dừng (tùy chọn)' },
      { label: 'int base?', doc: 'Hệ cơ số (mặc định 10)' }
    ]
  },
  {
    name: 'to_string',
    signature: 'string to_string(T val)',
    insertText: 'to_string(${1:val})',
    returnType: 'string',
    header: 'string',
    detail: 'Chuyển số nguyên/số thực sang std::string',
    complexity: 'O(digits)',
    params: [{ label: 'T val', doc: 'Giá trị số cần chuyển' }]
  },
  {
    name: 'getline',
    signature: 'istream& getline(istream& is, string& str, char delim = \'\\n\')',
    insertText: 'getline(${1:cin}, ${2:s})',
    returnType: 'istream&',
    header: 'string',
    detail: 'Đọc cả dòng văn bản (bao gồm khoảng trắng) vào std::string',
    complexity: 'O(N)',
    params: [
      { label: 'istream& is', doc: 'Luồng nhập (vd cin hoặc stringstream)' },
      { label: 'string& str', doc: 'Chuỗi đích lưu dòng đọc được' },
      { label: 'char delim?', doc: 'Ký tự kết thúc (mặc định \\n)' }
    ]
  },
  {
    name: 'printf',
    signature: 'int printf(const char* format, ...)',
    insertText: 'printf("${1:%d\\n}", ${2:x})',
    returnType: 'int',
    header: 'cstdio',
    detail: 'In định dạng kiểu C (%d, %lld, %.6lf, %s)',
    params: [
      { label: 'const char* format', doc: 'Chuỗi định dạng' },
      { label: '...', doc: 'Các đối số tương ứng' }
    ]
  },
  {
    name: 'scanf',
    signature: 'int scanf(const char* format, ...)',
    insertText: 'scanf("${1:%d}", &${2:x})',
    returnType: 'int',
    header: 'cstdio',
    detail: 'Đọc định dạng kiểu C (nhớ truyền địa chỉ &x)',
    params: [
      { label: 'const char* format', doc: 'Chuỗi định dạng' },
      { label: '...', doc: 'Con trỏ tới biến nhận dữ liệu' }
    ]
  },
  {
    name: 'freopen',
    signature: 'FILE* freopen(const char* filename, const char* mode, FILE* stream)',
    insertText: 'freopen("${1:input.inp}", "${2:r}", ${3:stdin})',
    returnType: 'FILE*',
    header: 'cstdio',
    detail: 'Chuyển hướng stdin/stdout sang đọc/ghi tệp (.inp / .out)',
    params: [
      { label: 'const char* filename', doc: 'Tên tệp (.inp hoặc .out)' },
      { label: 'const char* mode', doc: '"r" để đọc, "w" để ghi' },
      { label: 'FILE* stream', doc: 'stdin hoặc stdout' }
    ]
  },
  {
    name: 'make_pair',
    signature: 'pair<T1, T2> make_pair(T1&& a, T2&& b)',
    insertText: 'make_pair(${1:a}, ${2:b})',
    returnType: 'pair',
    header: 'utility',
    detail: 'Tạo đối tượng std::pair<T1, T2>',
    complexity: 'O(1)',
    params: [
      { label: 'T1&& a', doc: 'Giá trị first' },
      { label: 'T2&& b', doc: 'Giá trị second' }
    ]
  },
  {
    name: 'make_tuple',
    signature: 'tuple<Types...> make_tuple(Types&&... args)',
    insertText: 'make_tuple(${1:a}, ${2:b}, ${3:c})',
    returnType: 'tuple',
    header: 'tuple',
    detail: 'Tạo đối tượng std::tuple từ nhiều giá trị',
    complexity: 'O(1)',
    params: [{ label: 'Types&&... args', doc: 'Danh sách phần tử của tuple' }]
  },
  {
    name: 'shuffle',
    signature: 'void shuffle(RandomIt first, RandomIt last, URBG&& g)',
    insertText: 'shuffle(${1:v.begin()}, ${2:v.end()}, ${3:rng})',
    returnType: 'void',
    header: 'algorithm',
    detail: 'Trộn ngẫu nhiên đều đoạn [first, last) với bộ sinh mt19937 / mt19937_64',
    complexity: 'O(N)',
    params: [
      { label: 'RandomIt first', doc: 'Iterator đầu' },
      { label: 'RandomIt last', doc: 'Iterator cuối' },
      { label: 'URBG&& g', doc: 'Bộ sinh ngẫu nhiên (vd mt19937_64 rng)' }
    ]
  },
  {
    name: 'iota',
    signature: 'void iota(ForwardIt first, ForwardIt last, T value)',
    insertText: 'iota(${1:v.begin()}, ${2:v.end()}, ${3:1})',
    returnType: 'void',
    header: 'numeric',
    detail: 'Điền dãy tăng dần liên tiếp value, value+1, value+2, ...',
    complexity: 'O(N)',
    params: [
      { label: 'ForwardIt first', doc: 'Iterator đầu' },
      { label: 'ForwardIt last', doc: 'Iterator cuối' },
      { label: 'T value', doc: 'Giá trị khởi đầu' }
    ]
  },
  {
    name: 'uniform_int_distribution',
    signature: 'uniform_int_distribution<IntType>(IntType a, IntType b)',
    insertText: 'uniform_int_distribution<${1:long long}>(${2:l}, ${3:r})',
    returnType: 'uniform_int_distribution',
    header: 'random',
    detail: 'Phân phối nguyên đều trong đoạn [a, b] dùng với mt19937 / mt19937_64',
    complexity: 'O(1)',
    params: [
      { label: 'IntType a', doc: 'Cận dưới (bao gồm)' },
      { label: 'IntType b', doc: 'Cận trên (bao gồm)' }
    ]
  },
  {
    name: '__builtin_popcount',
    signature: 'int __builtin_popcount(unsigned int x)',
    insertText: '__builtin_popcount(${1:x})',
    returnType: 'int',
    header: 'bits/stdc++.h',
    detail: 'Đếm số bit 1 trong số nguyên 32-bit không dấu (GCC builtin)',
    complexity: 'O(1)',
    params: [{ label: 'unsigned int x', doc: 'Số nguyên 32-bit' }]
  },
  {
    name: '__builtin_popcountll',
    signature: 'int __builtin_popcountll(unsigned long long x)',
    insertText: '__builtin_popcountll(${1:x})',
    returnType: 'int',
    header: 'bits/stdc++.h',
    detail: 'Đếm số bit 1 trong số nguyên 64-bit không dấu (GCC builtin)',
    complexity: 'O(1)',
    params: [{ label: 'unsigned long long x', doc: 'Số nguyên 64-bit' }]
  },
  {
    name: 'nth_element',
    signature: 'void nth_element(RandomIt first, RandomIt nth, RandomIt last)',
    insertText: 'nth_element(${1:v.begin()}, ${2:v.begin() + k}, ${3:v.end()})',
    returnType: 'void',
    header: 'algorithm',
    detail: 'Đưa phần tử nhỏ thứ k về đúng vị trí nth và phân hoạch nhỏ hơn/lớn hơn hai bên',
    complexity: 'O(N) trung bình',
    params: [
      { label: 'RandomIt first', doc: 'Iterator bắt đầu' },
      { label: 'RandomIt nth', doc: 'Iterator vị trí thứ k cần xác định' },
      { label: 'RandomIt last', doc: 'Iterator kết thúc' }
    ]
  },
  {
    name: 'minmax',
    signature: 'pair<const T&, const T&> minmax(const T& a, const T& b)',
    insertText: 'minmax(${1:a}, ${2:b})',
    returnType: 'pair<T, T>',
    header: 'algorithm',
    detail: 'Trả về cặp pair{min(a, b), max(a, b)} trong một lần so sánh (hỗ trợ auto [lo, hi] = minmax(a, b))',
    complexity: 'O(1)',
    params: [
      { label: 'const T& a', doc: 'Giá trị thứ nhất' },
      { label: 'const T& b', doc: 'Giá trị thứ hai' }
    ]
  },
  {
    name: 'partial_sum',
    signature: 'OutputIt partial_sum(InputIt first, InputIt last, OutputIt d_first)',
    insertText: 'partial_sum(${1:a.begin()}, ${2:a.end()}, ${3:pref.begin()})',
    returnType: 'OutputIt',
    header: 'numeric',
    detail: 'Tính mảng cộng dồn (Prefix Sum) từ đoạn [first, last) ghi vào d_first',
    complexity: 'O(N)',
    params: [
      { label: 'InputIt first', doc: 'Iterator đầu mảng nguồn' },
      { label: 'InputIt last', doc: 'Iterator cuối mảng nguồn' },
      { label: 'OutputIt d_first', doc: 'Iterator đầu mảng đích lưu prefix sum' }
    ]
  },
  {
    name: 'setprecision',
    signature: '/*unspecified*/ setprecision(int n)',
    insertText: 'setprecision(${1:6})',
    returnType: 'unspecified',
    header: 'iomanip',
    detail: 'Đặt số chữ số thập phân hiển thị khi xuất số thực (thường dùng kèm fixed)',
    complexity: 'O(1)',
    params: [{ label: 'int n', doc: 'Số chữ số hiển thị (sau dấu phẩy nếu dùng kèm fixed)' }]
  },
  {
    name: 'fixed',
    signature: 'ios_base& fixed(ios_base& str)',
    insertText: 'fixed',
    returnType: 'ios_base&',
    header: 'ios',
    detail: 'Manipulator định dạng xuất số thực ở dạng thập phân cố định (vd cout << fixed << setprecision(6) << x)',
    complexity: 'O(1)',
    params: []
  },
  {
    name: '__builtin_clz',
    signature: 'int __builtin_clz(unsigned int x)',
    insertText: '__builtin_clz(${1:x})',
    returnType: 'int',
    header: 'bits/stdc++.h',
    detail: 'Đếm số bit 0 dẫn đầu (Leading Zeros) của số 32-bit khác 0 (31 - clz = floor(log2(x)))',
    complexity: 'O(1)',
    params: [{ label: 'unsigned int x', doc: 'Số nguyên dương khác 0 (x == 0 là UB!)' }]
  },
  {
    name: '__builtin_clzll',
    signature: 'int __builtin_clzll(unsigned long long x)',
    insertText: '__builtin_clzll(${1:x})',
    returnType: 'int',
    header: 'bits/stdc++.h',
    detail: 'Đếm số bit 0 dẫn đầu (Leading Zeros) của số 64-bit khác 0 (63 - clzll = floor(log2(x)))',
    complexity: 'O(1)',
    params: [{ label: 'unsigned long long x', doc: 'Số nguyên 64-bit dương khác 0 (x == 0 là UB!)' }]
  },
  {
    name: '__builtin_ctz',
    signature: 'int __builtin_ctz(unsigned int x)',
    insertText: '__builtin_ctz(${1:x})',
    returnType: 'int',
    header: 'bits/stdc++.h',
    detail: 'Đếm số bit 0 tận cùng (Trailing Zeros) của số 32-bit khác 0',
    complexity: 'O(1)',
    params: [{ label: 'unsigned int x', doc: 'Số nguyên dương khác 0 (x == 0 là UB!)' }]
  },
  {
    name: '__builtin_ctzll',
    signature: 'int __builtin_ctzll(unsigned long long x)',
    insertText: '__builtin_ctzll(${1:x})',
    returnType: 'int',
    header: 'bits/stdc++.h',
    detail: 'Đếm số bit 0 tận cùng (Trailing Zeros) của số 64-bit khác 0',
    complexity: 'O(1)',
    params: [{ label: 'unsigned long long x', doc: 'Số nguyên 64-bit dương khác 0 (x == 0 là UB!)' }]
  }
];

const STL_GLOBAL_MAP = new Map<string, CppFunctionSignatureDef>(
  STL_GLOBAL_FUNCTIONS.map((f) => [f.name, f])
);

const CONTROL_AND_NON_TYPE_KEYWORDS = new Set([
  'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default', 'break', 'continue',
  'return', 'goto', 'try', 'catch', 'throw', 'delete', 'new', 'sizeof', 'alignof',
  'decltype', 'typeid', 'static_assert', 'public', 'private', 'protected', 'friend',
  'namespace', 'using', 'typedef', 'template', 'typename', 'class', 'struct', 'enum',
  'union', 'operator', 'true', 'false', 'nullptr', 'this', 'co_return', 'co_yield',
  'co_await', 'asm', 'extern'
]);

const TYPE_QUALIFIERS = new Set([
  'const', 'constexpr', 'consteval', 'constinit', 'static', 'inline', 'volatile',
  'mutable', 'register', 'thread_local', 'extern', 'virtual', 'explicit',
  'struct', 'class', 'enum', 'typename'
]);

const PRIMITIVE_TYPE_MODIFIERS = new Set([
  'unsigned', 'signed', 'short', 'long'
]);

const PRIMITIVE_TYPE_WORDS = new Set([
  'int', 'long', 'short', 'char', 'double', 'float', 'bool', 'void', 'wchar_t', 'char16_t', 'char32_t'
]);

const CONSTRUCTOR_INIT_CONTAINERS = new Set([
  'vector', 'string', 'deque', 'list', 'set', 'multiset', 'unordered_set', 'map',
  'multimap', 'unordered_map', 'queue', 'priority_queue', 'stack', 'bitset', 'array',
  'pair', 'tuple', 'mt19937', 'mt19937_64', 'ifstream', 'ofstream', 'fstream',
  'stringstream', 'istringstream', 'ostringstream', 'uniform_int_distribution',
  'uniform_real_distribution', 'function'
]);

// ─── Comment & String Stripping (Preserves Exact 1-Based Line Numbers) ──────

/**
 * Strips C++ single-line comments, block comments, and string/char literals
 * while preserving every '\n' and exact character offsets so 1-based line numbers remain intact.
 */
export function stripCommentsAndStrings(code: string, options?: { keepStrings?: boolean }): string {
  const keepStrings = Boolean(options?.keepStrings);
  const len = code.length;
  const out: string[] = Array.from({ length: len });
  let i = 0;

  while (i < len) {
    const ch = code[i];
    const next = i + 1 < len ? code[i + 1] : '';

    // Single-line comment // ...
    if (ch === '/' && next === '/') {
      while (i < len && code[i] !== '\n') {
        out[i] = ' ';
        i++;
      }
      continue;
    }

    // Multi-line block comment /* ... */
    if (ch === '/' && next === '*') {
      out[i] = ' ';
      out[i + 1] = ' ';
      i += 2;
      while (i < len) {
        if (code[i] === '*' && i + 1 < len && code[i + 1] === '/') {
          out[i] = ' ';
          out[i + 1] = ' ';
          i += 2;
          break;
        }
        out[i] = code[i] === '\n' ? '\n' : ' ';
        i++;
      }
      continue;
    }

    // Raw string literal R"delim(...)delim"
    if (!keepStrings && ch === 'R' && next === '"') {
      const parenIdx = code.indexOf('(', i + 2);
      if (parenIdx !== -1 && parenIdx - (i + 2) <= 16) {
        const delim = code.slice(i + 2, parenIdx);
        const endToken = `)${delim}"`;
        const endIdx = code.indexOf(endToken, parenIdx + 1);
        const stop = endIdx === -1 ? len : endIdx + endToken.length;
        for (let k = i; k < stop; k++) {
          out[k] = code[k] === '\n' ? '\n' : ' ';
        }
        i = stop;
        continue;
      }
    }

    // Double-quoted or single-quoted literal
    if (!keepStrings && (ch === '"' || ch === '\'')) {
      const quote = ch;
      out[i] = ' ';
      i++;
      while (i < len) {
        if (code[i] === '\\' && i + 1 < len) {
          out[i] = code[i] === '\n' ? '\n' : ' ';
          out[i + 1] = code[i + 1] === '\n' ? '\n' : ' ';
          i += 2;
          continue;
        }
        const c = code[i];
        out[i] = c === '\n' ? '\n' : ' ';
        i++;
        if (c === quote) break;
      }
      continue;
    }

    out[i] = ch;
    i++;
  }

  return out.join('');
}

// ─── Line Index Utilities ───────────────────────────────────────────────────

function buildLineStarts(text: string): number[] {
  const starts = [0];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\n') starts.push(i + 1);
  }
  return starts;
}

function offsetToLine(lineStarts: number[], offset: number): number {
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
  return Math.max(1, hi + 1);
}

// ─── Balanced Delimiter & Type Parsing Helpers ──────────────────────────────

function findMatchingBrace(text: string, openIdx: number): number {
  let depth = 0;
  for (let i = openIdx; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function findMatchingParen(text: string, openIdx: number): number {
  let depth = 0;
  for (let i = openIdx; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function splitTopLevel(text: string, delimiter: string): string[] {
  const parts: string[] = [];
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
    else if (ch === delimiter && angle === 0 && paren === 0 && bracket === 0 && brace === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

function parseTemplateArgs(typeStr: string): { base: string; args: string[] } {
  const trimmed = typeStr.trim();
  const ltIdx = trimmed.indexOf('<');
  if (ltIdx === -1) return { base: trimmed, args: [] };

  let depth = 0;
  let gtIdx = -1;
  for (let i = ltIdx; i < trimmed.length; i++) {
    if (trimmed[i] === '<') depth++;
    else if (trimmed[i] === '>') {
      depth--;
      if (depth === 0) {
        gtIdx = i;
        break;
      }
    }
  }
  if (gtIdx === -1) return { base: trimmed.slice(0, ltIdx).trim(), args: [] };

  const base = trimmed.slice(0, ltIdx).trim();
  const inner = trimmed.slice(ltIdx + 1, gtIdx).trim();
  const args = inner ? splitTopLevel(inner, ',').map((s) => s.trim()).filter(Boolean) : [];
  return { base, args };
}

function normalizeBaseTypeName(rawBase: string): string {
  let s = rawBase.trim();
  // Strip leading qualifiers like const, static, mutable, struct, class, typename
  let changed = true;
  while (changed) {
    changed = false;
    const m = s.match(/^(const|constexpr|static|inline|volatile|mutable|register|thread_local|extern|struct|class|enum|typename)\s+(.*)$/);
    if (m) {
      s = m[2].trim();
      changed = true;
    }
  }
  // Strip trailing const/volatile/&/*
  s = s.replace(/\s*(const|volatile)\s*$/g, '').trim();
  // Strip std:: prefix
  if (s.startsWith('std::')) s = s.slice(5);
  return s.trim();
}

export function parseTypeDescriptor(
  rawType: string,
  extraPointerDepth = 0,
  arrayDimensions = 0
): {
  fullType: string;
  baseType: string;
  templateArgs: string[];
  pointerDepth: number;
  arrayDimensions: number;
  isConst: boolean;
} {
  let cleaned = rawType.replace(/\s+/g, ' ').trim();
  const isConst = /\bconst\b/.test(cleaned);

  // Strip trailing references & count pointers
  let pointerDepth = extraPointerDepth;
  let core = cleaned;
  let stripped = true;
  while (stripped) {
    stripped = false;
    core = core.trim();
    if (core.endsWith('&&')) {
      core = core.slice(0, -2).trim();
      stripped = true;
    } else if (core.endsWith('&')) {
      core = core.slice(0, -1).trim();
      stripped = true;
    } else if (core.endsWith('*')) {
      pointerDepth++;
      core = core.slice(0, -1).trim();
      stripped = true;
    } else if (/\s+const$/.test(core)) {
      core = core.replace(/\s+const$/, '').trim();
      stripped = true;
    }
  }

  // Strip leading qualifiers except signed/unsigned/long/short when part of primitives
  core = core.replace(/^(const|constexpr|static|inline|volatile|mutable|register|thread_local|extern|struct|class|typename)\s+/g, '');
  let again = true;
  while (again) {
    again = false;
    const next = core.replace(/^(const|constexpr|static|inline|volatile|mutable|register|thread_local|extern|struct|class|typename)\s+/, '');
    if (next !== core) {
      core = next;
      again = true;
    }
  }

  const { base, args } = parseTemplateArgs(core);
  const baseType = normalizeBaseTypeName(base);

  const ptrStr = '*'.repeat(pointerDepth);
  const arrStr = '[]'.repeat(arrayDimensions);
  const displayCore = args.length > 0 ? `${baseType}<${args.join(', ')}>` : baseType;
  const fullType = `${displayCore}${ptrStr}${arrStr}`;

  return {
    fullType,
    baseType,
    templateArgs: args,
    pointerDepth,
    arrayDimensions,
    isConst
  };
}

function splitTypeAndDeclarators(stmt: string): { typePart: string; declaratorsPart: string } | null {
  const s = stmt.trim();
  if (!s) return null;

  // Walk tokens at top level to find where the base type ends and the first declarator begins.
  // Examples:
  //   "const long long MOD = 1e9 + 7"
  //   "vector<pair<int, int>> adj[N], rev[N]"
  //   "Node* left, *right"
  //   "unsigned long long ans = 0"
  //   "int a, b, c"
  //   "mt19937_64 rng(42)"
  let i = 0;
  const n = s.length;
  let lastTypeEnd = -1;
  let tokenCount = 0;

  while (i < n) {
    while (i < n && /\s/.test(s[i])) i++;
    if (i >= n) break;

    const start = i;
    if (/[A-Za-z_]/.test(s[i])) {
      while (i < n && /[A-Za-z0-9_:]/.test(s[i])) i++;
      const tok = s.slice(start, i);

      // Reject statements starting with non-type keywords
      if (tokenCount === 0 && CONTROL_AND_NON_TYPE_KEYWORDS.has(tok)) {
        return null;
      }

      // Skip optional template arguments right after type identifier: vector<...>
      let k = i;
      while (k < n && /\s/.test(s[k])) k++;
      if (k < n && s[k] === '<') {
        let depth = 0;
        let j = k;
        let balanced = false;
        while (j < n) {
          if (s[j] === '<') depth++;
          else if (s[j] === '>') {
            depth--;
            if (depth === 0) {
              j++;
              balanced = true;
              break;
            }
          } else if (s[j] === ';' || s[j] === '{' || s[j] === '}') {
            break;
          }
          j++;
        }
        if (balanced) {
          lastTypeEnd = j;
          // Consume optional trailing const/volatile after template
          let m = j;
          while (m < n && /\s/.test(s[m])) m++;
          if (s.slice(m).startsWith('const') && !/[A-Za-z0-9_]/.test(s[m + 5] || '')) {
            m += 5;
            lastTypeEnd = m;
          }
          i = lastTypeEnd;
          tokenCount++;
          break;
        }
      }

      tokenCount++;
      if (TYPE_QUALIFIERS.has(tok)) {
        lastTypeEnd = i;
        continue;
      }

      // Primitive multi-word types like "long long", "unsigned long long", "long double", "unsigned int"
      lastTypeEnd = i;
      let peek = i;
      while (peek < n && /\s/.test(s[peek])) peek++;
      if (peek < n && /[A-Za-z_]/.test(s[peek])) {
        let pEnd = peek;
        while (pEnd < n && /[A-Za-z0-9_]/.test(s[pEnd])) pEnd++;
        const nextTok = s.slice(peek, pEnd);
        if (
          (PRIMITIVE_TYPE_MODIFIERS.has(tok) && (PRIMITIVE_TYPE_WORDS.has(nextTok) || PRIMITIVE_TYPE_MODIFIERS.has(nextTok))) ||
          nextTok === 'const' ||
          nextTok === 'volatile'
        ) {
          continue;
        }
      }
      break;
    } else {
      return null;
    }
  }

  if (lastTypeEnd === -1) return null;
  const typePart = s.slice(0, lastTypeEnd).trim();
  const declaratorsPart = s.slice(lastTypeEnd).trim();
  if (!typePart || !declaratorsPart) return null;

  // Reject expression statements like "cout << x" or "x += 1" or "fn(a, b)"
  if (/^(<<|>>|=|\+=|-=|\*=|\/=|%=|&=|\|=|\^=|\+\+|--|\.|->|\()/.test(declaratorsPart)) {
    return null;
  }

  return { typePart, declaratorsPart };
}

function parseVariableDeclarationsFromStatement(
  stmt: string,
  line: number,
  scope: 'global' | 'local' | 'param',
  fileName?: string
): CppVariableSymbol[] {
  const split = splitTypeAndDeclarators(stmt);
  if (!split) return [];

  const { typePart, declaratorsPart } = split;
  const baseParsed = parseTypeDescriptor(typePart);
  if (!baseParsed.baseType || CONTROL_AND_NON_TYPE_KEYWORDS.has(baseParsed.baseType)) {
    return [];
  }

  // Split declarators by top-level commas: "a = 1, *b = nullptr, adj[N]"
  const rawDecls = splitTopLevel(declaratorsPart, ',');
  const results: CppVariableSymbol[] = [];

  for (const rawDecl of rawDecls) {
    let d = rawDecl.trim();
    if (!d) continue;

    // Strip initializer "= ..." or "{ ... }" or "( ... )"
    // First count leading * / & on this declarator
    let extraPtr = 0;
    while (d.startsWith('*') || d.startsWith('&') || d.startsWith('const ')) {
      if (d.startsWith('*')) {
        extraPtr++;
        d = d.slice(1).trim();
      } else if (d.startsWith('&&')) {
        d = d.slice(2).trim();
      } else if (d.startsWith('&')) {
        d = d.slice(1).trim();
      } else if (d.startsWith('const ')) {
        d = d.slice(6).trim();
      }
    }

    // Match variable identifier
    const nameMatch = d.match(/^([A-Za-z_][A-Za-z0-9_]*)(.*)$/s);
    if (!nameMatch) continue;

    const varName = nameMatch[1];
    if (CONTROL_AND_NON_TYPE_KEYWORDS.has(varName)) continue;

    const rest = nameMatch[2].trim();

    // Reject function prototype unless it's clearly a constructor-initialized container variable
    if (rest.startsWith('(')) {
      const closeIdx = findMatchingParen(rest, 0);
      if (closeIdx !== -1) {
        const afterParen = rest.slice(closeIdx + 1).trim();
        // If followed by const / noexcept / override / = 0 / ->, it's a function prototype
        if (/^(const|noexcept|override|final|->|=\s*0|=\s*default|=\s*delete)\b/.test(afterParen)) {
          continue;
        }
        const insideParen = rest.slice(1, closeIdx).trim();
        const isKnownCtorType = CONSTRUCTOR_INIT_CONTAINERS.has(baseParsed.baseType);
        const looksLikeParamList = looksLikeFunctionParameterList(insideParen);
        if (!isKnownCtorType && looksLikeParamList && insideParen.length > 0) {
          continue;
        }
        // Empty parens: `int foo();` is a function prototype, not a variable!
        if (insideParen.length === 0) {
          continue;
        }
      }
    }

    // Count array dimensions right after name: e.g. [N][M]
    let arrayDims = 0;
    let idx = 0;
    while (idx < rest.length) {
      while (idx < rest.length && /\s/.test(rest[idx])) idx++;
      if (rest[idx] === '[') {
        let depth = 0;
        while (idx < rest.length) {
          if (rest[idx] === '[') depth++;
          else if (rest[idx] === ']') {
            depth--;
            if (depth === 0) {
              idx++;
              arrayDims++;
              break;
            }
          }
          idx++;
        }
      } else {
        break;
      }
    }

    // After name and optional [...], remaining must be empty, or start with =, {, or (
    const tail = rest.slice(idx).trim();
    if (tail && !/^[=({]/.test(tail)) {
      continue;
    }

    const finalDesc = parseTypeDescriptor(typePart, extraPtr, arrayDims);
    results.push({
      name: varName,
      type: finalDesc.fullType,
      baseType: finalDesc.baseType,
      templateArgs: finalDesc.templateArgs,
      pointerDepth: finalDesc.pointerDepth,
      arrayDimensions: finalDesc.arrayDimensions,
      isConst: finalDesc.isConst,
      scope,
      line,
      fileName
    });
  }

  return results;
}

function looksLikeFunctionParameterList(inside: string): boolean {
  if (!inside) return true;
  if (inside === 'void') return true;
  const parts = splitTopLevel(inside, ',');
  for (const part of parts) {
    const p = part.trim();
    if (!p) return false;
    // Strip default value
    const beforeEq = splitTopLevel(p, '=')[0].trim();
    // If it contains literals/operators like 0, 1e9, a + b, chrono::...::now() -> expression, not param
    if (/^[0-9'"]/.test(beforeEq) || /[+\-/%()]/.test(beforeEq)) {
      return false;
    }
    // Must have at least a type and optional name, e.g. "int a" or "const vector<int>& v"
    const split = splitTypeAndDeclarators(beforeEq);
    if (!split) return false;
  }
  return true;
}

function parseFunctionParams(paramsStr: string, line: number, fileName?: string): {
  paramList: CppFunctionParam[];
  paramVars: CppVariableSymbol[];
} {
  const trimmed = paramsStr.trim();
  if (!trimmed || trimmed === 'void') {
    return { paramList: [], paramVars: [] };
  }

  const parts = splitTopLevel(trimmed, ',');
  const paramList: CppFunctionParam[] = [];
  const paramVars: CppVariableSymbol[] = [];

  for (const rawPart of parts) {
    const label = rawPart.replace(/\s+/g, ' ').trim();
    if (!label) continue;
    const beforeEq = splitTopLevel(label, '=')[0].trim();
    const vars = parseVariableDeclarationsFromStatement(beforeEq, line, 'param', fileName);
    if (vars.length > 0) {
      const v = vars[0];
      paramList.push({ label, type: v.type, name: v.name });
      paramVars.push(v);
    } else {
      paramList.push({ label, type: beforeEq, name: '' });
    }
  }

  return { paramList, paramVars };
}

function parseStructBody(
  body: string,
  bodyStartOffset: number,
  structName: string,
  lineStarts: number[],
  fileName?: string
): { fields: CppStructMember[]; methods: CppStructMember[] } {
  const fields: CppStructMember[] = [];
  const methods: CppStructMember[] = [];

  let i = 0;
  const len = body.length;

  while (i < len) {
    while (i < len && /\s/.test(body[i])) i++;
    if (i >= len) break;

    // Skip access specifiers: public:, private:, protected:
    const accessMatch = body.slice(i).match(/^(public|private|protected)\s*:/);
    if (accessMatch) {
      i += accessMatch[0].length;
      continue;
    }

    // Skip preprocessor directives inside struct
    if (body[i] === '#') {
      const nl = body.indexOf('\n', i);
      i = nl === -1 ? len : nl + 1;
      continue;
    }

    const stmtStart = i;
    let angle = 0;
    let paren = 0;
    let seenEquals = false;
    let foundEnd = -1;
    let endChar = '';

    while (i < len) {
      const ch = body[i];
      if (ch === '(') paren++;
      else if (ch === ')' && paren > 0) paren--;
      else if (ch === '=' && paren === 0 && angle === 0 && body[i - 1] !== '=' && body[i + 1] !== '=' && body[i - 1] !== '!' && body[i - 1] !== '<' && body[i - 1] !== '>') {
        seenEquals = true;
      } else if (
        ch === '<' &&
        paren === 0 &&
        !seenEquals &&
        body[i + 1] !== '<' &&
        body[i + 1] !== '=' &&
        body[i - 1] !== '<' &&
        !/\boperator\s*$/.test(body.slice(stmtStart, i))
      ) {
        angle++;
      } else if (ch === '>' && angle > 0 && body[i - 1] !== '-') {
        angle--;
      } else if (angle === 0 && paren === 0 && (ch === ';' || ch === '{')) {
        foundEnd = i;
        endChar = ch;
        break;
      }
      i++;
    }

    if (foundEnd === -1) break;

    const header = body.slice(stmtStart, foundEnd).replace(/\s+/g, ' ').trim();
    const line = offsetToLine(lineStarts, bodyStartOffset + stmtStart);

    if (endChar === '{') {
      const closeBrace = findMatchingBrace(body, foundEnd);
      i = closeBrace === -1 ? len : closeBrace + 1;
      // Skip optional trailing ';' after inline method/nested struct
      while (i < len && /\s/.test(body[i])) i++;
      if (i < len && body[i] === ';') i++;

      if (!header || /^(struct|class|enum|union|friend)\b/.test(header)) {
        continue;
      }

      // Check if it's a method or constructor: "... name(params) [const] [: init-list]"
      const methodParsed = parseMethodHeader(header, structName);
      if (methodParsed) {
        methods.push({
          name: methodParsed.name,
          kind: 'method',
          type: methodParsed.returnType,
          params: methodParsed.params,
          signature: methodParsed.signature,
          line,
          fileName
        });
      } else {
        // Could be braced field initializer: `int x{0};` or `vector<int> v{1, 2};`
        const vars = parseVariableDeclarationsFromStatement(header, line, 'local', fileName);
        for (const v of vars) {
          fields.push({
            name: v.name,
            kind: 'field',
            type: v.type,
            line,
            fileName
          });
        }
      }
    } else {
      // Ended with ';'
      i = foundEnd + 1;
      if (!header || /^(using|typedef|friend|static_assert|struct|class|enum)\b/.test(header)) {
        continue;
      }

      // Method prototype or field declaration?
      const methodParsed = parseMethodHeader(header, structName);
      if (methodParsed && !header.includes('=') && !CONSTRUCTOR_INIT_CONTAINERS.has(methodParsed.returnType)) {
        methods.push({
          name: methodParsed.name,
          kind: 'method',
          type: methodParsed.returnType,
          params: methodParsed.params,
          signature: methodParsed.signature,
          line,
          fileName
        });
      } else {
        const vars = parseVariableDeclarationsFromStatement(header, line, 'local', fileName);
        for (const v of vars) {
          fields.push({
            name: v.name,
            kind: 'field',
            type: v.type,
            line,
            fileName
          });
        }
      }
    }
  }

  return { fields, methods };
}

function parseMethodHeader(
  header: string,
  structName?: string
): { name: string; returnType: string; params: string; signature: string } | null {
  // Strip leading template<...>
  let h = header.trim();
  if (h.startsWith('template')) {
    const lt = h.indexOf('<');
    if (lt !== -1) {
      let d = 0;
      let j = lt;
      while (j < h.length) {
        if (h[j] === '<') d++;
        else if (h[j] === '>') {
          d--;
          if (d === 0) {
            h = h.slice(j + 1).trim();
            break;
          }
        }
        j++;
      }
    }
  }

  const parenIdx = h.indexOf('(');
  if (parenIdx === -1) return null;
  const closeIdx = findMatchingParen(h, parenIdx);
  if (closeIdx === -1) return null;

  const beforeParen = h.slice(0, parenIdx).trim();
  const params = h.slice(parenIdx + 1, closeIdx).trim();
  const afterParen = h.slice(closeIdx + 1).trim();

  // Handle operator overloads: e.g. "bool operator<(const Edge& o) const"
  const opMatch = beforeParen.match(/^(.*?)\b(operator\s*(?:<<=|>>=|<<|>>|<=|>=|==|!=|&&|\|\||\+\+|--|->\*|->|\(\)|\[\]|[+\-*/%^&|~!=<>]))$/);
  if (opMatch) {
    const returnType = opMatch[1].trim() || 'void';
    const opName = opMatch[2].replace(/\s+/g, '');
    const qualifiers = afterParen.replace(/:.*$/, '').trim();
    const signature = `${returnType} ${opName}(${params})${qualifiers ? ` ${qualifiers}` : ''}`;
    return { name: opName, returnType, params, signature };
  }

  // Constructor or destructor
  if (structName && (beforeParen === structName || beforeParen === `~${structName}` || beforeParen === `explicit ${structName}`)) {
    const name = beforeParen.replace(/^explicit\s+/, '').trim();
    return {
      name,
      returnType: structName,
      params,
      signature: `${name}(${params})`
    };
  }

  // Standard function/method: "<returnType> <name>"
  const nameMatch = beforeParen.match(/^(.*?)([A-Za-z_][A-Za-z0-9_]*)$/);
  if (!nameMatch) return null;

  const returnType = nameMatch[1].trim();
  const name = nameMatch[2].trim();
  if (!returnType || CONTROL_AND_NON_TYPE_KEYWORDS.has(name) || CONTROL_AND_NON_TYPE_KEYWORDS.has(returnType)) {
    return null;
  }

  const qualifiers = afterParen.replace(/:.*$/, '').trim();
  const signature = `${returnType} ${name}(${params})${qualifiers ? ` ${qualifiers}` : ''}`;
  return { name, returnType, params, signature };
}

// ─── Main Scanner: scanCppSymbols ───────────────────────────────────────────

function extractMacrosAndAliases(
  rawCode: string,
  strippedNoStrings: string,
  lineStarts: number[],
  fileName?: string
): { macros: CppMacroSymbol[]; typeAliases: Record<string, string> } {
  const macros: CppMacroSymbol[] = [];
  const typeAliases: Record<string, string> = {};

  // 1. #define directives (use comment-stripped raw code so string/number values remain readable)
  const commentFree = stripCommentsAndStrings(rawCode, { keepStrings: true });
  const lines = commentFree.split('\n');
  for (let idx = 0; idx < lines.length; idx++) {
    const lineText = lines[idx];
    const m = lineText.match(/^\s*#\s*define\s+([A-Za-z_][A-Za-z0-9_]*)(\([^)]*\))?(?:\s+(.*))?$/);
    if (!m) continue;
    const name = m[1];
    const macroParams = m[2];
    const value = (m[3] || '').trim();
    macros.push({
      name,
      kind: 'define',
      value,
      params: macroParams,
      line: idx + 1,
      fileName
    });

    // If object-like macro expands to a type expression (e.g. #define ll long long, #define vi vector<int>)
    if (!macroParams && value && looksLikeTypeAliasValue(value) && value !== name) {
      typeAliases[name] = value;
    }
  }

  // 2. using Name = Type;
  const usingRe = /\busing\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*([^;{}]+);/g;
  let um: RegExpExecArray | null;
  while ((um = usingRe.exec(strippedNoStrings)) !== null) {
    const name = um[1].trim();
    const value = um[2].replace(/\s+/g, ' ').trim();
    const line = offsetToLine(lineStarts, um.index);
    macros.push({ name, kind: 'using', value, line, fileName });
    typeAliases[name] = value;
  }

  // 3. typedef Type Name;
  const typedefRe = /\btypedef\s+([^;{}]+?)\s+([A-Za-z_][A-Za-z0-9_]*)\s*;/g;
  let tm: RegExpExecArray | null;
  while ((tm = typedefRe.exec(strippedNoStrings)) !== null) {
    const value = tm[1].replace(/\s+/g, ' ').trim();
    const name = tm[2].trim();
    const line = offsetToLine(lineStarts, tm.index);
    macros.push({ name, kind: 'typedef', value, line, fileName });
    typeAliases[name] = value;
  }

  return { macros, typeAliases };
}

function looksLikeTypeAliasValue(value: string): boolean {
  const v = value.trim();
  if (!v) return false;
  // Reject numeric constants, operators, calls, statements
  if (/^[0-9'"({]/.test(v) || /[;{}()=+\-*/%!&|^?]/.test(v)) return false;
  return /^(const\s+|unsigned\s+|signed\s+|long\s+|short\s+|std::)?[A-Za-z_][A-Za-z0-9_:<>,\s*]*$/.test(v);
}

function unpackStructuredBindingTypes(
  inferred: InferredCppType,
  count: number,
  index: CppWorkspaceSymbolIndex
): Array<InferredCppType | null> {
  const resolved = resolveAliasesInType(inferred, index);
  const results: Array<InferredCppType | null> = Array.from({ length: count }, () => null);

  if (resolved.baseType === 'pair') {
    for (let k = 0; k < Math.min(count, 2); k++) {
      const arg = resolved.templateArgs[k];
      if (!arg) continue;
      const parsed = parseTypeDescriptor(arg);
      results[k] = resolveAliasesInType(
        {
          baseType: parsed.baseType,
          fullType: parsed.fullType,
          templateArgs: parsed.templateArgs,
          pointerDepth: parsed.pointerDepth,
          arrayDimensions: parsed.arrayDimensions
        },
        index
      );
    }
    return results;
  }

  if (resolved.baseType === 'tuple') {
    for (let k = 0; k < Math.min(count, resolved.templateArgs.length); k++) {
      const arg = resolved.templateArgs[k];
      if (!arg) continue;
      const parsed = parseTypeDescriptor(arg);
      results[k] = resolveAliasesInType(
        {
          baseType: parsed.baseType,
          fullType: parsed.fullType,
          templateArgs: parsed.templateArgs,
          pointerDepth: parsed.pointerDepth,
          arrayDimensions: parsed.arrayDimensions
        },
        index
      );
    }
    return results;
  }

  if (resolved.baseType === 'array' && resolved.templateArgs[0]) {
    const parsed = parseTypeDescriptor(resolved.templateArgs[0]);
    const elem = resolveAliasesInType(
      {
        baseType: parsed.baseType,
        fullType: parsed.fullType,
        templateArgs: parsed.templateArgs,
        pointerDepth: parsed.pointerDepth,
        arrayDimensions: parsed.arrayDimensions
      },
      index
    );
    for (let k = 0; k < count; k++) results[k] = elem;
    return results;
  }

  const userStruct = index.structs.find((st) => st.name === resolved.baseType);
  if (userStruct) {
    for (let k = 0; k < Math.min(count, userStruct.fields.length); k++) {
      const parsed = parseTypeDescriptor(userStruct.fields[k].type);
      results[k] = resolveAliasesInType(
        {
          baseType: parsed.baseType,
          fullType: parsed.fullType,
          templateArgs: parsed.templateArgs,
          pointerDepth: parsed.pointerDepth,
          arrayDimensions: parsed.arrayDimensions
        },
        index
      );
    }
  }

  return results;
}

function scanFunctionBodyLocals(
  body: string,
  bodyStartOffset: number,
  lineStarts: number[],
  index: CppWorkspaceSymbolIndex,
  fileName?: string
): void {
  const pendingAutoInits: Array<{
    varName?: string;
    bindingNames?: string[];
    initExpr: string;
    isRangeFor: boolean;
    line: number;
    offset: number;
  }> = [];

  // 1. Scan for(...) headers: both classic "for (int i = 0; ...)" and range-for "for (auto& e : adj[u])"
  const forRe = /\bfor\s*\(/g;
  let fm: RegExpExecArray | null;
  while ((fm = forRe.exec(body)) !== null) {
    const openParen = fm.index + fm[0].length - 1;
    const closeParen = findMatchingParen(body, openParen);
    if (closeParen === -1) continue;
    const inside = body.slice(openParen + 1, closeParen).trim();
    const line = offsetToLine(lineStarts, bodyStartOffset + fm.index);

    // Range-based for: contains single ':' (not '::') at top level and no ';'
    if (!inside.includes(';')) {
      const colonIdx = findTopLevelSingleColon(inside);
      if (colonIdx !== -1) {
        const lhs = inside.slice(0, colonIdx).trim();
        const rhs = inside.slice(colonIdx + 1).trim();

        // Check structured binding: for (auto& [u, v] : edges) / for (const auto& [k, v] : mp)
        const sbMatch = lhs.match(/^(?:const\s+)?auto\s*(?:&|&&)?\s*\[([^\]]+)\]$/);
        if (sbMatch) {
          const names = sbMatch[1]
            .split(',')
            .map((s) => s.trim())
            .filter((n) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(n));
          if (names.length > 0) {
            pendingAutoInits.push({
              bindingNames: names,
              initExpr: rhs,
              isRangeFor: true,
              line,
              offset: fm.index
            });
          }
          continue;
        }

        const autoMatch = lhs.match(/^(?:const\s+)?auto\s*(?:&|&&|\*)?\s*([A-Za-z_][A-Za-z0-9_]*)$/);
        if (autoMatch) {
          pendingAutoInits.push({
            varName: autoMatch[1],
            initExpr: rhs,
            isRangeFor: true,
            line,
            offset: fm.index
          });
        } else {
          const vars = parseVariableDeclarationsFromStatement(lhs, line, 'local', fileName);
          index.locals.push(...vars);
        }
        continue;
      }
    }

    // Classic for (init; cond; step)
    const initPart = inside.split(';')[0].trim();
    if (initPart) {
      const autoInitMatch = initPart.match(/^(?:const\s+)?auto\s*(?:&|&&|\*)?\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/s);
      if (autoInitMatch) {
        pendingAutoInits.push({
          varName: autoInitMatch[1],
          initExpr: autoInitMatch[2].trim(),
          isRangeFor: false,
          line,
          offset: fm.index
        });
      } else {
        const vars = parseVariableDeclarationsFromStatement(initPart, line, 'local', fileName);
        index.locals.push(...vars);
      }
    }
  }

  // 2. Scan statements inside the function body split by ';', '{', '}'
  // Walk char-by-char tracking () and <> so we don't split inside `for (int i = 0; i < n; ++i)`
  let stmtStart = 0;
  let parenDepth = 0;
  let angleDepth = 0;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === '(') parenDepth++;
    else if (ch === ')' && parenDepth > 0) parenDepth--;
    else if (ch === '<' && parenDepth === 0) angleDepth++;
    else if (ch === '>' && angleDepth > 0) angleDepth--;
    else if (parenDepth === 0 && ch === '{') {
      const prefix = body.slice(stmtStart, i).trim();
      const closeBrace = findMatchingBrace(body, i);
      const afterClose = closeBrace !== -1 ? body.slice(closeBrace + 1).trimStart() : '';
      const isBracedInitializer =
        closeBrace !== -1 &&
        (prefix.endsWith('=') ||
          (prefix.length > 0 &&
            !/^(if|else|for|while|do|switch|try|catch)\b/.test(prefix) &&
            !prefix.endsWith(')') &&
            (afterClose.startsWith(';') || afterClose.startsWith(','))));

      if (isBracedInitializer) {
        i = closeBrace;
        continue;
      }
      stmtStart = i + 1;
      angleDepth = 0;
    } else if (parenDepth === 0 && (ch === ';' || ch === '}')) {
      if (ch === ';') {
        const rawStmt = body.slice(stmtStart, i).trim();
        if (rawStmt && !rawStmt.startsWith('#')) {
          const trimmedOffset = body.indexOf(rawStmt, stmtStart);
          const effectiveOffset = trimmedOffset >= 0 ? trimmedOffset : stmtStart;
          const line = offsetToLine(lineStarts, bodyStartOffset + effectiveOffset);

          // Handle standalone structured binding `auto [d, u] = pq.top();`
          const sbStmt = rawStmt.match(/^(?:const\s+)?auto\s*(?:&|&&)?\s*\[([^\]]+)\]\s*=\s*(.+)$/s);
          // Handle `auto x = expr;` or `const auto& x = expr;`
          const autoStmt = sbStmt ? null : rawStmt.match(/^(?:const\s+)?auto\s*(?:&|&&|\*)?\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/s);
          if (sbStmt) {
            const names = sbStmt[1]
              .split(',')
              .map((s) => s.trim())
              .filter((n) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(n));
            if (names.length > 0) {
              pendingAutoInits.push({
                bindingNames: names,
                initExpr: sbStmt[2].trim(),
                isRangeFor: false,
                line,
                offset: effectiveOffset
              });
            }
          } else if (autoStmt) {
            pendingAutoInits.push({
              varName: autoStmt[1],
              initExpr: autoStmt[2].trim(),
              isRangeFor: false,
              line,
              offset: effectiveOffset
            });
          } else {
            let vars = parseVariableDeclarationsFromStatement(rawStmt, line, 'local', fileName);
            if (vars.length === 0 && rawStmt.includes('\n')) {
              const tailLine = rawStmt.split('\n').pop()?.trim() || '';
              if (tailLine) {
                const tailOffset = body.lastIndexOf(tailLine, i);
                const tailLineNum = offsetToLine(lineStarts, bodyStartOffset + (tailOffset >= 0 ? tailOffset : stmtStart));
                vars = parseVariableDeclarationsFromStatement(tailLine, tailLineNum, 'local', fileName);
              }
            }
            index.locals.push(...vars);
          }
        }
      }
      stmtStart = i + 1;
      angleDepth = 0;
    }
  }

  // 3. Resolve `auto` declarations, structured bindings & range-for variables in source order
  pendingAutoInits.sort((a, b) => a.offset - b.offset);
  const pushLocalInferred = (name: string, inferred: InferredCppType | null, line: number) => {
    if (inferred) {
      index.locals.push({
        name,
        type: inferred.fullType,
        baseType: inferred.baseType,
        templateArgs: inferred.templateArgs,
        pointerDepth: inferred.pointerDepth ?? 0,
        arrayDimensions: inferred.arrayDimensions ?? 0,
        scope: 'local',
        line,
        fileName
      });
    } else {
      index.locals.push({
        name,
        type: 'auto',
        baseType: 'auto',
        templateArgs: [],
        pointerDepth: 0,
        arrayDimensions: 0,
        scope: 'local',
        line,
        fileName
      });
    }
  };

  for (const item of pendingAutoInits) {
    let inferred: InferredCppType | null = null;
    if (item.isRangeFor) {
      const containerType = inferExpressionType(item.initExpr, index, false);
      if (containerType) {
        inferred = getContainerElementType(containerType, index);
      }
    } else {
      inferred = inferExpressionType(item.initExpr, index, false);
    }

    if (item.bindingNames && item.bindingNames.length > 0) {
      const unpacked = inferred
        ? unpackStructuredBindingTypes(inferred, item.bindingNames.length, index)
        : item.bindingNames.map(() => null);
      for (let k = 0; k < item.bindingNames.length; k++) {
        pushLocalInferred(item.bindingNames[k], unpacked[k], item.line);
      }
    } else if (item.varName) {
      pushLocalInferred(item.varName, inferred, item.line);
    }
  }
}

function findTopLevelSingleColon(text: string): number {
  let paren = 0;
  let angle = 0;
  let bracket = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '(') paren++;
    else if (ch === ')' && paren > 0) paren--;
    else if (ch === '<') angle++;
    else if (ch === '>' && angle > 0) angle--;
    else if (ch === '[') bracket++;
    else if (ch === ']' && bracket > 0) bracket--;
    else if (ch === ':' && paren === 0 && angle === 0 && bracket === 0) {
      if (text[i + 1] === ':') {
        i++; // skip ::
        continue;
      }
      return i;
    }
  }
  return -1;
}

export function scanCppSymbols(code: string, fileName?: string): CppWorkspaceSymbolIndex {
  const source = typeof code === 'string' ? code : '';
  const stripped = stripCommentsAndStrings(source);
  const lineStarts = buildLineStarts(stripped);
  const { macros, typeAliases } = extractMacrosAndAliases(source, stripped, lineStarts, fileName);

  const index: CppWorkspaceSymbolIndex = {
    fileName,
    structs: [],
    functions: [],
    globals: [],
    locals: [],
    macros,
    typeAliases
  };

  const pendingFunctionBodies: Array<{ body: string; offset: number }> = [];

  const scanTopLevelRange = (text: string, baseOffset: number) => {
    let i = 0;
    const len = text.length;

    while (i < len) {
      while (i < len && /\s/.test(text[i])) i++;
      if (i >= len) break;

      // Skip preprocessor lines
      if (text[i] === '#') {
        const nl = text.indexOf('\n', i);
        i = nl === -1 ? len : nl + 1;
        continue;
      }

      const stmtStart = i;
      let paren = 0;
      let angle = 0;
      let seenEquals = false;
      let foundEnd = -1;
      let endChar = '';

      while (i < len) {
        const ch = text[i];
        if (ch === '(') paren++;
        else if (ch === ')' && paren > 0) paren--;
        else if (ch === '=' && paren === 0 && angle === 0 && text[i - 1] !== '=' && text[i + 1] !== '=' && text[i - 1] !== '!' && text[i - 1] !== '<' && text[i - 1] !== '>') {
          seenEquals = true;
        } else if (
          ch === '<' &&
          paren === 0 &&
          !seenEquals &&
          text[i + 1] !== '<' &&
          text[i + 1] !== '=' &&
          text[i - 1] !== '<' &&
          !/\boperator\s*$/.test(text.slice(stmtStart, i))
        ) {
          angle++;
        } else if (ch === '>' && angle > 0 && text[i - 1] !== '-') {
          angle--;
        } else if (paren === 0 && angle === 0 && (ch === ';' || ch === '{')) {
          foundEnd = i;
          endChar = ch;
          break;
        }
        i++;
      }

      if (foundEnd === -1) break;

      const header = text.slice(stmtStart, foundEnd).replace(/\s+/g, ' ').trim();
      const line = offsetToLine(lineStarts, baseOffset + stmtStart);

      if (endChar === '{') {
        const closeBrace = findMatchingBrace(text, foundEnd);
        const bodyEnd = closeBrace === -1 ? len : closeBrace;
        const innerBody = text.slice(foundEnd + 1, bodyEnd);
        i = closeBrace === -1 ? len : closeBrace + 1;
        while (i < len && /\s/.test(text[i])) i++;
        if (i < len && text[i] === ';') i++;

        // 1. namespace foo { ... } -> recursively scan inside
        if (/^namespace\b/.test(header)) {
          scanTopLevelRange(innerBody, baseOffset + foundEnd + 1);
          continue;
        }

        // 2. struct/class Name [: ...] { ... };
        const structMatch = header.match(/^(?:template\s*<[^>]*>\s*)?(struct|class)\s+([A-Za-z_][A-Za-z0-9_]*)(?:\s*:\s*.*)?$/);
        if (structMatch) {
          const keyword = structMatch[1] as 'struct' | 'class';
          const structName = structMatch[2];
          const { fields, methods } = parseStructBody(
            innerBody,
            baseOffset + foundEnd + 1,
            structName,
            lineStarts,
            fileName
          );
          index.structs.push({
            name: structName,
            keyword,
            fields,
            methods,
            line,
            fileName
          });
          continue;
        }

        // 3. enum [class] Name { ... }; -> skip body
        if (/^enum\b/.test(header)) {
          continue;
        }

        // 4. Top-level function definition: returnType name(params) { ... }
        const fnParsed = parseMethodHeader(header);
        if (fnParsed) {
          const { paramList, paramVars } = parseFunctionParams(fnParsed.params, line, fileName);
          index.functions.push({
            name: fnParsed.name,
            returnType: fnParsed.returnType,
            params: fnParsed.params,
            paramList,
            signature: fnParsed.signature,
            line,
            fileName
          });
          index.locals.push(...paramVars);
          pendingFunctionBodies.push({
            body: innerBody,
            offset: baseOffset + foundEnd + 1
          });
          continue;
        }

        // 5. Braced global variable init: e.g. `vector<int> dirs = {1, 2, 3};`
        if (header.includes('=')) {
          const vars = parseVariableDeclarationsFromStatement(header, line, 'global', fileName);
          index.globals.push(...vars);
        }
      } else {
        // Ended with ';'
        i = foundEnd + 1;
        if (!header || /^(using|typedef|struct|class|enum|extern|static_assert|template)\b/.test(header)) {
          continue;
        }

        // Global variable declaration (arrays, vectors, consts, pointers, RNGs...)
        const vars = parseVariableDeclarationsFromStatement(header, line, 'global', fileName);
        if (vars.length > 0) {
          index.globals.push(...vars);
          continue;
        }

        // Otherwise check if it's a forward function prototype (only add if not already declared)
        const fnProto = parseMethodHeader(header);
        if (fnProto && !index.functions.some((f) => f.name === fnProto.name && f.params === fnProto.params)) {
          const { paramList } = parseFunctionParams(fnProto.params, line, fileName);
          index.functions.push({
            name: fnProto.name,
            returnType: fnProto.returnType,
            params: fnProto.params,
            paramList,
            signature: fnProto.signature,
            line,
            fileName
          });
        }
      }
    }
  };

  scanTopLevelRange(stripped, 0);

  // Scan function bodies AFTER globals/structs/functions are indexed so `auto` & range-for infer cleanly!
  for (const fnBody of pendingFunctionBodies) {
    scanFunctionBodyLocals(fnBody.body, fnBody.offset, lineStarts, index, fileName);
  }

  return index;
}

/**
 * Merges multiple file symbol indices (e.g. active file + workspace .h/.hpp headers).
 * Earlier indices have higher priority when deduplicating by name.
 */
export function mergeCppSymbolIndices(indices: CppWorkspaceSymbolIndex[]): CppWorkspaceSymbolIndex {
  const merged: CppWorkspaceSymbolIndex = {
    fileName: indices[0]?.fileName,
    structs: [],
    functions: [],
    globals: [],
    locals: [],
    macros: [],
    typeAliases: {}
  };

  const seenStructs = new Set<string>();
  const seenFunctions = new Set<string>();
  const seenGlobals = new Set<string>();
  const seenMacros = new Set<string>();

  for (const idx of indices) {
    if (!idx) continue;
    for (const [k, v] of Object.entries(idx.typeAliases || {})) {
      if (!(k in merged.typeAliases)) merged.typeAliases[k] = v;
    }
    for (const s of idx.structs || []) {
      if (!seenStructs.has(s.name)) {
        seenStructs.add(s.name);
        merged.structs.push(s);
      }
    }
    for (const f of idx.functions || []) {
      const key = `${f.name}(${f.params})`;
      if (!seenFunctions.has(key)) {
        seenFunctions.add(key);
        merged.functions.push(f);
      }
    }
    for (const g of idx.globals || []) {
      if (!seenGlobals.has(g.name)) {
        seenGlobals.add(g.name);
        merged.globals.push(g);
      }
    }
    for (const m of idx.macros || []) {
      if (!seenMacros.has(m.name)) {
        seenMacros.add(m.name);
        merged.macros.push(m);
      }
    }
  }

  // Keep locals primarily from the active file (index 0)
  if (indices[0]?.locals) {
    merged.locals = [...indices[0].locals];
  }

  return merged;
}

export function scanWorkspaceCppSymbols(
  files: Array<{ name: string; content: string; folder?: string }>,
  activeFileName?: string
): CppWorkspaceSymbolIndex {
  const normalizeFilePath = (f: { name: string; folder?: string }): string => {
    const cleanName = f.name.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    const cleanFolder = typeof f.folder === 'string'
      ? f.folder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
      : '';
    return !cleanName.includes('/') && cleanFolder ? `${cleanFolder}/${cleanName}` : cleanName;
  };
  const normalizedActive = activeFileName ? activeFileName.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '') : '';
  const ordered = [...files].sort((a, b) => {
    const pa = normalizeFilePath(a);
    const pb = normalizeFilePath(b);
    const aMatch = Boolean(normalizedActive && (pa === normalizedActive || a.name === normalizedActive));
    const bMatch = Boolean(normalizedActive && (pb === normalizedActive || b.name === normalizedActive));
    if (aMatch && !bMatch) return -1;
    if (bMatch && !aMatch) return 1;
    return 0;
  });
  const indices = ordered
    .filter((f) => /\.(cpp|cc|cxx|c|h|hpp|hh|hxx)$/i.test(f.name))
    .map((f) => scanCppSymbols(f.content, normalizeFilePath(f)));
  return mergeCppSymbolIndices(indices);
}

// ─── Contextual Type Inference Engine ───────────────────────────────────────

function resolveAliasesInType(
  raw: InferredCppType,
  index: CppWorkspaceSymbolIndex,
  depth = 0,
  visited = new Set<string>()
): InferredCppType {
  if (depth >= 8) return raw;
  const aliasTarget = index.typeAliases?.[raw.baseType];
  if (aliasTarget && !visited.has(raw.baseType)) {
    const nextVisited = new Set(visited);
    nextVisited.add(raw.baseType);
    const parsed = parseTypeDescriptor(
      aliasTarget,
      raw.pointerDepth ?? 0,
      raw.arrayDimensions ?? 0
    );
    return resolveAliasesInType(
      {
        baseType: parsed.baseType,
        fullType: parsed.fullType,
        templateArgs: parsed.templateArgs.length > 0 ? parsed.templateArgs : raw.templateArgs,
        pointerDepth: parsed.pointerDepth,
        arrayDimensions: parsed.arrayDimensions
      },
      index,
      depth + 1,
      nextVisited
    );
  }

  // Recursively resolve aliases nested inside template arguments (e.g. vector<pii> -> vector<pair<int, int>>)
  if (raw.templateArgs.length > 0 && depth < 6) {
    let argsChanged = false;
    const resolvedArgs = raw.templateArgs.map((arg) => {
      const trimmedArg = arg.trim();
      if (!trimmedArg || /^[0-9'"]/.test(trimmedArg)) return arg;
      const parsedArg = parseTypeDescriptor(trimmedArg);
      const resolvedArg = resolveAliasesInType(
        {
          baseType: parsedArg.baseType,
          fullType: parsedArg.fullType,
          templateArgs: parsedArg.templateArgs,
          pointerDepth: parsedArg.pointerDepth,
          arrayDimensions: parsedArg.arrayDimensions
        },
        index,
        depth + 1,
        visited
      );
      if (resolvedArg.fullType && resolvedArg.fullType !== parsedArg.fullType) {
        argsChanged = true;
        return resolvedArg.fullType;
      }
      return arg;
    });

    if (argsChanged) {
      const ptrStr = '*'.repeat(raw.pointerDepth ?? 0);
      const arrStr = '[]'.repeat(raw.arrayDimensions ?? 0);
      return {
        ...raw,
        templateArgs: resolvedArgs,
        fullType: `${raw.baseType}<${resolvedArgs.join(', ')}>${ptrStr}${arrStr}`
      };
    }
  }

  return raw;
}

function getContainerElementType(
  container: InferredCppType,
  index: CppWorkspaceSymbolIndex
): InferredCppType | null {
  const resolved = resolveAliasesInType(container, index);

  if ((resolved.arrayDimensions ?? 0) > 0) {
    const nextDims = (resolved.arrayDimensions ?? 0) - 1;
    const displayCore = resolved.templateArgs.length > 0
      ? `${resolved.baseType}<${resolved.templateArgs.join(', ')}>`
      : resolved.baseType;
    return {
      baseType: resolved.baseType,
      fullType: `${displayCore}${'*'.repeat(resolved.pointerDepth ?? 0)}${'[]'.repeat(nextDims)}`,
      templateArgs: resolved.templateArgs,
      pointerDepth: resolved.pointerDepth ?? 0,
      arrayDimensions: nextDims
    };
  }

  const base = resolved.baseType;
  if (base === 'string') {
    return { baseType: 'char', fullType: 'char', templateArgs: [], pointerDepth: 0, arrayDimensions: 0 };
  }
  if (base === 'bitset') {
    return { baseType: 'bool', fullType: 'bool', templateArgs: [], pointerDepth: 0, arrayDimensions: 0 };
  }
  if (
    base === 'vector' ||
    base === 'deque' ||
    base === 'list' ||
    base === 'set' ||
    base === 'multiset' ||
    base === 'unordered_set' ||
    base === 'array' ||
    base === 'queue' ||
    base === 'stack' ||
    base === 'priority_queue'
  ) {
    const elemStr = resolved.templateArgs[0];
    if (!elemStr) return null;
    const parsed = parseTypeDescriptor(elemStr);
    return resolveAliasesInType(
      {
        baseType: parsed.baseType,
        fullType: parsed.fullType,
        templateArgs: parsed.templateArgs,
        pointerDepth: parsed.pointerDepth,
        arrayDimensions: parsed.arrayDimensions
      },
      index
    );
  }

  if (base === 'map' || base === 'unordered_map' || base === 'multimap') {
    const k = resolved.templateArgs[0] || 'K';
    const v = resolved.templateArgs[1] || 'V';
    return {
      baseType: 'pair',
      fullType: `pair<${k}, ${v}>`,
      templateArgs: [k, v],
      pointerDepth: 0,
      arrayDimensions: 0
    };
  }

  return null;
}

function subscriptType(
  target: InferredCppType,
  index: CppWorkspaceSymbolIndex
): InferredCppType | null {
  const resolved = resolveAliasesInType(target, index);

  // 1. C-array indexing: `vector<Edge> adj[N]` -> `adj[u]` has arrayDimensions 1 -> 0 -> `vector<Edge>`
  if ((resolved.arrayDimensions ?? 0) > 0) {
    return getContainerElementType(resolved, index);
  }

  // 2. Pointer indexing: `Node* arr` -> `arr[i]` -> `Node`
  if ((resolved.pointerDepth ?? 0) > 0) {
    const nextPtr = (resolved.pointerDepth ?? 0) - 1;
    const displayCore = resolved.templateArgs.length > 0
      ? `${resolved.baseType}<${resolved.templateArgs.join(', ')}>`
      : resolved.baseType;
    return {
      baseType: resolved.baseType,
      fullType: `${displayCore}${'*'.repeat(nextPtr)}`,
      templateArgs: resolved.templateArgs,
      pointerDepth: nextPtr,
      arrayDimensions: 0
    };
  }

  // 3. Map indexing: `mp[key]` -> value type V (templateArgs[1])
  if (resolved.baseType === 'map' || resolved.baseType === 'unordered_map') {
    const valStr = resolved.templateArgs[1];
    if (!valStr) return null;
    const parsed = parseTypeDescriptor(valStr);
    return resolveAliasesInType(
      {
        baseType: parsed.baseType,
        fullType: parsed.fullType,
        templateArgs: parsed.templateArgs,
        pointerDepth: parsed.pointerDepth,
        arrayDimensions: parsed.arrayDimensions
      },
      index
    );
  }

  // 4. Sequence container indexing: vector<T>, deque<T>, array<T, N>, string, bitset
  if (
    resolved.baseType === 'vector' ||
    resolved.baseType === 'deque' ||
    resolved.baseType === 'array' ||
    resolved.baseType === 'string' ||
    resolved.baseType === 'bitset'
  ) {
    return getContainerElementType(resolved, index);
  }

  return null;
}

function lookupVariableSymbol(name: string, index: CppWorkspaceSymbolIndex): CppVariableSymbol | null {
  // Prefer most recent local/param declaration, then globals
  for (let i = index.locals.length - 1; i >= 0; i--) {
    if (index.locals[i].name === name) return index.locals[i];
  }
  for (let i = index.globals.length - 1; i >= 0; i--) {
    if (index.globals[i].name === name) return index.globals[i];
  }
  return null;
}

interface ExprStep {
  op: 'root' | '.' | '->';
  raw: string;
}

function splitExpressionChain(expr: string): ExprStep[] {
  const s = expr.trim();
  const steps: ExprStep[] = [];
  let paren = 0;
  let bracket = 0;
  let angle = 0;
  let start = 0;
  let currentOp: 'root' | '.' | '->' = 'root';

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '(') paren++;
    else if (ch === ')' && paren > 0) paren--;
    else if (ch === '[') bracket++;
    else if (ch === ']' && bracket > 0) bracket--;
    else if (ch === '<') angle++;
    else if (ch === '>' && angle > 0) angle--;
    else if (paren === 0 && bracket === 0 && angle === 0) {
      if (ch === '.') {
        steps.push({ op: currentOp, raw: s.slice(start, i).trim() });
        currentOp = '.';
        start = i + 1;
      } else if (ch === '-' && s[i + 1] === '>') {
        steps.push({ op: currentOp, raw: s.slice(start, i).trim() });
        currentOp = '->';
        start = i + 2;
        i++;
      }
    }
  }
  steps.push({ op: currentOp, raw: s.slice(start).trim() });
  return steps.filter((st) => st.raw.length > 0);
}

function parseAtomAndPostfixes(raw: string): {
  name: string;
  isCall: boolean;
  callArgs: string;
  subscriptCount: number;
  derefCount: number;
} {
  let s = raw.trim();
  let derefCount = 0;

  // Strip balanced outer parens and leading '*' dereferences e.g. (*ptr)
  let changed = true;
  while (changed) {
    changed = false;
    while (s.startsWith('*')) {
      derefCount++;
      s = s.slice(1).trim();
      changed = true;
    }
    if (s.startsWith('(') && findMatchingParen(s, 0) === s.length - 1) {
      s = s.slice(1, -1).trim();
      changed = true;
    }
  }

  const identMatch = s.match(/^(?:std::)?([A-Za-z_][A-Za-z0-9_]*)(.*)$/s);
  if (!identMatch) {
    return { name: '', isCall: false, callArgs: '', subscriptCount: 0, derefCount };
  }

  const name = identMatch[1];
  let rest = identMatch[2].trim();
  let isCall = false;
  let callArgs = '';
  let subscriptCount = 0;

  while (rest.length > 0) {
    if (rest[0] === '(') {
      const close = findMatchingParen(rest, 0);
      if (close === -1) break;
      isCall = true;
      callArgs = rest.slice(1, close).trim();
      rest = rest.slice(close + 1).trim();
    } else if (rest[0] === '[') {
      let depth = 0;
      let j = 0;
      while (j < rest.length) {
        if (rest[j] === '[') depth++;
        else if (rest[j] === ']') {
          depth--;
          if (depth === 0) {
            j++;
            subscriptCount++;
            break;
          }
        }
        j++;
      }
      rest = rest.slice(j).trim();
    } else {
      break;
    }
  }

  return { name, isCall, callArgs, subscriptCount, derefCount };
}

function dereferenceType(t: InferredCppType, index: CppWorkspaceSymbolIndex): InferredCppType {
  const resolved = resolveAliasesInType(t, index);
  if ((resolved.pointerDepth ?? 0) > 0) {
    const nextPtr = (resolved.pointerDepth ?? 0) - 1;
    const displayCore = resolved.templateArgs.length > 0
      ? `${resolved.baseType}<${resolved.templateArgs.join(', ')}>`
      : resolved.baseType;
    return {
      baseType: resolved.baseType,
      fullType: `${displayCore}${'*'.repeat(nextPtr)}`,
      templateArgs: resolved.templateArgs,
      pointerDepth: nextPtr,
      arrayDimensions: resolved.arrayDimensions ?? 0
    };
  }
  if ((resolved.baseType === 'unique_ptr' || resolved.baseType === 'shared_ptr') && resolved.templateArgs[0]) {
    const parsed = parseTypeDescriptor(resolved.templateArgs[0]);
    return resolveAliasesInType(
      {
        baseType: parsed.baseType,
        fullType: parsed.fullType,
        templateArgs: parsed.templateArgs,
        pointerDepth: parsed.pointerDepth,
        arrayDimensions: parsed.arrayDimensions
      },
      index
    );
  }
  return resolved;
}

function resolveMemberAccessType(
  owner: InferredCppType,
  memberName: string,
  isCall: boolean,
  index: CppWorkspaceSymbolIndex
): InferredCppType | null {
  const resolved = resolveAliasesInType(owner, index);

  // 1. std::pair first / second
  if (resolved.baseType === 'pair' && !isCall) {
    if (memberName === 'first' && resolved.templateArgs[0]) {
      const p = parseTypeDescriptor(resolved.templateArgs[0]);
      return resolveAliasesInType(
        { baseType: p.baseType, fullType: p.fullType, templateArgs: p.templateArgs, pointerDepth: p.pointerDepth, arrayDimensions: p.arrayDimensions },
        index
      );
    }
    if (memberName === 'second' && resolved.templateArgs[1]) {
      const p = parseTypeDescriptor(resolved.templateArgs[1]);
      return resolveAliasesInType(
        { baseType: p.baseType, fullType: p.fullType, templateArgs: p.templateArgs, pointerDepth: p.pointerDepth, arrayDimensions: p.arrayDimensions },
        index
      );
    }
  }

  // 2. STL container element-returning methods (front, back, top, at)
  if (isCall && (memberName === 'front' || memberName === 'back' || memberName === 'top' || memberName === 'at')) {
    if (resolved.baseType === 'map' || resolved.baseType === 'unordered_map') {
      if (memberName === 'at' && resolved.templateArgs[1]) {
        const p = parseTypeDescriptor(resolved.templateArgs[1]);
        return resolveAliasesInType(
          { baseType: p.baseType, fullType: p.fullType, templateArgs: p.templateArgs, pointerDepth: p.pointerDepth, arrayDimensions: p.arrayDimensions },
          index
        );
      }
    }
    return getContainerElementType(resolved, index);
  }

  // 3. Iterator-returning STL methods (begin, end, find, lower_bound, upper_bound) -> pointerDepth = 1 of element type
  if (
    isCall &&
    (memberName === 'begin' ||
      memberName === 'end' ||
      memberName === 'rbegin' ||
      memberName === 'rend' ||
      memberName === 'find' ||
      memberName === 'lower_bound' ||
      memberName === 'upper_bound')
  ) {
    const elem = getContainerElementType(resolved, index);
    if (elem) {
      return {
        ...elem,
        pointerDepth: (elem.pointerDepth ?? 0) + 1,
        fullType: `${elem.fullType}*`
      };
    }
  }

  // 4. STL method explicit returnType (e.g. string.substr() -> string, stringstream.str() -> string)
  const stlMembers = STL_MEMBER_CATALOG[resolved.baseType];
  if (stlMembers) {
    const mem = stlMembers.find((m) => m.name === memberName);
    if (mem) {
      const p = parseTypeDescriptor(mem.returnType);
      return resolveAliasesInType(
        { baseType: p.baseType, fullType: p.fullType, templateArgs: p.templateArgs, pointerDepth: p.pointerDepth, arrayDimensions: p.arrayDimensions },
        index
      );
    }
  }

  // 5. User struct/class fields & methods
  const structDef = index.structs.find((st) => st.name === resolved.baseType);
  if (structDef) {
    if (!isCall) {
      const field = structDef.fields.find((f) => f.name === memberName);
      if (field) {
        const p = parseTypeDescriptor(field.type);
        return resolveAliasesInType(
          { baseType: p.baseType, fullType: p.fullType, templateArgs: p.templateArgs, pointerDepth: p.pointerDepth, arrayDimensions: p.arrayDimensions },
          index
        );
      }
    }
    const method = structDef.methods.find((m) => m.name === memberName);
    if (method) {
      const p = parseTypeDescriptor(method.type);
      return resolveAliasesInType(
        { baseType: p.baseType, fullType: p.fullType, templateArgs: p.templateArgs, pointerDepth: p.pointerDepth, arrayDimensions: p.arrayDimensions },
        index
      );
    }
  }

  return null;
}

export function inferExpressionType(
  expr: string,
  index: CppWorkspaceSymbolIndex,
  isArrow = false
): InferredCppType | null {
  const trimmed = expr.trim();
  if (!trimmed) return null;

  const steps = splitExpressionChain(trimmed);
  if (steps.length === 0) return null;

  let current: InferredCppType | null = null;

  for (let sIdx = 0; sIdx < steps.length; sIdx++) {
    const step = steps[sIdx];
    const atom = parseAtomAndPostfixes(step.raw);
    if (!atom.name) return null;

    if (sIdx === 0) {
      // Built-in standard streams
      if (atom.name === 'cin') {
        current = { baseType: 'istream', fullType: 'std::istream', templateArgs: [], pointerDepth: 0, arrayDimensions: 0 };
      } else if (atom.name === 'cout' || atom.name === 'cerr' || atom.name === 'clog') {
        current = { baseType: 'ostream', fullType: 'std::ostream', templateArgs: [], pointerDepth: 0, arrayDimensions: 0 };
      } else if (atom.isCall) {
        // Function call e.g. make_pair(a, b), minmax(a, b), lower_bound(v.begin(), ...), or user function getEdge()
        if (atom.name === 'make_pair') {
          const args = splitTopLevel(atom.callArgs, ',').map((a) => a.trim());
          const t1 = args[0] ? inferExpressionType(args[0], index)?.fullType || 'auto' : 'auto';
          const t2 = args[1] ? inferExpressionType(args[1], index)?.fullType || 'auto' : 'auto';
          current = { baseType: 'pair', fullType: `pair<${t1}, ${t2}>`, templateArgs: [t1, t2], pointerDepth: 0, arrayDimensions: 0 };
        } else if (atom.name === 'minmax') {
          const args = splitTopLevel(atom.callArgs, ',').map((a) => a.trim());
          const t1 = args[0] ? inferExpressionType(args[0], index)?.fullType || 'auto' : 'auto';
          const t2 = args[1] ? inferExpressionType(args[1], index)?.fullType || t1 : t1;
          current = { baseType: 'pair', fullType: `pair<${t1}, ${t2}>`, templateArgs: [t1, t2], pointerDepth: 0, arrayDimensions: 0 };
        } else if (
          atom.name === 'lower_bound' ||
          atom.name === 'upper_bound' ||
          atom.name === 'find' ||
          atom.name === 'min_element' ||
          atom.name === 'max_element' ||
          atom.name === 'unique'
        ) {
          const args = splitTopLevel(atom.callArgs, ',').map((a) => a.trim());
          const firstIt = args[0] ? inferExpressionType(args[0], index) : null;
          if (firstIt) {
            current = firstIt;
          }
        } else {
          const userFn = index.functions.find((f) => f.name === atom.name);
          if (userFn) {
            const p = parseTypeDescriptor(userFn.returnType);
            current = resolveAliasesInType(
              { baseType: p.baseType, fullType: p.fullType, templateArgs: p.templateArgs, pointerDepth: p.pointerDepth, arrayDimensions: p.arrayDimensions },
              index
            );
          } else {
            const stlFn = STL_GLOBAL_MAP.get(atom.name);
            if (stlFn) {
              const p = parseTypeDescriptor(stlFn.returnType);
              current = { baseType: p.baseType, fullType: p.fullType, templateArgs: p.templateArgs, pointerDepth: p.pointerDepth, arrayDimensions: p.arrayDimensions };
            } else {
              // Could be struct constructor call e.g. Edge{...} or Edge(...)
              const st = index.structs.find((item) => item.name === atom.name);
              if (st) {
                current = { baseType: st.name, fullType: st.name, templateArgs: [], pointerDepth: 0, arrayDimensions: 0 };
              }
            }
          }
        }
      } else {
        const variable = lookupVariableSymbol(atom.name, index);
        if (variable) {
          current = resolveAliasesInType(
            {
              baseType: variable.baseType,
              fullType: variable.type,
              templateArgs: variable.templateArgs,
              pointerDepth: variable.pointerDepth,
              arrayDimensions: variable.arrayDimensions
            },
            index
          );
        }
      }
    } else {
      if (!current) return null;
      if (step.op === '->') {
        current = dereferenceType(current, index);
      }
      current = resolveMemberAccessType(current, atom.name, atom.isCall, index);
    }

    if (!current) return null;

    // Apply dereferences (*ptr)
    for (let d = 0; d < atom.derefCount; d++) {
      current = dereferenceType(current, index);
    }

    // Apply subscripts ([u], [0], ...)
    for (let sub = 0; sub < atom.subscriptCount; sub++) {
      current = subscriptType(current, index);
      if (!current) return null;
    }
  }

  if (!current) return null;

  if (isArrow) {
    current = dereferenceType(current, index);
  }

  return resolveAliasesInType(current, index);
}

// ─── Contextual Member Suggestions (`.` / `->` / `::`) ──────────────────────

function substituteTemplateReturnType(returnType: string, templateArgs: string[]): string {
  if (!templateArgs.length) return returnType;
  let out = returnType;
  if (templateArgs[0]) {
    out = out.replace(/\bT1\b/g, templateArgs[0]).replace(/\bT\b/g, templateArgs[0]);
  }
  if (templateArgs[1]) {
    out = out.replace(/\bT2\b/g, templateArgs[1]).replace(/\bV\b/g, templateArgs[1]);
  }
  return out;
}

export function getContextualMembers(
  expr: string,
  operator: '.' | '->' | '::',
  index: CppWorkspaceSymbolIndex
): ContextualMemberItem[] {
  const cleanExpr = expr.trim();
  if (!cleanExpr) return [];

  if (operator === '::') {
    const normalized = cleanExpr.replace(/^::/, '');

    if (normalized === 'std') {
      const items: ContextualMemberItem[] = [];
      for (const containerName of Object.keys(STL_MEMBER_CATALOG)) {
        items.push({
          name: containerName,
          kind: 'type',
          signature: `std::${containerName}`,
          insertText: containerName,
          returnType: containerName,
          detail: `C++17 STL std::${containerName}`,
          ownerType: 'std'
        });
      }
      const stdExtras: Array<{ name: string; kind: ContextualMemberItem['kind']; detail: string }> = [
        { name: 'cin', kind: 'constant', detail: 'std::istream luồng nhập chuẩn' },
        { name: 'cout', kind: 'constant', detail: 'std::ostream luồng xuất chuẩn' },
        { name: 'cerr', kind: 'constant', detail: 'std::ostream luồng xuất lỗi' },
        { name: 'endl', kind: 'constant', detail: 'Xuống dòng và flush bộ đệm' },
        { name: 'fixed', kind: 'constant', detail: 'Định dạng số thực thập phân cố định' },
        { name: 'setprecision', kind: 'function', detail: 'Đặt số chữ số thập phân xuất ra' },
        { name: 'ios_base', kind: 'type', detail: 'Lớp cơ sở của luồng I/O (sync_with_stdio)' },
        { name: 'chrono', kind: 'type', detail: 'Namespace đo thời gian C++17' },
        { name: 'greater', kind: 'type', detail: 'Bộ so sánh giảm dần / Min-Heap' },
        { name: 'less', kind: 'type', detail: 'Bộ so sánh tăng dần' },
        { name: 'function', kind: 'type', detail: 'Wrapper hàm std::function<R(Args...)>' },
        { name: 'numeric_limits', kind: 'type', detail: 'Giới hạn cực trị kiểu số' }
      ];
      const seenStd = new Set<string>(items.map((item) => item.name));
      for (const fn of STL_GLOBAL_FUNCTIONS) {
        if (fn.name.startsWith('__') || seenStd.has(fn.name)) continue;
        seenStd.add(fn.name);
        items.push({
          name: fn.name,
          kind: fn.name === 'fixed' ? 'constant' : 'function',
          signature: fn.signature,
          insertText: fn.insertText,
          returnType: fn.returnType,
          detail: fn.detail,
          complexity: fn.complexity,
          params: fn.params,
          isSnippet: fn.insertText.includes('${'),
          ownerType: 'std'
        });
      }
      for (const extra of stdExtras) {
        if (seenStd.has(extra.name)) continue;
        seenStd.add(extra.name);
        items.push({
          name: extra.name,
          kind: extra.kind,
          signature: `std::${extra.name}`,
          insertText: extra.name === 'setprecision' ? 'setprecision(${1:6})' : extra.name,
          returnType: '',
          detail: extra.detail,
          isSnippet: extra.name === 'setprecision',
          ownerType: 'std'
        });
      }
      return items;
    }

    if (normalized === 'ios' || normalized === 'ios_base' || normalized === 'std::ios' || normalized === 'std::ios_base') {
      return [
        { name: 'sync_with_stdio', kind: 'method', signature: 'sync_with_stdio(bool sync = true)', insertText: 'sync_with_stdio(${1:false})', returnType: 'bool', detail: 'Tắt đồng bộ stdio C để tăng tốc I/O', isSnippet: true, ownerType: 'ios_base' },
        { name: 'in', kind: 'constant', signature: 'ios::in', insertText: 'in', returnType: 'openmode', detail: 'Chế độ mở tệp để đọc', ownerType: 'ios_base' },
        { name: 'out', kind: 'constant', signature: 'ios::out', insertText: 'out', returnType: 'openmode', detail: 'Chế độ mở tệp để ghi', ownerType: 'ios_base' },
        { name: 'app', kind: 'constant', signature: 'ios::app', insertText: 'app', returnType: 'openmode', detail: 'Ghi nối tiếp vào cuối tệp', ownerType: 'ios_base' },
        { name: 'binary', kind: 'constant', signature: 'ios::binary', insertText: 'binary', returnType: 'openmode', detail: 'Mở tệp ở chế độ nhị phân', ownerType: 'ios_base' },
        { name: 'fixed', kind: 'constant', signature: 'ios::fixed', insertText: 'fixed', returnType: 'fmtflags', detail: 'Định dạng thập phân cố định', ownerType: 'ios_base' }
      ];
    }

    if (normalized === 'chrono' || normalized === 'std::chrono') {
      return [
        { name: 'steady_clock', kind: 'type', signature: 'chrono::steady_clock', insertText: 'steady_clock', returnType: 'class', detail: 'Đồng hồ đơn điệu chính xác cao (dùng cho seed/benchmark)', ownerType: 'chrono' },
        { name: 'high_resolution_clock', kind: 'type', signature: 'chrono::high_resolution_clock', insertText: 'high_resolution_clock', returnType: 'class', detail: 'Đồng hồ độ phân giải cao nhất', ownerType: 'chrono' },
        { name: 'system_clock', kind: 'type', signature: 'chrono::system_clock', insertText: 'system_clock', returnType: 'class', detail: 'Đồng hồ hệ thống', ownerType: 'chrono' },
        { name: 'duration_cast', kind: 'function', signature: 'duration_cast<ToDuration>(d)', insertText: 'duration_cast<${1:chrono::milliseconds}>(${2:d})', returnType: 'ToDuration', detail: 'Chuyển đổi đơn vị thời gian', isSnippet: true, ownerType: 'chrono' },
        { name: 'milliseconds', kind: 'type', signature: 'chrono::milliseconds', insertText: 'milliseconds', returnType: 'duration', detail: 'Đơn vị mili-giây', ownerType: 'chrono' },
        { name: 'microseconds', kind: 'type', signature: 'chrono::microseconds', insertText: 'microseconds', returnType: 'duration', detail: 'Đơn vị micro-giây', ownerType: 'chrono' },
        { name: 'seconds', kind: 'type', signature: 'chrono::seconds', insertText: 'seconds', returnType: 'duration', detail: 'Đơn vị giây', ownerType: 'chrono' }
      ];
    }

    if (/(steady_clock|high_resolution_clock|system_clock)$/.test(normalized)) {
      return [
        { name: 'now', kind: 'method', signature: 'now()', insertText: 'now()', returnType: 'time_point', detail: 'Lấy thời điểm hiện tại', ownerType: normalized }
      ];
    }

    if (normalized === 'string' || normalized === 'std::string') {
      return [
        { name: 'npos', kind: 'constant', signature: 'static constexpr size_t npos', insertText: 'npos', returnType: 'size_t', detail: 'Giá trị báo không tìm thấy của string::find()', ownerType: 'string' }
      ];
    }

    // User struct/class static/qualified members
    const userStruct = index.structs.find((s) => s.name === normalized);
    if (userStruct) {
      return buildStructMemberItems(userStruct);
    }

    return [];
  }

  // Operator '.' or '->'
  const rawInferred = inferExpressionType(cleanExpr, index, false);
  if (!rawInferred) return [];

  if (operator === '.' && (rawInferred.pointerDepth ?? 0) > 0) {
    // Raw pointer uses '->', not '.'
    return [];
  }

  if (operator === '->') {
    const canArrow =
      (rawInferred.pointerDepth ?? 0) > 0 ||
      rawInferred.baseType === 'unique_ptr' ||
      rawInferred.baseType === 'shared_ptr';
    if (!canArrow) return [];
  }

  const target = operator === '->' ? dereferenceType(rawInferred, index) : rawInferred;

  // C-arrays without subscript have no '.' members
  if ((target.arrayDimensions ?? 0) > 0) {
    return [];
  }

  // 1. Check STL Member Catalog
  const stlMembers = STL_MEMBER_CATALOG[target.baseType];
  if (stlMembers) {
    return stlMembers.map((m) => ({
      name: m.name,
      kind: m.kind,
      signature: m.signature,
      insertText: m.insertText,
      returnType: substituteTemplateReturnType(m.returnType, target.templateArgs),
      detail: m.detail,
      complexity: m.complexity,
      params: m.params,
      isSnippet: m.insertText.includes('${'),
      ownerType: target.fullType
    }));
  }

  // 2. Check User Struct / Class
  const userStruct = index.structs.find((s) => s.name === target.baseType);
  if (userStruct) {
    return buildStructMemberItems(userStruct);
  }

  return [];
}

function buildStructMemberItems(st: CppStructSymbol): ContextualMemberItem[] {
  const items: ContextualMemberItem[] = [];
  for (const field of st.fields) {
    items.push({
      name: field.name,
      kind: 'property',
      signature: `${field.type} ${field.name}`,
      insertText: field.name,
      returnType: field.type,
      detail: `Thuộc tính của ${st.keyword} ${st.name} (dòng ${field.line})`,
      isSnippet: false,
      ownerType: st.name
    });
  }
  for (const method of st.methods) {
    if (method.name === st.name || method.name === `~${st.name}`) continue; // skip ctor/dtor on instance
    const hasParams = Boolean(method.params && method.params.trim().length > 0 && method.params.trim() !== 'void');
    const parsedParams = hasParams
      ? splitTopLevel(method.params || '', ',').map((p) => ({ label: p.trim(), doc: '' }))
      : [];
    const snippetArgs = parsedParams
      .map((p, idx) => `\${${idx + 1}:${p.label.split(/\s+/).pop()?.replace(/[*&]/g, '') || `arg${idx + 1}`}}`)
      .join(', ');
    items.push({
      name: method.name,
      kind: 'method',
      signature: method.signature || `${method.type} ${method.name}(${method.params || ''})`,
      insertText: hasParams ? `${method.name}(${snippetArgs})` : `${method.name}()`,
      returnType: method.type,
      detail: `Phương thức của ${st.keyword} ${st.name} (dòng ${method.line})`,
      params: parsedParams,
      isSnippet: hasParams,
      ownerType: st.name
    });
  }
  return items;
}

/**
 * Extracts the C++ left-hand expression immediately preceding `.`, `->`, or `::` on a line.
 * Example: `  ans += adj[u][0].` -> `adj[u][0]`
 */
export function extractLeftHandExpression(textBeforeOperator: string): string {
  const s = textBeforeOperator.trimEnd();
  if (!s) return '';

  let i = s.length - 1;
  let bracketDepth = 0;
  let parenDepth = 0;

  while (i >= 0) {
    const ch = s[i];
    if (ch === ']') {
      bracketDepth++;
      i--;
      continue;
    }
    if (ch === '[') {
      if (bracketDepth === 0) break;
      bracketDepth--;
      i--;
      continue;
    }
    if (ch === ')') {
      parenDepth++;
      i--;
      continue;
    }
    if (ch === '(') {
      if (parenDepth === 0) break;
      parenDepth--;
      i--;
      continue;
    }
    if (bracketDepth > 0 || parenDepth > 0) {
      i--;
      continue;
    }

    if (/[A-Za-z0-9_.:]/.test(ch)) {
      i--;
      continue;
    }
    if (ch === '>' && i > 0 && s[i - 1] === '-') {
      i -= 2;
      continue;
    }
    // Allow leading '*' dereference inside e.g. (*ptr)
    if (ch === '*' && i > 0 && s[i - 1] === '(') {
      i--;
      continue;
    }
    break;
  }

  return s.slice(i + 1).trim();
}
