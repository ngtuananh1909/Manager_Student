'use strict';

/**
 * ChauCaoJudge — The 12 Existing Reused Roadmap Problems (RM_*) + Legacy Problem Metadata & Migration Map
 *
 * Each of the 12 RM_* problems has:
 * - skills: canonical skill tags from SKILLS_SEED
 * - difficulty: 'Dễ' | 'Trung bình' | 'Khó' (plus difficultyLevel 1..5)
 * - role: 'practice' | 'combined' | 'review' | 'checkpoint'
 * - reviewStatus: 'reviewed' | 'needs_admin_review'
 * - 10 deterministic testcases (2 samples + 8 edge/random tests) generated from reference logic
 */

function makeTestCases(pairs) {
  const scorePerTest = 10; // 10 tests * 10 = 100 points
  return pairs.map(([input, expectedOutput], idx) => ({
    id: `tc-${idx + 1}`,
    name: `test${String(idx + 1).padStart(2, '0')}`,
    input: String(input).endsWith('\n') ? String(input) : `${input}\n`,
    expectedOutput: String(expectedOutput).endsWith('\n') ? String(expectedOutput) : `${expectedOutput}\n`,
    isSample: idx < 2,
    isTrap: idx === pairs.length - 1,
    score: scorePerTest
  }));
}

const EXISTING_RM_PROBLEMS_SEED = [
  // 1. RM_FASTIO (maps to legacy CAU1) -> L1_01
  {
    code: 'RM_FASTIO',
    legacyCode: 'CAU1',
    lessonId: 'L1_01',
    title: 'Chia Phần Thưởng Nhanh (Fast I/O)',
    difficulty: 'Dễ',
    difficultyLevel: 1,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['cpp_io'],
    role: 'practice',
    reviewStatus: 'reviewed',
    description: 'Cho N quyển vở chia đều cho K học sinh. Tính số vở mỗi học sinh nhận được và số vở còn dư.',
    statement: `### Đề bài
Ban tổ chức có $N$ quyển vở muốn chia đều cho $K$ bạn học sinh trong lớp xuất sắc.
Hãy viết chương trình sử dụng nhập xuất chuẩn C++ (\`cin\` / \`cout\` kết hợp Fast I/O) để tính:
1. Số quyển vở mỗi bạn nhận được.
2. Số quyển vở còn thừa lại sau khi chia đều.

### Dữ liệu vào (Input)
- Một dòng duy nhất chứa hai số nguyên dương $N$ và $K$ ($1 \\le N, K \\le 10^9$).

### Kết quả ra (Output)
- In ra trên một dòng hai số nguyên cách nhau một dấu cách: thương nguyên $\\lfloor N / K \\rfloor$ và số dư $N \\bmod K$.`,
    inputDescription: 'Một dòng chứa hai số nguyên dương N và K (1 <= N, K <= 10^9).',
    outputDescription: 'Hai số nguyên: số vở mỗi bạn nhận được và số vở còn dư, cách nhau 1 dấu cách.',
    constraints: '1 <= N, K <= 10^9',
    samples: [
      { input: '76 5', output: '15 1', explanation: '76 chia 5 được 15 quyển, dư 1 quyển.' },
      { input: '100 25', output: '4 0', explanation: '100 chia hết cho 25 được 4, dư 0.' }
    ],
    hints: [
      'Sử dụng toán tử chia nguyên `/` để lấy thương và toán tử `%` để lấy phần dư.',
      'Thêm `ios::sync_with_stdio(false); cin.tie(nullptr);` ở đầu hàm `main()` để làm quen với chuẩn Fast I/O.',
      'Đừng quên in dấu cách `" "` giữa hai kết quả và xuống dòng bằng `\'\\n\'`.'
    ],
    solution: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    long long n, k;
    if (cin >> n >> k) {
        cout << (n / k) << " " << (n % k) << "\\n";
    }
    return 0;
}
`,
    testCases: makeTestCases([
      ['76 5', '15 1'],
      ['100 25', '4 0'],
      ['1 1', '1 0'],
      ['7 10', '0 7'],
      ['999999999 10', '99999999 9'],
      ['1000000000 3', '333333333 1'],
      ['1000000000 1000000000', '1 0'],
      ['987654321 123456', '8000 73121'],
      ['42 7', '6 0'],
      ['1000000000 999999999', '1 1']
    ])
  },

  // 2. RM_COMPARE (maps to legacy CAU2) -> L1_04
  {
    code: 'RM_COMPARE',
    legacyCode: 'CAU2',
    lessonId: 'L1_04',
    title: 'So Sánh Điểm Số (If / Else)',
    difficulty: 'Dễ',
    difficultyLevel: 1,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['branch_logic', 'cpp_io'],
    role: 'practice',
    reviewStatus: 'reviewed',
    description: 'Cho điểm số của hai lượt thi A và B. Tìm điểm số cao nhất trong hai lượt.',
    statement: `### Đề bài
Trong buổi kiểm tra thực hành, mỗi học sinh được nộp bài hai lượt với điểm số lần lượt là $A$ và $B$. Hệ thống lấy điểm cao hơn trong hai lượt làm kết quả chính thức.
Hãy viết chương trình dùng câu lệnh rẽ nhánh \`if / else\` để tìm điểm số chính thức.

### Dữ liệu vào (Input)
- Một dòng chứa hai số nguyên $A$ và $B$ ($-10^9 \\le A, B \\le 10^9$).

### Kết quả ra (Output)
- Một số nguyên duy nhất là giá trị lớn hơn (hoặc bằng nếu $A = B$) giữa $A$ và $B$.`,
    inputDescription: 'Hai số nguyên A và B (-10^9 <= A, B <= 10^9).',
    outputDescription: 'Giá trị lớn nhất giữa A và B.',
    constraints: '-10^9 <= A, B <= 10^9',
    samples: [
      { input: '13 65', output: '65', explanation: '65 lớn hơn 13.' },
      { input: '90 90', output: '90', explanation: 'Hai số bằng nhau nên kết quả là 90.' }
    ],
    hints: [
      'Dùng câu lệnh `if (a >= b)` để kiểm tra xem `a` có lớn hơn hoặc bằng `b` không.',
      'Nếu đúng thì in `a`, ngược lại (`else`) in `b`.',
      'Kiểm tra cả trường hợp số âm hoặc hai số bằng nhau.'
    ],
    solution: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    long long a, b;
    if (cin >> a >> b) {
        if (a >= b) cout << a << "\\n";
        else cout << b << "\\n";
    }
    return 0;
}
`,
    testCases: makeTestCases([
      ['13 65', '65'],
      ['90 90', '90'],
      ['100 20', '100'],
      ['0 -5', '0'],
      ['-100 -20', '-20'],
      ['1000000000 -1000000000', '1000000000'],
      ['-999999999 -999999998', '-999999998'],
      ['0 0', '0'],
      ['42 43', '43'],
      ['1000000000 999999999', '1000000000']
    ])
  },

  // 3. RM_LOGIC (maps to legacy CAU3) -> L1_05
  {
    code: 'RM_LOGIC',
    legacyCode: 'CAU3',
    lessonId: 'L1_05',
    title: 'Xét Tuyển Đội Tuyển (Toán Tử Logic)',
    difficulty: 'Dễ',
    difficultyLevel: 1,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['branch_logic', 'cpp_io'],
    role: 'practice',
    reviewStatus: 'reviewed',
    description: 'Kiểm tra điều kiện đạt chuẩn vào đội tuyển từ điểm Lý thuyết và Thực hành.',
    statement: `### Đề bài
