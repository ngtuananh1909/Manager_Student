'use strict';

/**
 * ChauCaoJudge — Phase 4: Stage 1 Newly Authored Problems Seed (19 Problems, 10 Testcases Each)
 * Every problem has:
 * - Exactly one valid output per input (compatible with standard diff judge)
 * - 10 deterministic testcases (2 sample + 8 hidden: min boundary, edge/corner, medium, large/overflow)
 * - Skills strictly limited to skills taught up to its attached Stage 1 lesson
 * - Compilable C++17 reference `solution` (10/10 AC) and `slowOrWrongSolution` (fails with WA/TLE on hidden tests)
 * - `reviewStatus: 'needs_admin_review'`
 */

function makeTestCases(pairs) {
  return pairs.map((item, idx) => ({
    id: `tc-${idx + 1}`,
    name: `Test ${String(idx + 1).padStart(2, '0')}`,
    input: String(item.input),
    expectedOutput: String(item.output),
    score: 10,
    isSample: idx < 2
  }));
}

const STAGE1_NEW_PROBLEMS_SEED = [
  // 1. L1_02 — RM_RECTAREA
  {
    id: 'prob-rm-rectarea',
    code: 'RM_RECTAREA',
    lessonId: 'L1_02',
    stageId: 'stage-1',
    title: 'Diện Tích & Chu Vi Khu Đất Lớn',
    difficulty: 'Dễ',
    difficultyLevel: 1,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['int_types_overflow', 'cpp_io'],
    role: 'practice',
    reviewStatus: 'needs_admin_review',
    description: 'Tính diện tích và chu vi hình chữ nhật với kích thước lên tới 10^9 mà không bị tràn số nguyên 32-bit.',
    statement: `### Đề bài
Một khu đất hình chữ nhật có chiều dài $A$ và chiều rộng $B$. Hãy tính **diện tích** và **chu vi** của khu đất đó.

Lưu ý: Kích thước $A, B$ có thể lên tới $10^9$, do đó tích $A \\times B$ có thể vượt quá phạm vi kiểu \`int\` 32-bit.

### Dữ liệu vào (Input)
- Một dòng duy nhất chứa hai số nguyên dương $A$ và $B$ ($1 \\le A, B \\le 10^9$).

### Kết quả ra (Output)
- In ra hai số nguyên trên cùng một dòng cách nhau bởi một dấu cách: **diện tích** và **chu vi** của khu đất.`,
    inputDescription: 'Một dòng gồm hai số nguyên dương A và B (1 <= A, B <= 10^9).',
    outputDescription: 'Hai số nguyên: diện tích (A * B) và chu vi (2 * (A + B)).',
    constraints: '1 <= A, B <= 10^9',
    samples: [
      { input: '5 3', output: '15 16', explanation: 'Diện tích = 5 * 3 = 15, chu vi = 2 * (5 + 3) = 16.' },
      { input: '100000 200000', output: '20000000000 600000', explanation: 'Diện tích là 2*10^10 (vượt quá giới hạn kiểu int).' }
    ],
    hints: [
      'Khi $A, B \\le 10^9$, tích $A \\times B$ có thể đạt tới $10^{18}$.',
      'Kiểu `int` chỉ lưu được tối đa khoảng $2.14 \\times 10^9$, nên bắt buộc khai báo `long long a, b;`.',
      'In ra `(a * b)` và `2LL * (a + b)` cách nhau bởi một dấu cách.'
    ],
    solution: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    long long a, b;
    if (cin >> a >> b) {
        cout << (a * b) << " " << 2LL * (a + b) << "\\n";
    }
    return 0;
}
`,
    slowOrWrongSolution: `#include <iostream>
using namespace std;

int main() {
    int a, b;
    if (cin >> a >> b) {
        cout << (a * b) << " " << 2 * (a + b) << "\\n";
    }
    return 0;
}
`,
    testCases: makeTestCases([
      { input: '5 3\n', output: '15 16' },
      { input: '100000 200000\n', output: '20000000000 600000' },
      { input: '1 1\n', output: '1 4' },
      { input: '1 1000000000\n', output: '1000000000 2000000002' },
      { input: '46340 46340\n', output: '2147395600 185360' },
      { input: '46341 46341\n', output: '2147488281 185364' },
      { input: '123456789 987654321\n', output: '121932631112635269 2222222220' },
      { input: '500000000 600000000\n', output: '300000000000000000 2200000000' },
      { input: '999999999 1000000000\n', output: '999999999000000000 3999999998' },
      { input: '1000000000 1000000000\n', output: '1000000000000000000 4000000000' }
    ])
  },

  // 2. L1_03 — RM_CANDYDIV
  {
    id: 'prob-rm-candydiv',
    code: 'RM_CANDYDIV',
    lessonId: 'L1_03',
    stageId: 'stage-1',
    title: 'Chia Kẹo & Đóng Hộp',
    difficulty: 'Dễ',
    difficultyLevel: 1,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['arithmetic_mod_cast', 'int_types_overflow', 'cpp_io'],
    role: 'practice',
    reviewStatus: 'needs_admin_review',
    description: 'Vận dụng phép chia nguyên, phép chia lấy dư và công thức làm tròn lên (a + b - 1) / b.',
    statement: `### Đề bài
Nhà trường có $N$ viên kẹo muốn chia đều cho $K$ học sinh sao cho mỗi học sinh nhận được số kẹo như nhau nhiều nhất có thể.
Đồng thời, nếu đem toàn bộ $N$ viên kẹo đó đóng vào các hộp mà mỗi hộp chứa được tối đa $M$ viên kẹo thì cần ít nhất bao nhiêu hộp?

### Dữ liệu vào (Input)
- Một dòng chứa 3 số nguyên dương $N, K, M$ ($1 \\le N \\le 10^{18}, 1 \\le K, M \\le 10^9$).

### Kết quả ra (Output)
- In ra 3 số nguyên trên cùng một dòng, cách nhau bởi dấu cách:
  1. Số kẹo mỗi học sinh nhận được (\`N / K\`).
  2. Số kẹo còn dư sau khi chia (\`N % K\`).
  3. Số hộp ít nhất cần dùng để đựng hết $N$ viên kẹo.`,
    inputDescription: 'Một dòng chứa 3 số nguyên dương N, K, M.',
    outputDescription: 'Ba số nguyên: thương N/K, số dư N%K, và số hộp tối thiểu ceil(N/M).',
    constraints: '1 <= N <= 10^18, 1 <= K, M <= 10^9',
    samples: [
      { input: '17 5 6', output: '3 2 3', explanation: '17 chia 5 được 3 dư 2. Đựng 17 viên vào hộp 6 viên cần 3 hộp.' },
      { input: '24 4 6', output: '6 0 4', explanation: '24 chia hết cho 4 và 6.' }
    ],
    hints: [
      'Số kẹo mỗi học sinh nhận là `N / K`, số kẹo dư là `N % K`.',
      'Số hộp tối thiểu để chứa hết $N$ viên kẹo (mỗi hộp tối đa $M$ viên) là phép chia làm tròn lên: `(N + M - 1) / M` hoặc `N / M + (N % M != 0 ? 1 : 0)`.',
      'Sử dụng kiểu `long long` cho cả $N, K, M$.'
    ],
    solution: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    long long n, k, m;
    if (cin >> n >> k >> m) {
        long long each = n / k;
        long long rem = n % k;
        long long boxes = (n / m) + (n % m != 0 ? 1 : 0);
        cout << each << " " << rem << " " << boxes << "\\n";
    }
    return 0;
}
`,
    slowOrWrongSolution: `#include <iostream>
using namespace std;

int main() {
    long long n, k, m;
    if (cin >> n >> k >> m) {
        cout << (n / k) << " " << (n % k) << " " << (n / m) << "\\n";
    }
    return 0;
}
`,
    testCases: makeTestCases([
      { input: '17 5 6\n', output: '3 2 3' },
      { input: '24 4 6\n', output: '6 0 4' },
      { input: '1 1 1\n', output: '1 0 1' },
      { input: '1 10 10\n', output: '0 1 1' },
      { input: '10 3 1\n', output: '3 1 10' },
      { input: '999999999 1000000000 1000000000\n', output: '0 999999999 1' },
      { input: '1000000001 1000000000 1000000000\n', output: '1 1 2' },
      { input: '1000000000000000000 3 7\n', output: '333333333333333333 1 142857142857142858' },
      { input: '999999999999999999 999999999 500000000\n', output: '1000000001 0 2000000000' },
      { input: '500000000000000005 10 10\n', output: '50000000000000000 5 50000000000000001' }
    ])
  },

  // 3. L1_08 — RM_DIGITSUM
  {
    id: 'prob-rm-digitsum',
    code: 'RM_DIGITSUM',
    lessonId: 'L1_08',
    stageId: 'stage-1',
    title: 'Tổng Chữ Số & Chữ Số Lớn Nhất',
    difficulty: 'Dễ',
    difficultyLevel: 1,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['loops_basic', 'arithmetic_mod_cast', 'int_types_overflow'],
    role: 'practice',
    reviewStatus: 'needs_admin_review',
    description: 'Tách từng chữ số của số nguyên không âm N bằng vòng lặp while/do-while.',
    statement: `### Đề bài
Cho số nguyên không âm $N$ ($0 \\le N \\le 10^{18}$). Hãy tính **tổng các chữ số** của $N$ và tìm **chữ số lớn nhất** xuất hiện trong biểu diễn thập phân của $N$.

### Dữ liệu vào (Input)
- Một dòng chứa số nguyên không âm $N$ ($0 \\le N \\le 10^{18}$).

### Kết quả ra (Output)
- In ra hai số nguyên cách nhau bởi một dấu cách: tổng các chữ số của $N$ và chữ số lớn nhất của $N$.`,
    inputDescription: 'Một số nguyên không âm N (0 <= N <= 10^18).',
    outputDescription: 'Hai số nguyên: tổng chữ số và chữ số lớn nhất.',
    constraints: '0 <= N <= 10^18',
    samples: [
      { input: '2074', output: '13 7', explanation: '2 + 0 + 7 + 4 = 13, chữ số lớn nhất là 7.' },
      { input: '0', output: '0 0', explanation: 'Số 0 có tổng chữ số bằng 0 và chữ số lớn nhất là 0.' }
    ],
    hints: [
      'Dùng phép chia lấy dư `int d = n % 10;` để lấy chữ số hàng đơn vị và `n /= 10;` để bỏ chữ số cuối.',
      'Chú ý trường hợp biên $N = 0$: vòng lặp `do { ... } while (n > 0);` giúp xử lý tự nhiên cả trường hợp $N = 0$.',
      'Khai báo `long long n;` vì $N$ lên tới $10^{18}$.'
    ],
    solution: `#include <iostream>
#include <algorithm>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    long long n;
    if (cin >> n) {
        long long sum = 0;
        int maxDigit = 0;
        do {
            int d = (int)(n % 10);
            sum += d;
            if (d > maxDigit) maxDigit = d;
            n /= 10;
        } while (n > 0);
        cout << sum << " " << maxDigit << "\\n";
    }
    return 0;
}
`,
    slowOrWrongSolution: `#include <iostream>
