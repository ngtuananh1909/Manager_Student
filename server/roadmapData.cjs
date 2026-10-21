// ─── ALGORITHM ROADMAP DATA DEFINITIONS ─────────────────────────────────────────
// Complete, structured roadmap from Phase 0 to Phase 9 for ChauCaoJudge LAN
// Covering Competitive Programming & Computer Science Foundations

const ALGORITHM_ROADMAP_TOPICS = [
  // ─── PHASE 0: PROGRAMMING FUNDAMENTALS ──────────────────────────────────────
  {
    id: 'topic-1',
    order: 1,
    phase: 'Phase 0 — Programming Fundamentals',
    title: 'Programming Fundamentals & C++ Structure',
    description: 'Cấu trúc chương trình C++, các kiểu dữ liệu cơ bản (int, long long, double, char), khai báo biến và kỹ thuật nhập/xuất chuẩn tốc độ cao (cin, cout).',
    level: 'Cơ bản',
    difficulty: 'Beginner',
    icon: 'Terminal',
    estimatedMinutes: 60,
    prerequisites: [],
    problemCodes: ['CAU1', 'BIEUTHUC'],
    guide: `### 1. Cấu Trúc Chương Trình C++ Chuẩn
\`\`\`cpp
#include <iostream>
using namespace std;

int main() {
    // Tối ưu hóa tốc độ I/O cho Competitive Programming
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    long long a, b;
    if (cin >> a >> b) {
        cout << a + b << "\\n";
    }
    return 0;
}
\`\`\`

### 2. Các Kiểu Dữ Liệu & Giới Hạn Cần Nhớ
- \`int\`: 32-bit có dấu, phạm vi khoảng $-2 \\cdot 10^9$ đến $2 \\cdot 10^9$ (chính xác $-2^{31} \\dots 2^{31}-1$).
- \`long long\`: 64-bit có dấu, phạm vi khoảng $-9 \\cdot 10^{18}$ đến $9 \\cdot 10^{18}$. Dùng khi giá trị vượt quá $2 \\cdot 10^9$.
- \`double\`: Số thực độ chính xác kép (khoảng 15-17 chữ số có nghĩa).
- \`char\`, \`bool\`: Ký tự và giá trị logic (\`true\` / \`false\`).

### 3. Lưu Ý & Bẫy Thường Gặp
- **Tràn số nguyên (Integer Overflow)**: Phép nhân hai số \`int\` (vd: \`100000 * 100000\`) sẽ bị tràn số trước khi gán vào \`long long\`. Cần ép kiểu: \`1LL * a * b\`.
- **Phép chia số nguyên**: \`5 / 2 = 2\` (mất phần thập phân). Muốn lấy số thực: \`5.0 / 2\` hoặc \`(double)a / b\`.
- Dùng \`\\n\` thay cho \`endl\` vì \`endl\` ép xả bộ đệm (flush), làm chậm chương trình.`
  },

  {
    id: 'topic-2',
    order: 2,
    phase: 'Phase 0 — Programming Fundamentals',
    title: 'Conditional Statements & Logical Decisions',
    description: 'Cấu trúc rẽ nhánh if - else, switch-case, toán tử so sánh (==, !=, <, >), toán tử logic (&&, ||, !) và kỹ thuật xử lý điều kiện phức hợp.',
    level: 'Cơ bản',
    difficulty: 'Beginner',
    icon: 'GitFork',
    estimatedMinutes: 60,
    prerequisites: ['topic-1'],
    problemCodes: ['CAU2', 'CAU3', 'GIAVE'],
    guide: `### 1. Kiến Thức Trọng Tâm
- Cấu trúc rẽ nhánh điều khiển luồng thực thi:
\`\`\`cpp
if (condition1) {
    // Thực thi khi condition1 đúng
} else if (condition2) {
    // Thực thi khi condition1 sai và condition2 đúng
} else {
    // Trường hợp còn lại
}
\`\`\`
- Toán tử logic:
  - \`&&\` (AND): Đúng khi cả hai vế đều đúng.
  - \`||\` (OR): Đúng khi ít nhất một vế đúng.
  - \`!\` (NOT): Phủ định giá trị logic.

### 2. Ví Dụ & Cấu Trúc Mẫu
\`\`\`cpp
// Kiểm tra năm nhuận
bool isLeap = (year % 400 == 0) || (year % 4 == 0 && year % 100 != 0);

// Toán tử 3 ngôi (Ternary Operator)
int maxVal = (a > b) ? a : b;
\`\`\`

### 3. Lưu Ý & Bẫy Thường Gặp
- Nhầm lẫn giữa toán tử gán \`=\` và so sánh bằng \`==\`.
- So sánh số thực: Không so sánh trực tiếp \`a == b\`, hãy dùng \`fabs(a - b) < 1e-9\`.
- Rút gọn điều kiện (Short-circuit evaluation): C++ dừng đánh giá biểu thức \`A && B\` nếu \`A\` đã sai.`
  },

  {
    id: 'topic-3',
    order: 3,
    phase: 'Phase 0 — Programming Fundamentals',
    title: 'Loops & Iteration (For & While)',
    description: 'Vòng lặp for, while, do-while, lặp lồng nhau, biến đếm và điều khiển vòng lặp với break, continue.',
    level: 'Cơ bản',
    difficulty: 'Beginner',
    icon: 'Repeat',
    estimatedMinutes: 75,
    prerequisites: ['topic-2'],
    problemCodes: ['TONGCHAN', 'BRICK'],
    guide: `### 1. Các Cấu Trúc Lặp Cơ Bản
- **Vòng lặp \`for\`**: Thích hợp khi biết trước số lần lặp:
\`\`\`cpp
for (int i = 1; i <= n; ++i) {
    sum += i;
}
\`\`\`
- **Vòng lặp \`while\`**: Thích hợp khi lặp phụ thuộc điều kiện biến đổi:
\`\`\`cpp
while (n > 0) {
    int digit = n % 10;
    n /= 10;
}
\`\`\`

### 2. Độ Phức Tạp Thời Gian Cơ Bản
- Vòng lặp đơn chạy $N$ bước: Độ phức tạp $O(N)$.
- Vòng lặp lồng $N \\times M$ bước: Độ phức tạp $O(N \\times M)$.
- Máy chấm trung bình thực hiện được khoảng $10^7 - 10^8$ phép tính/giây. Với thời gian giới hạn 1.0s, $N \\le 10^7$ là an toàn cho $O(N)$.

### 3. Lưu Ý & Bẫy Thường Gặp
- Lặp vô tận (Infinite loop) do quên cập nhật biến điều kiện dừng trong \`while\`.
- Lỗi lệch 1 (Off-by-one error): Dùng \`< n\` thay vì \`<= n\` hoặc ngược lại.`
  },

  // ─── PHASE 1: BASIC PROBLEM SOLVING & MATH ──────────────────────────────────
  {
    id: 'topic-4',
    order: 4,
    phase: 'Phase 1 — Basic Problem Solving',
    title: 'Basic Math & Number Theory Foundations',
    description: 'Ước số, bội số, số nguyên tố, ước chung lớn nhất (GCD), bội chung nhỏ nhất (LCM) và thuật toán Euclid.',
    level: 'Cơ bản',
    difficulty: 'Easy',
    icon: 'Cpu',
    estimatedMinutes: 90,
    prerequisites: ['topic-3'],
    problemCodes: ['DIEMTHUONG', 'UOCSO', 'MAXGCD'],
    guide: `### 1. Kiến Thức Trọng Tâm
- **Tìm ước số của số nguyên $N$**: Duyệt $i$ từ $1$ đến $\\sqrt{N}$, nếu $N \\% i == 0$ thì $i$ và $N / i$ là hai ước. Độ phức tạp $O(\\sqrt{N})$.
- **Kiểm tra số nguyên tố**:
\`\`\`cpp
bool isPrime(long long n) {
    if (n < 2) return false;
    if (n == 2 || n == 3) return true;
    if (n % 2 == 0 || n % 3 == 0) return false;
    for (long long i = 5; i * i <= n; i += 6) {
        if (n % i == 0 || n % (i + 2) == 0) return false;
    }
    return true;
}
\`\`\`
- **Thuật toán Euclid tìm GCD**:
\`\`\`cpp
long long gcd(long long a, long long b) {
    while (b != 0) {
        long long r = a % b;
        a = b;
        b = r;
    }
    return a;
}
long long lcm(long long a, long long b) {
    return (a / gcd(a, b)) * b; // Chia trước nhân sau để tránh tràn số
}
\`\`\`

### 2. Độ Phức Tạp
- Kiểm tra nguyên tố / đếm ước: $O(\\sqrt{N})$.
- Thuật toán Euclid: $O(\\log(\\min(a, b)))$.`
  },

  // ─── PHASE 2: ARRAYS AND STRINGS ────────────────────────────────────────────
  {
    id: 'topic-5',
    order: 5,
    phase: 'Phase 2 — Arrays and Strings',
    title: 'One-dimensional Arrays & Frequency Counting',
    description: 'Kỹ thuật lưu trữ mảng 1 chiều, duyệt tuần tự, tìm max/min, kỹ thuật mảng đếm phân phối (Frequency Array / Counting Array).',
    level: 'Trung cấp',
    difficulty: 'Easy',
    icon: 'Layers',
    estimatedMinutes: 90,
    prerequisites: ['topic-4'],
    problemCodes: ['SANPHAM', 'DIEMSO', 'GTNNBT'],
    guide: `### 1. Kiến Thức Trọng Tâm
- Khai báo mảng tĩnh: \`int a[MAXN];\` (nên khai báo biến toàn cục ngoài hàm main nếu kích thước mảng $> 10^5$ để tránh tràn bộ đệm stack).
- **Mảng đếm tần số (Frequency Array)**:
\`\`\`cpp
const int MAXV = 1000000;
int cnt[MAXV + 1] = {0};

for (int i = 0; i < n; ++i) {
    cnt[a[i]]++; // Ghi nhận số lần a[i] xuất hiện
}
\`\`\`
- Duyệt tìm phần tử lớn nhất và vị trí:
\`\`\`cpp
int maxVal = a[0], maxPos = 0;
for (int i = 1; i < n; ++i) {
    if (a[i] > maxVal) {
        maxVal = a[i];
        maxPos = i;
    }
}
\`\`\`

### 2. Lưu Ý & Bẫy Thường Gặp
- Truy cập ngoài phạm vi mảng: Mảng \`int a[100]\` chỉ có chỉ số từ \`0\` đến \`99\`. Truy cập \`a[100]\` gây lỗi Undefined Behavior hoặc Runtime Error (SIGSEGV).
- Giới hạn kích thước mảng cục bộ: Khai báo mảng lớn bên trong hàm \`main()\` dễ gây lỗi tràn bộ nhớ ngăn xếp (Stack Overflow).`
  },

  {
    id: 'topic-6',
    order: 6,
    phase: 'Phase 2 — Arrays and Strings',
    title: 'Prefix Sum & Range Queries',
    description: 'Mảng cộng dồn Prefix Sum để tính tổng đoạn [L, R] trong O(1), mảng hiệu (Difference Array) để cập nhật đoạn.',
    level: 'Trung cấp',
    difficulty: 'Intermediate',
    icon: 'Sparkles',
    estimatedMinutes: 75,
    prerequisites: ['topic-5'],
    problemCodes: ['DOANHTHU'],
    guide: `### 1. Nguyên Lý Mảng Cộng Dồn (Prefix Sum)
- Cho mảng $A$ có $N$ phần tử (1-indexed). Mảng tiền tố $P$ được định nghĩa:
  $$P[0] = 0, \\quad P[i] = P[i - 1] + A[i] \\quad (1 \\le i \\le N)$$
- Khi đó, tổng các phần tử từ chỉ số $L$ đến $R$:
  $$\\sum_{i=L}^{R} A[i] = P[R] - P[L - 1]$$
- **Thời gian xử lý**: Tiền xử lý $O(N)$, mỗi truy vấn trả về kết quả trong $O(1)$.

### 2. Code Mẫu
\`\`\`cpp
vector<long long> pref(n + 1, 0);
for (int i = 1; i <= n; ++i) {
    pref[i] = pref[i - 1] + a[i];
}

while (q--) {
    int L, R;
    cin >> L >> R;
    long long sumRange = pref[R] - pref[L - 1];
    cout << sumRange << "\\n";
}
\`\`\`

### 3. Lưu Ý
- Luôn sử dụng \`long long\` cho mảng tiền tố để tránh tràn số khi tính tổng nhiều phần tử.`
  },

  {
    id: 'topic-7',
    order: 7,
    phase: 'Phase 2 — Arrays and Strings',
    title: 'Two-dimensional Arrays & Matrix Processing',
    description: 'Ma trận, mảng 2 chiều, duyệt theo hàng/cột/đường chéo, kỹ thuật mảng toạ độ hướng (dx, dy) và thao tác biên lưới.',
    level: 'Trung cấp',
    difficulty: 'Intermediate',
    icon: 'Layers',
    estimatedMinutes: 80,
    prerequisites: ['topic-5'],
    problemCodes: ['KHUNGANH'],
    guide: `### 1. Duyệt Ma Trận & Tọa Độ Hướng
\`\`\`cpp
int a[MAXN][MAXM];
// Duyệt ma trận
for (int i = 1; i <= n; ++i) {
    for (int j = 1; j <= m; ++j) {
        cin >> a[i][j];
    }
}

// Mảng hướng di chuyển 4 hướng (Trên, Phải, Dưới, Trái)
const int dx[4] = {-1, 0, 1, 0};
const int dy[4] = {0, 1, 0, -1};

bool isValid(int x, int y, int n, int m) {
    return (x >= 1 && x <= n && y >= 1 && y <= m);
}
\`\`\`

### 2. Ứng Dụng
- Các bài toán mô phỏng bản đồ, tính toán đường đi, tìm kiếm vật cản, xử lý ảnh pixel.`
  },

  {
    id: 'topic-8',
    order: 8,
    phase: 'Phase 2 — Arrays and Strings',
    title: 'String Processing & Character Analysis',
    description: 'Thao tác với chuỗi std::string, trích xuất chuỗi con, chuyển đổi số - chuỗi, phân tích cú pháp ký tự và xâu đối xứng.',
    level: 'Trung cấp',
    difficulty: 'Easy',
    icon: 'Code2',
    estimatedMinutes: 75,
    prerequisites: ['topic-5'],
    problemCodes: ['TINHIEU'],
    guide: `### 1. Các Thao Tác Chuỗi Cần Nắm
\`\`\`cpp
string s;
cin >> s; // Đọc chuỗi không chứa dấu cách
// getline(cin, s); // Đọc cả dòng chứa dấu cách

// Kiểm tra ký tự
if (isdigit(s[i])) { ... } // Ký tự số '0'-'9'
if (isalpha(s[i])) { ... } // Ký tự chữ cái

// Chuyển ký tự số sang giá trị số
int val = s[i] - '0';

// Cắt chuỗi con
string sub = s.substr(pos, length);
\`\`\`

### 2. Kiểm Tra Xâu Đối Xứng (Palindrome)
- Dùng kỹ thuật hai con trỏ so sánh từ hai đầu \`l = 0, r = s.length() - 1\` cho đến khi gặp nhau. Thời gian $O(N)$, bộ nhớ $O(1)$.`
  },

  // ─── PHASE 3: CORE ALGORITHMS ───────────────────────────────────────────────
  {
    id: 'topic-9',
    order: 9,
    phase: 'Phase 3 — Core Algorithms',
    title: 'Sorting & Standard Library Algorithms',
    description: 'Thuật toán sắp xếp O(N log N), std::sort, custom comparator với struct/pair, binary search STL (lower_bound, upper_bound).',
    level: 'Trung cấp',
    difficulty: 'Intermediate',
    icon: 'Search',
    estimatedMinutes: 90,
    prerequisites: ['topic-5'],
    problemCodes: ['MUAQUA'],
    guide: `### 1. Sử Dụng std::sort và Custom Comparator
\`\`\`cpp
#include <algorithm>
#include <vector>

struct Item {
    int id;
    int weight;
    int value;
};

// Sắp xếp giảm dần theo giá trị, nếu bằng nhau thì tăng dần theo trọng lượng
bool cmp(const Item& a, const Item& b) {
    if (a.value != b.value) return a.value > b.value;
    return a.weight < b.weight;
}

vector<Item> items;
// ...
sort(items.begin(), items.end(), cmp);
\`\`\`

### 2. Tìm Kiếm Nhị Phân Trong C++ STL
- \`lower_bound(v.begin(), v.end(), x)\`: Con trỏ tới phần tử đầu tiên $\\ge x$.
- \`upper_bound(v.begin(), v.end(), x)\`: Con trỏ tới phần tử đầu tiên $> x$.
- Lưu ý: Dãy phải được sắp xếp tăng dần trước khi gọi lower_bound/upper_bound.`
  },

  {
    id: 'topic-10',
    order: 10,
    phase: 'Phase 3 — Core Algorithms',
    title: 'Two Pointers & Sliding Window',
    description: 'Kỹ thuật hai con trỏ đối xứng, hai con trỏ cùng chiều và cửa sổ trượt (Sliding Window) để tối ưu độ phức tạp từ O(N^2) xuống O(N).',
    level: 'Trung cấp',
    difficulty: 'Intermediate',
    icon: 'ArrowRight',
    estimatedMinutes: 90,
    prerequisites: ['topic-9'],
    problemCodes: ['KYYEU'],
    guide: `### 1. Mẫu Cửa Sổ Trượt (Sliding Window)
\`\`\`cpp
int l = 0;
long long currentSum = 0;
int maxLen = 0;

for (int r = 0; r < n; ++r) {
    currentSum += a[r];
    while (currentSum > S && l <= r) {
        currentSum -= a[l];
        l++;
    }
    if (currentSum <= S) {
        maxLen = max(maxLen, r - l + 1);
    }
}
\`\`\`
- Độ phức tạp: $O(N)$ vì mỗi con trỏ \`l\` và \`r\` chỉ di chuyển về phía trước tối đa $N$ bước.`
  },

  {
    id: 'topic-11',
    order: 11,
    phase: 'Phase 3 — Core Algorithms',
    title: 'Greedy Algorithms & Interval Scheduling',
    description: 'Tư duy tham lam (Greedy Choice), chứng minh tính tối ưu cục bộ, bài toán phân bổ tài nguyên và sắp xếp lịch trình không giao nhau.',
    level: 'Trung cấp',
    difficulty: 'Intermediate',
    icon: 'Target',
    estimatedMinutes: 90,
    prerequisites: ['topic-9'],
    problemCodes: ['MUASAM', 'SCHEDULE', 'GUARD'],
    guide: `### 1. Bài Toán Sắp Xếp Lịch Trình (Interval Scheduling)
- Cho $N$ công việc với thời gian bắt đầu $s_i$ và kết thúc $e_i$. Chọn số lượng công việc nhiều nhất không giao nhau.
- **Chiến lược tham lam**: Sắp xếp các đoạn theo thời điểm kết thúc $e_i$ tăng dần. Luôn ưu tiên chọn công việc kết thúc sớm nhất để chừa lại nhiều thời gian nhất cho các công việc sau.

\`\`\`cpp
struct Interval {
    int start, end;
};

bool cmp(const Interval& a, const Interval& b) {
    return a.end < b.end;
}

int countJobs(vector<Interval>& jobs) {
    sort(jobs.begin(), jobs.end(), cmp);
    int cnt = 0, lastEnd = -1;
    for (const auto& job : jobs) {
        if (job.start >= lastEnd) {
            cnt++;
            lastEnd = job.end;
        }
    }
    return cnt;
}
\`\`\``
  },

  // ─── PHASE 4: RECURSION AND BACKTRACKING ─────────────────────────────────────
  {
    id: 'topic-12',
    order: 12,
    phase: 'Phase 4 — Recursion and Backtracking',
    title: 'Recursion & Backtracking (Permutations & Subsets)',
    description: 'Đệ quy, ngăn xếp gọi hàm (Call Stack), điều kiện dừng (Base Case), kỹ thuật quay lui duyệt toàn bộ không gian nghiệm (Hoán vị, Tổ hợp).',
    level: 'Trung cấp',
    difficulty: 'Intermediate',
    icon: 'Repeat',
    estimatedMinutes: 100,
    prerequisites: ['topic-3'],
    problemCodes: ['PASSWORD'],
    guide: `### 1. Khung Mẫu Thuật Toán Quay Lui (Backtracking)
\`\`\`cpp
void backtrack(int i) {
    for (int v = 1; v <= n; ++v) {
        if (!used[v]) {
            x[i] = v;
            used[v] = true;

            if (i == n) {
                // Đạt lời giải hoàn chỉnh, in hoặc xử lý
                printSolution();
            } else {
                backtrack(i + 1);
            }

            // Hoàn tác trạng thái (Backtrack step)
            used[v] = false;
        }
    }
}
\`\`\`

### 2. Giới Hạn Cần Chú Ý
- Sinh hoán vị: $O(N!)$, chỉ áp dụng khi $N \\le 10$.
- Sinh tập con: $O(2^N)$, chỉ áp dụng khi $N \\le 20$.`
  },

  // ─── PHASE 5: STANDARD DATA STRUCTURES ──────────────────────────────────────
  {
    id: 'topic-13',
    order: 13,
    phase: 'Phase 5 — Data Structures',
    title: 'Standard Data Structures (Vector, Stack, Queue, Set & Map)',
    description: 'Cấu trúc dữ liệu chuẩn trong C++ STL: vector, stack (LIFO), queue (FIFO), deque, set (Red-Black Tree), map, unordered_map (Hash Table) và priority_queue.',
    level: 'Trung cấp',
    difficulty: 'Intermediate',
    icon: 'Layers',
    estimatedMinutes: 120,
    prerequisites: ['topic-9'],
    problemCodes: [],
    guide: `### 1. Bảng Tra Cứu STL Containers & Độ Phức Tạp
| Cấu trúc | Thao tác chính | Độ phức tạp | Ứng dụng tiêu biểu |
| :--- | :--- | :---: | :--- |
| \`std::vector\` | \`push_back\`, \`[]\` | $O(1)$ | Mảng động, danh sách kề |
| \`std::stack\` | \`push\`, \`pop\`, \`top\` | $O(1)$ | LIFO, khử đệ quy, Monotonic Stack |
| \`std::queue\` | \`push\`, \`pop\`, \`front\` | $O(1)$ | FIFO, duyệt đồ thị BFS |
| \`std::deque\` | Thêm/xóa ở cả 2 đầu | $O(1)$ | Cửa sổ trượt min/max |
| \`std::priority_queue\` | \`push\`, \`pop\`, \`top\` | $O(\\log N)$ | Heap, thuật toán Dijkstra |
| \`std::set\` / \`std::map\` | Chèn, tìm kiếm, xóa | $O(\\log N)$ | Tập hợp có thứ tự, cây đỏ đen |
| \`std::unordered_map\` | Chèn, tìm kiếm | $O(1)$ tb | Bảng băm đếm nhanh |

### 2. Khuyến Nghị Sử Dụng
- Dùng \`priority_queue<int, vector<int>, greater<int>>\` để tạo min-heap.
- Cẩn thận với \`unordered_map\` trong Competitive Programming vì có thể bị anti-hash testcase đưa độ phức tạp về $O(N)$. Dùng custom hash nếu cần thiết.`
  },

  // ─── PHASE 6: INTERMEDIATE ALGORITHMS ───────────────────────────────────────
  {
    id: 'topic-14',
    order: 14,
    phase: 'Phase 6 — Intermediate Algorithms',
    title: 'Binary Search on Answer & Sieve of Eratosthenes',
    description: 'Tìm kiếm nhị phân trên không gian nghiệm (Binary Search on Answer), tính đơn điệu của hàm kiểm tra check(mid) và sàng nguyên tố Eratosthenes.',
    level: 'Trung cấp',
    difficulty: 'Intermediate',
    icon: 'Search',
    estimatedMinutes: 100,
    prerequisites: ['topic-4', 'topic-9'],
    problemCodes: ['WOOD', 'SODEP'],
    guide: `### 1. Tìm Kiếm Nhị Phân Trên Tập Kết Quả (Binary Search on Answer)
Áp dụng khi: Không thể tính trực tiếp đáp án, nhưng với một giá trị $X$ giả định, ta dễ dàng kiểm tra xem $X$ có thỏa mãn điều kiện hay không trong thời gian nhanh ($O(N)$), và hàm kiểm tra có tính đơn điệu (Monotonic).

\`\`\`cpp
long long low = 1, high = MAX_ANS, ans = -1;
while (low <= high) {
    long long mid = low + (high - low) / 2;
    if (check(mid)) {
        ans = mid;
        low = mid + 1; // Hoặc high = mid - 1 tùy bài toán tìm min hay max
    } else {
        high = mid - 1;
    }
}
\`\`\`

### 2. Sàng Nguyên Tố Eratosthenes
\`\`\`cpp
const int MAXN = 10000000;
bool isP[MAXN + 1];

void sieve() {
    fill(isP + 2, isP + MAXN + 1, true);
    for (int p = 2; p * p <= MAXN; ++p) {
        if (isP[p]) {
            for (int i = p * p; i <= MAXN; i += p) {
                isP[i] = false;
            }
        }
    }
}
\`\`\``
  },

  // ─── PHASE 7: DYNAMIC PROGRAMMING ───────────────────────────────────────────
  {
    id: 'topic-15',
    order: 15,
    phase: 'Phase 7 — Dynamic Programming',
    title: 'Introduction to Dynamic Programming & 1D State Transitions',
    description: 'Tư duy Quy hoạch động: Trạng thái (State), Hệ thức truy hồi (Transition), bài toán con gối nhau, Memoization vs Tabulation.',
    level: 'Nâng cao',
    difficulty: 'Advanced',
    icon: 'Sparkles',
    estimatedMinutes: 120,
    prerequisites: ['topic-6', 'topic-12'],
    problemCodes: ['NHAYECH', 'TRANGTRI'],
    guide: `### 1. Bốn Bước Thiết Kế Thuật Toán Quy Hoạch Động (DP)
1. **Định nghĩa trạng thái**: \`dp[i]\` đại diện cho điều gì? (Ví dụ: chi phí nhỏ nhất để nhảy đến bậc $i$).
2. **Hệ thức truy hồi (State Transition)**: Giá trị của \`dp[i]\` được tính như thế nào từ các trạng thái trước đó (\`dp[i-1]\`, \`dp[i-2]\`).
3. **Bài toán cơ sở (Base Cases)**: Các giá trị khởi tạo (\`dp[0] = 0\`, \`dp[1] = ...\`).
4. **Thứ tự tính toán**: Tính theo chiều tăng dần của chỉ số để đảm bảo trạng thái phụ thuộc đã được giải quyết xong.

### 2. Ví Dụ Bài Toán Ếch Nhảy
\`\`\`cpp
dp[1] = 0;
dp[2] = abs(h[2] - h[1]);
for (int i = 3; i <= n; ++i) {
    dp[i] = min(dp[i - 1] + abs(h[i] - h[i - 1]),
                dp[i - 2] + abs(h[i] - h[i - 2]));
}
\`\`\``
  },

  {
    id: 'topic-16',
    order: 16,
    phase: 'Phase 7 — Dynamic Programming',
    title: 'Knapsack DP & Longest Increasing Subsequence (LIS)',
    description: 'Bài toán Cái túi 0/1 Knapsack, Unbounded Knapsack, tối ưu hóa bộ nhớ 1 chiều và bài toán Dãy con tăng dài nhất (LIS).',
    level: 'Nâng cao',
    difficulty: 'Advanced',
    icon: 'Trophy',
    estimatedMinutes: 120,
    prerequisites: ['topic-15'],
    problemCodes: ['CHONQUA', 'PACKING', 'GROWTH'],
    guide: `### 1. 0/1 Knapsack (Tối Ưu Mảng 1 Chiều)
\`\`\`cpp
vector<long long> dp(W + 1, 0);

for (int i = 0; i < n; ++i) {
    // Duyệt ngược để mỗi đồ vật chỉ được chọn tối đa 1 lần
    for (int w = W; w >= weight[i]; --w) {
        dp[w] = max(dp[w], dp[w - weight[i]] + value[i]);
    }
}
\`\`\`

### 2. Dãy Con Tăng Dài Nhất (LIS) O(N log N)
\`\`\`cpp
vector<int> tails;
for (int x : a) {
    auto it = lower_bound(tails.begin(), tails.end(), x);
    if (it == tails.end()) {
        tails.push_back(x);
    } else {
        *it = x;
    }
}
int lisLength = tails.size();
\`\`\``
  },

  {
    id: 'topic-17',
    order: 17,
    phase: 'Phase 7 — Dynamic Programming',
    title: 'Grid Dynamic Programming & Tiling Problems',
    description: 'Quy hoạch động trên lưới 2 chiều, tìm đường đi thu hoạch cực trị và các bài toán lát gạch (Tiling DP).',
    level: 'Nâng cao',
    difficulty: 'Advanced',
    icon: 'Sparkles',
    estimatedMinutes: 120,
    prerequisites: ['topic-7', 'topic-15'],
    problemCodes: ['COLLECT', 'TILE'],
    guide: `### 1. Quy Hoạch Động Trên Lưới Ma Trận
- Gọi \`dp[i][j]\` là giá trị thu hoạch lớn nhất khi đi từ ô $(1,1)$ đến ô $(i,j)$ chỉ bằng các bước đi xuống hoặc sang phải:
  $$\\text{dp}[i][j] = a[i][j] + \\max(\\text{dp}[i - 1][j], \\text{dp}[i][j - 1])$$
- Xử lý ô cấm: Nếu $(i,j)$ là chướng ngại vật thì đặt \`dp[i][j] = -INF\`.

### 2. Bài Toán Lát Gạch (Tiling DP)
- Số cách lát gạch chữ nhật kích thước $2 \\times N$ bằng các viên gạch $2 \\times 1$:
  $$\\text{dp}[n] = \\text{dp}[n - 1] + \\text{dp}[n - 2]$$
- Ma trận chuyển trạng thái và nhân ma trận $O(\\log N)$ khi $N$ lên tới $10^{18}$.`
  },

  // ─── PHASE 8: GRAPH ALGORITHMS ──────────────────────────────────────────────
  {
    id: 'topic-18',
    order: 18,
    phase: 'Phase 8 — Graph Algorithms',
    title: 'Graph Representation, Traversal (BFS/DFS) & Shortest Paths',
    description: 'Biểu diễn đồ thị bằng danh sách kề (Adjacency List), duyệt BFS/DFS, thuật toán Dijkstra tìm đường đi ngắn nhất trên đồ thị có trọng số không âm.',
    level: 'Nâng cao',
    difficulty: 'Advanced',
    icon: 'Compass',
    estimatedMinutes: 150,
    prerequisites: ['topic-13'],
    problemCodes: ['HANHTRINH'],
    guide: `### 1. Biểu Diễn Đồ Thị Trọng Số
\`\`\`cpp
const int MAXN = 100005;
vector<pair<int, int>> adj[MAXN]; // adj[u] chứa các cặp {v, weight}
\`\`\`

### 2. Thuật Toán Dijkstra (Tìm Đường Đi Ngắn Nhất)
\`\`\`cpp
vector<long long> dist(n + 1, 1e18);
priority_queue<pair<long long, int>, vector<pair<long long, int>>, greater<>> pq;

dist[startNode] = 0;
pq.push({0, startNode});

while (!pq.empty()) {
    auto [d, u] = pq.top();
    pq.pop();
    if (d > dist[u]) continue;

    for (auto [v, w] : adj[u]) {
        if (dist[u] + w < dist[v]) {
            dist[v] = dist[u] + w;
            pq.push({dist[v], v});
        }
    }
}
\`\`\`
- Độ phức tạp: $O((V + E) \\log V)$.`
  },

  {
    id: 'topic-19',
    order: 19,
    phase: 'Phase 8 — Graph Algorithms',
    title: 'Minimum Spanning Tree (MST) & Network Optimization',
    description: 'Cây khung nhỏ nhất (MST) với thuật toán Kruskal và Prim, cấu trúc dữ liệu Disjoint Set Union (DSU / DSN) tối ưu gộp tập hợp.',
    level: 'Nâng cao',
    difficulty: 'Advanced',
    icon: 'GitFork',
    estimatedMinutes: 120,
    prerequisites: ['topic-18'],
    problemCodes: ['TRANSPORT', 'RESOURCE'],
    guide: `### 1. Cấu Trúc Disjoint Set Union (DSU) Tối Ưu
\`\`\`cpp
struct DSU {
    vector<int> parent;
    DSU(int n) : parent(n + 1) {
        iota(parent.begin(), parent.end(), 0);
    }
    int find(int u) {
        return parent[u] == u ? u : parent[u] = find(parent[u]);
    }
    bool unite(int u, int v) {
        int rootU = find(u), rootV = find(v);
        if (rootU == rootV) return false;
        parent[rootU] = rootV;
        return true;
    }
};
\`\`\`

### 2. Thuật Toán Kruskal Tìm Cây Khung Nhỏ Nhất
- Sắp xếp tất cả các cạnh theo trọng số tăng dần.
- Duyệt qua từng cạnh, nếu hai đỉnh chưa thuộc cùng thành phần liên thông (kiểm tra bằng DSU), thêm cạnh đó vào cây khung và gộp hai đỉnh.
- Dừng lại khi đã chọn đủ $V - 1$ cạnh. Độ phức tạp: $O(E \\log E)$.`
  },

  // ─── PHASE 9: ADVANCED COMPETITIVE PROGRAMMING ──────────────────────────────
  {
    id: 'topic-20',
    order: 20,
    phase: 'Phase 9 — Advanced Competitive Programming',
    title: 'Monotonic Stack/Queue, Segment Tree & Advanced Techniques',
    description: 'Ngăn xếp/Hàng đợi đơn điệu (Monotonic Stack/Queue), cây phân đoạn Segment Tree, Fenwick Tree (BIT), cây tiền tố Trie.',
    level: 'Nâng cao',
    difficulty: 'Advanced',
    icon: 'Cpu',
    estimatedMinutes: 180,
    prerequisites: ['topic-13', 'topic-16'],
    problemCodes: ['DELNUM'],
    guide: `### 1. Kỹ Thuật Ngăn Xếp Đơn Điệu (Monotonic Stack)
- Sử dụng stack duy trì các phần tử tăng dần hoặc giảm dần để tìm phần tử lớn hơn/nhỏ hơn gần nhất bên trái hoặc bên phải trong thời gian $O(N)$.
- Ứng dụng xóa $K$ chữ số để được số lớn nhất (\`DELNUM\`), tìm hình chữ nhật lớn nhất trong biểu đồ cột, bài toán nhìn thấy tòa nhà cao tầng.

### 2. Cây Phân Đoạn (Segment Tree) Cơ Bản
- Cấu trúc cây quản lý mảng kích thước $N$:
  - Cập nhật một phần tử tại vị trí $p$: $O(\\log N)$.
  - Truy vấn min/max/sum trên đoạn $[L, R]$ bất kỳ: $O(\\log N)$.
- Xây dựng cây trong $O(N)$, bộ nhớ sử dụng $4N$.`
  }
];

const roadmapSeeds = require('./seeds/roadmap/index.cjs');

module.exports = {
  ALGORITHM_ROADMAP_TOPICS,
  ROADMAP_PROBLEMS: roadmapSeeds.REUSED_RM_PROBLEMS,
  ...roadmapSeeds
};