Để vượt qua vòng sơ loại đội tuyển Tin học trẻ, thí sinh cần thỏa mãn **đồng thời** hai điều kiện:
1. Tổng điểm hai phần thi Lý thuyết ($A$) và Thực hành ($B$) phải đạt từ $100$ điểm trở lên ($A + B \\ge 100$).
2. Không có phần thi nào bị điểm liệt dưới $40$ điểm ($A \\ge 40$ **và** $B \\ge 40$).

Hãy in ra \`DAT\` nếu thí sinh đủ điều kiện, ngược lại in ra \`KHONG DAT\`.

### Dữ liệu vào (Input)
- Một dòng gồm hai số nguyên không âm $A, B$ ($0 \\le A, B \\le 100$).

### Kết quả ra (Output)
- In ra \`DAT\` hoặc \`KHONG DAT\`.`,
    inputDescription: 'Hai số nguyên A, B (0 <= A, B <= 100).',
    outputDescription: 'In ra DAT hoặc KHONG DAT.',
    constraints: '0 <= A, B <= 100',
    samples: [
      { input: '71 78', output: 'DAT', explanation: 'Tổng = 149 >= 100 và cả hai môn đều >= 40.' },
      { input: '85 35', output: 'KHONG DAT', explanation: 'Tổng = 120 >= 100 nhưng môn thứ hai = 35 < 40.' }
    ],
    hints: [
      'Sử dụng toán tử logic AND (`&&`) để nối các điều kiện bắt buộc phải cùng đúng.',
      'Điều kiện đầy đủ là `(a + b >= 100) && (a >= 40) && (b >= 40)`.',
      'Chú ý in chính xác chuỗi in hoa `DAT` hoặc `KHONG DAT`.'
    ],
    solution: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int a, b;
    if (cin >> a >> b) {
        if (a + b >= 100 && a >= 40 && b >= 40) {
            cout << "DAT\\n";
        } else {
            cout << "KHONG DAT\\n";
        }
    }
    return 0;
}
`,
    testCases: makeTestCases([
      ['71 78', 'DAT'],
      ['85 35', 'KHONG DAT'],
      ['60 40', 'DAT'],
      ['40 60', 'DAT'],
      ['50 49', 'KHONG DAT'],
      ['39 100', 'KHONG DAT'],
      ['100 39', 'KHONG DAT'],
      ['100 100', 'DAT'],
      ['0 0', 'KHONG DAT'],
      ['40 59', 'KHONG DAT']
    ])
  },

  // 4. RM_TICKET (maps to legacy GIAVE) -> L1_06
  {
    code: 'RM_TICKET',
    legacyCode: 'GIAVE',
    lessonId: 'L1_06',
    title: 'Tính Giá Vé Bảo Tàng (Rẽ Nhánh Nhiều Mức)',
    difficulty: 'Dễ',
    difficultyLevel: 1,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['branch_logic', 'arithmetic_mod_cast'],
    role: 'practice',
    reviewStatus: 'reviewed',
    description: 'Tính số tiền vé phải trả theo độ tuổi của khách tham quan bảo tàng.',
    statement: `### Đề bài
Bảo tàng Khoa học áp dụng chính sách giảm giá vé theo độ tuổi $T$ của khách tham quan trên giá vé gốc $P$ (luôn là số chẵn):
- Trẻ nhỏ dưới $6$ tuổi ($T < 6$): **Miễn phí** ($0$ đồng).
- Học sinh từ $6$ đến dưới $18$ tuổi ($6 \\le T < 18$): Giảm $50\\%$, tức phải trả $P / 2$.
- Người lớn từ $18$ đến dưới $60$ tuổi ($18 \\le T < 60$): Trả đủ $100\\%$ giá vé gốc $P$.
- Người cao tuổi từ $60$ tuổi trở lên ($T \\ge 60$): Giảm $50\\%$, tức phải trả $P / 2$.

Cho tuổi $T$ và giá vé gốc $P$, hãy tính số tiền khách phải trả.

### Dữ liệu vào (Input)
- Một dòng chứa hai số nguyên $T$ và $P$ ($1 \\le T \\le 120$, $2 \\le P \\le 10^6$, $P$ là số chẵn).