using namespace std;

int main() {
    int n;
    if (cin >> n) {
        int sum = 0, mx = -1;
        while (n > 0) {
            int d = n % 10;
            sum += d;
            if (d > mx) mx = d;
            n /= 10;
        }
        cout << sum << " " << mx << "\\n";
    }
    return 0;
}
`,
    testCases: makeTestCases([
      { input: '2074\n', output: '13 7' },
      { input: '0\n', output: '0 0' },
      { input: '5\n', output: '5 5' },
      { input: '1000000000\n', output: '1 1' },
      { input: '999999999\n', output: '81 9' },
      { input: '123456780\n', output: '36 8' },
      { input: '111111111111111111\n', output: '18 1' },
      { input: '987654321012345678\n', output: '81 9' },
      { input: '999999999999999999\n', output: '162 9' },
      { input: '1000000000000000000\n', output: '1 1' }
    ])
  },

  // 4. L1_09 — RM_PRINTPATTERN
  {
    id: 'prob-rm-printpattern',
    code: 'RM_PRINTPATTERN',
    lessonId: 'L1_09',
    stageId: 'stage-1',
    title: 'Khung Hình Chữ Nhật Sao',
    difficulty: 'Dễ',
    difficultyLevel: 1,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['loop_nested', 'loops_basic', 'branch_logic'],
    role: 'practice',
    reviewStatus: 'needs_admin_review',
    description: 'Sử dụng hai vòng lặp lồng nhau kết hợp điều kiện biên để vẽ khung hình chữ nhật.',
    statement: `### Đề bài
Cho hai số nguyên dương $R$ và $C$ ($1 \\le R, C \\le 100$). Hãy in ra một bảng gồm $R$ dòng, mỗi dòng $C$ ký tự:
- Các ô nằm ở **viền ngoài** của bảng (dòng đầu, dòng cuối, cột đầu hoặc cột cuối) in ký tự \`'*'\`.
- Các ô nằm **bên trong** bảng in ký tự \`'.'\`.

### Dữ liệu vào (Input)
- Một dòng chứa hai số nguyên dương $R$ và $C$ ($1 \\le R, C \\le 100$).

### Kết quả ra (Output)
- In ra $R$ dòng, mỗi dòng gồm đúng $C$ ký tự biểu diễn khung hình chữ nhật.`,
    inputDescription: 'Hai số nguyên dương R và C (1 <= R, C <= 100).',
    outputDescription: 'R dòng, mỗi dòng C ký tự (\'*\' ở viền, \'.\' ở bên trong).',
    constraints: '1 <= R, C <= 100',
    samples: [
      { input: '4 5', output: '*****\n*...*\n*...*\n*****', explanation: 'Khung 4 dòng 5 cột có các ô nội bộ là dấu chấm.' },
      { input: '2 3', output: '***\n***', explanation: 'Khi R=2, mọi ô đều nằm trên dòng đầu hoặc dòng cuối.' }
    ],
    hints: [
      'Dùng vòng lặp ngoài `for (int i = 1; i <= R; ++i)` duyệt từng dòng và vòng lặp trong `for (int j = 1; j <= C; ++j)` duyệt từng cột.',
      'Ô $(i, j)$ nằm trên viền khi và chỉ khi `i == 1 || i == R || j == 1 || j == C`.',
      'Kết thúc mỗi dòng `i`, nhớ in ký tự xuống dòng `\\n`.'
    ],
    solution: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int r, c;
    if (cin >> r >> c) {
        for (int i = 1; i <= r; ++i) {
            for (int j = 1; j <= c; ++j) {
                if (i == 1 || i == r || j == 1 || j == c) cout << '*';
                else cout << '.';
            }
            cout << "\\n";
        }
    }
    return 0;
}
`,
    slowOrWrongSolution: `#include <iostream>
using namespace std;

int main() {
    int r, c;
    if (cin >> r >> c) {
        for (int i = 1; i <= r; ++i) {
            for (int j = 1; j <= c; ++j) {
                cout << '*';
            }
            cout << "\\n";
        }
    }
    return 0;
}
`,
    testCases: makeTestCases([
      { input: '4 5\n', output: '*****\n*...*\n*...*\n*****' },
      { input: '2 3\n', output: '***\n***' },
      { input: '1 1\n', output: '*' },
      { input: '1 5\n', output: '*****' },
      { input: '5 1\n', output: '*\n*\n*\n*\n*' },
      { input: '3 3\n', output: '***\n*.*\n***' },
      { input: '3 4\n', output: '****\n*..*\n****' },
      { input: '5 4\n', output: '****\n*..*\n*..*\n*..*\n****' },
      { input: '4 4\n', output: '****\n*..*\n*..*\n****' },
      { input: '6 7\n', output: '*******\n*.....*\n*.....*\n*.....*\n*.....*\n*******' }
    ])
  },

  // 5. L1_10 — RM_FIRSTEVEN
  {
    id: 'prob-rm-firsteven',
    code: 'RM_FIRSTEVEN',
    lessonId: 'L1_10',
    stageId: 'stage-1',
    title: 'Trạm Kiểm Soát Đầu Tiên',
    difficulty: 'Dễ',
    difficultyLevel: 1,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['loops_basic', 'branch_logic', 'int_types_overflow'],
    role: 'practice',
    reviewStatus: 'needs_admin_review',
    description: 'Sử dụng break, continue và biến cờ (flag) để lọc và dừng vòng lặp đúng thời điểm.',
    statement: `### Đề bài
Cho dãy gồm $N$ số nguyên $A_1, A_2, \\dots, A_N$. Hãy duyệt các phần tử theo thứ tự từ $1$ đến $N$ với quy tắc sau:
1. Nếu gặp phần tử không dương ($A_i \\le 0$), **bỏ qua** nó (\`continue\`).
2. Nếu gặp số nguyên dương **chẵn** ($A_i > 0$ và $A_i \\bmod 2 = 0$), ghi nhận vị trí $i$ (1-indexed) và **dừng ngay** quá trình duyệt (\`break\`).
3. Nếu gặp số nguyên dương **lẻ**, cộng giá trị $A_i$ vào tổng tích lũy.

### Dữ liệu vào (Input)
- Dòng 1: Số nguyên dương $N$ ($1 \\le N \\le 2 \\times 10^5$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \\dots, A_N$ ($|A_i| \\le 10^{12}$).

### Kết quả ra (Output)
- In ra hai số nguyên trên một dòng cách nhau bởi dấu cách: vị trí của số nguyên dương chẵn đầu tiên (hoặc \`-1\` nếu không tồn tại) và tổng các số nguyên dương lẻ đã cộng được trước khi dừng.`,
    inputDescription: 'Dòng 1: N. Dòng 2: N số nguyên A_1..A_N.',
    outputDescription: 'Hai số nguyên: vị trí dừng (hoặc -1) và tổng các số dương lẻ trước đó.',
    constraints: '1 <= N <= 2*10^5, |A_i| <= 10^12',
    samples: [
      { input: '6\n3 -4 5 0 8 7', output: '5 8', explanation: 'Cộng 3 và 5 (tổng 8), bỏ qua -4 và 0, dừng tại vị trí 5 (số 8).' },
      { input: '4\n-2 0 7 9', output: '-1 16', explanation: 'Không có số dương chẵn nào, tổng số dương lẻ là 7 + 9 = 16.' }
    ],
    hints: [
      'Duyệt `i` từ `1` đến `N`. Nếu `a <= 0` thì `continue;`.',
      'Nếu `a % 2 == 0` (lúc này `a` đã dương), gán `foundPos = i; break;`.',
      'Ngược lại cộng `sumOdd += a;` (dùng kiểu `long long` cho cả `a` và `sumOdd`).'
    ],
    solution: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (cin >> n) {
        int foundPos = -1;
        long long sumOdd = 0;
        for (int i = 1; i <= n; ++i) {
            long long a;
            cin >> a;
            if (foundPos != -1) continue;
            if (a <= 0) continue;
            if (a % 2 == 0) {
                foundPos = i;
            } else {
                sumOdd += a;
            }
        }
        cout << foundPos << " " << sumOdd << "\\n";
    }
    return 0;
}
`,
    slowOrWrongSolution: `#include <iostream>
using namespace std;

int main() {
    int n;
    if (cin >> n) {
        int foundPos = -1;
        int sumOdd = 0;
        for (int i = 1; i <= n; ++i) {
            int a;
            cin >> a;
            if (a % 2 == 0) {
                foundPos = i;
                break;
            }
            if (a > 0) sumOdd += a;
        }
        cout << foundPos << " " << sumOdd << "\\n";
    }
    return 0;
}
`,
    testCases: makeTestCases([
      { input: '6\n3 -4 5 0 8 7\n', output: '5 8' },
      { input: '4\n-2 0 7 9\n', output: '-1 16' },
      { input: '1\n2\n', output: '1 0' },
      { input: '1\n-6\n', output: '-1 0' },
      { input: '5\n0 -2 -8 11 4\n', output: '5 11' },
      { input: '5\n1 3 5 7 9\n', output: '-1 25' },
      { input: '5\n2 4 6 8 10\n', output: '1 0' },
      { input: '4\n1000000001 1000000003 1000000005 1000000002\n', output: '4 3000000009' },
      { input: '5\n-1000000000000 0 999999999999 1 2\n', output: '5 1000000000000' },
      { input: '3\n-5 -3 -1\n', output: '-1 0' }
    ])
  },

  // 6. L1_11 — RM_ARRAYQUERY
  {
    id: 'prob-rm-arrayquery',
    code: 'RM_ARRAYQUERY',
    lessonId: 'L1_11',
    stageId: 'stage-1',
    title: 'Thống Kê Trên Mảng 1 Chiều',
    difficulty: 'Dễ',
    difficultyLevel: 1,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['array_1d', 'loops_basic', 'cpp_io'],
    role: 'practice',
    reviewStatus: 'needs_admin_review',
    description: 'Đọc mảng 1 chiều và thống kê số lượng kèm tổng các phần tử đạt ngưỡng X.',
    statement: `### Đề bài
Cho mảng gồm $N$ số nguyên $A_1, A_2, \\dots, A_N$ và một ngưỡng số nguyên $X$. Hãy đếm xem trong mảng có bao nhiêu phần tử có giá trị **lớn hơn hoặc bằng** $X$ ($A_i \\ge X$) và tính tổng của các phần tử đó.

