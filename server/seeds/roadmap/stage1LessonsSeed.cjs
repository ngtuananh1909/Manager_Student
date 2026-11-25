'use strict';

/**
 * ChauCaoJudge — Stage 1 Lessons Seed (L1_01 .. L1_24)
 * Every theoryNote and workedExample.solutionCode is a valid, compilable C++17 program
 * and is marked reviewStatus: 'needs_admin_review' per Phase 2 specification.
 */

const STAGE1_LESSONS_SEED = [
  {
    id: 'L1_01',
    stageId: 'stage-1',
    week: 1,
    stageOrder: 1,
    title: 'Cấu trúc chương trình C++ & Fast I/O',
    priority: 'MUST',
    difficulty: 1,
    estimatedMinutes: 45,
    prerequisiteIds: [],
    newSkills: ['cpp_io'],
    reviewSkills: [],
    problemIds: ['RM_FASTIO', 'RM_S1_FASTIO_SUMPROD'],
    completionType: 'solve',
    reviewStatus: 'needs_admin_review',
    theoryNote: `### Cấu trúc chương trình C++17 & Tối ưu nhập xuất (Fast I/O)
Một chương trình C++ tiêu chuẩn trong lập trình thi đấu gồm thư viện \`<iostream>\`, không gian tên \`std\` và hàm \`int main()\`.
Để đọc/ghi hàng trăm nghìn số mà không bị quá thời gian (TLE), luôn đặt hai dòng cấu hình **Fast I/O** ngay đầu \`main()\` và dùng ký tự xuống dòng \`'\\n'\` thay cho \`endl\`.

\`\`\`cpp
#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    long long a, b;
    if (cin >> a >> b) {
        cout << (a + b) << "\\n";
    }
    return 0;
}
\`\`\``,
    workedExample: {
      statement: 'Cho hai số nguyên dương A và B. Hãy in ra tổng A + B và hiệu A - B trên cùng một dòng, cách nhau bởi một dấu cách.',
      sampleInput: '15 4\n',
      sampleOutput: '19 11\n',
      solutionCode: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    long long a, b;
    if (cin >> a >> b) {
        cout << (a + b) << " " << (a - b) << "\\n";
    }
    return 0;
}
`,
      explanationSteps: [
        'Bước 1: Bật Fast I/O bằng `ios::sync_with_stdio(false); cin.tie(nullptr);`.',
        'Bước 2: Đọc hai biến `a` và `b` từ luồng nhập chuẩn `cin`.',
        'Bước 3: In ra `(a + b)`, dấu cách `" "`, `(a - b)` và ký tự xuống dòng `"\\n"`.'
      ],
      reviewStatus: 'needs_admin_review'
    },
    hints: [
      'Khai báo hai biến nguyên `n` và `k`, sau đó dùng `cin >> n >> k;` để đọc dữ liệu.',
      'Toán tử `/` dùng để chia lấy thương nguyên, toán tử `%` dùng để lấy số dư.',
      'In hai kết quả cách nhau bởi `" "` và kết thúc bằng `"\\n"`.'
    ]
  },
  {
    id: 'L1_02',
    stageId: 'stage-1',
    week: 1,
    stageOrder: 2,
    title: 'Kiểu dữ liệu số nguyên, giới hạn tràn số & long long',
    priority: 'MUST',
    difficulty: 1,
    estimatedMinutes: 60,
    prerequisiteIds: ['L1_01'],
    newSkills: ['int_types_overflow'],
    reviewSkills: ['cpp_io'],
    problemIds: ['RM_RECTAREA', 'RM_S1_BOX_VOLUME'],
    completionType: 'solve',
    reviewStatus: 'needs_admin_review',
    theoryNote: `### Giới hạn kiểu dữ liệu & Tràn số (Integer Overflow)
- Kiểu \`int\` (32-bit có dấu) chỉ lưu được giá trị từ $-2{,}147{,}483{,}648$ đến $2{,}147{,}483{,}647 \\approx 2 \\times 10^9$.
- Kiểu \`long long\` (64-bit có dấu) lưu được tới $\\approx 9.22 \\times 10^{18}$.
- **Bẫy tràn số:** Nếu \`a\` và \`b\` có kiểu \`int\` với giá trị $10^9$, phép nhân \`a * b\` sẽ tính trong kiểu \`int\` trước và bị tràn số ngay cả khi gán vào biến \`long long\`. Hãy khai báo biến \`long long\` ngay từ đầu hoặc nhân với \`1LL\`.

\`\`\`cpp
#include <iostream>
using namespace std;

int main() {
    int a = 1000000000, b = 1000000000;
    long long prod = 1LL * a * b;
    cout << prod << "\\n";
    return 0;
}
\`\`\``,
    workedExample: {
      statement: 'Một hình hộp chữ nhật có ba kích thước nguyên dương D, R, C (1 <= D, R, C <= 10^6). Tính thể tích của hình hộp chữ nhật đó.',
      sampleInput: '1000000 1000000 1000000\n',
      sampleOutput: '1000000000000000000\n',
      solutionCode: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    long long d, r, c;
    if (cin >> d >> r >> c) {
        cout << (d * r * c) << "\\n";
    }
    return 0;
}
`,
      explanationSteps: [
        'Bước 1: Nhận xét tích tối đa là 10^6 * 10^6 * 10^6 = 10^18, vượt xa giới hạn của int (2*10^9).',
        'Bước 2: Khai báo cả ba biến `d, r, c` bằng kiểu `long long`.',
        'Bước 3: Tính và in ra `d * r * c`.'
      ],
      reviewStatus: 'needs_admin_review'
    },
    hints: [
      'Khi chiều dài và chiều rộng lên tới $10^9$, diện tích $D \\times R$ có thể đạt $10^{18}$.',
      'Khai báo chiều dài và chiều rộng bằng kiểu `long long` thay vì `int`.',
      'Chu vi hình chữ nhật là $2 \\times (D + R)$ và diện tích là $D \\times R$.'
    ]
  },
  {
    id: 'L1_03',
    stageId: 'stage-1',
    week: 1,
    stageOrder: 3,
    title: 'Phép toán số học, chia nguyên /, chia dư % & ép kiểu',
    priority: 'MUST',
    difficulty: 1,
    estimatedMinutes: 60,
    prerequisiteIds: ['L1_02'],
    newSkills: ['arithmetic_mod_cast'],
    reviewSkills: ['cpp_io', 'int_types_overflow'],
    problemIds: ['RM_CANDYDIV', 'RM_S1_TIME_CONVERT'],
    completionType: 'solve',
    reviewStatus: 'needs_admin_review',
    theoryNote: `### Chia nguyên, Chia dư & Công thức làm tròn lên (Ceiling Division)
Với hai số nguyên dương $A, B$:
- \`A / B\` cho thương nguyên làm tròn xuống: $\\lfloor A / B \\rfloor$.
- \`A % B\` cho phần dư ($0 \\le A \\bmod B < B$).
- Để tính phép chia làm tròn lên $\\lceil A / B \\rceil$ **không dùng số thực** (tránh sai số dấu phẩy động):
$$\\left\\lceil \\frac{A}{B} \\right\\rceil = \\frac{A + B - 1}{B}$$

\`\`\`cpp
#include <iostream>
using namespace std;

int main() {
    long long a = 17, b = 5;
    long long floorDiv = a / b;
    long long ceilDiv = (a + b - 1) / b;
    cout << floorDiv << " " << ceilDiv << "\\n";
    return 0;
}
\`\`\``,
    workedExample: {
      statement: 'Cần chở N học sinh đi dã ngoại bằng các xe buýt, mỗi xe chở tối đa K học sinh. Hỏi cần ít nhất bao nhiêu xe để chở hết N học sinh?',
      sampleInput: '43 10\n',
      sampleOutput: '5\n',
      solutionCode: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    long long n, k;
    if (cin >> n >> k) {
        cout << (n + k - 1) / k << "\\n";
    }
    return 0;
}
`,
      explanationSteps: [
        'Bước 1: Nếu N chia hết cho K thì cần đúng N / K xe; nếu còn dư học sinh thì cần thêm 1 xe nữa.',
        'Bước 2: Áp dụng công thức chia nguyên làm tròn lên `(n + k - 1) / k`.',
        'Bước 3: Dùng kiểu `long long` để tránh tràn số khi cộng `n + k - 1`.'
      ],
      reviewStatus: 'needs_admin_review'
    },
    hints: [
      'Dùng `n / k` để tính số kẹo mỗi túi đầy và `n % k` để tìm số kẹo lẻ còn dư.',
      'Để biết cần bao nhiêu hộp nếu mỗi hộp chứa tối đa `k` viên (kể cả hộp cuối chưa đầy), dùng công thức `(n + k - 1) / k`.',
      'Tránh dùng `ceil((double)n / k)` vì kiểu `double` mất độ chính xác với số nguyên lớn.'
    ]
  },
  {
    id: 'L1_04',
    stageId: 'stage-1',
    week: 1,
    stageOrder: 4,
    title: 'Câu lệnh rẽ nhánh if / else if / else',
    priority: 'MUST',
    difficulty: 1,
    estimatedMinutes: 60,
    prerequisiteIds: ['L1_03'],
    newSkills: ['branch_logic'],
    reviewSkills: ['cpp_io', 'int_types_overflow'],
    problemIds: ['RM_COMPARE', 'RM_S1_TRIANGLE_TYPE'],
    completionType: 'solve',
    reviewStatus: 'needs_admin_review',
    theoryNote: `### Câu lệnh rẽ nhánh \`if / else\`
Dùng \`if (điều_kiện)\` để thực hiện khối lệnh khi biểu thức điều kiện đúng (khác 0), và \`else\` cho trường hợp ngược lại. Luôn chú ý phân biệt phép so sánh bằng \`==\` với phép gán \`=\`.

\`\`\`cpp
#include <iostream>
using namespace std;

int main() {
    long long x = -15;
    if (x >= 0) {
        cout << x << "\\n";
    } else {
        cout << -x << "\\n";
    }
    return 0;
}
\`\`\``,
    workedExample: {
      statement: 'Cho số nguyên N. Hãy in ra POS nếu N > 0, NEG nếu N < 0, và ZERO nếu N == 0.',
      sampleInput: '-7\n',
      sampleOutput: 'NEG\n',
      solutionCode: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    long long n;
    if (cin >> n) {
        if (n > 0) cout << "POS\\n";
        else if (n < 0) cout << "NEG\\n";
        else cout << "ZERO\\n";
    }
    return 0;
}
`,
      explanationSteps: [
        'Bước 1: Kiểm tra `n > 0` trước, nếu đúng in `POS`.',
        'Bước 2: Nếu không, kiểm tra tiếp `else if (n < 0)`, nếu đúng in `NEG`.',
        'Bước 3: Trường hợp còn lại chắc chắn `n == 0`, in `ZERO`.'
      ],
      reviewStatus: 'needs_admin_review'
    },
    hints: [
      'So sánh trực tiếp hai biến `a` và `b` bằng `if (a >= b)`.',
      'Nếu đúng thì in `a`, ngược lại in `b`.',
      'Dùng kiểu `long long` để xử lý an toàn mọi giá trị âm/dương.'
    ]
  },
  {
    id: 'L1_05',
    stageId: 'stage-1',
    week: 1,
    stageOrder: 5,
    title: 'Toán tử logic &&, ||, ! và điều kiện gộp',
    priority: 'MUST',
    difficulty: 1,
    estimatedMinutes: 60,
    prerequisiteIds: ['L1_04'],
    newSkills: ['branch_logic'],
    reviewSkills: ['branch_logic', 'arithmetic_mod_cast'],
    problemIds: ['RM_LOGIC', 'RM_S1_LEAP_DAYS'],
    completionType: 'solve',
    reviewStatus: 'needs_admin_review',
    theoryNote: `### Toán tử Logic gộp điều kiện
- \`&&\` (AND): Đúng khi **tất cả** các điều kiện thành phần đều đúng.
- \`||\` (OR): Đúng khi **ít nhất một** điều kiện thành phần đúng.
- \`!\` (NOT): Đảo ngược giá trị đúng/sai.
- **Lưu ý:** Trong C++, không được viết \`10 <= x <= 20\`. Phải viết rõ \`(x >= 10 && x <= 20)\`.

\`\`\`cpp
#include <iostream>
using namespace std;

int main() {
    int year = 2024;
    bool isLeap = (year % 400 == 0) || (year % 4 == 0 && year % 100 != 0);
    cout << (isLeap ? "YES" : "NO") << "\\n";
    return 0;
}
\`\`\``,
    workedExample: {
      statement: 'Kiểm tra ba độ dài nguyên dương a, b, c có tạo thành ba cạnh của một tam giác không suy biến hay không. In YES hoặc NO.',
      sampleInput: '3 4 5\n',
      sampleOutput: 'YES\n',
      solutionCode: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    long long a, b, c;
    if (cin >> a >> b >> c) {
        if (a + b > c && a + c > b && b + c > a) {
            cout << "YES\\n";
        } else {
            cout << "NO\\n";
        }
    }
    return 0;
}
`,
      explanationSteps: [
        'Bước 1: Ba đoạn thẳng tạo thành tam giác khi tổng hai cạnh bất kỳ luôn lớn hơn cạnh còn lại.',
        'Bước 2: Kết hợp cả 3 bất đẳng thức bằng toán tử `&&`: `(a + b > c) && (a + c > b) && (b + c > a)`.',
        'Bước 3: In `YES` nếu thỏa mãn, ngược lại in `NO`.'
      ],
      reviewStatus: 'needs_admin_review'
    },
    hints: [
      'Bài toán yêu cầu thỏa mãn đồng thời tổng điểm và điểm tối thiểu của từng môn.',
      'Dùng toán tử `&&` để nối 3 điều kiện: `(a + b >= 100)`, `(a >= 40)`, và `(b >= 40)`.',
      'Kiểm tra kỹ chính tả chuỗi kết quả `DAT` và `KHONG DAT`.'
    ]
  },
  {
    id: 'L1_06',
    stageId: 'stage-1',
    week: 1,
    stageOrder: 6,
    title: 'Rẽ nhánh nhiều trường hợp & Bài toán tính giá bậc thang',
    priority: 'MUST',
    difficulty: 1,
    estimatedMinutes: 60,
    prerequisiteIds: ['L1_05'],
    newSkills: ['branch_logic'],
    reviewSkills: ['branch_logic', 'arithmetic_mod_cast'],
    problemIds: ['RM_TICKET', 'RM_S1_WATER_BILL'],
    completionType: 'solve',
    reviewStatus: 'needs_admin_review',
    theoryNote: `### Rẽ nhánh theo khoảng & Tính giá bậc thang
Khi phân loại theo các mốc liên tiếp ($x < M_1$, $M_1 \\le x < M_2$, $x \\ge M_2$), hãy sắp xếp các nhánh \`if / else if / else\` theo thứ tự tăng dần của mốc. Nhờ các nhánh trước đã loại trừ trường hợp nhỏ hơn, điều kiện ở nhánh sau sẽ ngắn gọn và không bị chồng lấp.

\`\`\`cpp
#include <iostream>
using namespace std;

int main() {
    int score = 82;
    if (score < 50) cout << "YEU\\n";
    else if (score < 65) cout << "TRUNG BINH\\n";
    else if (score < 80) cout << "KHA\\n";
    else cout << "GIOI\\n";
    return 0;
}
\`\`\``,
    workedExample: {
      statement: 'Tính tiền điện cho N kWh tiêu thụ: 50 kWh đầu giá 1000đ/kWh; từ kWh thứ 51 trở đi giá 1500đ/kWh.',
      sampleInput: '70\n',
      sampleOutput: '80000\n',
      solutionCode: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    long long n;
    if (cin >> n) {
        long long cost = 0;
        if (n <= 50) {
            cost = n * 1000;
        } else {
            cost = 50 * 1000 + (n - 50) * 1500;
        }
        cout << cost << "\\n";
    }
    return 0;
}
`,
      explanationSteps: [
        'Bước 1: Xét mốc 50 kWh đầu tiên. Nếu `n <= 50` thì toàn bộ tính giá 1000đ.',
        'Bước 2: Nếu `n > 50`, phần bậc 1 cố định là `50 * 1000`, phần vượt mức `(n - 50)` tính giá 1500đ.',
        'Bước 3: In tổng số tiền.'
      ],
      reviewStatus: 'needs_admin_review'
    },
    hints: [
      'Xét lần lượt các mốc tuổi: `t < 6`, `t < 18`, `t < 60`, và `t >= 60`.',
      'Chú ý các dấu `<` và `>=` tại biên $T = 6, 18, 60$.',
      'Vì giá vé $P$ luôn chẵn nên phép chia `p / 2` luôn nguyên.'
    ]
  },
  {
    id: 'L1_07',
    stageId: 'stage-1',
    week: 1,
    stageOrder: 7,
    title: 'Vòng lặp for cơ bản và biến tích lũy tổng/tích',
    priority: 'MUST',
    difficulty: 1,
    estimatedMinutes: 60,
    prerequisiteIds: ['L1_06'],
    newSkills: ['loops_basic'],
    reviewSkills: ['int_types_overflow', 'branch_logic'],
    problemIds: ['RM_LOOPSUM', 'RM_S1_EVEN_ODD_SUM'],
    completionType: 'solve',
    reviewStatus: 'needs_admin_review',
    theoryNote: `### Vòng lặp \`for\` và Biến tích lũy
Cấu trúc \`for (khởi_tạo; điều_kiện_lặp; bước_nhảy)\` dùng khi biết trước phạm vi lặp.
- Biến tích lũy tổng phải được khởi tạo bằng \`0\` (\`long long sum = 0;\`).
- Biến tích lũy tích phải được khởi tạo bằng \`1\` (\`long long prod = 1;\`).

\`\`\`cpp
#include <iostream>
using namespace std;

int main() {
    int n = 5;
    long long fact = 1;
    for (int i = 1; i <= n; ++i) {
        fact *= i;
    }
    cout << fact << "\\n";
    return 0;
}
\`\`\``,
    workedExample: {
      statement: 'Cho số nguyên dương N (N <= 10^6). Tính tổng các số nguyên dương chia hết cho 3 không vượt quá N.',
      sampleInput: '10\n',
      sampleOutput: '18\n',
      solutionCode: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (cin >> n) {
        long long sum = 0;
        for (int i = 3; i <= n; i += 3) {
            sum += i;
        }
        cout << sum << "\\n";
    }
    return 0;
}
`,
      explanationSteps: [
        'Bước 1: Khởi tạo `long long sum = 0;` để tránh tràn số khi N = 10^6.',
        'Bước 2: Cho biến `i` bắt đầu từ 3 và nhảy bước `i += 3` để chỉ đi qua các bội của 3.',
        'Bước 3: Cộng dồn `sum += i` và in kết quả sau khi kết thúc vòng lặp.'
      ],
      reviewStatus: 'needs_admin_review'
    },
    hints: [
      'Khai báo biến tổng `long long sum = 0;` bên ngoài vòng lặp.',
      'Có thể lặp `for (int i = 2; i <= n; i += 2)` để duyệt trực tiếp các số chẵn.',
      'Kiểm tra với $N = 1$: vòng lặp không chạy lần nào và in ra `0`.'
    ]
  },
  {
    id: 'L1_08',
    stageId: 'stage-1',
    week: 1,
    stageOrder: 8,
    title: 'Vòng lặp while / do-while và kỹ thuật tách chữ số',
    priority: 'MUST',
    difficulty: 1,
    estimatedMinutes: 60,
    prerequisiteIds: ['L1_07'],
    newSkills: ['loops_basic'],
    reviewSkills: ['arithmetic_mod_cast', 'loops_basic'],
    problemIds: ['RM_DIGITSUM', 'RM_S1_DIGIT_REV_MAX'],
    completionType: 'solve',
    reviewStatus: 'needs_admin_review',
    theoryNote: `### Vòng lặp \`while\` & Kỹ thuật tách từng chữ số
Vòng lặp \`while (điều_kiện)\` lặp chừng nào điều kiện còn đúng.
Để tách các chữ số của số nguyên không âm $N$ trong hệ thập phân:
- Chữ số tận cùng là \`n % 10\`.
- Bỏ chữ số tận cùng bằng \`n /= 10\`.
- Lặp \`while (n > 0)\` (chú ý xử lý riêng hoặc dùng \`do-while\` nếu $N = 0$).

\`\`\`cpp
#include <iostream>
using namespace std;

int main() {
    long long n = 2026;
    long long rev = 0;
    while (n > 0) {
        rev = rev * 10 + (n % 10);
        n /= 10;
    }
    cout << rev << "\\n";
    return 0;
}
\`\`\``,
    workedExample: {
      statement: 'Cho số nguyên không âm N (0 <= N <= 10^18). Hãy đếm xem N có bao nhiêu chữ số trong hệ thập phân.',
      sampleInput: '202600\n',
      sampleOutput: '6\n',
      solutionCode: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    long long n;
    if (cin >> n) {
        int digits = 0;
        do {
            digits++;
            n /= 10;
        } while (n > 0);
        cout << digits << "\\n";
    }
    return 0;
}
`,
      explanationSteps: [
        'Bước 1: Số N = 0 vẫn có 1 chữ số là chữ số 0.',
        'Bước 2: Dùng vòng lặp `do { digits++; n /= 10; } while (n > 0);` để đảm bảo N = 0 vẫn thực hiện đúng 1 bước.',
        'Bước 3: Mỗi lần chia nguyên cho 10 ta loại bỏ chữ số hàng đơn vị cho tới khi N về 0.'
      ],
      reviewStatus: 'needs_admin_review'
    },
    hints: [
      'Lấy chữ số hàng đơn vị hiện tại bằng `int d = n % 10;`.',
      'Cộng `d` vào tổng chữ số rồi giảm `n /= 10;`.',
      'Lặp cho tới khi `n == 0`.'
    ]
  },
  {
    id: 'L1_09',
    stageId: 'stage-1',
    week: 2,
    stageOrder: 9,
    title: 'Vòng lặp lồng nhau (Nested Loops) & In hình ký tự',
    priority: 'MUST',
    difficulty: 2,
    estimatedMinutes: 60,
    prerequisiteIds: ['L1_08'],
    newSkills: ['loop_nested'],
    reviewSkills: ['loops_basic', 'branch_logic'],
    problemIds: ['RM_PRINTPATTERN', 'RM_S1_HOLLOW_RECT'],
    completionType: 'solve',
    reviewStatus: 'needs_admin_review',
    theoryNote: `### Vòng lặp lồng nhau (Nested Loops)
Khi đặt một vòng lặp \`for (int j = 1; j <= m; ++j)\` bên trong \`for (int i = 1; i <= n; ++i)\`, với mỗi hàng $i$, vòng lặp trong sẽ chạy đủ $m$ cột.
Khi in bảng ký tự $N \\times N$, ta kiểm tra tọa độ $(i, j)$ thuộc biên (\`i == 1 || i == n || j == 1 || j == n\`) hay thuộc đường chéo (\`i == j\`) để quyết định ký tự cần in.

\`\`\`cpp
#include <iostream>
using namespace std;

int main() {
    int n = 4;
    for (int i = 1; i <= n; ++i) {
        for (int j = 1; j <= n; ++j) {
            if (i == 1 || i == n || j == 1 || j == n) cout << '*';
            else cout << '.';
        }
        cout << "\\n";
    }
    return 0;
}
\`\`\``,
    workedExample: {
      statement: 'Cho số nguyên dương N (2 <= N <= 20). Hãy in hình vuông kích thước N x N gồm ký tự # ở trên 4 cạnh biên và ký tự . ở bên trong.',
      sampleInput: '4\n',
      sampleOutput: '####\n#..#\n#..#\n####\n',
      solutionCode: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (cin >> n) {
        for (int i = 1; i <= n; ++i) {
            for (int j = 1; j <= n; ++j) {
                if (i == 1 || i == n || j == 1 || j == n) cout << '#';
                else cout << '.';
            }
            cout << "\\n";
        }
    }
    return 0;
}
`,
      explanationSteps: [
        'Bước 1: Dùng vòng lặp ngoài `i` từ 1 đến `n` đại diện cho từng dòng.',
        'Bước 2: Dùng vòng lặp trong `j` từ 1 đến `n` đại diện cho từng cột trên dòng `i`.',
        'Bước 3: Ô `(i, j)` nằm trên viền khi ở dòng đầu/cuối (`i == 1 || i == n`) hoặc cột đầu/cuối (`j == 1 || j == n`). Kết thúc mỗi dòng in `\\n`.'
      ],
      reviewStatus: 'needs_admin_review'
    },
    hints: [
      'Sử dụng hai vòng lặp lồng nhau `i` từ `1` đến `n` và `j` từ `1` đến `n`.',
      'Ô `(i, j)` in ký tự `*` nếu nằm trên cạnh viền (`i == 1 || i == n || j == 1 || j == n`) hoặc đường chéo chính (`i == j`).',
      'Các ô còn lại in ký tự `.`, và xuống dòng sau khi kết thúc vòng lặp `j`.'
    ]
  },
  {
    id: 'L1_10',
    stageId: 'stage-1',
    week: 2,
    stageOrder: 10,
    title: 'Điều khiển vòng lặp break, continue và cờ hiệu (flag)',
    priority: 'MUST',
    difficulty: 1,
    estimatedMinutes: 60,
    prerequisiteIds: ['L1_09'],
    newSkills: ['loops_basic'],
    reviewSkills: ['loops_basic', 'branch_logic'],
    problemIds: ['RM_FIRSTEVEN', 'RM_S1_FIRST_GT_TARGET'],
    completionType: 'solve',
    reviewStatus: 'needs_admin_review',
    theoryNote: `### Lệnh \`break\`, \`continue\` và Biến cờ hiệu (\`flag\`)
- \`break\`: Thoát ngay lập tức khỏi vòng lặp trong cùng chứa nó (thường dùng khi đã tìm thấy phần tử đầu tiên thỏa mãn).
- \`continue\`: Bỏ qua phần còn lại của lần lặp hiện tại và chuyển sang bước lặp kế tiếp.
- Biến cờ \`bool found = false;\` giúp ghi nhận xem vòng lặp có bắt gặp phần tử thỏa điều kiện hay không.

\`\`\`cpp
#include <iostream>
using namespace std;

int main() {
    int a[5] = {7, 3, -4, 9, -2};
    int firstNeg = 0;
    bool found = false;
    for (int i = 0; i < 5; ++i) {
        if (a[i] < 0) {
            firstNeg = a[i];
            found = true;
            break;
        }
    }
    cout << (found ? firstNeg : -1) << "\\n";
    return 0;
}
\`\`\``,
    workedExample: {
      statement: 'Cho dãy N số nguyên. Hãy tìm số nguyên âm đầu tiên xuất hiện trong dãy; nếu không có số âm nào thì in ra 0.',
      sampleInput: '5\n4 9 -3 8 -7\n',
      sampleOutput: '-3\n',
      solutionCode: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (cin >> n) {
        long long ans = 0;
        bool found = false;
        for (int i = 1; i <= n; ++i) {
            long long x;
            cin >> x;
            if (!found && x < 0) {
                ans = x;
                found = true;
            }
        }
        cout << ans << "\\n";
    }
    return 0;
}
`,
      explanationSteps: [
        'Bước 1: Khởi tạo cờ `bool found = false` và biến lưu đáp án `ans = 0`.',
        'Bước 2: Khi gặp số âm đầu tiên (`!found && x < 0`), ghi nhận `ans = x; found = true;` (hoặc dừng duyệt mảng bằng `break`).',
        'Bước 3: Nếu hết dãy vẫn chưa tìm thấy thì `ans` giữ nguyên giá trị 0.'
      ],
      reviewStatus: 'needs_admin_review'
    },
    hints: [
      'Khởi tạo vị trí tìm thấy `int pos = -1;`.',
      'Duyệt các phần tử theo chỉ số từ `1` đến `n`, nếu gặp số chẵn dương đầu tiên thì lưu lại và `break`.',
      'Nếu kết thúc vòng lặp mà `pos` vẫn bằng `-1` thì in ra `-1`.'
    ]
  },
  {
    id: 'L1_11',
    stageId: 'stage-1',
    week: 2,
    stageOrder: 11,
    title: 'Mảng 1 chiều (1D Array): Khai báo, nhập xuất & truy cập chỉ số',
    priority: 'MUST',
    difficulty: 1,
    estimatedMinutes: 60,
    prerequisiteIds: ['L1_10'],
    newSkills: ['array_1d'],
    reviewSkills: ['loops_basic', 'cpp_io'],
    problemIds: ['RM_ARRAYQUERY', 'RM_S1_PAIR_INDEX_QUERY'],
    completionType: 'solve',
    reviewStatus: 'needs_admin_review',
    theoryNote: `### Mảng 1 chiều (1D Array)
Mảng lưu trữ dãy các phần tử cùng kiểu dữ liệu nằm liên tiếp trong bộ nhớ. Trong C++, mảng kích thước \`M\` có chỉ số từ \`0\` đến \`M - 1\`.
Truy cập phần tử thứ $i$ thông qua \`a[i]\` chỉ tốn thời gian $O(1)$.

\`\`\`cpp
#include <iostream>
using namespace std;

long long a[100005];

int main() {
    int n = 4;
    a[1] = 10; a[2] = 20; a[3] = 30; a[4] = 40;
    cout << a[2] + a[4] << "\\n";
    return 0;
}
\`\`\``,
    workedExample: {
      statement: 'Cho mảng N số nguyên A_1..A_N (đánh chỉ số từ 1 đến N) và hai chỉ số L, R (1 <= L <= R <= N). Hãy in ra giá trị A_L, A_R và tổng các phần tử từ vị trí L đến vị trí R.',
      sampleInput: '5 2 4\n10 20 30 40 50\n',
      sampleOutput: '20 40 90\n',
      solutionCode: `#include <iostream>
using namespace std;

long long a[100005];

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n, l, r;
    if (cin >> n >> l >> r) {
        for (int i = 1; i <= n; ++i) cin >> a[i];
        long long sum = 0;
        for (int i = l; i <= r; ++i) sum += a[i];
        cout << a[l] << " " << a[r] << " " << sum << "\\n";
    }
    return 0;
}
`,
      explanationSteps: [
        'Bước 1: Khai báo mảng `a` đủ lớn (ví dụ `100005` phần tử) để dùng chỉ số từ 1 đến N mà không tràn biên.',
        'Bước 2: Nhập toàn bộ mảng bằng vòng lặp `for (int i = 1; i <= n; ++i)`.',
        'Bước 3: Truy cập trực tiếp `a[l]`, `a[r]` và lặp từ `l` đến `r` để tính tổng.'
      ],
      reviewStatus: 'needs_admin_review'
    },
    hints: [
      'Lưu toàn bộ $N$ phần tử vào mảng `a[1..n]`.',
      'Chú ý đề bài dùng chỉ số tính từ `1` hay từ `0` để truy cập đúng phần tử.',
      'Dùng biến tổng kiểu `long long` khi cộng các phần tử trong đoạn `[L, R]`.'
    ]
  },
  {
    id: 'L1_12',
    stageId: 'stage-1',
    week: 2,
    stageOrder: 12,
    title: 'Tìm Min / Max và vị trí xuất hiện trong mảng 1 chiều',
    priority: 'MUST',
    difficulty: 1,
    estimatedMinutes: 60,
    prerequisiteIds: ['L1_11'],
    newSkills: ['array_1d'],
    reviewSkills: ['array_1d', 'branch_logic'],
    problemIds: ['RM_MINMAXPOS', 'RM_S1_SECOND_MAX'],
    completionType: 'solve',
    reviewStatus: 'needs_admin_review',
    theoryNote: `### Tìm Giá trị Lớn nhất / Nhỏ nhất & Quy tắc Phá hòa (Tie-breaking)
Khi tìm phần tử lớn nhất/nhỏ nhất kèm vị trí xuất hiện:
- Khởi tạo \`maxVal = a[1], maxPos = 1\` ngay từ phần tử đầu tiên (không khởi tạo bằng \`0\` vì mảng có thể toàn số âm).
- Nếu đề yêu cầu **vị trí xuất hiện đầu tiên**, chỉ cập nhật khi gặp giá trị lớn hơn hẳn (\`if (a[i] > maxVal)\`).
- Nếu đề yêu cầu **vị trí xuất hiện cuối cùng**, cập nhật cả khi bằng (\`if (a[i] >= maxVal)\`).

\`\`\`cpp
#include <iostream>
using namespace std;

int main() {
    int a[6] = {0, 5, 9, 2, 9, 2};
    int maxVal = a[1], firstMaxPos = 1;
    int minVal = a[1], lastMinPos = 1;
    for (int i = 2; i <= 5; ++i) {
        if (a[i] > maxVal) { maxVal = a[i]; firstMaxPos = i; }
        if (a[i] <= minVal) { minVal = a[i]; lastMinPos = i; }
    }
    cout << maxVal << " " << firstMaxPos << " " << minVal << " " << lastMinPos << "\\n";
    return 0;
}
\`\`\``,
    workedExample: {
      statement: 'Cho mảng N số nguyên (chỉ số 1..N). Hãy tìm giá trị lớn nhất và chỉ số xuất hiện ĐẦU TIÊN của nó.',
      sampleInput: '5\n3 8 2 8 5\n',
      sampleOutput: '8 2\n',
      solutionCode: `#include <iostream>
using namespace std;

long long a[100005];

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (cin >> n) {
        for (int i = 1; i <= n; ++i) cin >> a[i];
        long long bestVal = a[1];
        int bestPos = 1;
        for (int i = 2; i <= n; ++i) {
            if (a[i] > bestVal) {
                bestVal = a[i];
                bestPos = i;
            }
        }
        cout << bestVal << " " << bestPos << "\\n";
    }
    return 0;
}
`,
      explanationSteps: [
        'Bước 1: Gán `bestVal = a[1]` và `bestPos = 1`.',
        'Bước 2: Duyệt từ `i = 2` đến `n`, dùng dấu `>` nghiêm ngặt (`a[i] > bestVal`) để giữ nguyên vị trí đầu tiên khi có nhiều số cùng bằng giá trị lớn nhất.',
        'Bước 3: In `bestVal` và `bestPos`.'
      ],
      reviewStatus: 'needs_admin_review'
    },
    hints: [
      'Khởi tạo cả `maxVal`, `minVal` bằng `a[1]` và vị trí ban đầu bằng `1`.',
      'Với vị trí xuất hiện đầu tiên của Max: dùng điều kiện nghiêm ngặt `a[i] > maxVal`.',
      'Với vị trí xuất hiện cuối cùng của Min: dùng điều kiện `a[i] <= minVal`.'
    ]
  },
  {
    id: 'L1_13',
    stageId: 'stage-1',
    week: 2,
    stageOrder: 13,
    title: 'Đảo ngược mảng, dịch chuyển & thao tác hai đầu mảng',
    priority: 'MUST',
    difficulty: 2,
    estimatedMinutes: 60,
    prerequisiteIds: ['L1_12'],
    newSkills: ['array_1d'],
    reviewSkills: ['array_1d', 'loops_basic'],
    problemIds: ['RM_REVERSEARR', 'RM_S1_ROTATE_LEFT'],
    completionType: 'solve',
    reviewStatus: 'needs_admin_review',
    theoryNote: `### Đảo ngược đoạn con trên mảng tại chỗ (In-place Reversal)
Để đảo ngược đoạn con từ chỉ số $L$ đến $R$ trên mảng mà không tốn thêm mảng phụ, ta đặt hai chỉ số \`i = L, j = R\`, hoán đổi \`swap(a[i], a[j])\` rồi dịch \`i++, j--\` cho tới khi \`i >= j\`.

\`\`\`cpp
#include <iostream>
#include <utility>
using namespace std;

int main() {
    int a[6] = {0, 10, 20, 30, 40, 50};
    int l = 2, r = 5;
    while (l < r) {
        swap(a[l], a[r]);
        l++;
        r--;
    }
    for (int i = 1; i <= 5; ++i) cout << a[i] << (i == 5 ? "\\n" : " ");
    return 0;
}
\`\`\``,
    workedExample: {
      statement: 'Cho mảng N số nguyên và đoạn chỉ số [L, R] (1 <= L <= R <= N). Hãy đảo ngược thứ tự các phần tử trong đoạn [L, R] và in ra mảng sau khi biến đổi.',
      sampleInput: '5 2 4\n1 2 3 4 5\n',
      sampleOutput: '1 4 3 2 5\n',
      solutionCode: `#include <iostream>
#include <utility>
using namespace std;

long long a[100005];

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n, l, r;
    if (cin >> n >> l >> r) {
        for (int i = 1; i <= n; ++i) cin >> a[i];
        while (l < r) {
            swap(a[l], a[r]);
            l++;
            r--;
        }
        for (int i = 1; i <= n; ++i) {
            cout << a[i] << (i == n ? "\\n" : " ");
        }
    }
    return 0;
}
`,
      explanationSteps: [
        'Bước 1: Đọc mảng `a[1..n]` và hai đầu mút `l, r`.',
        'Bước 2: Lặp `while (l < r)`, đổi chỗ `a[l]` và `a[r]`, sau đó tăng `l` và giảm `r`.',
        'Bước 3: In toàn bộ mảng từ 1 đến `n`.'
      ],
      reviewStatus: 'needs_admin_review'
    },
    hints: [
      'Sử dụng hai chỉ số chạy từ hai đầu đoạn cần đảo vào giữa: `while (l < r)`.',
      'Hoán đổi giá trị `a[l]` và `a[r]` bằng biến tạm `tmp` hoặc hàm `swap(a[l], a[r])`.',
      'Chú ý chỉ lặp khi `l < r`; nếu lặp hết từ `l` đến `r` mảng sẽ bị đảo lại về ban đầu!'
    ]
  },
  {
    id: 'L1_14',
    stageId: 'stage-1',
    week: 2,
    stageOrder: 14,
    title: 'Mảng đánh dấu & Đếm tần suất cơ bản (Frequency Array)',
    priority: 'MUST',
    difficulty: 2,
    estimatedMinutes: 75,
    prerequisiteIds: ['L1_13'],
    newSkills: ['freq_array'],
    reviewSkills: ['array_1d', 'branch_logic'],
    problemIds: ['RM_GRADEFREQ', 'RM_S1_MODE_VALUE'],
    completionType: 'solve',
    reviewStatus: 'needs_admin_review',
    theoryNote: `### Mảng Đếm Tần Suất (Frequency Array)
Khi các giá trị trong mảng đều là số nguyên không âm nhỏ ($0 \\le A_i \\le V$ với $V \\le 10^6$), ta dùng một mảng \`cnt[0..V]\` khởi tạo toàn \`0\`.
Mỗi khi đọc giá trị \`x\`, ta tăng \`cnt[x]++\`. Khi đó \`cnt[x]\` chính là số lần \`x\` xuất hiện, truy vấn chỉ mất $O(1)$!

\`\`\`cpp
#include <iostream>
using namespace std;

int cnt[105];

int main() {
    int a[6] = {10, 8, 10, 9, 8, 10};
    for (int i = 0; i < 6; ++i) cnt[a[i]]++;
    cout << "Diem 10 xuat hien: " << cnt[10] << " lan\\n";
    return 0;
}
\`\`\``,
    workedExample: {
      statement: 'Cho danh sách điểm kiểm tra (thang điểm nguyên từ 0 đến 10) của N học sinh. Hãy tìm mức điểm xuất hiện nhiều lần nhất (nếu có nhiều mức điểm có cùng số lần xuất hiện lớn nhất, chọn mức điểm cao hơn) và số lần xuất hiện của nó.',
      sampleInput: '6\n8 9 8 10 9 7\n',
      sampleOutput: '9 2\n',
      solutionCode: `#include <iostream>
using namespace std;

int cnt[105];

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (cin >> n) {
        for (int i = 0; i < n; ++i) {
            int x;
            cin >> x;
            cnt[x]++;
        }
        int bestScore = 0, bestFreq = -1;
        for (int s = 0; s <= 10; ++s) {
            if (cnt[s] >= bestFreq) {
                bestFreq = cnt[s];
                bestScore = s;
            }
        }
        cout << bestScore << " " << bestFreq << "\\n";
    }
    return 0;
}
`,
      explanationSteps: [
        'Bước 1: Dùng mảng toàn cục `cnt[105]` (tự động khởi tạo bằng 0) và tăng `cnt[x]++` cho từng điểm số.',
        'Bước 2: Duyệt mức điểm `s` tăng dần từ 0 đến 10.',
        'Bước 3: Dùng điều kiện `cnt[s] >= bestFreq` để khi tần suất bằng nhau, mức điểm lớn hơn `s` sẽ được ưu tiên chọn.'
      ],
      reviewStatus: 'needs_admin_review'
    },
    hints: [
      'Khai báo mảng `int cnt[105] = {0};` để đếm tần suất cho từng mức điểm từ `0` đến `100`.',
      'Mỗi khi đọc điểm `x`, thực hiện `cnt[x]++;`.',
      'Duyệt `s` từ `0` đến `100` để tìm tần suất lớn nhất theo đúng quy tắc ưu tiên điểm lớn hơn khi hòa.'
    ]
  },
  {
    id: 'L1_15',
    stageId: 'stage-1',
    week: 2,
    stageOrder: 15,
    title: 'Kiểu ký tự char, bảng mã ASCII và chuyển đổi chữ hoa/thường',
    priority: 'MUST',
    difficulty: 1,
    estimatedMinutes: 45,
    prerequisiteIds: ['L1_14'],
    newSkills: ['string_char'],
    reviewSkills: ['arithmetic_mod_cast', 'branch_logic'],
    problemIds: ['RM_CHARSHIFT', 'RM_S1_CAESAR_MIXED'],
    completionType: 'solve',
    reviewStatus: 'needs_admin_review',
    theoryNote: `### Kiểu \`char\` & Bảng mã ASCII
Mỗi ký tự \`char\` thực chất lưu một mã nguyên ASCII:
- Chữ số \`'0'\`..\`'9'\`: mã $48 \\dots 57$ (đổi sang số nguyên bằng \`c - '0'\`).
- Chữ cái in hoa \`'A'\`..\`'Z'\`: mã $65 \\dots 90$.
- Chữ cái in thường \`'a'\`..\`'z'\`: mã $97 \\dots 122$.
- Dịch vòng quanh bảng chữ cái $K$ bước (Caesar cipher): \`char('A' + (c - 'A' + k) % 26)\`.

\`\`\`cpp
#include <iostream>
using namespace std;

int main() {
    char c = 'Y';
    int k = 3;
    char shifted = char('A' + (c - 'A' + k) % 26);
    cout << shifted << "\\n";
    return 0;
}
\`\`\``,
    workedExample: {
      statement: 'Cho một ký tự chữ cái tiếng Anh C. Nếu C là chữ thường thì đổi sang chữ hoa tương ứng; nếu C là chữ hoa thì đổi sang chữ thường tương ứng.',
      sampleInput: 'g\n',
      sampleOutput: 'G\n',
      solutionCode: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    char c;
    if (cin >> c) {
        if (c >= 'a' && c <= 'z') {
            cout << char(c - 'a' + 'A') << "\\n";
        } else if (c >= 'A' && c <= 'Z') {
            cout << char(c - 'A' + 'a') << "\\n";
        }
    }
    return 0;
}
`,
      explanationSteps: [
        'Bước 1: Kiểm tra xem ký tự `c` nằm trong đoạn `\'a\'..\'z\'` hay `\'A\'..\'Z\'`.',
        'Bước 2: Khoảng cách thứ tự chữ cái so với đầu bảng là `c - \'a\'` (hoặc `c - \'A\'`).',
        'Bước 3: Cộng khoảng cách đó vào `\'A\'` (hoặc `\'a\'`) và ép kiểu về `char`.'
      ],
      reviewStatus: 'needs_admin_review'
    },
    hints: [
      'Đổi ký tự về chỉ số thứ tự $0 \\dots 25$ bằng biểu thức `c - \'A\'` (hoặc `c - \'a\'`).',
      'Cộng thêm độ dịch `k` và chia lấy dư cho `26`: `(c - \'A\' + k) % 26`.',
      'Cộng lại với `\'A\'` và ép kiểu `char(...)` để in ra ký tự mới.'
    ]
  },
  {
    id: 'L1_16',
    stageId: 'stage-1',
    week: 2,
    stageOrder: 16,
    title: 'Xâu ký tự std::string: Duyệt xâu, nối xâu & kiểm tra đối xứng',
    priority: 'MUST',
    difficulty: 2,
    estimatedMinutes: 60,
    prerequisiteIds: ['L1_15'],
    newSkills: ['string_char'],
    reviewSkills: ['string_char', 'loops_basic'],
    problemIds: ['RM_PALINDROME', 'RM_S1_ALNUM_PALINDROME'],
    completionType: 'solve',
    reviewStatus: 'needs_admin_review',
    theoryNote: `### Xâu ký tự \`std::string\` & Kiểm tra Đối xứng (Palindrome)
Thư viện \`<string>\` cung cấp kiểu \`string\` có độ dài động \`s.size()\`, truy cập ký tự \`s[i]\` với $0 \\le i < s.\\text{size}()$.
Một xâu là đối xứng (Palindrome) nếu đọc từ trái sang phải giống hệt đọc từ phải sang trái, tức \`s[i] == s[n - 1 - i]\` với mọi $i$.

\`\`\`cpp
#include <iostream>
#include <string>
using namespace std;

int main() {
    string s = "RADAR";
    bool ok = true;
    int n = (int)s.size();
    for (int i = 0; i < n / 2; ++i) {
        if (s[i] != s[n - 1 - i]) {
            ok = false;
            break;
        }
    }
    cout << (ok ? "YES" : "NO") << "\\n";
    return 0;
}
\`\`\``,
    workedExample: {
      statement: 'Cho một xâu ký tự S không chứa khoảng trắng. Hãy in ra YES nếu S là xâu đối xứng, ngược lại in ra NO.',
      sampleInput: 'ABBA\n',
      sampleOutput: 'YES\n',
      solutionCode: `#include <iostream>
#include <string>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    string s;
    if (cin >> s) {
        int l = 0, r = (int)s.size() - 1;
        bool isPalin = true;
        while (l < r) {
            if (s[l] != s[r]) {
                isPalin = false;
                break;
            }
            l++;
            r--;
        }
        cout << (isPalin ? "YES\\n" : "NO\\n");
    }
    return 0;
}
`,
      explanationSteps: [
        'Bước 1: Đặt hai chỉ số `l = 0` (đầu xâu) và `r = s.size() - 1` (cuối xâu).',
        'Bước 2: So sánh cặp ký tự đối xứng `s[l]` và `s[r]`. Nếu khác nhau thì kết luận ngay không đối xứng (`break`).',
        'Bước 3: Dịch `l++, r--` cho tới khi `l >= r`.'
      ],
      reviewStatus: 'needs_admin_review'
    },
    hints: [
      'Đọc xâu `string s;` và lấy độ dài `int n = s.size();`.',
      'So sánh từng cặp ký tự đối xứng `s[i]` và `s[n - 1 - i]` với `i` chạy từ `0` đến `n / 2 - 1`.',
      'Nếu tất cả các cặp đều bằng nhau thì in `YES`, ngược lại in `NO`.'
    ]
  },
  {
    id: 'L1_17',
    stageId: 'stage-1',
    week: 3,
    stageOrder: 17,
    title: 'Các thao tác xử lý xâu: Đếm từ, tìm kiếm & trích xuất xâu con',
    priority: 'MUST',
    difficulty: 2,
    estimatedMinutes: 60,
    prerequisiteIds: ['L1_16'],
    newSkills: ['string_char'],
    reviewSkills: ['string_char', 'loops_basic'],
    problemIds: ['RM_COUNTVOWELS', 'RM_S1_WORD_STATS'],
    completionType: 'solve',
    reviewStatus: 'needs_admin_review',
    theoryNote: `### Đọc cả dòng (\`getline\`) & Phân loại ký tự trong xâu
- \`cin >> s\` chỉ đọc một từ (dừng ở dấu cách). Để đọc cả dòng có dấu cách, dùng \`getline(cin, s)\`.
- Khi duyệt từng ký tự \`char c : s\`, ta có thể chuyển về chữ thường bằng \`tolower(c)\` để kiểm tra nguyên âm (\`a, e, i, o, u\`) hoặc đếm số từ trong câu.

\`\`\`cpp
#include <iostream>
#include <string>
#include <cctype>
using namespace std;

int main() {
    string s = "Hello Competitive Programming";
    int vowels = 0;
    for (char c : s) {
        char lo = (char)tolower((unsigned char)c);
        if (lo == 'a' || lo == 'e' || lo == 'i' || lo == 'o' || lo == 'u') {
            vowels++;
        }
    }
    cout << vowels << "\\n";
    return 0;
}
\`\`\``,
    workedExample: {
      statement: 'Cho một dòng văn bản S gồm các chữ cái tiếng Anh và dấu cách. Hãy đếm số lượng nguyên âm (a, e, i, o, u không phân biệt hoa thường) và số lượng phụ âm trong S.',
      sampleInput: 'Tin Hoc Tre\n',
      sampleOutput: '3 6\n',
      solutionCode: `#include <iostream>
#include <string>
#include <cctype>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    string s;
    if (getline(cin, s)) {
        int vowels = 0, consonants = 0;
        for (char c : s) {
            if (isalpha((unsigned char)c)) {
                char lo = (char)tolower((unsigned char)c);
                if (lo == 'a' || lo == 'e' || lo == 'i' || lo == 'o' || lo == 'u') vowels++;
                else consonants++;
            }
        }
        cout << vowels << " " << consonants << "\\n";
    }
    return 0;
}
`,
      explanationSteps: [
        'Bước 1: Dùng `getline(cin, s)` để đọc trọn vẹn cả dòng văn bản có chứa dấu cách.',
        'Bước 2: Duyệt từng ký tự, kiểm tra `isalpha` để bỏ qua dấu cách và ký tự đặc biệt.',
        'Bước 3: Đổi về chữ thường bằng `tolower` rồi kiểm tra thuộc tập `{a, e, i, o, u}`.'
      ],
      reviewStatus: 'needs_admin_review'
    },
    hints: [
      'Sử dụng `getline(cin, s)` nếu xâu đầu vào có thể chứa khoảng trắng.',
      'Chuyển từng ký tự về chữ in thường trước khi so sánh với 5 nguyên âm `a, e, i, o, u`.',
      'Chỉ tính phụ âm khi ký tự là chữ cái tiếng Anh (`a..z` hoặc `A..Z`) và không phải nguyên âm.'
    ]
  },
  {
    id: 'L1_18',
    stageId: 'stage-1',
    week: 3,
    stageOrder: 18,
    title: 'Hàm (Functions): Tham số, giá trị trả về & tách hàm kiểm tra',
    priority: 'MUST',
    difficulty: 2,
    estimatedMinutes: 60,
    prerequisiteIds: ['L1_17'],
    newSkills: ['functions_ref'],
    reviewSkills: ['int_types_overflow', 'loops_basic'],
    problemIds: ['RM_SQUARECHECK', 'RM_S1_PRIME_SUM_FN'],
    completionType: 'solve',
    reviewStatus: 'needs_admin_review',
    theoryNote: `### Tách hàm con & Kiểm tra số chính phương an toàn với \`long long\`
Chia chương trình thành các hàm con (như \`bool isSquare(long long n)\`) giúp code rõ ràng và dễ kiểm thử.
**Lưu ý quan trọng khi kiểm tra số chính phương gần giới hạn \`LLONG_MAX\` ($10^{18}$):**
- Không dùng \`r * r <= n\` với vòng lặp tăng dần đến $10^9$ vì quá chậm ($TLE$), và nếu $n$ gần \`LLONG_MAX\` thì \`(r+1)*(r+1)\` có thể tràn số.
- Dùng \`long long r = sqrt((long double)n);\` sau đó hiệu chỉnh \`while (r > 0 && r > n / r) r--; while ((r + 1) <= n / (r + 1)) r++;\` rồi kiểm tra \`r * r == n\`.

\`\`\`cpp
#include <iostream>
#include <cmath>
using namespace std;

bool isSquare(long long n) {
    if (n < 0) return false;
    if (n <= 1) return true;
    long long r = (long long)sqrt((long double)n);
    while (r > n / r) r--;
    while ((r + 1) <= n / (r + 1)) r++;
    return r * r == n;
}

int main() {
    cout << (isSquare(1000000000000000000LL) ? "YES" : "NO") << "\\n";
    return 0;
}
\`\`\``,
    workedExample: {
      statement: 'Cho Q câu hỏi, mỗi câu hỏi gồm một số nguyên không âm N (0 <= N <= 10^18). Hãy viết hàm kiểm tra xem N có phải là số chính phương hay không.',
      sampleInput: '3\n0\n1000000000000000000\n999999999999999999\n',
      sampleOutput: 'YES\nYES\nNO\n',
      solutionCode: `#include <iostream>
#include <cmath>
using namespace std;

bool isSquare(long long n) {
    if (n < 0) return false;
    if (n <= 1) return true;
    long long r = (long long)sqrt((long double)n);
    while (r > n / r) r--;
    while ((r + 1) <= n / (r + 1)) r++;
    return r * r == n;
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int q;
    if (cin >> q) {
        while (q--) {
            long long n;
            cin >> n;
            cout << (isSquare(n) ? "YES\\n" : "NO\\n");
        }
    }
    return 0;
}
`,
      explanationSteps: [
        'Bước 1: Xử lý riêng `n < 0` (false) và `n == 0, 1` (true).',
        'Bước 2: Lấy xấp xỉ căn bậc hai bằng `sqrt((long double)n)` rồi dùng phép chia `n / r` để hiệu chỉnh chính xác phần nguyên căn bậc hai mà không sợ tràn số `r * r`.',
        'Bước 3: Trả về kết quả so sánh `r * r == n`.'
      ],
      reviewStatus: 'needs_admin_review'
    },
    hints: [
      'Viết hàm `bool isSquare(long long n)` trả về `true` nếu tồn tại số nguyên $r \\ge 0$ sao cho $r \\times r = n$.',
      'Dùng `long double` trong `sqrt((long double)n)` và vòng lặp hiệu chỉnh `r` xung quanh giá trị đó để tránh sai số dấu phẩy động khi $n = 10^{18}$.',
      'Tránh tính `(r + 1) * (r + 1)` trực tiếp khi `r` lớn; hãy so sánh `(r + 1) <= n / (r + 1)`.'
    ]
  },
  {
    id: 'L1_19',
    stageId: 'stage-1',
    week: 3,
    stageOrder: 19,
    title: 'Truyền tham chiếu (&) vs. Truyền giá trị trong hàm',
    priority: 'MUST',
    difficulty: 2,
    estimatedMinutes: 60,
    prerequisiteIds: ['L1_18'],
    newSkills: ['functions_ref'],
    reviewSkills: ['functions_ref', 'loops_basic'],
    problemIds: ['RM_REDUCERATE', 'RM_S1_SWAP_NORMALIZE'],
    completionType: 'solve',
    reviewStatus: 'needs_admin_review',
    theoryNote: `### Truyền Giá Trị vs. Truyền Tham Chiếu (\`int &a\`)
- **Truyền giá trị** (\`void f(int a)\`): Hàm chỉ nhận bản sao của biến, mọi thay đổi bên trong hàm không ảnh hưởng tới biến gốc ở \`main()\`.
- **Truyền tham chiếu** (\`void reduce(int &a, int &b)\`): Ký hiệu \`&\` cho phép hàm sửa trực tiếp giá trị của hai biến truyền vào. Đây là cách chuẩn để một hàm cập nhật đồng thời nhiều biến.

\`\`\`cpp
#include <iostream>
#include <algorithm>
using namespace std;

void reduce(int &a, int &b) {
    int g = 1;
    for (int d = min(a, b); d >= 1; --d) {
        if (a % d == 0 && b % d == 0) {
            g = d;
            break;
        }
    }
    a /= g;
    b /= g;
}

int main() {
    int x = 12, y = 18;
    reduce(x, y);
    cout << x << " " << y << "\\n";
    return 0;
}
\`\`\``,
    workedExample: {
      statement: 'Cho phân số dương A/B (1 <= A, B <= 10^4). Hãy viết hàm void reduce(int &a, int &b) để rút gọn phân số A/B về dạng tối giản.',
      sampleInput: '12 18\n',
      sampleOutput: '2 3\n',
      solutionCode: `#include <iostream>
#include <algorithm>
using namespace std;

void reduce(int &a, int &b) {
    int g = 1;
    for (int d = min(a, b); d >= 1; --d) {
        if (a % d == 0 && b % d == 0) {
            g = d;
            break;
        }
    }
    a /= g;
    b /= g;
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int a, b;
    if (cin >> a >> b) {
        reduce(a, b);
        cout << a << " " << b << "\\n";
    }
    return 0;
}
`,
      explanationSteps: [
        'Bước 1: Định nghĩa hàm đúng chữ ký `void reduce(int &a, int &b)` có dấu `&` để thay đổi trực tiếp `a` và `b`.',
        'Bước 2: Vì `a, b <= 10^4`, ta tìm ước chung lớn nhất `g` bằng vòng lặp giảm dần `d` từ `min(a, b)` về `1`, gặp ước chung đầu tiên thì `break`.',
        'Bước 3: Chia cả `a` và `b` cho `g` ngay trong hàm.'
      ],
      reviewStatus: 'needs_admin_review'
    },
    hints: [
      'Sử dụng chữ ký hàm `void reduce(int &a, int &b)` với tham chiếu `&`.',
      'Với giới hạn $A, B \\le 10^4$, bạn có thể tìm ước chung lớn nhất bằng vòng lặp `for (int d = min(a, b); d >= 1; --d)` và dừng ngay khi `a % d == 0 && b % d == 0`.',
      'Sau khi tìm được ước chung lớn nhất `g`, cập nhật `a /= g;` và `b /= g;`.'
    ]
  },
  {
    id: 'L1_20',
    stageId: 'stage-1',
    week: 3,
    stageOrder: 20,
    title: 'Phạm vi biến (Local vs Global Scope) & Tổ chức bộ nhớ mảng lớn',
    priority: 'MUST',
    difficulty: 1,
    estimatedMinutes: 30,
    prerequisiteIds: ['L1_19'],
    newSkills: ['functions_ref'],
    reviewSkills: ['functions_ref', 'array_1d'],
    problemIds: ['RM_S1_GLOBAL_HIST', 'RM_S1_GLOBAL_PREFIX'],
    completionType: 'read',
    reviewStatus: 'needs_admin_review',
    theoryNote: `### Biến Cục Bộ (Local) vs. Biến Toàn Cục (Global) & Tránh lỗi Tràn Stack
1. **Biến cục bộ (khai báo trong \`main\` hoặc hàm):**
   - Nằm trên bộ nhớ **Stack** (dung lượng thường giới hạn chỉ vài MB).
   - **Không tự khởi tạo giá trị 0** (chứa giá trị rác nếu quên khởi tạo).
   - Nếu khai báo mảng lớn như \`int a[1000000];\` bên trong \`main()\`, chương trình dễ bị lỗi **Runtime Error (RE - Stack Overflow)**.
2. **Biến toàn cục (khai báo bên ngoài mọi hàm):**
   - Nằm trên vùng nhớ **Data / BSS** (được phép dùng tới giới hạn bộ nhớ 256 MB của đề bài).
   - **Tự động được khởi tạo bằng 0**.

\`\`\`cpp
#include <iostream>
using namespace std;

const int MAXN = 1000005;
int globalArr[MAXN]; // Tự động bằng 0 và không gây tràn Stack

int main() {
    cout << globalArr[500000] << "\\n";
    return 0;
}
\`\`\``,
    workedExample: {
      statement: 'Minh họa sự khác biệt khi khai báo mảng lớn 10^6 phần tử ở phạm vi toàn cục so với cục bộ.',
      sampleInput: '3\n',
      sampleOutput: '0\n',
      solutionCode: `#include <iostream>
using namespace std;

const int MAXN = 1000005;
long long a[MAXN];

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int idx;
    if (cin >> idx) {
        cout << a[idx] << "\\n";
    }
    return 0;
}
`,
      explanationSteps: [
        'Bước 1: Đặt mảng lớn `a[1000005]` ở ngoài hàm `main()` để nằm trong phân vùng BSS.',
        'Bước 2: Mọi phần tử của mảng toàn cục đều mặc định bằng 0 mà không cần vòng lặp khởi tạo.',
        'Bước 3: Các biến đếm nhỏ (`i, n, idx`) vẫn khai báo cục bộ trong hàm để tránh trùng tên.'
      ],
      reviewStatus: 'needs_admin_review'
    },
    hints: [
      'Luôn đặt các mảng tĩnh kích thước từ $10^5$ phần tử trở lên ở phạm vi toàn cục.',
      'Nếu dùng mảng cục bộ nhỏ trong hàm, đừng quên khởi tạo giá trị ban đầu trước khi cộng dồn.',
      'Nhấn nút "Đánh dấu đã đọc" sau khi nắm vững quy tắc tránh lỗi Stack Overflow.'
    ]
  },
  {
    id: 'L1_21',
    stageId: 'stage-1',
    week: 3,
    stageOrder: 21,
    title: 'Mảng 2 chiều (2D Matrix): Duyệt hàng, cột và đường chéo',
    priority: 'MUST',
    difficulty: 2,
    estimatedMinutes: 75,
    prerequisiteIds: ['L1_20'],
    newSkills: ['array_2d'],
    reviewSkills: ['loop_nested', 'array_1d'],
    problemIds: ['RM_DIAGONAL', 'RM_S1_MATRIX_BORDER_MAX'],
    completionType: 'solve',
    reviewStatus: 'needs_admin_review',
    theoryNote: `### Mảng 2 chiều (Ma trận) & Hai đường chéo của ma trận vuông
Trên ma trận vuông kích thước $N \\times N$ (chỉ số hàng $i$ và cột $j$ từ $1$ đến $N$):
- **Đường chéo chính** gồm các ô có \`j == i\`, tức \`a[i][i]\`.
- **Đường chéo phụ** gồm các ô có \`i + j == n + 1\`, tức \`a[i][n - i + 1]\`.
- **Lưu ý giao điểm:** Khi $N$ lẻ, ô tâm \`(n + 1) / 2\` nằm trên cả hai đường chéo!

\`\`\`cpp
#include <iostream>
using namespace std;

long long a[505][505];

int main() {
    int n = 3;
    long long val = 1;
    for (int i = 1; i <= n; ++i)
        for (int j = 1; j <= n; ++j)
            a[i][j] = val++;
    long long sum = 0;
    for (int i = 1; i <= n; ++i) {
        sum += a[i][i];
        if (n - i + 1 != i) sum += a[i][n - i + 1];
    }
    cout << sum << "\\n";
    return 0;
}
\`\`\``,
    workedExample: {
      statement: 'Cho ma trận vuông N x N. Hãy tính tổng các phần tử nằm trên đường chéo chính hoặc đường chéo phụ (mỗi ô giao nhau chỉ tính 1 lần).',
      sampleInput: '3\n1 2 3\n4 5 6\n7 8 9\n',
      sampleOutput: '25\n',
      solutionCode: `#include <iostream>
using namespace std;

long long a[505][505];

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (cin >> n) {
        for (int i = 1; i <= n; ++i) {
            for (int j = 1; j <= n; ++j) {
                cin >> a[i][j];
            }
        }
        long long total = 0;
        for (int i = 1; i <= n; ++i) {
            total += a[i][i];
            int j2 = n - i + 1;
            if (j2 != i) total += a[i][j2];
        }
        cout << total << "\\n";
    }
    return 0;
}
`,
      explanationSteps: [
        'Bước 1: Đọc ma trận vuông `a[1..n][1..n]`.',
        'Bước 2: Duyệt hàng `i` từ 1 đến `n`, cộng phần tử đường chéo chính `a[i][i]`.',
        'Bước 3: Xác định cột đường chéo phụ `j2 = n - i + 1`. Chỉ cộng `a[i][j2]` nếu `j2 != i` để không cộng trùng ô chính giữa khi N lẻ.'
      ],
      reviewStatus: 'needs_admin_review'
    },
    hints: [
      'Với chỉ số từ `1` đến `n`, phần tử đường chéo chính ở hàng `i` là `a[i][i]`.',
      'Phần tử đường chéo phụ ở hàng `i` là `a[i][n - i + 1]`.',
      'Kiểm tra nếu `i == n - i + 1` (khi $N$ lẻ và $i$ ở chính giữa) thì không cộng lần thứ hai.'
    ]
  },
  {
    id: 'L1_22',
    stageId: 'stage-1',
    week: 3,
    stageOrder: 22,
    title: 'Kiểu cấu trúc struct: Gom nhóm dữ liệu & tìm kiếm bản ghi',
    priority: 'MUST',
    difficulty: 2,
    estimatedMinutes: 60,
    prerequisiteIds: ['L1_21'],
    newSkills: ['struct_records'],
    reviewSkills: ['array_1d', 'string_char'],
    problemIds: ['RM_STUDENTRANK', 'RM_S1_BOOK_FILTER'],
    completionType: 'solve',
    reviewStatus: 'needs_admin_review',
    theoryNote: `### Kiểu cấu trúc \`struct\` & Tìm kiếm bản ghi tốt nhất
Khi mỗi đối tượng có nhiều thuộc tính khác kiểu (ví dụ: mã học sinh \`string id\`, điểm Toán \`int math\`, điểm Tin \`int it\`), ta gom chúng vào một \`struct\`.
Ở Stage 1 (trước khi học \`std::sort\` ở Stage 4), để tìm bản ghi đứng đầu theo bộ tiêu chí ưu tiên, ta viết hàm \`bool isBetter(const Student &x, const Student &y)\` và duyệt tuyến tính $O(N)$.

\`\`\`cpp
#include <iostream>
#include <string>
using namespace std;

struct Student {
    string id;
    int math;
    int it;
    int total() const { return math + it; }
};

bool isBetter(const Student &x, const Student &y) {
    if (x.total() != y.total()) return x.total() > y.total();
    if (x.it != y.it) return x.it > y.it;
    return x.id < y.id;
}

int main() {
    Student s1 = {"HS02", 8, 10};
    Student s2 = {"HS01", 9, 9};
    Student best = isBetter(s1, s2) ? s1 : s2;
    cout << best.id << " " << best.total() << "\\n";
    return 0;
}
\`\`\``,
    workedExample: {
      statement: 'Cho danh sách N học sinh, mỗi học sinh gồm mã (xâu không khoảng trắng), điểm Toán và điểm Tin. Hãy tìm học sinh thủ khoa theo thứ tự ưu tiên: tổng điểm cao hơn -> điểm Tin cao hơn -> mã học sinh có thứ tự từ điển nhỏ hơn.',
      sampleInput: '3\nHS02 8 9\nHS01 9 8\nHS03 8 9\n',
      sampleOutput: 'HS02 17\n',
      solutionCode: `#include <iostream>
#include <string>
using namespace std;

struct Student {
    string id;
    int math;
    int it;
    int total() const { return math + it; }
};

bool isBetter(const Student &x, const Student &y) {
    if (x.total() != y.total()) return x.total() > y.total();
    if (x.it != y.it) return x.it > y.it;
    return x.id < y.id;
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (cin >> n) {
        Student best;
        cin >> best.id >> best.math >> best.it;
        for (int i = 2; i <= n; ++i) {
            Student cur;
            cin >> cur.id >> cur.math >> cur.it;
            if (isBetter(cur, best)) {
                best = cur;
            }
        }
        cout << best.id << " " << best.total() << "\\n";
    }
    return 0;
}
`,
      explanationSteps: [
        'Bước 1: Định nghĩa `struct Student` chứa `id`, `math`, `it` và hàm tính tổng.',
        'Bước 2: Viết hàm `isBetter(x, y)` kiểm tra lần lượt 3 tiêu chí phá hòa (tổng điểm -> điểm môn ưu tiên -> mã từ điển nhỏ hơn).',
        'Bước 3: Duyệt qua N bản ghi và cập nhật `best` mỗi khi `isBetter(cur, best)` trả về `true`.'
      ],
      reviewStatus: 'needs_admin_review'
    },
    hints: [
      'Tạo `struct Student` lưu tên/mã và các cột điểm.',
      'Viết hàm `bool isBetter(const Student &a, const Student &b)` kiểm tra lần lượt từng tiêu chí từ quan trọng nhất đến tiêu chí phụ.',
      'Duyệt từ học sinh thứ 2 đến thứ $N$ để cập nhật bản ghi tốt nhất trong $O(N)$.'
    ]
  },
  {
    id: 'L1_23',
    stageId: 'stage-1',
    week: 3,
    stageOrder: 23,
    title: 'Đọc/ghi file với freopen & Khái niệm độ phức tạp O(N)',
    priority: 'MUST',
    difficulty: 1,
    estimatedMinutes: 45,
    prerequisiteIds: ['L1_22'],
    newSkills: ['cpp_io'],
    reviewSkills: ['cpp_io', 'loop_nested'],
    problemIds: ['RM_S1_FAST_PAIR_COUNT', 'RM_S1_COMPLEXITY_MAXDIFF'],
    completionType: 'read',
    reviewStatus: 'needs_admin_review',
    theoryNote: `### Đọc/ghi File với \`freopen\` & Ước lượng Độ phức tạp $O(N)$
1. **Chuyển hướng luồng file bằng \`freopen\` (Chuẩn thi HSG / Tin học trẻ):**
   Chỉ cần thêm 2 dòng \`freopen("BAI.INP", "r", stdin);\` và \`freopen("BAI.OUT", "w", stdout);\` ở đầu \`main()\`, toàn bộ code \`cin\` / \`cout\` phía dưới giữ nguyên 100%!
2. **Quy tắc 1 giây $\\approx 10^8$ phép toán cơ bản:**
   - Một vòng lặp $1 \\dots N$ tốn $O(N)$ bước: chạy tốt trong 1 giây nếu $N \\le 10^7$.
   - Hai vòng lặp lồng nhau $N \\times N$ tốn $O(N^2)$ bước: chỉ chạy kịp trong 1 giây nếu $N \\le 5000$. Với $N = 10^5$, $N^2 = 10^{10}$ phép toán sẽ bị **TLE (Quá thời gian)**!

\`\`\`cpp
#include <iostream>
#include <cstdio>
using namespace std;

int main() {
    // Khi thi file, bỏ comment 2 dòng dưới:
    // freopen("BAI.INP", "r", stdin);
    // freopen("BAI.OUT", "w", stdout);
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    long long n = 100000;
    long long sum = n * (n + 1) / 2; // O(1) thay vì vòng lặp
    cout << sum << "\\n";
    return 0;
}
\`\`\``,
    workedExample: {
      statement: 'Tính tổng S = 1 + 2 + ... + N với N lên tới 10^9 trong thời gian O(1) thay vì dùng vòng lặp O(N).',
      sampleInput: '1000000000\n',
      sampleOutput: '500000000500000000\n',
      solutionCode: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    long long n;
    if (cin >> n) {
        cout << n * (n + 1) / 2 << "\\n";
    }
    return 0;
}
`,
      explanationSteps: [
        'Bước 1: Với N = 10^9, vòng lặp O(N) mất khoảng 10 giây (> 1 giây giới hạn) nên sẽ bị TLE.',
        'Bước 2: Dùng công thức Gauss `n * (n + 1) / 2` chỉ mất O(1) (1 phép nhân, 1 phép chia).',
        'Bước 3: Khai báo `n` kiểu `long long` vì tích `n * (n + 1)` đạt 10^18.'
      ],
      reviewStatus: 'needs_admin_review'
    },
    hints: [
      'Nhớ thêm `#include <cstdio>` (hoặc `<bits/stdc++.h>`) khi sử dụng `freopen`.',
      'Trước khi cài đặt, hãy nhìn giới hạn $N$: nếu $N = 10^5$, tuyệt đối tránh dùng 2 vòng lặp lồng nhau $O(N^2)$.',
      'Nhấn "Đánh dấu đã đọc" để mở khóa bài kiểm tra Checkpoint Stage 1.'
    ]
  },
  {
    id: 'L1_24',
    stageId: 'stage-1',
    week: 3,
    stageOrder: 24,
    title: 'Checkpoint Stage 1: Kiểm tra tổng hợp C++ Cơ bản (Hỗ trợ Test-Out)',
    priority: 'MUST',
    difficulty: 2,
    estimatedMinutes: 105,
    prerequisiteIds: ['L1_23'],
    newSkills: ['struct_records'],
    reviewSkills: [
      'cpp_io',
      'int_types_overflow',
      'arithmetic_mod_cast',
      'branch_logic',
      'loops_basic',
      'loop_nested',
      'array_1d',
      'freq_array',
      'string_char',
      'functions_ref',
      'array_2d',
      'struct_records'
    ],
    problemIds: ['RM_S1_CP1', 'RM_S1_CP2', 'RM_S1_CP3'],
    completionType: 'solve',
    reviewStatus: 'needs_admin_review',
    theoryNote: `### Checkpoint Stage 1 — Đánh giá Năng lực C++ Cơ bản
Chúc mừng bạn đã đi tới cột mốc cuối của **Stage 1**!
Bộ đề Checkpoint gồm **3 bài tập hoàn toàn mới** chưa xuất hiện trong các bài luyện tập:
1. **Bài 1 (\`RM_S1_CP1\`):** Phối hợp vòng lặp, điều kiện rẽ nhánh và xử lý số nguyên lớn \`long long\`.
2. **Bài 2 (\`RM_S1_CP2\`):** Phối hợp mảng đếm tần suất 1 chiều và xử lý xâu ký tự \`std::string\`.
3. **Bài 3 (\`RM_S1_CP3\`):** Phối hợp mảng 2 chiều, hàm con và bản ghi \`struct\`.

> **Chế độ Thi vượt cấp (Test-Out):** Học sinh đã biết C++ từ trước có thể làm trực tiếp 3 bài Checkpoint này để mở khóa ngay **Stage 2**!

\`\`\`cpp
#include <iostream>
#include <string>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    cout << "READY FOR STAGE 1 CHECKPOINT\\n";
    return 0;
}
\`\`\``,
    workedExample: {
      statement: 'Cho mảng N số nguyên dương. Hãy đếm xem có bao nhiêu số vừa là số chẵn vừa có tổng các chữ số lớn hơn 10.',
      sampleInput: '4\n28 56 14 92\n',
      sampleOutput: '2\n',
      solutionCode: `#include <iostream>
using namespace std;

int digitSum(long long x) {
    int s = 0;
    while (x > 0) {
        s += (int)(x % 10);
        x /= 10;
    }
    return s;
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (cin >> n) {
        int cnt = 0;
        for (int i = 0; i < n; ++i) {
            long long x;
            cin >> x;
            if (x % 2 == 0 && digitSum(x) > 10) {
                cnt++;
            }
        }
        cout << cnt << "\\n";
    }
    return 0;
}
`,
      explanationSteps: [
        'Bước 1: Tách hàm phụ `digitSum(x)` dùng vòng lặp `while` để tính tổng chữ số của một số nguyên.',
        'Bước 2: Duyệt qua N phần tử và kiểm tra điều kiện kết hợp `x % 2 == 0 && digitSum(x) > 10`.',
        'Bước 3: Đếm và in ra số phần tử thỏa mãn.'
      ],
      reviewStatus: 'needs_admin_review'
    },
    hints: [
      'Đọc kỹ giới hạn dữ liệu của cả 3 bài để chọn kiểu `int` hay `long long` phù hợp.',
      'Tách các thao tác kiểm tra lặp đi lặp lại thành hàm con để tránh nhầm lẫn biến chạy.',
      'Kiểm tra kỹ các quy tắc phá hòa (tie-breaking) trước khi nộp bài.'
    ]
  }
];

module.exports = {
  STAGE1_LESSONS_SEED
};