### Kết quả ra (Output)
- Một số nguyên duy nhất là số tiền vé phải trả.`,
    inputDescription: 'Hai số nguyên T (tuổi) và P (giá vé gốc chẵn).',
    outputDescription: 'Số tiền vé phải trả.',
    constraints: '1 <= T <= 120, 2 <= P <= 10^6, P chẵn',
    samples: [
      { input: '11 478', output: '239', explanation: '11 tuổi thuộc nhóm 6..17 nên trả 478 / 2 = 239.' },
      { input: '25 500', output: '500', explanation: '25 tuổi thuộc nhóm người lớn 18..59 nên trả nguyên giá 500.' }
    ],
    hints: [
      'Dùng cấu trúc `if ... else if ... else` theo thứ tự tăng dần của độ tuổi $T$.',
      'Trường hợp 1: `if (t < 6)` kết quả là `0`.',
      'Trường hợp 2: `else if (t < 18 || t >= 60)` kết quả là `p / 2`, ngược lại là `p`.'
    ],
    solution: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    long long t, p;
    if (cin >> t >> p) {
        if (t < 6) cout << 0 << "\\n";
        else if (t < 18 || t >= 60) cout << (p / 2) << "\\n";
        else cout << p << "\\n";
    }
    return 0;
}
`,
    testCases: makeTestCases([
      ['11 478', '239'],
      ['25 500', '500'],
      ['5 1000', '0'],
      ['6 1000', '500'],
      ['17 800', '400'],
      ['18 800', '800'],
      ['59 800', '800'],
      ['60 800', '400'],
      ['80 1000000', '500000'],
      ['1 2', '0']
    ])
  },

  // 5. RM_LOOPSUM (maps to legacy TONGCHAN) -> L1_07
  {
    code: 'RM_LOOPSUM',
    legacyCode: 'TONGCHAN',
    lessonId: 'L1_07',
    title: 'Tổng Các Số Chẵn (Vòng Lặp For)',
    difficulty: 'Dễ',
    difficultyLevel: 1,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['loops_basic', 'int_types_overflow'],
    role: 'practice',
    reviewStatus: 'reviewed',
    description: 'Tính tổng tất cả các số nguyên dương chẵn không vượt quá N.',
    statement: `### Đề bài
Cho số nguyên dương $N$. Hãy tính tổng tất cả các số nguyên dương **chẵn** trong đoạn từ $1$ đến $N$:
$$S = \\sum_{i=1, \\, i \\text{ chẵn}}^{N} i$$

### Dữ liệu vào (Input)
- Một dòng chứa số nguyên dương $N$ ($1 \\le N \\le 10^6$).

### Kết quả ra (Output)
- Một số nguyên duy nhất là tổng các số chẵn từ $1$ đến $N$.`,
    inputDescription: 'Số nguyên dương N (1 <= N <= 10^6).',
    outputDescription: 'Tổng các số chẵn trong đoạn [1, N].',
    constraints: '1 <= N <= 10^6',
    samples: [
      { input: '7', output: '12', explanation: 'Các số chẵn <= 7 là 2, 4, 6. Tổng = 2 + 4 + 6 = 12.' },
      { input: '10', output: '30', explanation: '2 + 4 + 6 + 8 + 10 = 30.' }
    ],
    hints: [
      'Khi $N = 10^6$, tổng các số chẵn xấp xỉ $2.5 \\times 10^{11}$, vượt quá giới hạn kiểu `int`. Hãy khai báo biến tổng kiểu `long long`.',
      'Khởi tạo `long long sum = 0;` trước vòng lặp.',
      'Duyệt `for (int i = 2; i <= n; i += 2) sum += i;` rồi in ra `sum`.'
    ],
    solution: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (cin >> n) {
        long long sum = 0;
        for (int i = 2; i <= n; i += 2) {
            sum += i;
        }
        cout << sum << "\\n";
    }
    return 0;
}
`,
    testCases: makeTestCases([
      ['7', '12'],
      ['10', '30'],
      ['1', '0'],
      ['2', '2'],
      ['99', '2450'],
      ['100', '2550'],
      ['1000', '250500'],
      ['99999', '2499950000'],
      ['100000', '2500050000'],
      ['1000000', '250000500000']
    ])
  },

  // 6. RM_DIVISORS (maps to legacy DIEMTHUONG / UOCSO) -> L2_02
  {
    code: 'RM_DIVISORS',
    legacyCode: 'DIEMTHUONG',
    lessonId: 'L2_02',
    title: 'Đếm Số Lượng Ước Số Trong O(sqrt N)',
    difficulty: 'Dễ',
    difficultyLevel: 2,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['divisors_primes_sqrt', 'loops_basic', 'int_types_overflow'],
    role: 'practice',
    reviewStatus: 'reviewed',
    description: 'Đếm số ước nguyên dương của số nguyên dương N (N lên tới 10^12) trong thời gian O(sqrt N).',
    statement: `### Đề bài
Cho số nguyên dương $N$. Hãy đếm số lượng ước nguyên dương của $N$.

### Dữ liệu vào (Input)
- Một dòng duy nhất chứa số nguyên dương $N$ ($1 \\le N \\le 10^{12}$).