### Dữ liệu vào (Input)
- Dòng 1: Hai số nguyên $N$ và $X$ ($1 \\le N \\le 2 \\times 10^5, |X| \\le 10^9$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \\dots, A_N$ ($|A_i| \\le 10^9$).

### Kết quả ra (Output)
- In ra hai số nguyên cách nhau bởi dấu cách: số lượng phần tử thỏa mãn $A_i \\ge X$ và tổng của chúng.`,
    inputDescription: 'Dòng 1: N và X. Dòng 2: N số nguyên A_1..A_N.',
    outputDescription: 'Số lượng và tổng các phần tử >= X.',
    constraints: '1 <= N <= 2*10^5, |X|, |A_i| <= 10^9',
    samples: [
      { input: '5 4\n2 4 7 1 5', output: '3 16', explanation: 'Các phần tử >= 4 là 4, 7, 5 (3 phần tử, tổng 16).' },
      { input: '3 10\n1 5 9', output: '0 0', explanation: 'Không có phần tử nào >= 10.' }
    ],
    hints: [
      'Lưu hoặc duyệt từng phần tử `a[i]` của mảng.',
      'Nếu `a[i] >= x`, tăng biến đếm `cnt++` và cộng `sum += a[i]`.',
      'Tổng có thể đạt tới $2 \\times 10^{14}$, nên biến `sum` phải có kiểu `long long`.'
    ],
    solution: `#include <iostream>
#include <vector>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    long long x;
    if (cin >> n >> x) {
        vector<long long> a(n);
        for (int i = 0; i < n; ++i) cin >> a[i];
        int cnt = 0;
        long long sum = 0;
        for (int i = 0; i < n; ++i) {
            if (a[i] >= x) {
                cnt++;
                sum += a[i];
            }
        }
        cout << cnt << " " << sum << "\\n";
    }
    return 0;
}
`,
    slowOrWrongSolution: `#include <iostream>
using namespace std;

int main() {
    int n, x;
    if (cin >> n >> x) {
        int cnt = 0, sum = 0;
        for (int i = 0; i < n; ++i) {
            int a;
            cin >> a;
            if (a > x) {
                cnt++;
                sum += a;
            }
        }
        cout << cnt << " " << sum << "\\n";
    }
    return 0;
}
`,
    testCases: makeTestCases([
      { input: '5 4\n2 4 7 1 5\n', output: '3 16' },
      { input: '3 10\n1 5 9\n', output: '0 0' },
      { input: '1 0\n0\n', output: '1 0' },
      { input: '4 -5\n-10 -5 -3 -8\n', output: '2 -8' },
      { input: '5 5\n5 5 5 5 5\n', output: '5 25' },
      { input: '6 -10\n-1 -2 -3 -4 -5 -6\n', output: '6 -21' },
      { input: '4 1000000000\n1000000000 1000000000 999999999 1000000000\n', output: '3 3000000000' },
      { input: '5 500000000\n600000000 700000000 800000000 900000000 1000000000\n', output: '5 4000000000' },
      { input: '3 -1000000000\n-1000000000 -1000000000 -1000000000\n', output: '3 -3000000000' },
      { input: '6 0\n-5 0 10 -2 0 20\n', output: '4 30' }
    ])
  },

  // 7. L1_12 — RM_MINMAXPOS
  {
    id: 'prob-rm-minmaxpos',
    code: 'RM_MINMAXPOS',
    lessonId: 'L1_12',
    stageId: 'stage-1',
    title: 'Giá Trị Lớn Nhất & Nhỏ Nhất Kèm Vị Trí',
    difficulty: 'Dễ',
    difficultyLevel: 1,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['array_1d', 'branch_logic', 'int_types_overflow'],
    role: 'practice',
    reviewStatus: 'needs_admin_review',
    description: 'Tìm phần tử lớn nhất (vị trí đầu tiên) và phần tử nhỏ nhất (vị trí cuối cùng) trong mảng 1 chiều.',
    statement: `### Đề bài
Cho mảng gồm $N$ số nguyên $A_1, A_2, \\dots, A_N$ (đánh số từ $1$ đến $N$). Hãy tìm:
1. Giá trị **lớn nhất** của mảng và vị trí xuất hiện **đầu tiên** của nó.
2. Giá trị **nhỏ nhất** của mảng và vị trí xuất hiện **cuối cùng** của nó.

### Dữ liệu vào (Input)
- Dòng 1: Số nguyên dương $N$ ($1 \\le N \\le 2 \\times 10^5$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \\dots, A_N$ ($|A_i| \\le 10^{12}$).

### Kết quả ra (Output)
- In ra 4 số nguyên trên một dòng cách nhau bởi dấu cách: \`maxVal maxFirstPos minVal minLastPos\`.`,
    inputDescription: 'Dòng 1: N. Dòng 2: N số nguyên A_1..A_N.',
    outputDescription: '4 số nguyên: maxVal maxFirstPos minVal minLastPos.',
    constraints: '1 <= N <= 2*10^5, |A_i| <= 10^12',
    samples: [
      { input: '6\n4 9 2 9 2 5', output: '9 2 2 5', explanation: 'Max là 9 (xuất hiện đầu tiên ở vị trí 2), Min là 2 (xuất hiện cuối cùng ở vị trí 5).' },
      { input: '3\n-5 -5 -5', output: '-5 1 -5 3', explanation: 'Tất cả bằng -5: vị trí đầu là 1, vị trí cuối là 3.' }
    ],
    hints: [
      'Khởi tạo `maxVal = minVal = a[1]` và `maxPos = minPos = 1` ngay từ phần tử đầu tiên (tránh khởi tạo bằng 0 gây sai khi mảng toàn số âm).',
      'Khi duyệt `i` từ `2` đến `N`: dùng dấu `>` nghiêm ngặt (`if (a[i] > maxVal)`) để giữ vị trí xuất hiện **đầu tiên** của Max.',
      'Dùng dấu `<=` (`if (a[i] <= minVal)`) để cập nhật vị trí xuất hiện **cuối cùng** của Min.'
    ],
    solution: `#include <iostream>
#include <vector>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (cin >> n) {
        vector<long long> a(n + 1);
        for (int i = 1; i <= n; ++i) cin >> a[i];
        long long maxVal = a[1], minVal = a[1];
        int maxPos = 1, minPos = 1;
        for (int i = 2; i <= n; ++i) {
            if (a[i] > maxVal) {
                maxVal = a[i];
                maxPos = i;
            }
            if (a[i] <= minVal) {
                minVal = a[i];
                minPos = i;
            }
        }
        cout << maxVal << " " << maxPos << " " << minVal << " " << minPos << "\\n";
    }
    return 0;
}
`,
    slowOrWrongSolution: `#include <iostream>
using namespace std;

int main() {
    int n;
    if (cin >> n) {
        long long maxVal = 0, minVal = 1000000;
        int maxPos = 1, minPos = 1;
        for (int i = 1; i <= n; ++i) {
            long long x;
            cin >> x;
            if (x > maxVal) { maxVal = x; maxPos = i; }
            if (x < minVal) { minVal = x; minPos = i; }
        }
        cout << maxVal << " " << maxPos << " " << minVal << " " << minPos << "\\n";
    }
    return 0;
}
`,
    testCases: makeTestCases([
      { input: '6\n4 9 2 9 2 5\n', output: '9 2 2 5' },
      { input: '3\n-5 -5 -5\n', output: '-5 1 -5 3' },
      { input: '1\n42\n', output: '42 1 42 1' },
      { input: '4\n-10 -20 -10 -20\n', output: '-10 1 -20 4' },
      { input: '5\n1 2 3 4 5\n', output: '5 5 1 1' },
      { input: '5\n5 4 3 2 1\n', output: '5 1 1 5' },
      { input: '6\n10 1 10 1 10 1\n', output: '10 1 1 6' },
      { input: '4\n1000000000000 -1000000000000 1000000000000 -1000000000000\n', output: '1000000000000 1 -1000000000000 4' },
      { input: '5\n0 0 0 0 0\n', output: '0 1 0 5' },
      { input: '7\n-3 -1 -4 -1 -5 -9 -9\n', output: '-1 2 -9 7' }
    ])
  },

  // 8. L1_13 — RM_REVERSEARR
  {
    id: 'prob-rm-reversearr',
    code: 'RM_REVERSEARR',
    lessonId: 'L1_13',
    stageId: 'stage-1',
    title: 'Đảo Ngược Đoạn Con Trên Mảng',
    difficulty: 'Dễ',
    difficultyLevel: 1,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['array_1d', 'loops_basic'],
    role: 'practice',
    reviewStatus: 'needs_admin_review',
    description: 'Đảo ngược các phần tử trong đoạn [L, R] của mảng 1 chiều bằng hai chỉ số đối xứng.',
    statement: `### Đề bài
Cho mảng $N$ số nguyên $A_1, A_2, \\dots, A_N$ và hai vị trí $L, R$ ($1 \\le L \\le R \\le N$). Hãy đảo ngược thứ tự các phần tử nằm trong đoạn từ $L$ đến $R$ (giữ nguyên các phần tử nằm ngoài đoạn này) rồi in ra mảng sau khi biến đổi.

### Dữ liệu vào (Input)
- Dòng 1: Ba số nguyên dương $N, L, R$ ($1 \\le L \\le R \\le N \\le 2 \\times 10^5$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \\dots, A_N$ ($|A_i| \\le 10^9$).

### Kết quả ra (Output)
- Một dòng gồm $N$ số nguyên của mảng sau khi đảo đoạn $[L, R]$, cách nhau bởi một dấu cách.`,
    inputDescription: 'Dòng 1: N, L, R. Dòng 2: N số nguyên A_1..A_N.',
    outputDescription: 'Mảng N số nguyên sau khi đảo đoạn [L, R].',
    constraints: '1 <= L <= R <= N <= 2*10^5, |A_i| <= 10^9',
    samples: [
      { input: '6 2 5\n10 20 30 40 50 60', output: '10 50 40 30 20 60', explanation: 'Đoạn từ vị trí 2 đến 5 là [20, 30, 40, 50] được đảo thành [50, 40, 30, 20].' },
      { input: '4 1 4\n1 2 3 4', output: '4 3 2 1', explanation: 'Đảo toàn bộ mảng.' }
    ],
    hints: [
      'Lưu mảng 1-indexed `a[1..N]`.',
      'Dùng hai chỉ số `int i = L, j = R; while (i < j) { swap(a[i], a[j]); i++; j--; }`.',
      'In các phần tử từ `1` đến `N` cách nhau bởi dấu cách.'
    ],
    solution: `#include <iostream>
#include <vector>
#include <utility>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n, l, r;
    if (cin >> n >> l >> r) {
        vector<long long> a(n + 1);
        for (int i = 1; i <= n; ++i) cin >> a[i];
        int i = l, j = r;
        while (i < j) {
            swap(a[i], a[j]);
            i++;
            j--;
        }
        for (int k = 1; k <= n; ++k) {
            cout << a[k] << (k == n ? "" : " ");
        }
        cout << "\\n";
    }
    return 0;
}
`,
    slowOrWrongSolution: `#include <iostream>
#include <vector>
using namespace std;

int main() {
    int n, l, r;
    if (cin >> n >> l >> r) {
        vector<long long> a(n + 1);
        for (int i = 1; i <= n; ++i) cin >> a[i];
        for (int i = n; i >= 1; --i) {
            cout << a[i] << (i == 1 ? "" : " ");
        }
        cout << "\\n";
    }
    return 0;
}
`,
    testCases: makeTestCases([
      { input: '6 2 5\n10 20 30 40 50 60\n', output: '10 50 40 30 20 60' },
      { input: '4 1 4\n1 2 3 4\n', output: '4 3 2 1' },
      { input: '1 1 1\n99\n', output: '99' },
      { input: '5 3 3\n1 2 3 4 5\n', output: '1 2 3 4 5' },
      { input: '5 1 2\n10 20 30 40 50\n', output: '20 10 30 40 50' },
      { input: '5 4 5\n10 20 30 40 50\n', output: '10 20 30 50 40' },
      { input: '7 2 6\n1 2 3 4 5 6 7\n', output: '1 6 5 4 3 2 7' },
      { input: '6 3 4\n-5 -4 -3 -2 -1 0\n', output: '-5 -4 -2 -3 -1 0' },
      { input: '5 1 5\n1000000000 0 -1000000000 50 -50\n', output: '-50 50 -1000000000 0 1000000000' },
      { input: '8 3 7\n9 8 7 6 5 4 3 2\n', output: '9 8 3 4 5 6 7 2' }
    ])
  },

  // 9. L1_14 — RM_GRADEFREQ
  {
    id: 'prob-rm-gradefreq',
    code: 'RM_GRADEFREQ',
    lessonId: 'L1_14',
    stageId: 'stage-1',
    title: 'Thống Kê Tần Suất Điểm Số',
    difficulty: 'Dễ',
    difficultyLevel: 2,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['freq_array', 'array_1d', 'branch_logic'],
    role: 'combined',
    reviewStatus: 'needs_admin_review',
    description: 'Sử dụng mảng đánh dấu tần suất để tìm mức điểm phổ biến nhất trong khoảng [0, 100].',
    statement: `### Đề bài
Kết quả chấm thi của $N$ học sinh là dãy điểm nguyên $S_1, S_2, \\dots, S_N$ với $0 \\le S_i \\le 100$.
Hãy tìm **mức điểm xuất hiện nhiều lần nhất** và số lần xuất hiện của nó. Nếu có nhiều mức điểm có cùng số lần xuất hiện lớn nhất, hãy chọn **mức điểm cao hơn**.

### Dữ liệu vào (Input)
- Dòng 1: Số nguyên dương $N$ ($1 \\le N \\le 2 \\times 10^5$).
- Dòng 2: $N$ số nguyên $S_1, S_2, \\dots, S_N$ ($0 \\le S_i \\le 100$).

### Kết quả ra (Output)
- In ra hai số nguyên cách nhau bởi dấu cách: \`bestScore maxCount\`.`,
    inputDescription: 'Dòng 1: N. Dòng 2: N điểm số nguyên trong đoạn [0, 100].',
    outputDescription: 'Hai số nguyên: mức điểm phổ biến nhất và tần suất xuất hiện.',
    constraints: '1 <= N <= 2*10^5, 0 <= S_i <= 100',
    samples: [
      { input: '7\n80 90 80 75 90 90 80', output: '90 3', explanation: 'Cả 80 và 90 đều xuất hiện 3 lần, chọn mức điểm cao hơn là 90.' },
      { input: '4\n100 50 100 0', output: '100 2', explanation: '100 xuất hiện 2 lần.' }
    ],
    hints: [
      'Khai báo mảng đếm `int cnt[101] = {0};` và tăng `cnt[s]++` khi đọc mỗi điểm `s`.',
      'Duyệt `v` từ `0` đến `100`: nếu `cnt[v] >= maxCount` thì cập nhật `maxCount = cnt[v]; bestScore = v;`.',
      'Dấu `>=` khi duyệt tăng dần sẽ tự động ưu tiên mức điểm lớn hơn khi bằng tần suất.'
    ],
    solution: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (cin >> n) {
        int cnt[101] = {0};
        for (int i = 0; i < n; ++i) {
            int s;
            cin >> s;
            if (s >= 0 && s <= 100) cnt[s]++;
        }
        int bestScore = 0, maxCount = 0;
        for (int v = 0; v <= 100; ++v) {
            if (cnt[v] >= maxCount) {
                maxCount = cnt[v];
                bestScore = v;
            }
        }
        cout << bestScore << " " << maxCount << "\\n";
    }
    return 0;
}
`,
    slowOrWrongSolution: `#include <iostream>