### Kết quả ra (Output)
- Một số nguyên duy nhất là số lượng ước nguyên dương của $N$.`,
    inputDescription: 'Một số nguyên dương N (1 <= N <= 10^12).',
    outputDescription: 'Số lượng ước nguyên dương của N.',
    constraints: '1 <= N <= 10^12',
    samples: [
      { input: '12', output: '6', explanation: 'Các ước của 12 là 1, 2, 3, 4, 6, 12 (6 ước).' },
      { input: '36', output: '9', explanation: '36 là số chính phương, có các ước 1, 2, 3, 4, 6, 9, 12, 18, 36 (9 ước).' }
    ],
    hints: [
      'Với $N \\le 10^{12}$, vòng lặp từ $1$ đến $N$ sẽ bị quá thời gian (TLE). Hãy chỉ duyệt $i$ từ $1$ đến khi $i \\times i \\le N$.',
      'Mỗi khi $N \\bmod i == 0$, ta tìm được cặp ước $(i, N / i)$.',
      'Nếu $i \\times i == N$ (tức $i = N / i$), chỉ cộng thêm $1$ ước để tránh đếm trùng.'
    ],
    solution: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    long long n;
    if (cin >> n) {
        long long cnt = 0;
        for (long long i = 1; i * i <= n; ++i) {
            if (n % i == 0) {
                cnt++;
                if (i * i != n) cnt++;
            }
        }
        cout << cnt << "\\n";
    }
    return 0;
}
`,
    testCases: makeTestCases([
      ['12', '6'],
      ['36', '9'],
      ['1', '1'],
      ['2', '2'],
      ['97', '2'],
      ['1000000', '49'],
      ['999999999989', '2'],
      ['1000000000000', '169'],
      ['963761198400', '6720'],
      ['999998000001', '9']
    ])
  },

  // 7. RM_PRIME (maps to legacy SODEP) -> L2_06
  {
    code: 'RM_PRIME',
    legacyCode: 'SODEP',
    lessonId: 'L2_06',
    title: 'Kiểm Tra Số Nguyên Tố O(sqrt N)',
    difficulty: 'Dễ',
    difficultyLevel: 2,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['divisors_primes_sqrt', 'functions_ref', 'int_types_overflow'],
    role: 'practice',
    reviewStatus: 'reviewed',
    description: 'Kiểm tra một số nguyên N (lên tới 10^12) có phải là số nguyên tố hay không.',
    statement: `### Đề bài
Một số nguyên dương $N$ được gọi là **số nguyên tố** nếu nó lớn hơn $1$ và chỉ có đúng hai ước nguyên dương là $1$ và chính nó.
Cho số nguyên $N$, hãy kiểm tra xem $N$ có phải là số nguyên tố hay không.

### Dữ liệu vào (Input)
- Một dòng chứa số nguyên $N$ ($0 \\le N \\le 10^{12}$).

### Kết quả ra (Output)
- In ra \`YES\` nếu $N$ là số nguyên tố, ngược lại in ra \`NO\`.`,
    inputDescription: 'Một số nguyên N (0 <= N <= 10^12).',
    outputDescription: 'In ra YES nếu N là số nguyên tố, ngược lại in ra NO.',
    constraints: '0 <= N <= 10^12',
    samples: [
      { input: '17', output: 'YES', explanation: '17 chỉ chia hết cho 1 và 17.' },
      { input: '1', output: 'NO', explanation: 'Số 1 không phải là số nguyên tố theo định nghĩa.' }
    ],
    hints: [
      'Xử lý ngay các trường hợp cơ sở: nếu $N < 2$ thì chắc chắn không phải số nguyên tố (`NO`).',
      'Viết hàm `bool isPrime(long long n)` duyệt $i$ từ $2$ đến khi $i \\times i \\le n$. Nếu có bất kỳ $i$ nào mà $n \\bmod i == 0$ thì trả về `false`.',
      'Chú意 dùng kiểu `long long` cho cả $n$ và biến chạy $i$ để `i * i` không bị tràn số khi $n = 10^{12}$.'
    ],
    solution: `#include <iostream>
using namespace std;

bool isPrime(long long n) {
    if (n < 2) return false;
    for (long long i = 2; i * i <= n; ++i) {
        if (n % i == 0) return false;
    }
    return true;
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    long long n;
    if (cin >> n) {
        cout << (isPrime(n) ? "YES\\n" : "NO\\n");
    }
    return 0;
}
`,
    testCases: makeTestCases([
      ['17', 'YES'],
      ['1', 'NO'],
      ['0', 'NO'],
      ['2', 'YES'],
      ['3', 'YES'],
      ['4', 'NO'],
      ['999999937', 'YES'],
      ['999999999989', 'YES'],
      ['999998000001', 'NO'],
      ['1000000000000', 'NO']
    ])
  },

  // 8. RM_TWOPOINTERS (maps to legacy KYYEU) -> L5_05
  {
    code: 'RM_TWOPOINTERS',
    legacyCode: 'KYYEU',
    lessonId: 'L5_05',
    title: 'Ghép Đôi Chụp Ảnh Kỷ Yếu (Two Pointers)',
    difficulty: 'Trung bình',
    difficultyLevel: 3,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['two_pointers_window', 'stl_sort_cmp', 'stl_vector_pair'],
    role: 'practice',
    reviewStatus: 'reviewed',
    description: 'Đếm số cặp phần tử có tổng không vượt quá S bằng kỹ thuật sắp xếp và hai con trỏ.',
    statement: `### Đề bài
Lớp học có $N$ học sinh với trọng lượng hành lý lần lượt là $A_1, A_2, \\dots, A_N$. Nhà trường muốn ghép các học sinh thành từng cặp hai người sao cho tổng trọng lượng hành lý của hai người trong một cặp không vượt quá $S$ ($A_i + A_j \\le S$ với $i < j$).
Hãy đếm xem có tất cả bao nhiêu cặp chỉ số $(i, j)$ ($1 \\le i < j \\le N$) thỏa mãn $A_i + A_j \\le S$.

### Dữ liệu vào (Input)
- Dòng 1: Hai số nguyên dương $N$ và $S$ ($2 \\le N \\le 2 \\times 10^5$, $1 \\le S \\le 2 \\times 10^9$).
- Dòng 2: $N$ số nguyên dương $A_1, A_2, \\dots, A_N$ ($1 \\le A_i \\le 10^9$).

### Kết quả ra (Output)
- Một số nguyên duy nhất là số cặp $(i, j)$ thỏa mãn $A_i + A_j \\le S$.`,
    inputDescription: 'Dòng 1: N và S. Dòng 2: N số nguyên dương A_i.',
    outputDescription: 'Số lượng cặp (i, j) với i < j thỏa mãn A_i + A_j <= S.',
    constraints: '2 <= N <= 2*10^5, 1 <= S <= 2*10^9, 1 <= A_i <= 10^9',
    samples: [
      { input: '5 10\n2 7 4 5 8', output: '6', explanation: 'Sau khi sắp xếp [2, 4, 5, 7, 8], các cặp có tổng <= 10 là (2,4), (2,5), (2,7), (2,8), (4,5), (4,5)->tổng cộng 6 cặp.' },
      { input: '4 5\n3 3 3 3', output: '0', explanation: 'Mọi cặp đều có tổng = 6 > 5.' }
    ],
    hints: [
      'Thứ tự các phần tử không làm thay đổi số cặp $(i, j)$ có $A_i + A_j \\le S$. Hãy sắp xếp mảng tăng dần bằng `std::sort`.',
      'Đặt hai con trỏ `l = 0` và `r = n - 1`. Khi `a[l] + a[r] > S`, giảm `r--`.',
      'Khi `a[l] + a[r] <= S`, mọi phần tử từ `l + 1` đến `r` ghép với `a[l]` đều thỏa mãn, nên ta cộng `(r - l)` vào biến đếm `long long ans` rồi tăng `l++`.'
    ],
    solution: `#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    long long s;
    if (!(cin >> n >> s)) return 0;
    vector<long long> a(n);
    for (int i = 0; i < n; ++i) cin >> a[i];
    sort(a.begin(), a.end());
    long long ans = 0;
    int l = 0, r = n - 1;
    while (l < r) {
        if (a[l] + a[r] <= s) {
            ans += (r - l);
            l++;
        } else {
            r--;
        }
    }
    cout << ans << "\\n";
    return 0;
}
`,
    testCases: makeTestCases([
      ['5 10\n2 7 4 5 8', '6'],
      ['4 5\n3 3 3 3', '0'],
      ['2 10\n5 5', '1'],
      ['5 100\n10 20 30 40 50', '10'],
      ['6 12\n1 2 5 7 9 11', '8'],
      ['6 7\n1 2 3 4 5 6', '9'],
      ['5 2000000000\n1000000000 1000000000 1000000000 1000000000 1000000000', '10'],
      ['7 15\n8 3 12 5 7 1 10', '13'],
      ['8 20\n2 4 6 8 10 12 14 16', '16'],
      ['5 9\n5 5 5 5 5', '0']
    ])
  },

  // 9. RM_GREEDY (maps to legacy MUASAM) -> L5_09
  {
    code: 'RM_GREEDY',
    legacyCode: 'MUASAM',
    lessonId: 'L5_09',
    title: 'Mua Sắm Tối Đa Món Quà (Tham Lam Sắp Xếp)',
    difficulty: 'Dễ',
    difficultyLevel: 2,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['greedy_techniques', 'stl_sort_cmp', 'stl_vector_pair'],
    role: 'practice',
    reviewStatus: 'reviewed',
    description: 'Chọn mua được nhiều món quà nhất với ngân sách B cho trước.',
    statement: `### Đề bài
Cửa hàng lưu niệm có $N$ món quà với giá tiền lần lượt là $C_1, C_2, \\dots, C_N$. Bạn có ngân sách tối đa là $B$ đồng.
Hãy tìm số lượng món quà **nhiều nhất** mà bạn có thể mua được (mỗi món quà chỉ được mua tối đa 1 lần).

### Dữ liệu vào (Input)
- Dòng 1: Hai số nguyên dương $N$ và $B$ ($1 \\le N \\le 2 \\times 10^5$, $1 \\le B \\le 10^{14}$).
- Dòng 2: $N$ số nguyên dương $C_1, C_2, \\dots, C_N$ ($1 \\le C_i \\le 10^9$).

### Kết quả ra (Output)
- Một số nguyên duy nhất là số món quà tối đa mua được.`,
    inputDescription: 'Dòng 1: N và B. Dòng 2: N số nguyên dương C_i.',
    outputDescription: 'Số lượng món quà tối đa mua được.',
    constraints: '1 <= N <= 2*10^5, 1 <= B <= 10^14, 1 <= C_i <= 10^9',
    samples: [
      { input: '5 15\n8 3 5 2 9', output: '3', explanation: 'Ưu tiên mua các món rẻ nhất: 2 + 3 + 5 = 10 <= 15 (3 món).' },
      { input: '3 5\n10 20 30', output: '0', explanation: 'Không đủ tiền mua món nào.' }
    ],
    hints: [
      'Để mua được nhiều món quà nhất với cùng một số tiền, ta luôn ưu tiên chọn món quà có giá rẻ nhất trước.',
      'Hãy sắp xếp mảng giá tiền $C$ tăng dần bằng `std::sort`.',
      'Duyệt từ đầu mảng, nếu $B \\ge C_i$ thì trừ $B -= C_i$ và tăng biến đếm; ngược lại dừng vòng lặp.'
    ],
    solution: `#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    long long b;
    if (!(cin >> n >> b)) return 0;
    vector<long long> c(n);
    for (int i = 0; i < n; ++i) cin >> c[i];
    sort(c.begin(), c.end());
    int cnt = 0;
    for (int i = 0; i < n; ++i) {
        if (b >= c[i]) {
            b -= c[i];
            cnt++;
        } else {
            break;
        }
    }
    cout << cnt << "\\n";
    return 0;
}
`,
    testCases: makeTestCases([
      ['5 15\n8 3 5 2 9', '3'],
      ['3 5\n10 20 30', '0'],
      ['1 10\n10', '1'],
      ['4 100\n25 25 25 25', '4'],
      ['6 20\n5 5 5 5 5 5', '4'],
      ['5 10\n1 2 3 4 5', '4'],
      ['7 50\n12 7 19 3 25 8 14', '5'],
      ['5 5000000000\n1000000000 1000000000 1000000000 1000000000 1000000000', '5'],
      ['6 18\n9 8 7 6 5 4', '3'],
      ['4 9\n3 4 3 4', '2']
    ])
  },

  // 10. RM_FROGJUMP (maps to legacy NHAYECH) -> L6_02
  {
    code: 'RM_FROGJUMP',
    legacyCode: 'NHAYECH',
    lessonId: 'L6_02',
    title: 'Chú Ếch Nhảy Đá (Quy Hoạch Động 1D)',
    difficulty: 'Trung bình',
    difficultyLevel: 2,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['dp_1d_knapsack', 'stl_vector_pair', 'int_types_overflow'],
    role: 'practice',
    reviewStatus: 'reviewed',
    description: 'Tìm tổng chi phí năng lượng nhỏ nhất để chú ếch nhảy từ hòn đá 1 đến hòn đá N.',
    statement: `### Đề bài
Có $N$ hòn đá xếp thẳng hàng, đánh số từ $1$ đến $N$. Hòn đá thứ $i$ có độ cao $H_i$.
Ban đầu chú ếch đứng ở hòn đá $1$. Từ hòn đá $i$, chú ếch có thể nhảy tới hòn đá $i+1$ hoặc $i+2$ với chi phí năng lượng bằng $|H_i - H_j|$ (trong đó $j$ là hòn đá nhảy tới).
Hãy tìm tổng chi phí năng lượng **nhỏ nhất** để chú ếch nhảy đến được hòn đá $N$.

### Dữ liệu vào (Input)
- Dòng 1: Số nguyên $N$ ($2 \\le N \\le 2 \\times 10^5$).
- Dòng 2: $N$ số nguyên $H_1, H_2, \\dots, H_N$ ($1 \\le H_i \\le 10^9$).

### Kết quả ra (Output)
- Một số nguyên duy nhất là chi phí năng lượng nhỏ nhất.`,
    inputDescription: 'Dòng 1: N. Dòng 2: N số nguyên H_1..H_N.',
    outputDescription: 'Chi phí năng lượng nhỏ nhất để nhảy từ đá 1 đến đá N.',
    constraints: '2 <= N <= 2*10^5, 1 <= H_i <= 10^9',
    samples: [
      { input: '4\n10 30 40 20', output: '30', explanation: 'Nhảy 1 -> 2 -> 4 tốn |10-30| + |30-20| = 20 + 10 = 30.' },
      { input: '2\n10 10', output: '0', explanation: 'Nhảy 1 -> 2 tốn |10-10| = 0.' }
    ],
    hints: [
      'Gọi `dp[i]` là chi phí nhỏ nhất để nhảy từ hòn đá $1$ tới hòn đá $i$.',
      'Trường hợp cơ sở: `dp[0] = 0`, `dp[1] = abs(h[1] - h[0])` (nếu đánh chỉ số từ 0).',
      'Công thức chuyển trạng thái với $i \\ge 2$: `dp[i] = min(dp[i-1] + abs(h[i] - h[i-1]), dp[i-2] + abs(h[i] - h[i-2]))`.'
    ],
    solution: `#include <iostream>
#include <vector>
#include <cmath>
#include <algorithm>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (!(cin >> n)) return 0;
    vector<long long> h(n);
    for (int i = 0; i < n; ++i) cin >> h[i];
    vector<long long> dp(n, 0);
    dp[1] = llabs(h[1] - h[0]);
    for (int i = 2; i < n; ++i) {
        dp[i] = min(dp[i - 1] + llabs(h[i] - h[i - 1]),
                    dp[i - 2] + llabs(h[i] - h[i - 2]));
    }
    cout << dp[n - 1] << "\\n";
    return 0;
}
`,
    testCases: makeTestCases([
      ['4\n10 30 40 20', '30'],
      ['2\n10 10', '0'],
      ['6\n30 10 60 10 60 50', '40'],
      ['3\n10 100 20', '10'],
      ['5\n10 20 30 40 50', '40'],
      ['5\n50 40 30 20 10', '40'],
      ['7\n100 10 100 10 100 10 100', '0'],
      ['4\n1000000000 1 1000000000 1', '999999999'],
      ['6\n15 42 18 90 25 60', '45'],
      ['5\n7 7 7 7 7', '0']
    ])
  },

  // 11. RM_MAXSUBARRAY (maps to legacy TRANGTRI) -> L6_03
  {
    code: 'RM_MAXSUBARRAY',
    legacyCode: 'TRANGTRI',
    lessonId: 'L6_03',
    title: 'Đoạn Con Liên Tiếp Có Tổng Lớn Nhất (Kadane / 1D DP)',
    difficulty: 'Trung bình',
    difficultyLevel: 2,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['dp_1d_knapsack', 'prefix_diff_arrays', 'int_types_overflow'],
    role: 'practice',
    reviewStatus: 'reviewed',
    description: 'Tìm tổng lớn nhất của một đoạn con liên tiếp không rỗng trong mảng N số nguyên.',
    statement: `### Đề bài
Cho mảng gồm $N$ số nguyên $A_1, A_2, \\dots, A_N$ (có thể chứa cả số âm, số $0$ và số dương).
Hãy tìm tổng lớn nhất của một **đoạn con liên tiếp không rỗng** $A_L + A_{L+1} + \\dots + A_R$ ($1 \\le L \\le R \\le N$).

### Dữ liệu vào (Input)
- Dòng 1: Số nguyên dương $N$ ($1 \\le N \\le 2 \\times 10^5$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \\dots, A_N$ ($-10^9 \\le A_i \\le 10^9$).

### Kết quả ra (Output)
- Một số nguyên duy nhất là tổng đoạn con liên tiếp lớn nhất.`,
    inputDescription: 'Dòng 1: N. Dòng 2: N số nguyên A_i (-10^9 <= A_i <= 10^9).',
    outputDescription: 'Tổng lớn nhất của một đoạn con liên tiếp không rỗng.',
    constraints: '1 <= N <= 2*10^5, -10^9 <= A_i <= 10^9',
    samples: [
      { input: '8\n-2 -3 4 -1 -2 1 5 -3', output: '7', explanation: 'Đoạn con [4, -1, -2, 1, 5] có tổng = 7.' },
      { input: '3\n-5 -2 -9', output: '-2', explanation: 'Đoạn con không rỗng tốt nhất chỉ gồm phần tử [-2].' }
    ],
    hints: [
      'Gọi `cur` là tổng đoạn con liên tiếp lớn nhất kết thúc tại vị trí $i$. Khi sang $A_i$, ta có thể nối vào đoạn trước (`cur + A[i]`) hoặc bắt đầu đoạn mới từ $A_i$.',
      'Công thức quy hoạch động (Kadane): `cur = max(a[i], cur + a[i]); best = max(best, cur);`.',
      'Khởi tạo `cur = a[0]` và `best = a[0]` (không khởi tạo bằng 0 vì toàn bộ mảng có thể đều là số âm).'
    ],
    solution: `#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (!(cin >> n)) return 0;
    vector<long long> a(n);
    for (int i = 0; i < n; ++i) cin >> a[i];
    long long cur = a[0], best = a[0];
    for (int i = 1; i < n; ++i) {
        cur = max(a[i], cur + a[i]);
        best = max(best, cur);
    }
    cout << best << "\\n";
    return 0;
}
`,
    testCases: makeTestCases([
      ['8\n-2 -3 4 -1 -2 1 5 -3', '7'],
      ['3\n-5 -2 -9', '-2'],
      ['1\n-1000000000', '-1000000000'],
      ['5\n1 2 3 4 5', '15'],
      ['6\n10 -20 35 -5 15 -10', '45'],
      ['5\n-1 -1 -1 -1 -1', '-1'],
      ['7\n5 -2 5 -2 5 -2 5', '14'],
      ['4\n1000000000 1000000000 -500000000 1000000000', '2500000000'],
      ['6\n-10 8 -3 7 -2 6', '16'],
      ['5\n0 0 0 0 0', '0']
    ])
  },

  // 12. RM_DIJKSTRA (maps to legacy HANHTRINH) -> L7_08
  {
    code: 'RM_DIJKSTRA',
    legacyCode: 'HANHTRINH',
    lessonId: 'L7_08',
    title: 'Hành Trình Ngắn Nhất (Thuật Toán Dijkstra)',
    difficulty: 'Trung bình',
    difficultyLevel: 3,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['graph_shortest_paths', 'stl_pq', 'graph_traversal_topo'],
    role: 'practice',
    reviewStatus: 'reviewed',
    description: 'Tìm độ dài đường đi ngắn nhất từ đỉnh 1 đến đỉnh N trên đồ thị có trọng số không âm.',
    statement: `### Đề bài
Cho đồ thị vô hướng có trọng số gồm $N$ đỉnh (đánh số từ $1$ đến $N$) và $M$ cạnh hai chiều. Cạnh thứ $i$ nối đỉnh $u_i$ và $v_i$ với chi phí di chuyển $w_i \\ge 0$.
Hãy tìm tổng chi phí nhỏ nhất để đi từ đỉnh $1$ đến đỉnh $N$. Nếu không có đường đi từ $1$ đến $N$, in ra \`-1\`.

### Dữ liệu vào (Input)
- Dòng 1: Hai số nguyên dương $N, M$ ($2 \\le N \\le 10^5$, $1 \\le M \\le 2 \\times 10^5$).
- $M$ dòng tiếp theo, mỗi dòng gồm ba số nguyên $u, v, w$ ($1 \\le u, v \\le N$, $0 \\le w \\le 10^9$).

### Kết quả ra (Output)
- Một số nguyên duy nhất là độ dài đường đi ngắn nhất từ $1$ đến $N$, hoặc \`-1\` nếu không thể đi tới $N$.`,
    inputDescription: 'Dòng 1: N, M. M dòng tiếp: u, v, w.',
    outputDescription: 'Khoảng cách ngắn nhất từ đỉnh 1 đến đỉnh N (hoặc -1 nếu không liên thông).',
    constraints: '2 <= N <= 10^5, 1 <= M <= 2*10^5, 0 <= w <= 10^9',
    samples: [
      { input: '4 4\n1 2 4\n1 3 1\n3 2 2\n2 4 5', output: '8', explanation: 'Đường đi ngắn nhất 1 -> 3 -> 2 -> 4 có tổng trọng số 1 + 2 + 5 = 8.' },
      { input: '3 1\n1 2 10', output: '-1', explanation: 'Đỉnh 3 không nối với đỉnh 1.' }
    ],
    hints: [
      'Khởi tạo mảng khoảng cách `vector<long long> dist(n + 1, INF)` với `INF = 1e18` và `dist[1] = 0`.',
      'Sử dụng Min-Heap `priority_queue<pair<long long, int>, vector<pair<long long, int>>, greater<pair<long long, int>>> pq;`.',
      'Khi lấy `(d, u)` từ `pq`, bỏ qua ngay nếu `d > dist[u]` để đảm bảo độ phức tạp $O((N + M) \\log N)$.'
    ],
    solution: `#include <iostream>
#include <vector>
#include <queue>
using namespace std;

const long long INF = (1LL << 60);

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n, m;
    if (!(cin >> n >> m)) return 0;
    vector<vector<pair<int, long long>>> adj(n + 1);
    for (int i = 0; i < m; ++i) {
        int u, v;
        long long w;
        cin >> u >> v >> w;
        adj[u].push_back({v, w});
        adj[v].push_back({u, w});
    }
    vector<long long> dist(n + 1, INF);
    priority_queue<pair<long long, int>, vector<pair<long long, int>>, greater<pair<long long, int>>> pq;
    dist[1] = 0;
    pq.push({0, 1});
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
    if (dist[n] >= INF) cout << -1 << "\\n";
    else cout << dist[n] << "\\n";
    return 0;
}
`,
    testCases: makeTestCases([
      ['4 4\n1 2 4\n1 3 1\n3 2 2\n2 4 5', '8'],
      ['3 1\n1 2 10', '-1'],
      ['2 1\n1 2 42', '42'],
      ['5 6\n1 2 2\n2 5 5\n1 3 4\n3 4 1\n4 5 1\n2 3 1', '5'],
      ['4 5\n1 2 10\n1 3 3\n3 2 4\n2 4 2\n3 4 8', '9'],
      ['3 3\n1 2 1000000000\n2 3 1000000000\n1 3 2500000000', '2000000000'],
      ['5 4\n1 2 1\n2 3 1\n3 4 1\n4 5 1', '4'],
      ['4 2\n1 2 5\n3 4 5', '-1'],
      ['5 7\n1 2 7\n1 3 2\n3 2 3\n2 4 1\n3 4 5\n4 5 4\n2 5 6', '10'],
      ['2 3\n1 2 15\n1 2 7\n1 2 20', '7']
    ])
  }
];

/**
 * Metadata map for legacy problem codes in existing databases so old problems are tagged
 * with skills, role, difficulty, and reviewStatus without losing any data.
 */
const LEGACY_PROBLEM_METADATA_MAP = {
  CAU1: { canonicalCode: 'RM_FASTIO', lessonId: 'L1_01', skills: ['cpp_io'], role: 'practice', reviewStatus: 'reviewed' },
  BIEUTHUC: { canonicalCode: 'BIEUTHUC', lessonId: 'L1_03', skills: ['arithmetic_mod_cast', 'cpp_io'], role: 'practice', reviewStatus: 'reviewed' },
  CAU2: { canonicalCode: 'RM_COMPARE', lessonId: 'L1_04', skills: ['branch_logic'], role: 'practice', reviewStatus: 'reviewed' },
  CAU3: { canonicalCode: 'RM_LOGIC', lessonId: 'L1_05', skills: ['branch_logic'], role: 'practice', reviewStatus: 'reviewed' },
  GIAVE: { canonicalCode: 'RM_TICKET', lessonId: 'L1_06', skills: ['branch_logic', 'arithmetic_mod_cast'], role: 'practice', reviewStatus: 'reviewed' },
  TONGCHAN: { canonicalCode: 'RM_LOOPSUM', lessonId: 'L1_07', skills: ['loops_basic', 'int_types_overflow'], role: 'practice', reviewStatus: 'reviewed' },
  BRICK: { canonicalCode: 'BRICK', lessonId: 'L2_18', skills: ['divisors_primes_sqrt', 'int_types_overflow'], role: 'practice', reviewStatus: 'reviewed' },
  DIEMTHUONG: { canonicalCode: 'RM_DIVISORS', lessonId: 'L2_02', skills: ['divisors_primes_sqrt'], role: 'practice', reviewStatus: 'reviewed' },
  UOCSO: { canonicalCode: 'UOCSO', lessonId: 'L2_03', skills: ['divisors_primes_sqrt'], role: 'practice', reviewStatus: 'reviewed' },
  MAXGCD: { canonicalCode: 'MAXGCD', lessonId: 'L2_04', skills: ['gcd_lcm', 'prefix_diff_arrays'], role: 'combined', reviewStatus: 'reviewed' },
  SODEP: { canonicalCode: 'RM_PRIME', lessonId: 'L2_06', skills: ['divisors_primes_sqrt'], role: 'practice', reviewStatus: 'reviewed' },
  SANPHAM: { canonicalCode: 'SANPHAM', lessonId: 'L1_12', skills: ['array_1d'], role: 'practice', reviewStatus: 'reviewed' },
  DIEMSO: { canonicalCode: 'DIEMSO', lessonId: 'L1_14', skills: ['freq_array', 'array_1d'], role: 'practice', reviewStatus: 'reviewed' },
  GTNNBT: { canonicalCode: 'GTNNBT', lessonId: 'L4_03', skills: ['stl_sort_cmp', 'array_1d'], role: 'practice', reviewStatus: 'reviewed' },
  DOANHTHU: { canonicalCode: 'DOANHTHU', lessonId: 'L5_01', skills: ['prefix_diff_arrays'], role: 'practice', reviewStatus: 'reviewed' },
  KHUNGANH: { canonicalCode: 'KHUNGANH', lessonId: 'L5_03', skills: ['prefix_diff_arrays', 'array_2d'], role: 'practice', reviewStatus: 'reviewed' },
  TINHIEU: { canonicalCode: 'TINHIEU', lessonId: 'L5_02', skills: ['prefix_diff_arrays', 'stl_set_map'], role: 'combined', reviewStatus: 'reviewed' },
  MUAQUA: { canonicalCode: 'MUAQUA', lessonId: 'L5_06', skills: ['two_pointers_window'], role: 'practice', reviewStatus: 'reviewed' },
  KYYEU: { canonicalCode: 'RM_TWOPOINTERS', lessonId: 'L5_05', skills: ['two_pointers_window', 'stl_sort_cmp'], role: 'practice', reviewStatus: 'reviewed' },
  MUASAM: { canonicalCode: 'RM_GREEDY', lessonId: 'L5_09', skills: ['greedy_techniques', 'stl_sort_cmp'], role: 'practice', reviewStatus: 'reviewed' },
  SCHEDULE: { canonicalCode: 'SCHEDULE', lessonId: 'L5_10', skills: ['greedy_techniques', 'stl_sort_cmp'], role: 'practice', reviewStatus: 'reviewed' },
  GUARD: { canonicalCode: 'GUARD', lessonId: 'L5_11', skills: ['greedy_techniques', 'stl_pq'], role: 'practice', reviewStatus: 'reviewed' },
  PASSWORD: { canonicalCode: 'PASSWORD', lessonId: 'L1_16', skills: ['string_char'], role: 'practice', reviewStatus: 'reviewed' },
  WOOD: { canonicalCode: 'WOOD', lessonId: 'L5_16', skills: ['bsearch_on_answer'], role: 'practice', reviewStatus: 'reviewed' },
  NHAYECH: { canonicalCode: 'RM_FROGJUMP', lessonId: 'L6_02', skills: ['dp_1d_knapsack'], role: 'practice', reviewStatus: 'reviewed' },
  TRANGTRI: { canonicalCode: 'RM_MAXSUBARRAY', lessonId: 'L6_03', skills: ['dp_1d_knapsack'], role: 'practice', reviewStatus: 'reviewed' },
  CHONQUA: { canonicalCode: 'CHONQUA', lessonId: 'L6_04', skills: ['dp_1d_knapsack'], role: 'practice', reviewStatus: 'reviewed' },
  PACKING: { canonicalCode: 'PACKING', lessonId: 'L6_05', skills: ['dp_1d_knapsack'], role: 'practice', reviewStatus: 'reviewed' },
  GROWTH: { canonicalCode: 'GROWTH', lessonId: 'L6_09', skills: ['dp_lis_lcs_grid'], role: 'practice', reviewStatus: 'reviewed' },
  COLLECT: { canonicalCode: 'COLLECT', lessonId: 'L6_13', skills: ['dp_lis_lcs_grid', 'array_2d'], role: 'practice', reviewStatus: 'reviewed' },
  TILE: { canonicalCode: 'TILE', lessonId: 'L6_08', skills: ['dp_1d_knapsack', 'mod_binpow_inv'], role: 'combined', reviewStatus: 'reviewed' },
  HANHTRINH: { canonicalCode: 'RM_DIJKSTRA', lessonId: 'L7_08', skills: ['graph_shortest_paths', 'stl_pq'], role: 'practice', reviewStatus: 'reviewed' },
  TRANSPORT: { canonicalCode: 'TRANSPORT', lessonId: 'L7_09', skills: ['graph_shortest_paths'], role: 'practice', reviewStatus: 'reviewed' },
  RESOURCE: { canonicalCode: 'RESOURCE', lessonId: 'L8_02', skills: ['ds_range_queries'], role: 'practice', reviewStatus: 'reviewed' },
  DELNUM: { canonicalCode: 'DELNUM', lessonId: 'L5_07', skills: ['two_pointers_window', 'stl_stack_queue_deque'], role: 'practice', reviewStatus: 'reviewed' }
};