using namespace std;

int main() {
    int n;
    if (cin >> n) {
        int cnt[101] = {0};
        for (int i = 0; i < n; ++i) {
            int s;
            cin >> s;
            cnt[s]++;
        }
        int bestScore = 0, maxCount = 0;
        for (int v = 0; v <= 100; ++v) {
            if (cnt[v] > maxCount) {
                maxCount = cnt[v];
                bestScore = v;
            }
        }
        cout << bestScore << " " << maxCount << "\\n";
    }
    return 0;
}
`,
    testCases: makeTestCases([
      { input: '7\n80 90 80 75 90 90 80\n', output: '90 3' },
      { input: '4\n100 50 100 0\n', output: '100 2' },
      { input: '1\n0\n', output: '0 1' },
      { input: '5\n10 20 30 40 50\n', output: '50 1' },
      { input: '6\n50 40 30 20 10 0\n', output: '50 1' },
      { input: '6\n70 70 85 85 60 60\n', output: '85 2' },
      { input: '5\n0 0 0 100 100\n', output: '0 3' },
      { input: '8\n95 95 95 95 100 100 100 100\n', output: '100 4' },
      { input: '9\n12 45 12 45 88 88 88 45 12\n', output: '88 3' },
      { input: '10\n55 66 77 55 66 77 55 66 77 77\n', output: '77 4' }
    ])
  },

  // 10. L1_15 — RM_CHARSHIFT
  {
    id: 'prob-rm-charshift',
    code: 'RM_CHARSHIFT',
    lessonId: 'L1_15',
    stageId: 'stage-1',
    title: 'Giải Mã Ký Tự Caesar & Chuẩn Hóa',
    difficulty: 'Dễ',
    difficultyLevel: 1,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['string_char', 'arithmetic_mod_cast', 'branch_logic'],
    role: 'practice',
    reviewStatus: 'needs_admin_review',
    description: 'Dịch vòng các chữ cái in hoa và in thường theo bảng mã ASCII với bước nhảy K lớn.',
    statement: `### Đề bài
Cho xâu ký tự $S$ (không chứa khoảng trắng) và số nguyên không âm $K$ ($0 \\le K \\le 10^9$).
Hãy biến đổi từng ký tự của $S$ theo quy tắc mật mã Caesar:
- Chữ cái in thường (\`'a'..'z'\`) được dịch tiến $K$ vị trí theo vòng tròn 26 chữ cái in thường (sau \`'z'\` quay lại \`'a'\`).
- Chữ cái in hoa (\`'A'..'Z'\`) được dịch tiến $K$ vị trí theo vòng tròn 26 chữ cái in hoa (sau \`'Z'\` quay lại \`'A'\`).
- Các ký tự khác (chữ số, dấu gạch dưới, ký hiệu...) được giữ nguyên.

### Dữ liệu vào (Input)
- Dòng 1: Xâu ký tự $S$ ($1 \\le |S| \\le 2 \\times 10^5$) và số nguyên $K$ ($0 \\le K \\le 10^9$), cách nhau bởi dấu cách hoặc xuống dòng.

### Kết quả ra (Output)
- In ra xâu $S$ sau khi đã dịch vòng.`,
    inputDescription: 'Xâu S và số nguyên không âm K (0 <= K <= 10^9).',
    outputDescription: 'Xâu kết quả sau khi dịch Caesar.',
    constraints: '1 <= |S| <= 2*10^5, 0 <= K <= 10^9',
    samples: [
      { input: 'Abc_Z9 2', output: 'Cde_B9', explanation: 'A->C, b->d, c->e, Z->B, _ và 9 giữ nguyên.' },
      { input: 'xyz 2600000001', output: 'yza', explanation: '2600000001 % 26 = 1, dịch tiến 1 vị trí.' }
    ],
    hints: [
      'Vì bảng chữ cái có 26 ký tự, dịch $K$ bước tương đương dịch `int shift = (int)(K % 26);` bước.',
      'Với chữ thường `c`: `c = char(\'a\' + (c - \'a\' + shift) % 26);`.',
      'Với chữ hoa `c`: `c = char(\'A\' + (c - \'A\' + shift) % 26);`.'
    ],
    solution: `#include <iostream>
#include <string>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    string s;
    long long k;
    if (cin >> s >> k) {
        int shift = (int)(k % 26);
        for (char &c : s) {
            if (c >= 'a' && c <= 'z') {
                c = (char)('a' + (c - 'a' + shift) % 26);
            } else if (c >= 'A' && c <= 'Z') {
                c = (char)('A' + (c - 'A' + shift) % 26);
            }
        }
        cout << s << "\\n";
    }
    return 0;
}
`,
    slowOrWrongSolution: `#include <iostream>
#include <string>
using namespace std;

int main() {
    string s;
    int k;
    if (cin >> s >> k) {
        for (char &c : s) {
            c = (char)(c + k);
        }
        cout << s << "\\n";
    }
    return 0;
}
`,
    testCases: makeTestCases([
      { input: 'Abc_Z9 2\n', output: 'Cde_B9' },
      { input: 'xyz 2600000001\n', output: 'yza' },
      { input: 'a 0\n', output: 'a' },
      { input: 'z 1\n', output: 'a' },
      { input: 'Z 25\n', output: 'Y' },
      { input: 'Hello-2026! 13\n', output: 'Uryyb-2026!' },
      { input: 'Uryyb-2026! 13\n', output: 'Hello-2026!' },
      { input: 'TIN_HOC_TRE_OLP 5\n', output: 'YNS_MTH_YWJ_TQU' },
      { input: '1234567890_@# 999999999\n', output: '1234567890_@#' },
      { input: 'ChauCaoJudge 1000000000\n', output: 'OtmgOmaVgpsq' }
    ])
  },

  // 11. L1_16 — RM_PALINDROME
  {
    id: 'prob-rm-palindrome',
    code: 'RM_PALINDROME',
    lessonId: 'L1_16',
    stageId: 'stage-1',
    title: 'Kiểm Tra Xâu Đối Xứng & Chi Phí Sửa Đổi',
    difficulty: 'Dễ',
    difficultyLevel: 1,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['string_char', 'loops_basic'],
    role: 'practice',
    reviewStatus: 'needs_admin_review',
    description: 'Kiểm tra tính đối xứng của xâu và đếm số cặp vị trí đối xứng khác nhau.',
    statement: `### Đề bài
Cho xâu ký tự $S$ chỉ gồm các chữ cái tiếng Anh in thường ($1 \\le |S| \\le 2 \\times 10^5$).
Hãy kiểm tra xem $S$ có phải là xâu đối xứng (Palindrome) hay không, đồng thời đếm số cặp chỉ số đối xứng $(i, |S| - 1 - i)$ với $0 \\le i < |S| - 1 - i$ mà tại đó $S[i] \\ne S[|S| - 1 - i]$.

### Dữ liệu vào (Input)
- Một dòng chứa xâu $S$ ($1 \\le |S| \\le 2 \\times 10^5$).

### Kết quả ra (Output)
- Nếu $S$ đối xứng, in \`YES 0\`.
- Nếu $S$ không đối xứng, in \`NO\` kèm theo số cặp vị trí đối xứng bị lệch, cách nhau bởi một dấu cách.`,
    inputDescription: 'Một dòng chứa xâu S gồm các chữ cái in thường.',
    outputDescription: 'YES 0 hoặc NO kèm số cặp vị trí lệch.',
    constraints: '1 <= |S| <= 2*10^5',
    samples: [
      { input: 'radar', output: 'YES 0', explanation: 'Xâu radar đối xứng hoàn toàn.' },
      { input: 'abca', output: 'NO 1', explanation: 'Chỉ có cặp (1, 2) là b != c bị lệch.' }
    ],
    hints: [
      'Duyệt `i` từ `0` đến `n / 2 - 1` (tức `i < n - 1 - i`).',
      'So sánh `s[i]` với `s[n - 1 - i]`: nếu khác nhau thì tăng `diffCount++`.',
      'Nếu `diffCount == 0` in `YES 0`, ngược lại in `NO ` và `diffCount`.'
    ],
    solution: `#include <iostream>
#include <string>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    string s;
    if (cin >> s) {
        int n = (int)s.size();
        int diff = 0;
        for (int i = 0; i < n - 1 - i; ++i) {
            if (s[i] != s[n - 1 - i]) diff++;
        }
        if (diff == 0) cout << "YES 0\\n";
        else cout << "NO " << diff << "\\n";
    }
    return 0;
}
`,
    slowOrWrongSolution: `#include <iostream>
#include <string>
using namespace std;

int main() {
    string s;
    if (cin >> s) {
        int n = (int)s.size();
        int diff = 0;
        for (int i = 0; i < n; ++i) {
            if (s[i] != s[n - 1 - i]) diff++;
        }
        if (diff == 0) cout << "YES 0\\n";
        else cout << "NO " << diff << "\\n";
    }
    return 0;
}
`,
    testCases: makeTestCases([
      { input: 'radar\n', output: 'YES 0' },
      { input: 'abca\n', output: 'NO 1' },
      { input: 'a\n', output: 'YES 0' },
      { input: 'ab\n', output: 'NO 1' },
      { input: 'aa\n', output: 'YES 0' },
      { input: 'abcdef\n', output: 'NO 3' },
      { input: 'abccba\n', output: 'YES 0' },
      { input: 'abcdecba\n', output: 'NO 1' },
      { input: 'zzzzzzzzzz\n', output: 'YES 0' },
      { input: 'abcdefghijjihgfedcba\n', output: 'YES 0' }
    ])
  },

  // 12. L1_17 — RM_COUNTVOWELS
  {
    id: 'prob-rm-countvowels',
    code: 'RM_COUNTVOWELS',
    lessonId: 'L1_17',
    stageId: 'stage-1',
    title: 'Đếm Từ & Nguyên Âm Trong Câu',
    difficulty: 'Dễ',
    difficultyLevel: 2,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['string_char', 'loops_basic', 'branch_logic'],
    role: 'combined',
    reviewStatus: 'needs_admin_review',
    description: 'Đọc cả dòng văn bản có khoảng trắng bằng getline và đếm số từ cùng số nguyên âm.',
    statement: `### Đề bài
Cho một dòng văn bản $S$ gồm các chữ cái tiếng Anh (in hoa, in thường) và các dấu cách. Giữa các từ có thể có **nhiều dấu cách liên tiếp**, cũng như có thể có dấu cách ở đầu hoặc cuối dòng.
Hãy đếm:
1. Tổng **số từ** trong câu (mỗi từ là một dãy chữ cái liên tiếp không chứa dấu cách).
2. Tổng **số ký tự nguyên âm** trong câu (nguyên âm gồm \`a, e, i, o, u\` cả chữ hoa lẫn chữ thường).

### Dữ liệu vào (Input)
- Một dòng duy nhất chứa xâu $S$ ($1 \\le |S| \\le 2 \\times 10^5$).

### Kết quả ra (Output)
- In ra hai số nguyên cách nhau bởi dấu cách: \`wordCount vowelCount\`.`,
    inputDescription: 'Một dòng văn bản S gồm chữ cái và dấu cách.',
    outputDescription: 'Hai số nguyên: số từ và số nguyên âm.',
    constraints: '1 <= |S| <= 2*10^5',
    samples: [
      { input: '  Competitive   Programming  is   fun ', output: '4 10', explanation: 'Có 4 từ và 10 nguyên âm: Competitive(5) + Programming(3) + is(1) + fun(1) = 10.' },
      { input: 'Rhythm sky', output: '2 0', explanation: '2 từ, không có nguyên âm a/e/i/o/u nào.' }
    ],
    hints: [
      'Dùng `getline(cin, s)` để đọc trọn vẹn cả dòng có dấu cách.',
      'Một vị trí `i` bắt đầu một từ mới khi `s[i] != \' \'` và (`i == 0` hoặc `s[i - 1] == \' \'`).',
      'Chuyển ký tự về chữ thường `tolower(c)` rồi kiểm tra `c == \'a\' || c == \'e\' || c == \'i\' || c == \'o\' || c == \'u\'`.'
    ],
    solution: `#include <iostream>
#include <string>
#include <cctype>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    string s;
    if (getline(cin, s)) {
        if (!s.empty() && s.back() == '\\r') s.pop_back();
        int words = 0, vowels = 0;
        for (size_t i = 0; i < s.size(); ++i) {
            if (s[i] != ' ' && (i == 0 || s[i - 1] == ' ')) {
                words++;
            }
            char c = (char)tolower((unsigned char)s[i]);
            if (c == 'a' || c == 'e' || c == 'i' || c == 'o' || c == 'u') {
                vowels++;
            }
        }
        cout << words << " " << vowels << "\\n";
    }
    return 0;
}
`,
    slowOrWrongSolution: `#include <iostream>
#include <string>
using namespace std;

int main() {
    string s;
    if (getline(cin, s)) {
        int spaces = 0, vowels = 0;
        for (char c : s) {
            if (c == ' ') spaces++;
            if (c == 'a' || c == 'e' || c == 'i' || c == 'o' || c == 'u') vowels++;
        }
        cout << (spaces + 1) << " " << vowels << "\\n";
    }
    return 0;
}
`,
    testCases: makeTestCases([
      { input: '  Competitive   Programming  is   fun \n', output: '4 10' },
      { input: 'Rhythm sky\n', output: '2 0' },
      { input: 'A\n', output: '1 1' },
      { input: '     \n', output: '0 0' },
      { input: 'AEIOU aeiou\n', output: '2 10' },
      { input: '   Tin   Hoc   Tre   Viet   Nam   \n', output: '5 6' },
      { input: 'Olympic   Tin   Hoc   Sinh   Vien\n', output: '5 7' },
      { input: 'bcdfghjklmnpqrstvwxyz\n', output: '1 0' },
      { input: 'One   Two     Three       Four\n', output: '4 7' },
      { input: 'ChauCaoJudge   LAN   Platform\n', output: '3 9' }
    ])
  },

  // 13. L1_18 — RM_SQUARECHECK
  {
    id: 'prob-rm-squarecheck',
    code: 'RM_SQUARECHECK',
    lessonId: 'L1_18',
    stageId: 'stage-1',
    title: 'Hàm Kiểm Tra Số Chính Phương',
    difficulty: 'Dễ',
    difficultyLevel: 2,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['functions_ref', 'int_types_overflow', 'loops_basic'],
    role: 'practice',
    reviewStatus: 'needs_admin_review',
    description: 'Viết hàm kiểm tra số chính phương lên tới 10^12 và tính tổng căn bậc hai của chúng.',
    statement: `### Đề bài
Một số nguyên không âm $X$ được gọi là **số chính phương** nếu tồn tại số nguyên không âm $K$ sao cho $K \\times K = X$.
Cho dãy gồm $N$ số nguyên không âm $A_1, A_2, \\dots, A_N$ ($0 \\le A_i \\le 10^{12}$). Hãy đếm xem có bao nhiêu số chính phương trong dãy, đồng thời tính tổng các giá trị $\\sqrt{A_i}$ của những số chính phương đó.

### Dữ liệu vào (Input)
- Dòng 1: Số nguyên dương $N$ ($1 \\le N \\le 10^5$).
- Dòng 2: $N$ số nguyên không âm $A_1, A_2, \\dots, A_N$ ($0 \\le A_i \\le 10^{12}$).

### Kết quả ra (Output)
- In ra hai số nguyên cách nhau bởi dấu cách: số lượng số chính phương và tổng các căn bậc hai nguyên của chúng.`,
    inputDescription: 'Dòng 1: N. Dòng 2: N số nguyên không âm A_i <= 10^12.',
    outputDescription: 'Hai số nguyên: số lượng số chính phương và tổng căn bậc hai của chúng.',
    constraints: '1 <= N <= 10^5, 0 <= A_i <= 10^12',
    samples: [
      { input: '5\n16 7 0 25 10', output: '3 9', explanation: 'Các số chính phương là 16 (căn 4), 0 (căn 0), 25 (căn 5). Tổng căn = 4 + 0 + 5 = 9.' },
      { input: '3\n2 3 5', output: '0 0', explanation: 'Không có số chính phương nào.' }
    ],
    hints: [
      'Viết hàm `long long squareRootIfPerfect(long long x)` trả về căn bậc hai nếu `x` là số chính phương, hoặc `-1` nếu không phải.',
      'Tính `long long r = (long long)sqrt((long double)x);` rồi chỉnh `while (r * r > x) r--; while ((r + 1) * (r + 1) <= x) r++;` để tránh sai số dấu phẩy động.',
      'Nếu `r * r == x`, tăng biến đếm và cộng `sumRoots += r`.'
    ],
    solution: `#include <iostream>
#include <cmath>
using namespace std;

long long getPerfectRoot(long long x) {
    if (x < 0) return -1;
    long long r = (long long)sqrt((long double)x);
    while (r * r > x) r--;
    while ((r + 1) * (r + 1) <= x) r++;
    return (r * r == x) ? r : -1;
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (cin >> n) {
        int cnt = 0;
        long long sumRoots = 0;
        for (int i = 0; i < n; ++i) {
            long long x;
            cin >> x;
            long long r = getPerfectRoot(x);
            if (r != -1) {
                cnt++;
                sumRoots += r;
            }
        }
        cout << cnt << " " << sumRoots << "\\n";
    }
    return 0;
}
`,
    slowOrWrongSolution: `#include <iostream>
using namespace std;

int main() {
    int n;
    if (cin >> n) {
        int cnt = 0, sumRoots = 0;
        for (int i = 0; i < n; ++i) {
            int x;
            cin >> x;
            for (int k = 1; k * k <= x; ++k) {
                if (k * k == x) {
                    cnt++;
                    sumRoots += k;
                }
            }
        }
        cout << cnt << " " << sumRoots << "\\n";
    }
    return 0;
}
`,
    testCases: makeTestCases([
      { input: '5\n16 7 0 25 10\n', output: '3 9' },
      { input: '3\n2 3 5\n', output: '0 0' },
      { input: '1\n0\n', output: '1 0' },
      { input: '1\n1\n', output: '1 1' },
      { input: '6\n1 4 9 16 25 36\n', output: '6 21' },
      { input: '4\n999999999999 1000000000000 999998000001 100000000000\n', output: '2 1999999' },
      { input: '5\n40000000000 90000000000 160000000000 250000000000 360000000000\n', output: '5 2000000' },
      { input: '4\n12345654321 12345654320 100000000 99999999\n', output: '2 121111' },
      { input: '5\n0 0 1 1 4\n', output: '5 4' },
      { input: '3\n999999000000 999998000001 1000000000000\n', output: '2 1999999' }
    ])
  },

  // 14. L1_19 — RM_REDUCERATE
  {
    id: 'prob-rm-reducerate',
    code: 'RM_REDUCERATE',
    lessonId: 'L1_19',
    stageId: 'stage-1',
    title: 'Chuẩn Hóa Cặp Số Qua Tham Chiếu',
    difficulty: 'Dễ',
    difficultyLevel: 2,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['functions_ref', 'loops_basic', 'int_types_overflow'],
    role: 'practice',
    reviewStatus: 'needs_admin_review',
    description: 'Viết hàm truyền tham chiếu (&) để sắp thứ tự và rút gọn lũy thừa của 2 chung giữa hai số.',
    statement: `### Đề bài
Cho $Q$ cặp số nguyên dương $(A, B)$. Với mỗi cặp số, hãy thực hiện chuẩn hóa qua hàm truyền tham chiếu \`void normalizePair(long long &a, long long &b)\`:
1. Nếu $a > b$, hoán đổi giá trị của $a$ và $b$ để đảm bảo $a \\le b$.
2. Chừng nào cả $a$ và $b$ đều là **số chẵn**, chia đôi cả hai số ($a = a / 2, b = b / 2$) lặp lại cho đến khi ít nhất một trong hai số là số lẻ.

### Dữ liệu vào (Input)
- Dòng 1: Số nguyên dương $Q$ ($1 \\le Q \\le 5 \\times 10^4$).
- $Q$ dòng tiếp theo: Mỗi dòng gồm hai số nguyên dương $A, B$ ($1 \\le A, B \\le 10^{18}$).

### Kết quả ra (Output)
- Gồm $Q$ dòng, mỗi dòng in ra hai số $a$ và $b$ sau khi chuẩn hóa, cách nhau bởi một dấu cách.`,
    inputDescription: 'Dòng 1: Q. Q dòng tiếp theo: mỗi dòng hai số nguyên dương A, B.',
    outputDescription: 'Q dòng, mỗi dòng hai số a <= b sau khi rút gọn các thừa số 2 chung.',
    constraints: '1 <= Q <= 5*10^4, 1 <= A, B <= 10^18',
    samples: [
      { input: '2\n24 16\n7 3', output: '2 3\n3 7', explanation: '(24, 16) -> hoán đổi (16, 24) -> chia 8 còn (2, 3). (7, 3) -> hoán đổi (3, 7).' },
      { input: '1\n8 8', output: '1 1', explanation: 'Cùng chia 2 ba lần còn (1, 1).' }
    ],
    hints: [
      'Khai báo hàm `void normalizePair(long long &a, long long &b)` sử dụng ký hiệu tham chiếu `&` để thay đổi trực tiếp biến truyền vào.',
      'Nếu `a > b` thì `swap(a, b);`.',
      'Dùng vòng lặp `while (a % 2 == 0 && b % 2 == 0) { a /= 2; b /= 2; }`.'
    ],
    solution: `#include <iostream>
#include <utility>
using namespace std;

void normalizePair(long long &a, long long &b) {
    if (a > b) swap(a, b);
    while (a % 2 == 0 && b % 2 == 0) {
        a /= 2;
        b /= 2;
    }
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int q;
    if (cin >> q) {
        while (q--) {
            long long a, b;
            cin >> a >> b;
            normalizePair(a, b);
            cout << a << " " << b << "\\n";
        }
    }
    return 0;
}
`,
    slowOrWrongSolution: `#include <iostream>
#include <utility>
using namespace std;

void normalizePair(long long a, long long b) {
    if (a > b) swap(a, b);
    if (a % 2 == 0 && b % 2 == 0) {
        a /= 2;
        b /= 2;
    }
}

int main() {
    int q;
    if (cin >> q) {
        while (q--) {
            long long a, b;
            cin >> a >> b;
            normalizePair(a, b);
            cout << a << " " << b << "\\n";
        }
    }
    return 0;
}
`,
    testCases: makeTestCases([
      { input: '2\n24 16\n7 3\n', output: '2 3\n3 7' },
      { input: '1\n8 8\n', output: '1 1' },
      { input: '1\n1 1\n', output: '1 1' },
      { input: '3\n10 2\n6 14\n9 15\n', output: '1 5\n3 7\n9 15' },
      { input: '2\n1024 512\n512 1024\n', output: '1 2\n1 2' },
      { input: '3\n100 200\n300 400\n500 600\n', output: '25 50\n75 100\n125 150' },
      { input: '2\n576460752303423488 288230376151711744\n999999999999999999 1\n', output: '1 2\n1 999999999999999999' },
      { input: '2\n1152921504606846976 576460752303423488\n12 18\n', output: '1 2\n6 9' },
      { input: '3\n42 28\n28 42\n14 21\n', output: '14 21\n14 21\n14 21' },
      { input: '2\n64 96\n96 64\n', output: '2 3\n2 3' }
    ])
  },

  // 15. L1_21 — RM_DIAGONAL
  {
    id: 'prob-rm-diagonal',
    code: 'RM_DIAGONAL',
    lessonId: 'L1_21',
    stageId: 'stage-1',
    title: 'Tổng Đường Chéo & Hàng Lớn Nhất Trên Ma Trận',
    difficulty: 'Dễ',
    difficultyLevel: 2,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['array_2d', 'loop_nested', 'int_types_overflow'],
    role: 'practice',
    reviewStatus: 'needs_admin_review',
    description: 'Duyệt ma trận vuông N x N để tính tổng hai đường chéo (không trùng tâm) và tổng hàng lớn nhất.',
    statement: `### Đề bài
Cho ma trận vuông kích thước $N \\times N$ gồm các số nguyên $A_{i,j}$ ($0 \\le i, j < N$). Hãy tính:
1. **Tổng các phần tử trên hai đường chéo** (đường chéo chính $i = j$ và đường chéo phụ $i + j = N - 1$). Lưu ý: nếu $N$ lẻ, ô giao điểm ở chính giữa ma trận chỉ được cộng **một lần**.
2. **Tổng lớn nhất của một hàng** bất kỳ trong $N$ hàng của ma trận.

### Dữ liệu vào (Input)
- Dòng 1: Số nguyên dương $N$ ($1 \\le N \\le 500$).
- $N$ dòng tiếp theo: Mỗi dòng gồm $N$ số nguyên $A_{i,j}$ ($|A_{i,j}| \\le 10^9$).

### Kết quả ra (Output)
- In ra hai số nguyên trên một dòng cách nhau bởi dấu cách: \`diagSum maxRowSum\`.`,
    inputDescription: 'Dòng 1: N. N dòng tiếp theo: ma trận N x N số nguyên.',
    outputDescription: 'Hai số nguyên: tổng hai đường chéo và tổng hàng lớn nhất.',
    constraints: '1 <= N <= 500, |A_{i,j}| <= 10^9',
    samples: [
      { input: '3\n1 2 3\n4 5 6\n7 8 9', output: '25 24', explanation: 'Hai đường chéo: 1+3+5+7+9 = 25 (số 5 chỉ tính 1 lần). Hàng 3 có tổng lớn nhất: 7+8+9 = 24.' },
      { input: '2\n-5 -2\n-1 -9', output: '-17 -7', explanation: 'Hai đường chéo: -5 + -2 + -1 + -9 = -17. Hàng 1 lớn nhất: -7.' }
    ],
    hints: [
      'Ô $(i, j)$ nằm trên ít nhất một trong hai đường chéo khi và chỉ khi `i == j || i + j == n - 1`. Dùng điều kiện `||` giúp không bao giờ cộng trùng ô tâm!',
      'Khởi tạo `maxRowSum` bằng một giá trị rất nhỏ (ví dụ `-4e18` hoặc tổng của hàng đầu tiên) vì các phần tử có thể âm.',
      'Dùng kiểu `long long` cho mọi biến tổng.'
    ],
    solution: `#include <iostream>
#include <algorithm>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (cin >> n) {
        long long diagSum = 0;
        long long maxRowSum = -4000000000000000000LL;
        for (int i = 0; i < n; ++i) {
            long long rowSum = 0;
            for (int j = 0; j < n; ++j) {
                long long x;
                cin >> x;
                rowSum += x;
                if (i == j || i + j == n - 1) {
                    diagSum += x;
                }
            }
            if (rowSum > maxRowSum) maxRowSum = rowSum;
        }
        cout << diagSum << " " << maxRowSum << "\\n";
    }
    return 0;
}
`,
    slowOrWrongSolution: `#include <iostream>
using namespace std;

int main() {
    int n;
    if (cin >> n) {
        long long diagSum = 0, maxRowSum = 0;
        for (int i = 0; i < n; ++i) {
            long long rowSum = 0;
            for (int j = 0; j < n; ++j) {
                long long x;
                cin >> x;
                rowSum += x;
                if (i == j) diagSum += x;
                if (i + j == n - 1) diagSum += x;
            }
            if (rowSum > maxRowSum) maxRowSum = rowSum;
        }
        cout << diagSum << " " << maxRowSum << "\\n";
    }
    return 0;
}
`,
    testCases: makeTestCases([
      { input: '3\n1 2 3\n4 5 6\n7 8 9\n', output: '25 24' },
      { input: '2\n-5 -2\n-1 -9\n', output: '-17 -7' },
      { input: '1\n100\n', output: '100 100' },
      { input: '1\n-50\n', output: '-50 -50' },
      { input: '4\n1 1 1 1\n2 2 2 2\n3 3 3 3\n4 4 4 4\n', output: '20 16' },
      { input: '3\n-10 -10 -10\n-5 -5 -5\n-20 -20 -20\n', output: '-65 -15' },
      { input: '3\n1000000000 1000000000 1000000000\n1000000000 1000000000 1000000000\n1000000000 1000000000 1000000000\n', output: '5000000000 3000000000' },
      { input: '4\n10 0 0 20\n0 30 40 0\n0 50 60 0\n70 0 0 80\n', output: '360 150' },
      { input: '3\n0 9 0\n9 1 9\n0 9 0\n', output: '1 19' },
      { input: '2\n1000000000 -1000000000\n-1000000000 1000000000\n', output: '0 0' }
    ])
  },

  // 16. L1_22 — RM_STUDENTRANK
  {
    id: 'prob-rm-studentrank',
    code: 'RM_STUDENTRANK',
    lessonId: 'L1_22',
    stageId: 'stage-1',
    title: 'Thủ Khoa Kỳ Thi',
    difficulty: 'Trung bình',
    difficultyLevel: 2,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['struct_records', 'array_1d', 'string_char'],
    role: 'combined',
    reviewStatus: 'needs_admin_review',
    description: 'Tổ chức dữ liệu thí sinh bằng struct và tìm thủ khoa theo nhiều tiêu chí ưu tiên.',
    statement: `### Đề bài
Kỳ thi tuyển chọn đội tuyển có $N$ thí sinh tham dự. Thông tin mỗi thí sinh gồm:
- Mã thí sinh \`code\` (xâu ký tự không chứa khoảng trắng).
- Điểm Toán \`math\` và điểm Tin học \`cs\` ($0 \\le \\text{math}, \\text{cs} \\le 100$).

Hãy tìm thí sinh đứng đầu (Thủ khoa) theo quy tắc ưu tiên lần lượt:
1. Tổng điểm \`total = math + cs\` cao hơn.
2. Nếu tổng điểm bằng nhau, ưu tiên thí sinh có điểm Tin học \`cs\` cao hơn.
3. Nếu cả tổng điểm và điểm Tin học đều bằng nhau, ưu tiên thí sinh xuất hiện **trước** trong danh sách đầu vào.

### Dữ liệu vào (Input)
- Dòng 1: Số nguyên dương $N$ ($1 \\le N \\le 5 \\times 10^4$).
- $N$ dòng tiếp theo: Mỗi dòng gồm \`code math cs\`.

### Kết quả ra (Output)
- Một dòng duy nhất in ra \`code total cs\` của thí sinh Thủ khoa, cách nhau bởi dấu cách.`,
    inputDescription: 'Dòng 1: N. N dòng tiếp theo: code math cs.',
    outputDescription: 'Mã thí sinh, tổng điểm và điểm Tin của Thủ khoa.',
    constraints: '1 <= N <= 5*10^4, 0 <= math, cs <= 100',
    samples: [
      { input: '3\nHS01 90 85\nHS02 85 90\nHS03 95 80', output: 'HS02 175 90', explanation: 'Cả 3 đều có tổng điểm 175, nhưng HS02 có điểm Tin cao nhất là 90.' },
      { input: '2\nAN 80 90\nBINH 80 90', output: 'AN 170 90', explanation: 'Cùng tổng 170 và điểm Tin 90, AN xuất hiện trước.' }
    ],
    hints: [
      'Định nghĩa `struct Student { string code; int math, cs, total; };`.',
      'Hàm kiểm tra thí sinh `cur` có tốt hơn `best` không: `if (cur.total != best.total) return cur.total > best.total; return cur.cs > best.cs;`.',
      'Vì dùng dấu `>` nghiêm ngặt, khi bằng cả hai tiêu chí thì thí sinh xuất hiện trước tự động được giữ lại.'
    ],
    solution: `#include <iostream>
#include <string>
using namespace std;

struct Student {
    string code;
    int math;
    int cs;
    int total;
};

bool isBetter(const Student &cur, const Student &best) {
    if (cur.total != best.total) return cur.total > best.total;
    return cur.cs > best.cs;
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (cin >> n) {
        Student best{"", -1, -1, -1};
        for (int i = 0; i < n; ++i) {
            Student cur;
            cin >> cur.code >> cur.math >> cur.cs;
            cur.total = cur.math + cur.cs;
            if (i == 0 || isBetter(cur, best)) {
                best = cur;
            }
        }
        cout << best.code << " " << best.total << " " << best.cs << "\\n";
    }
    return 0;
}
`,
    slowOrWrongSolution: `#include <iostream>
#include <string>
using namespace std;

int main() {
    int n;
    if (cin >> n) {
        string bestCode;
        int bestTotal = -1, bestCs = -1;
        for (int i = 0; i < n; ++i) {
            string code;
            int m, c;
            cin >> code >> m >> c;
            if (m + c > bestTotal) {
                bestTotal = m + c;
                bestCs = c;
                bestCode = code;
            }
        }
        cout << bestCode << " " << bestTotal << " " << bestCs << "\\n";
    }
    return 0;
}
`,
    testCases: makeTestCases([
      { input: '3\nHS01 90 85\nHS02 85 90\nHS03 95 80\n', output: 'HS02 175 90' },
      { input: '2\nAN 80 90\nBINH 80 90\n', output: 'AN 170 90' },
      { input: '1\nSOLO 0 0\n', output: 'SOLO 0 0' },
      { input: '4\nS1 50 50\nS2 40 60\nS3 30 70\nS4 20 80\n', output: 'S4 100 80' },
      { input: '4\nA 70 80\nB 80 70\nC 60 90\nD 60 90\n', output: 'C 150 90' },
      { input: '3\nX1 100 99\nX2 99 100\nX3 100 100\n', output: 'X3 200 100' },
      { input: '5\nT1 10 20\nT2 30 40\nT3 35 35\nT4 25 45\nT5 25 45\n', output: 'T4 70 45' },
      { input: '3\nZERO1 0 10\nZERO2 10 0\nZERO3 5 5\n', output: 'ZERO1 10 10' },
      { input: '4\nOLP1 88 92\nOLP2 90 90\nOLP3 85 95\nOLP4 89 91\n', output: 'OLP3 180 95' },
      { input: '3\nK1 99 98\nK2 98 99\nK3 98 99\n', output: 'K2 197 99' }
    ])
  },

  // 17. L1_24 Checkpoint #1 — RM_S1_CP1
  {
    id: 'prob-rm-s1-cp1',
    code: 'RM_S1_CP1',
    lessonId: 'L1_24',
    stageId: 'stage-1',
    title: '[Checkpoint 1] Nhóm Hàng Hóa Có Tổng Khối Lượng Lớn Nhất',
    difficulty: 'Trung bình',
    difficultyLevel: 2,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['freq_array', 'array_1d', 'int_types_overflow'],
    role: 'checkpoint',
    reviewStatus: 'needs_admin_review',
    description: 'Bài kiểm tra tổng kết Stage 1 (#1): Gom nhóm tổng khối lượng theo mã phân loại bằng mảng đánh dấu 64-bit.',
    statement: `### Đề bài
Trong kho có $N$ kiện hàng. Kiện hàng thứ $i$ có mã phân loại $C_i$ ($1 \\le C_i \\le 1000$) và khối lượng $W_i$ ($1 \\le W_i \\le 10^9$).
Hãy tìm mã phân loại có **tổng khối lượng** các kiện hàng thuộc mã đó lớn nhất. Nếu có nhiều mã phân loại có cùng tổng khối lượng lớn nhất, hãy chọn mã phân loại có **chỉ số nhỏ nhất**.

### Dữ liệu vào (Input)
- Dòng 1: Số nguyên dương $N$ ($1 \\le N \\le 2 \\times 10^5$).
- $N$ dòng tiếp theo: Mỗi dòng gồm hai số nguyên dương $C_i$ và $W_i$ ($1 \\le C_i \\le 1000, 1 \\le W_i \\le 10^9$).

### Kết quả ra (Output)
- In ra hai số nguyên cách nhau bởi dấu cách: \`bestCategory maxTotalWeight\`.`,
    inputDescription: 'Dòng 1: N. N dòng tiếp theo: C_i và W_i.',
    outputDescription: 'Mã phân loại tốt nhất và tổng khối lượng lớn nhất.',
    constraints: '1 <= N <= 2*10^5, 1 <= C_i <= 1000, 1 <= W_i <= 10^9',
    samples: [
      { input: '5\n2 30\n1 50\n2 40\n3 70\n1 20', output: '1 70', explanation: 'Cả 3 mã 1, 2, 3 đều có tổng khối lượng bằng 70; chọn mã nhỏ nhất là 1.' },
      { input: '3\n10 1000000000\n10 1000000000\n5 500000000', output: '10 2000000000', explanation: 'Mã 10 có tổng khối lượng 2*10^9.' }
    ],
    hints: [
      'Khai báo mảng `long long totalW[1005] = {0};` để cộng dồn khối lượng theo từng mã `c`.',
      'Khi đọc cặp `(c, w)`, thực hiện `totalW[c] += w;`.',
      'Duyệt `c` từ `1` đến `1000`: dùng dấu `>` nghiêm ngặt (`if (totalW[c] > bestW)`) để tự động giữ mã phân loại nhỏ nhất khi bằng nhau.'
    ],
    solution: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (cin >> n) {
        long long totalW[1005] = {0};
        for (int i = 0; i < n; ++i) {
            int c;
            long long w;
            cin >> c >> w;
            if (c >= 1 && c <= 1000) {
                totalW[c] += w;
            }
        }
        int bestCat = 1;
        long long bestW = -1;
        for (int c = 1; c <= 1000; ++c) {
            if (totalW[c] > bestW) {
                bestW = totalW[c];
                bestCat = c;
            }
        }
        cout << bestCat << " " << bestW << "\\n";
    }
    return 0;
}
`,
    slowOrWrongSolution: `#include <iostream>