/**
 * Mapping from old 20-topic IDs (topic-1..topic-20) to new lesson IDs so custom attached problems
 * on any legacy topic are preserved during migration.
 */
const LEGACY_TOPIC_TO_LESSON_MAP = {
  'topic-1': 'L1_01',
  'topic-2': 'L1_04',
  'topic-3': 'L1_05',
  'topic-4': 'L1_06',
  'topic-5': 'L1_07',
  'topic-6': 'L2_01',
  'topic-7': 'L2_02',
  'topic-8': 'L2_04',
  'topic-9': 'L1_11',
  'topic-10': 'L5_01',
  'topic-11': 'L5_05',
  'topic-12': 'L5_09',
  'topic-13': 'L4_01',
  'topic-14': 'L1_16',
  'topic-15': 'L5_16',
  'topic-16': 'L2_06',
  'topic-17': 'L6_02',
  'topic-18': 'L6_05',
  'topic-19': 'L7_08',
  'topic-20': 'L8_02'
};

for (const p of EXISTING_RM_PROBLEMS_SEED) {
  if (p.testCount === undefined && Array.isArray(p.testCases)) {
    p.testCount = p.testCases.length;
  }
}

module.exports = {
  EXISTING_RM_PROBLEMS_SEED,
  LEGACY_PROBLEM_METADATA_MAP,
  LEGACY_TOPIC_TO_LESSON_MAP
};