using namespace std;

int main() {
    int n;
    if (cin >> n) {
        int totalW[1005] = {0};
        for (int i = 0; i < n; ++i) {
            int c, w;
            cin >> c >> w;
            totalW[c] += w;
        }
        int bestCat = 1, bestW = 0;
        for (int c = 1; c <= 1000; ++c) {
            if (totalW[c] >= bestW) {
                bestW = totalW[c];
                bestCat = c;
            }
        }
        cout << bestCat << " " << bestW << "\\n";
    }
    return 0;
}
`,
    testCases: makeTestCases([
      { input: '5\n2 30\n1 50\n2 40\n3 70\n1 20\n', output: '1 70' },
      { input: '3\n10 1000000000\n10 1000000000\n5 500000000\n', output: '10 2000000000' },
      { input: '1\n1000 1\n', output: '1000 1' },
      { input: '4\n5 1000000000\n5 1000000000\n5 1000000000\n2 2500000000\n', output: '5 3000000000' },
      { input: '4\n9 100\n8 100\n7 100\n6 100\n', output: '6 100' },
      { input: '6\n100 50\n200 60\n100 70\n200 60\n300 120\n50 120\n', output: '50 120' },
      { input: '5\n1 999999999\n1 999999999\n1 999999999\n2 2999999997\n3 10\n', output: '1 2999999997' },
      { input: '3\n500 1000000000\n500 1000000000\n500 1000000000\n', output: '500 3000000000' },
      { input: '6\n4 10\n4 20\n4 30\n3 25\n3 35\n2 59\n', output: '3 60' },
      { input: '4\n1000 1000000000\n999 1000000000\n999 1000000000\n1000 1000000000\n', output: '999 2000000000' }
    ])
  },

  // 18. L1_24 Checkpoint #2 — RM_S1_CP2
  {
    id: 'prob-rm-s1-cp2',
    code: 'RM_S1_CP2',
    lessonId: 'L1_24',
    stageId: 'stage-1',
    title: '[Checkpoint 2] Thống Kê Xâu Nén RLE',
    difficulty: 'Trung bình',
    difficultyLevel: 2,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['string_char', 'functions_ref', 'loops_basic'],
    role: 'checkpoint',
    reviewStatus: 'needs_admin_review',
    description: 'Bài kiểm tra tổng kết Stage 1 (#2): Phân tích xâu nén Run-Length Encoding có hệ số lặp nhiều chữ số.',
    statement: `### Đề bài
Một xâu nén RLE $S$ được tạo thành từ các cụm nối tiếp nhau: mỗi cụm gồm **một chữ cái tiếng Anh in hoa** (\`'A'..'Z'\`) theo sau bởi **một số nguyên dương** (có thể gồm nhiều chữ số) chỉ số lần lặp lại liên tiếp của chữ cái đó.
Ví dụ: \`A12B3A5\` biểu diễn xâu gồm 12 chữ \`A\`, tiếp theo là 3 chữ \`B\`, tiếp theo là 5 chữ \`A\` (tổng độ dài giải nén là $12 + 3 + 5 = 20$, trong đó chữ \`A\` xuất hiện tổng cộng $12 + 5 = 17$ lần).

Hãy tính:
1. Tổng độ dài của xâu sau khi giải nén.
2. Chữ cái xuất hiện nhiều lần nhất trong xâu giải nén và tổng số lần xuất hiện của nó (nếu có nhiều chữ cái cùng xuất hiện nhiều nhất, chọn chữ cái có thứ tự từ điển nhỏ nhất).

### Dữ liệu vào (Input)
- Một dòng duy nhất chứa xâu nén $S$ ($2 \\le |S| \\le 10^5$, mỗi số nguyên sau chữ cái không vượt quá $10^{12}$).

### Kết quả ra (Output)
- In ra trên một dòng: \`totalLength bestChar bestCount\` cách nhau bởi dấu cách.`,
    inputDescription: 'Một dòng chứa xâu nén S.',
    outputDescription: 'Tổng độ dài giải nén, chữ cái xuất hiện nhiều nhất và số lần xuất hiện của nó.',
    constraints: '2 <= |S| <= 10^5, hệ số lặp <= 10^12',
    samples: [
      { input: 'A12B3A5', output: '20 A 17', explanation: 'Tổng độ dài = 20, A xuất hiện 12 + 5 = 17 lần.' },
      { input: 'Z10B10', output: '20 B 10', explanation: 'B và Z cùng xuất hiện 10 lần, ưu tiên B theo thứ tự từ điển.' }
    ],
    hints: [
      'Duyệt xâu `s`: khi gặp chữ cái in hoa `char ch = s[i]`, dùng vòng lặp đọc toàn bộ các chữ số liên tiếp ngay sau nó: `long long num = 0; while (i < n && isdigit(s[i])) { num = num * 10 + (s[i] - \'0\'); i++; }`.',
      'Cộng `totalLen += num;` và `freq[ch - \'A\'] += num;`.',
      'Duyệt `c` từ `0` đến `25`: dùng dấu `>` nghiêm ngặt để ưu tiên chữ cái có thứ tự từ điển nhỏ hơn.'
    ],
    solution: `#include <iostream>
#include <string>
#include <cctype>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    string s;
    if (cin >> s) {
        long long freq[26] = {0};
        long long totalLen = 0;
        int n = (int)s.size();
        int i = 0;
        while (i < n) {
            char ch = s[i++];
            long long num = 0;
            while (i < n && isdigit((unsigned char)s[i])) {
                num = num * 10 + (s[i] - '0');
                i++;
            }
            totalLen += num;
            if (ch >= 'A' && ch <= 'Z') {
                freq[ch - 'A'] += num;
            }
        }
        int bestIdx = 0;
        for (int c = 1; c < 26; ++c) {
            if (freq[c] > freq[bestIdx]) {
                bestIdx = c;
            }
        }
        cout << totalLen << " " << (char)('A' + bestIdx) << " " << freq[bestIdx] << "\\n";
    }
    return 0;
}
`,
    slowOrWrongSolution: `#include <iostream>
#include <string>
using namespace std;

int main() {
    string s;
    if (cin >> s) {
        long long freq[26] = {0}, totalLen = 0;
        for (size_t i = 0; i + 1 < s.size(); i += 2) {
            int num = s[i + 1] - '0';
            totalLen += num;
            freq[s[i] - 'A'] += num;
        }
        int bestIdx = 0;
        for (int c = 1; c < 26; ++c) {
            if (freq[c] > freq[bestIdx]) bestIdx = c;
        }
        cout << totalLen << " " << (char)('A' + bestIdx) << " " << freq[bestIdx] << "\\n";
    }
    return 0;
}
`,
    testCases: makeTestCases([
      { input: 'A12B3A5\n', output: '20 A 17' },
      { input: 'Z10B10\n', output: '20 B 10' },
      { input: 'X1\n', output: '1 X 1' },
      { input: 'C100D200C150\n', output: '450 C 250' },
      { input: 'M1000000000000N500000000000M1\n', output: '1500000000001 M 1000000000001' },
      { input: 'D5C5B5A5\n', output: '20 A 5' },
      { input: 'A1B2C3D4E5F6G7H8I9J10\n', output: '55 J 10' },
      { input: 'K999L1000K2\n', output: '2001 K 1001' },
      { input: 'P5000000000Q5000000000\n', output: '10000000000 P 5000000000' },
      { input: 'O100L200P300O250\n', output: '850 O 350' }
    ])
  },

  // 19. L1_24 Checkpoint #3 — RM_S1_CP3
  {
    id: 'prob-rm-s1-cp3',
    code: 'RM_S1_CP3',
    lessonId: 'L1_24',
    stageId: 'stage-1',
    title: '[Checkpoint 3] Trạm Phát Sóng Tối Ưu Trên Lưới',
    difficulty: 'Trung bình',
    difficultyLevel: 2,
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    category: 'C++17',
    skills: ['array_2d', 'struct_records', 'loop_nested'],
    role: 'checkpoint',
    reviewStatus: 'needs_admin_review',
    description: 'Bài kiểm tra tổng kết Stage 1 (#3): Tìm ô đặt trạm phát sóng phủ sóng chữ thập (ô tâm + 4 ô kề cạnh) đạt tổng lớn nhất.',
    statement: `### Đề bài
Bản đồ khu dân cư là một bảng lưới hình chữ nhật gồm $R$ hàng và $C$ cột (đánh số từ $1$ đến $R$ và từ $1$ đến $C$). Ô $(i, j)$ có $A_{i,j}$ hộ dân sinh sống.
Một trạm phát sóng đặt tại ô $(i, j)$ sẽ phủ sóng cho **chính ô $(i, j)$ và tối đa 4 ô kề cạnh** (trên, dưới, trái, phải nếu ô đó nằm trong phạm vi bảng).
Hãy tìm vị trí $(r, c)$ để đặt trạm phát sóng sao cho tổng số hộ dân được phủ sóng là lớn nhất. Nếu có nhiều vị trí có cùng tổng lớn nhất, chọn vị trí có chỉ số hàng $r$ nhỏ nhất; nếu vẫn bằng nhau, chọn vị trí có chỉ số cột $c$ nhỏ nhất.

### Dữ liệu vào (Input)
- Dòng 1: Hai số nguyên dương $R$ và $C$ ($1 \\le R, C \\le 300$).
- $R$ dòng tiếp theo: Mỗi dòng gồm $C$ số nguyên không âm $A_{i,j}$ ($0 \\le A_{i,j} \\le 10^9$).

### Kết quả ra (Output)
- In ra 3 số nguyên trên một dòng cách nhau bởi dấu cách: \`bestR bestC maxCovered\`.`,
    inputDescription: 'Dòng 1: R và C. R dòng tiếp theo: ma trận R x C số nguyên không âm.',
    outputDescription: 'Tọa độ (bestR, bestC) 1-indexed và tổng số hộ dân lớn nhất.',
    constraints: '1 <= R, C <= 300, 0 <= A_{i,j} <= 10^9',
    samples: [
      { input: '3 3\n1 2 1\n2 5 2\n1 2 1', output: '2 2 13', explanation: 'Đặt tại tâm (2, 2) phủ được 5 + 2 + 2 + 2 + 2 = 13 hộ dân.' },
      { input: '2 2\n5 5\n5 5', output: '1 1 15', explanation: 'Mọi ô đều phủ được 3 ô tổng 15, ưu tiên (1, 1).' }
    ],
    hints: [
      'Lưu ma trận 1-indexed kích thước `(R + 2) x (C + 2)` với phần viền bằng `0` để cộng trực tiếp `a[i][j] + a[i-1][j] + a[i+1][j] + a[i][j-1] + a[i][j+1]` mà không sợ tràn biên!',
      'Duyệt `i` từ `1` đến `R` và `j` từ `1` đến `C` theo thứ tự từ điển.',
      'Dùng dấu `>` nghiêm ngặt (`if (curSum > bestSum)`) và kiểu `long long`.'
    ],
    solution: `#include <iostream>
#include <vector>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int r, c;
    if (cin >> r >> c) {
        vector<vector<long long>> a(r + 2, vector<long long>(c + 2, 0));
        for (int i = 1; i <= r; ++i) {
            for (int j = 1; j <= c; ++j) {
                cin >> a[i][j];
            }
        }
        int bestR = 1, bestC = 1;
        long long bestSum = -1;
        for (int i = 1; i <= r; ++i) {
            for (int j = 1; j <= c; ++j) {
                long long cur = a[i][j] + a[i - 1][j] + a[i + 1][j] + a[i][j - 1] + a[i][j + 1];
                if (cur > bestSum) {
                    bestSum = cur;
                    bestR = i;
                    bestC = j;
                }
            }
        }
        cout << bestR << " " << bestC << " " << bestSum << "\\n";
    }
    return 0;
}
`,
    slowOrWrongSolution: `#include <iostream>
#include <vector>
using namespace std;

int main() {
    int r, c;
    if (cin >> r >> c) {
        vector<vector<int>> a(r + 2, vector<int>(c + 2, 0));
        for (int i = 1; i <= r; ++i)
            for (int j = 1; j <= c; ++j)
                cin >> a[i][j];
        int bestR = 1, bestC = 1, bestSum = -1;
        for (int i = 1; i <= r; ++i) {
            for (int j = 1; j <= c; ++j) {
                int cur = a[i][j] + a[i - 1][j - 1] + a[i + 1][j + 1];
                if (cur >= bestSum) {
                    bestSum = cur;
                    bestR = i;
                    bestC = j;
                }
            }
        }
        cout << bestR << " " << bestC << " " << bestSum << "\\n";
    }
    return 0;
}
`,
    testCases: makeTestCases([
      { input: '3 3\n1 2 1\n2 5 2\n1 2 1\n', output: '2 2 13' },
      { input: '2 2\n5 5\n5 5\n', output: '1 1 15' },
      { input: '1 1\n0\n', output: '1 1 0' },
      { input: '1 4\n10 20 30 10\n', output: '1 2 60' },
      { input: '4 1\n10\n20\n30\n10\n', output: '2 1 60' },
      { input: '3 4\n0 10 0 0\n10 10 10 0\n0 10 0 100\n', output: '3 3 120' },
      { input: '3 3\n1000000000 1000000000 1000000000\n1000000000 1000000000 1000000000\n1000000000 1000000000 1000000000\n', output: '2 2 5000000000' },
      { input: '2 3\n1 9 1\n9 1 9\n', output: '2 2 28' },
      { input: '3 3\n9 0 9\n0 1 0\n9 0 9\n', output: '1 2 19' },
      { input: '4 4\n1 2 3 4\n5 6 7 8\n9 10 11 12\n13 14 15 16\n', output: '4 3 56' }
    ])
  }
];

for (const p of STAGE1_NEW_PROBLEMS_SEED) {
  p.testCount = p.testCases.length;
}

module.exports = {
  STAGE1_NEW_PROBLEMS_SEED
};
