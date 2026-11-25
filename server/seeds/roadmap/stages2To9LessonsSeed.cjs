'use strict';

/**
 * ChauCaoJudge — Stages 2 to 9 Lessons Seed (144 Lessons: L2_01 .. L9_06)
 *
 * Rules enforced:
 * - Every lesson from Stage 2 onward has at most 1 skill in `newSkills` (all belonging to SKILLS_SEED).
 * - Every lesson reuses earlier skills in `reviewSkills`.
 * - Every `workedExample.solutionCode` is a complete, compilable C++17 program (`int main()`)
 *   and is marked `reviewStatus: 'needs_admin_review'`.
 */

const CATEGORY_WORKED_TEMPLATES = {
  divisors_primes_sqrt: {
    statement: 'Cho số nguyên dương N (1 <= N <= 10^12). Hãy tính tổng tất cả các ước nguyên dương của N trong thời gian O(sqrt N).',
    sampleInput: '12\n',
    sampleOutput: '28\n',
    solutionCode: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    long long n;
    if (cin >> n) {
        long long sum = 0;
        for (long long i = 1; i * i <= n; ++i) {
            if (n % i == 0) {
                sum += i;
                if (i * i != n) sum += n / i;
            }
        }
        cout << sum << "\\n";
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Duyệt ước `i` từ 1 đến khi `i * i <= n` để đạt độ phức tạp O(sqrt N).',
      'Bước 2: Khi `n % i == 0`, cộng cả `i` và ước đối xứng `n / i` vào tổng.',
      'Bước 3: Nếu `i * i == n` thì chỉ cộng `i` một lần để tránh tính trùng.'
    ]
  },
  gcd_lcm: {
    statement: 'Cho hai số nguyên dương A và B (1 <= A, B <= 10^9). Hãy tìm Ước chung lớn nhất (GCD) và Bội chung nhỏ nhất (LCM) của A và B.',
    sampleInput: '12 18\n',
    sampleOutput: '6 36\n',
    solutionCode: `#include <iostream>
using namespace std;

long long gcdll(long long a, long long b) {
    while (b != 0) {
        long long r = a % b;
        a = b;
        b = r;
    }
    return a;
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    long long a, b;
    if (cin >> a >> b) {
        long long g = gcdll(a, b);
        long long l = (a / g) * b;
        cout << g << " " << l << "\\n";
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Dùng thuật toán Euclid lặp `while (b != 0)` để tính `g = gcd(a, b)` trong O(log(min(a, b))).',
      'Bước 2: Tính `lcm(a, b) = (a / g) * b` (chia trước khi nhân để tránh tràn số 64-bit).',
      'Bước 3: In ra GCD và LCM.'
    ]
  },
  sieve_spf: {
    statement: 'Cho số nguyên dương N (2 <= N <= 10^6). Hãy đếm xem có bao nhiêu số nguyên tố trong đoạn [2, N] bằng sàng Eratosthenes.',
    sampleInput: '10\n',
    sampleOutput: '4\n',
    solutionCode: `#include <iostream>
#include <vector>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (cin >> n) {
        vector<bool> isPrime(n + 1, true);
        isPrime[0] = isPrime[1] = false;
        for (int i = 2; 1LL * i * i <= n; ++i) {
            if (isPrime[i]) {
                for (int j = i * i; j <= n; j += i) {
                    isPrime[j] = false;
                }
            }
        }
        int cnt = 0;
        for (int i = 2; i <= n; ++i) {
            if (isPrime[i]) cnt++;
        }
        cout << cnt << "\\n";
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Khởi tạo mảng đánh dấu `isPrime[0..n]` bằng `true`, đặt `0` và `1` là `false`.',
      'Bước 2: Với mỗi số nguyên tố `i` tới `sqrt(n)`, gạch bỏ các hợp số bội của `i` bắt đầu từ `i * i`.',
      'Bước 3: Đếm số chỉ số vẫn giữ `isPrime[i] == true`.'
    ]
  },
  mod_binpow_inv: {
    statement: 'Cho ba số nguyên A, B, M (1 <= A, M <= 10^9, 0 <= B <= 10^18). Hãy tính A^B mod M trong thời gian O(log B).',
    sampleInput: '2 10 1000\n',
    sampleOutput: '24\n',
    solutionCode: `#include <iostream>
using namespace std;

long long binpow(long long a, long long b, long long m) {
    a %= m;
    long long res = 1 % m;
    while (b > 0) {
        if (b & 1) res = (res * a) % m;
        a = (a * a) % m;
        b >>= 1;
    }
    return res;
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    long long a, b, m;
    if (cin >> a >> b >> m) {
        cout << binpow(a, b, m) << "\\n";
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Phân tích số mũ `b` theo dạng nhị phân bằng cách kiểm tra bit cuối `b & 1` và dịch phải `b >>= 1`.',
      'Bước 2: Mỗi bước bình phương cơ số `a = (a * a) % m`. Nếu bit hiện tại của `b` bằng 1 thì nhân vào `res`.',
      'Bước 3: Độ phức tạp chỉ tốn tối đa 60 phép nhân modulo cho `b <= 10^18`.'
    ]
  },
  bitwise_masks: {
    statement: 'Cho số nguyên không âm N (0 <= N <= 10^18). Hãy đếm số bit 1 trong biểu diễn nhị phân của N và giá trị của bit thứ K (0-indexed).',
    sampleInput: '13 2\n',
    sampleOutput: '3 1\n',
    solutionCode: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    unsigned long long n;
    int k;
    if (cin >> n >> k) {
        int pop = __builtin_popcountll(n);
        int bitK = (int)((n >> k) & 1ULL);
        cout << pop << " " << bitK << "\\n";
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Dùng hàm nội tại `__builtin_popcountll(n)` để đếm số lượng bit 1 của số 64-bit `n`.',
      'Bước 2: Dịch phải `n` đi `k` vị trí và AND với 1 (`(n >> k) & 1ULL`) để lấy giá trị bit thứ `k`.',
      'Bước 3: In ra số lượng bit 1 và bit thứ `k`.'
    ]
  },
  adhoc_simulation: {
    statement: 'Một robot xuất phát tại (0, 0) trên mặt phẳng tọa độ. Cho chuỗi lệnh S gồm U (lên: y+1), D (xuống: y-1), L (trái: x-1), R (phải: x+1). Tìm tọa độ cuối cùng của robot.',
    sampleInput: 'UURDL\n',
    sampleOutput: '0 1\n',
    solutionCode: `#include <iostream>
#include <string>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    string s;
    if (cin >> s) {
        int x = 0, y = 0;
        for (char c : s) {
            if (c == 'U') y++;
            else if (c == 'D') y--;
            else if (c == 'L') x--;
            else if (c == 'R') x++;
        }
        cout << x << " " << y << "\\n";
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Lưu trạng thái hiện tại của robot bằng cặp tọa độ `(x, y)` khởi tạo `(0, 0)`.',
      'Bước 2: Duyệt tuần tự từng lệnh trong xâu `s` và cập nhật `(x, y)` theo vector hướng tương ứng.',
      'Bước 3: In tọa độ `(x, y)` sau khi thực hiện hết chuỗi lệnh.'
    ]
  },
  adhoc_invariants_constructive: {
    statement: 'Cho số nguyên dương N. Mỗi bước được phép thay hai số a, b trong bảng bằng (a + b - 2). Ban đầu bảng có các số 1, 2, ..., N. Tìm số duy nhất còn lại sau N - 1 bước.',
    sampleInput: '4\n',
    sampleOutput: '4\n',
    solutionCode: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    long long n;
    if (cin >> n) {
        long long initialSum = n * (n + 1) / 2;
        long long finalVal = initialSum - 2 * (n - 1);
        cout << finalVal << "\\n";
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Quan sát đại lượng bất biến: mỗi bước xóa a, b và thêm (a + b - 2) làm tổng các số trên bảng giảm đúng 2 đơn vị.',
      'Bước 2: Sau đúng N - 1 bước, tổng giảm đi `2 * (N - 1)` bất kể thứ tự chọn cặp.',
      'Bước 3: Giá trị cuối cùng bằng `n * (n + 1) / 2 - 2 * (n - 1)`.'
    ]
  },
  bruteforce_pruning: {
    statement: 'Cho mảng N số nguyên dương (N <= 2000) và số S. Đếm số cặp chỉ số (i, j) với i < j có A[i] + A[j] == S bằng mảng đánh dấu kết hợp cắt tỉa.',
    sampleInput: '5 6\n1 5 3 3 2\n',
    sampleOutput: '2\n',
    solutionCode: `#include <iostream>
#include <vector>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    long long s;
    if (cin >> n >> s) {
        vector<long long> a(n);
        for (int i = 0; i < n; ++i) cin >> a[i];
        long long cnt = 0;
        for (int i = 0; i < n; ++i) {
            if (a[i] >= s) continue; // Nhánh cận sớm vì mọi phần tử đều nguyên dương
            for (int j = i + 1; j < n; ++j) {
                if (a[i] + a[j] == s) cnt++;
            }
        }
        cout << cnt << "\\n";
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Vì các phần tử đều nguyên dương, nếu bản thân `a[i] >= s` thì không thể cộng thêm số dương `a[j]` nào để bằng `s`.',
      'Bước 2: Dùng `if (a[i] >= s) continue;` để cắt tỉa ngay vòng lặp trong.',
      'Bước 3: Đếm các cặp thỏa mãn `a[i] + a[j] == s`.'
    ]
  },
  stl_vector_pair: {
    statement: 'Cho N điểm trên mặt phẳng tọa độ (x_i, y_i). Hãy lưu vào std::vector<pair<int, int>> và tính tổng bình phương khoảng cách từ gốc tọa độ tới các điểm.',
    sampleInput: '3\n1 2\n3 4\n0 5\n',
    sampleOutput: '55\n',
    solutionCode: `#include <iostream>
#include <vector>
#include <utility>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (cin >> n) {
        vector<pair<long long, long long>> pts(n);
        long long total = 0;
        for (int i = 0; i < n; ++i) {
            cin >> pts[i].first >> pts[i].second;
            total += pts[i].first * pts[i].first + pts[i].second * pts[i].second;
        }
        cout << total << "\\n";
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Sử dụng `vector<pair<long long, long long>> pts(n)` để lưu danh sách N cặp tọa độ.',
      'Bước 2: Truy cập hoành độ qua `.first` và tung độ qua `.second`.',
      'Bước 3: Cộng dồn `x^2 + y^2` vào biến `long long total`.'
    ]
  },
  stl_sort_cmp: {
    statement: 'Cho N khoảng [L_i, R_i]. Hãy sắp xếp các khoảng theo đầu mút trái L_i tăng dần; nếu L_i bằng nhau thì sắp xếp theo đầu mút phải R_i giảm dần.',
    sampleInput: '3\n1 4\n1 7\n2 5\n',
    sampleOutput: '1 7\n1 4\n2 5\n',
    solutionCode: `#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

struct Interval {
    int l, r;
};

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (cin >> n) {
        vector<Interval> a(n);
        for (int i = 0; i < n; ++i) cin >> a[i].l >> a[i].r;
        sort(a.begin(), a.end(), [](const Interval &x, const Interval &y) {
            if (x.l != y.l) return x.l < y.l;
            return x.r > y.r;
        });
        for (const auto &it : a) {
            cout << it.l << " " << it.r << "\\n";
        }
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Biểu diễn mỗi đoạn bằng `struct Interval { int l, r; }`.',
      'Bước 2: Truyền hàm so sánh (comparator) vào `std::sort`: nếu `x.l != y.l` trả về `x.l < y.l`, ngược lại trả về `x.r > y.r`.',
      'Bước 3: Luôn dùng dấu `<` hoặc `>` nghiêm ngặt trong comparator (strict weak ordering).'
    ]
  },
  bsearch_bounds_compress: {
    statement: 'Cho mảng N số nguyên và Q truy vấn, mỗi truy vấn gồm số X. Hãy đếm xem trong mảng có bao nhiêu phần tử >= X bằng std::lower_bound.',
    sampleInput: '5 2\n1 4 2 9 4\n4\n10\n',
    sampleOutput: '3\n0\n',
    solutionCode: `#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n, q;
    if (cin >> n >> q) {
        vector<long long> a(n);
        for (int i = 0; i < n; ++i) cin >> a[i];
        sort(a.begin(), a.end());
        while (q--) {
            long long x;
            cin >> x;
            auto it = lower_bound(a.begin(), a.end(), x);
            cout << (a.end() - it) << "\\n";
        }
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Sắp xếp mảng `a` tăng dần trong O(N log N).',
      'Bước 2: Dùng `lower_bound(a.begin(), a.end(), x)` để tìm vị trí đầu tiên có giá trị >= x trong O(log N).',
      'Bước 3: Số phần tử >= x chính là khoảng cách từ iterator `it` tới `a.end()`.'
    ]
  },
  stl_set_map: {
    statement: 'Cho dãy N số nguyên (có thể lớn tới 10^18). Hãy đếm số lượng giá trị phân biệt và tần suất xuất hiện lớn nhất của một giá trị bằng std::map.',
    sampleInput: '6\n100 50 100 200 100 50\n',
    sampleOutput: '3 3\n',
    solutionCode: `#include <iostream>
#include <map>
#include <algorithm>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (cin >> n) {
        map<long long, int> freq;
        int maxFreq = 0;
        for (int i = 0; i < n; ++i) {
            long long x;
            cin >> x;
            maxFreq = max(maxFreq, ++freq[x]);
        }
        cout << freq.size() << " " << maxFreq << "\\n";
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Khi giá trị phần tử lên tới 10^18, mảng tần suất tĩnh không thể dùng được; ta dùng `std::map<long long, int> freq`.',
      'Bước 2: Mỗi lần đọc `x`, tăng `++freq[x]` trong O(log N) và cập nhật `maxFreq`.',
      'Bước 3: Số phần tử phân biệt chính là `freq.size()`.'
    ]
  },
  stl_stack_queue_deque: {
    statement: 'Cho một xâu ngoặc S chỉ gồm hai loại ký tự ( và ). Hãy kiểm tra xem S có phải là dãy ngoặc đúng hay không bằng std::stack.',
    sampleInput: '(()())\n',
    sampleOutput: 'YES\n',
    solutionCode: `#include <iostream>
#include <string>
#include <stack>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    string s;
    if (cin >> s) {
        stack<char> st;
        bool ok = true;
        for (char c : s) {
            if (c == '(') {
                st.push(c);
            } else {
                if (st.empty()) {
                    ok = false;
                    break;
                }
                st.pop();
            }
        }
        if (!st.empty()) ok = false;
        cout << (ok ? "YES\\n" : "NO\\n");
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Duyệt từng ký tự, gặp ngoặc mở `(` thì đẩy vào ngăn xếp `st.push(c)`.',
      'Bước 2: Gặp ngoặc đóng `)`, nếu ngăn xếp rỗng nghĩa là thừa ngoặc đóng -> sai; ngược lại `st.pop()` cặp ngoặc mở gần nhất.',
      'Bước 3: Sau khi duyệt hết xâu, ngăn xếp phải rỗng (`st.empty()`) thì dãy ngoặc mới hợp lệ.'
    ]
  },
  stl_pq: {
    statement: 'Cho N sợi dây có độ dài A_1..A_N. Mỗi lần nối hai sợi dây độ dài x và y tốn chi phí x + y. Tìm tổng chi phí nhỏ nhất để nối N sợi dây thành 1 sợi duy nhất.',
    sampleInput: '4\n4 3 2 6\n',
    sampleOutput: '29\n',
    solutionCode: `#include <iostream>
#include <queue>
#include <vector>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (cin >> n) {
        priority_queue<long long, vector<long long>, greater<long long>> pq;
        for (int i = 0; i < n; ++i) {
            long long x;
            cin >> x;
            pq.push(x);
        }
        long long totalCost = 0;
        while (pq.size() > 1) {
            long long x = pq.top(); pq.pop();
            long long y = pq.top(); pq.pop();
            totalCost += x + y;
            pq.push(x + y);
        }
        cout << totalCost << "\\n";
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Khởi tạo Min-Heap `priority_queue<long long, vector<long long>, greater<long long>> pq;`.',
      'Bước 2: Mỗi bước lấy ra 2 sợi dây ngắn nhất `x` và `y`, cộng `x + y` vào tổng chi phí.',
      'Bước 3: Đẩy sợi dây mới độ dài `x + y` trở lại Min-Heap và lặp cho tới khi chỉ còn 1 sợi dây.'
    ]
  },
  prefix_diff_arrays: {
    statement: 'Cho mảng N số nguyên A_1..A_N và Q truy vấn [L, R]. Hãy tính tổng các phần tử từ L đến R cho mỗi truy vấn trong thời gian O(1).',
    sampleInput: '5 2\n2 4 1 7 3\n2 4\n1 5\n',
    sampleOutput: '12\n17\n',
    solutionCode: `#include <iostream>
#include <vector>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n, q;
    if (cin >> n >> q) {
        vector<long long> pref(n + 1, 0);
        for (int i = 1; i <= n; ++i) {
            long long x;
            cin >> x;
            pref[i] = pref[i - 1] + x;
        }
        while (q--) {
            int l, r;
            cin >> l >> r;
            cout << (pref[r] - pref[l - 1]) << "\\n";
        }
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Xây dựng mảng cộng dồn 1-indexed `pref[i] = pref[i - 1] + a[i]` với `pref[0] = 0` trong O(N).',
      'Bước 2: Tổng đoạn `[L, R]` được tính tức thì bằng `pref[R] - pref[L - 1]` trong O(1).',
      'Bước 3: Tổng thời gian cho Q truy vấn chỉ là O(N + Q).'
    ]
  },
  two_pointers_window: {
    statement: 'Cho mảng N số nguyên dương và số S. Tìm độ dài đoạn con liên tiếp dài nhất có tổng không vượt quá S bằng kỹ thuật hai con trỏ.',
    sampleInput: '6 11\n2 5 1 3 4 8\n',
    sampleOutput: '4\n',
    solutionCode: `#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    long long s;
    if (cin >> n >> s) {
        vector<long long> a(n);
        for (int i = 0; i < n; ++i) cin >> a[i];
        long long curSum = 0;
        int l = 0, bestLen = 0;
        for (int r = 0; r < n; ++r) {
            curSum += a[r];
            while (curSum > s) {
                curSum -= a[l];
                l++;
            }
            bestLen = max(bestLen, r - l + 1);
        }
        cout << bestLen << "\\n";
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Mở rộng biên phải `r` từng bước và cộng `a[r]` vào tổng cửa sổ hiện tại `curSum`.',
      'Bước 2: Chừng nào `curSum > s`, thu hẹp biên trái bằng cách trừ `a[l]` và tăng `l++`.',
      'Bước 3: Mỗi chỉ số `l` và `r` chỉ tăng tối đa N lần nên tổng độ phức tạp là O(N).'
    ]
  },
  greedy_techniques: {
    statement: 'Cho N cuộc họp, cuộc họp thứ i bắt đầu lúc S_i và kết thúc lúc E_i. Tìm số cuộc họp tối đa có thể xếp vào một phòng sao cho không có hai cuộc họp nào giao nhau (cho phép tiếp nối tại đầu mút).',
    sampleInput: '4\n1 3\n2 5\n3 6\n6 8\n',
    sampleOutput: '3\n',
    solutionCode: `#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (cin >> n) {
        vector<pair<int, int>> segs(n);
        for (int i = 0; i < n; ++i) {
            cin >> segs[i].second >> segs[i].first; // lưu {end, start}
        }
        sort(segs.begin(), segs.end());
        int cnt = 0, lastEnd = -1;
        for (const auto &seg : segs) {
            if (seg.second >= lastEnd) {
                cnt++;
                lastEnd = seg.first;
            }
        }
        cout << cnt << "\\n";
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Tham lam chọn đoạn: luôn ưu tiên chọn cuộc họp kết thúc sớm nhất để dành nhiều thời gian nhất cho các cuộc họp sau.',
      'Bước 2: Sắp xếp các đoạn tăng dần theo thời điểm kết thúc `E_i`.',
      'Bước 3: Duyệt qua danh sách đã sắp xếp, nếu `S_i >= lastEnd` thì nhận cuộc họp đó và cập nhật `lastEnd = E_i`.'
    ]
  },
  recursion_backtrack: {
    statement: 'Cho mảng N số nguyên dương (N <= 20) và số S. Đếm số tập con có tổng các phần tử đúng bằng S.',
    sampleInput: '4 7\n2 5 3 4\n',
    sampleOutput: '2\n',
    solutionCode: `#include <iostream>
#include <vector>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    long long s;
    if (cin >> n >> s) {
        vector<long long> a(n);
        for (int i = 0; i < n; ++i) cin >> a[i];
        int ways = 0;
        int totalMasks = 1 << n;
        for (int mask = 0; mask < totalMasks; ++mask) {
            long long sum = 0;
            for (int i = 0; i < n; ++i) {
                if ((mask >> i) & 1) sum += a[i];
            }
            if (sum == s) ways++;
        }
        cout << ways << "\\n";
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Với N <= 20, có tổng cộng `2^N` tập con, biểu diễn tương ứng với các số nguyên `mask` từ `0` đến `(1 << n) - 1`.',
      'Bước 2: Bit thứ `i` của `mask` bằng 1 nghĩa là phần tử `a[i]` được chọn vào tập con.',
      'Bước 3: Tính tổng từng tập con và đếm số cấu hình có `sum == s`.'
    ]
  },
  bsearch_on_answer: {
    statement: 'Có N khúc gỗ độ dài A_1..A_N. Cần cắt ra ít nhất K đoạn gỗ bằng nhau có độ dài nguyên dương L. Tìm độ dài L lớn nhất có thể bằng chặt nhị phân trên kết quả.',
    sampleInput: '4 11\n802 743 457 539\n',
    sampleOutput: '200\n',
    solutionCode: `#include <iostream>
#include <vector>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    long long k;
    if (cin >> n >> k) {
        vector<long long> a(n);
        long long lo = 1, hi = 0;
        for (int i = 0; i < n; ++i) {
            cin >> a[i];
            if (a[i] > hi) hi = a[i];
        }
        long long ans = 0;
        while (lo <= hi) {
            long long mid = lo + (hi - lo) / 2;
            long long pieces = 0;
            for (long long x : a) pieces += x / mid;
            if (pieces >= k) {
                ans = mid;
                lo = mid + 1;
            } else {
                hi = mid - 1;
            }
        }
        cout << ans << "\\n";
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Nhận xét tính đơn điệu: nếu cắt được >= K đoạn có độ dài `L`, thì mọi độ dài `< L` cũng chắc chắn cắt được >= K đoạn.',
      'Bước 2: Chặt nhị phân `mid` trên đoạn `[1, max(A)]`, kiểm tra `sum(a[i] / mid) >= k`.',
      'Bước 3: Nếu thỏa mãn thì ghi nhận `ans = mid` và thử tăng `lo = mid + 1`, ngược lại giảm `hi = mid - 1`.'
    ]
  },
  dp_1d_knapsack: {
    statement: 'Có N đồ vật, vật thứ i có trọng lượng w_i và giá trị v_i. Cái túi chịu được trọng lượng tối đa W. Tìm tổng giá trị lớn nhất chọn được (mỗi vật chọn tối đa 1 lần).',
    sampleInput: '3 8\n3 30\n4 50\n5 60\n',
    sampleOutput: '90\n',
    solutionCode: `#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n, wMax;
    if (cin >> n >> wMax) {
        vector<long long> dp(wMax + 1, 0);
        for (int i = 0; i < n; ++i) {
            int w;
            long long v;
            cin >> w >> v;
            for (int j = wMax; j >= w; --j) {
                dp[j] = max(dp[j], dp[j - w] + v);
            }
        }
        cout << dp[wMax] << "\\n";
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Gọi `dp[j]` là tổng giá trị lớn nhất khi dùng trọng lượng tối đa `j`.',
      'Bước 2: Với Cái túi 0/1 (mỗi vật chọn tối đa 1 lần), duyệt `j` ngược từ `wMax` xuống `w` để trạng thái `dp[j - w]` vẫn là của bước trước.',
      'Bước 3: Kết quả tối ưu nằm tại `dp[wMax]`.'
    ]
  },
  dp_lis_lcs_grid: {
    statement: 'Cho mảng N số nguyên A_1..A_N. Tìm độ dài dãy con tăng nghiêm ngặt dài nhất (LIS) trong thời gian O(N log N).',
    sampleInput: '6\n10 9 2 5 3 7\n',
    sampleOutput: '3\n',
    solutionCode: `#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (cin >> n) {
        vector<long long> tails;
        for (int i = 0; i < n; ++i) {
            long long x;
            cin >> x;
            auto it = lower_bound(tails.begin(), tails.end(), x);
            if (it == tails.end()) tails.push_back(x);
            else *it = x;
        }
        cout << tails.size() << "\\n";
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Duy trì mảng `tails` trong đó `tails[k]` là phần tử kết thúc nhỏ nhất của một dãy con tăng độ dài `k + 1`.',
      'Bước 2: Với mỗi `x`, dùng `lower_bound` tìm vị trí đầu tiên `>= x` trong `tails` để thay thế hoặc nối vào cuối.',
      'Bước 3: Kích thước `tails.size()` sau khi duyệt hết mảng chính là độ dài LIS.'
    ]
  },
  dp_advanced: {
    statement: 'Cho N công việc và N người (N <= 15), ma trận C[i][j] là chi phí giao việc i cho người j. Tìm tổng chi phí nhỏ nhất giao mỗi người đúng 1 việc bằng QHĐ Bitmask.',
    sampleInput: '3\n9 2 7\n6 4 3\n5 8 1\n',
    sampleOutput: '9\n',
    solutionCode: `#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (cin >> n) {
        vector<vector<int>> c(n, vector<int>(n));
        for (int i = 0; i < n; ++i)
            for (int j = 0; j < n; ++j)
                cin >> c[i][j];
        int totalMasks = 1 << n;
        const int INF = 1e9;
        vector<int> dp(totalMasks, INF);
        dp[0] = 0;
        for (int mask = 0; mask < totalMasks; ++mask) {
            int i = __builtin_popcount((unsigned int)mask);
            if (i >= n) continue;
            for (int j = 0; j < n; ++j) {
                if (!((mask >> j) & 1)) {
                    int nextMask = mask | (1 << j);
                    dp[nextMask] = min(dp[nextMask], dp[mask] + c[i][j]);
                }
            }
        }
        cout << dp[totalMasks - 1] << "\\n";
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Trạng thái `dp[mask]` lưu chi phí nhỏ nhất khi đã phân công tập người tương ứng với các bit 1 trong `mask`.',
      'Bước 2: Số công việc đã giao chính là `i = __builtin_popcount(mask)`.',
      'Bước 3: Chuyển trạng thái bằng cách thử giao việc `i` cho người `j` chưa có việc (`!((mask >> j) & 1)`).'
    ]
  },
  graph_traversal_topo: {
    statement: 'Cho đồ thị vô hướng N đỉnh, M cạnh. Hãy đếm số thành phần liên thông của đồ thị bằng thuật toán DFS hoặc BFS.',
    sampleInput: '5 3\n1 2\n2 3\n4 5\n',
    sampleOutput: '2\n',
    solutionCode: `#include <iostream>
#include <vector>
using namespace std;

void dfs(int u, const vector<vector<int>> &adj, vector<bool> &vis) {
    vis[u] = true;
    for (int v : adj[u]) {
        if (!vis[v]) dfs(v, adj, vis);
    }
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n, m;
    if (cin >> n >> m) {
        vector<vector<int>> adj(n + 1);
        for (int i = 0; i < m; ++i) {
            int u, v;
            cin >> u >> v;
            adj[u].push_back(v);
            adj[v].push_back(u);
        }
        vector<bool> vis(n + 1, false);
        int components = 0;
        for (int i = 1; i <= n; ++i) {
            if (!vis[i]) {
                components++;
                dfs(i, adj, vis);
            }
        }
        cout << components << "\\n";
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Biểu diễn đồ thị bằng danh sách kề `vector<vector<int>> adj(n + 1)`.',
      'Bước 2: Duyệt các đỉnh từ 1 đến N, mỗi khi gặp đỉnh `i` chưa thăm (`!vis[i]`), tăng biến đếm thành phần liên thông.',
      'Bước 3: Gọi `dfs(i)` để đánh dấu toàn bộ các đỉnh cùng thành phần liên thông với `i`.'
    ]
  },
  graph_shortest_paths: {
    statement: 'Cho đồ thị có trọng số không âm gồm N đỉnh, M cạnh. Tìm khoảng cách ngắn nhất từ đỉnh 1 tới đỉnh N bằng thuật toán Dijkstra.',
    sampleInput: '4 4\n1 2 4\n1 3 1\n3 2 2\n2 4 5\n',
    sampleOutput: '8\n',
    solutionCode: `#include <iostream>
#include <vector>
#include <queue>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n, m;
    if (cin >> n >> m) {
        vector<vector<pair<int, long long>>> adj(n + 1);
        for (int i = 0; i < m; ++i) {
            int u, v;
            long long w;
            cin >> u >> v >> w;
            adj[u].push_back({v, w});
            adj[v].push_back({u, w});
        }
        const long long INF = (1LL << 60);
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
        cout << (dist[n] >= INF ? -1 : dist[n]) << "\\n";
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Dùng Min-Heap `priority_queue` lưu cặp `{khoảng_cách, đỉnh}` để luôn mở rộng đỉnh có `dist[u]` nhỏ nhất.',
      'Bước 2: Bỏ qua các bản ghi cũ trong heap bằng kiểm tra `if (d > dist[u]) continue;`.',
      'Bước 3: Thực hiện phép nới lỏng cạnh (relaxation) `dist[v] = min(dist[v], dist[u] + w)`.'
    ]
  },
  graph_dsu_mst: {
    statement: 'Cho đồ thị vô hướng liên thông có trọng số N đỉnh, M cạnh. Tìm tổng trọng số của Cây khung nhỏ nhất (Minimum Spanning Tree) bằng thuật toán Kruskal + DSU.',
    sampleInput: '4 5\n1 2 1\n2 3 4\n1 3 3\n3 4 2\n2 4 5\n',
    sampleOutput: '6\n',
    solutionCode: `#include <iostream>
#include <vector>
#include <algorithm>
#include <numeric>
using namespace std;

struct Edge {
    int u, v;
    long long w;
};

struct DSU {
    vector<int> p;
    DSU(int n) : p(n + 1) { iota(p.begin(), p.end(), 0); }
    int find(int x) { return p[x] == x ? x : p[x] = find(p[x]); }
    bool unite(int a, int b) {
        a = find(a); b = find(b);
        if (a == b) return false;
        p[b] = a;
        return true;
    }
};

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n, m;
    if (cin >> n >> m) {
        vector<Edge> edges(m);
        for (int i = 0; i < m; ++i) cin >> edges[i].u >> edges[i].v >> edges[i].w;
        sort(edges.begin(), edges.end(), [](const Edge &a, const Edge &b) {
            return a.w < b.w;
        });
        DSU dsu(n);
        long long mstWeight = 0;
        for (const auto &e : edges) {
            if (dsu.unite(e.u, e.v)) {
                mstWeight += e.w;
            }
        }
        cout << mstWeight << "\\n";
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Sắp xếp toàn bộ các cạnh theo trọng số `w` tăng dần.',
      'Bước 2: Dùng cấu trúc DSU có nén đường đi (`p[x] = find(p[x])`) để kiểm tra hai đỉnh `u, v` đã cùng thành phần liên thông chưa.',
      'Bước 3: Nếu khác thành phần liên thông thì thêm cạnh vào cây khung và gộp hai tập hợp.'
    ]
  },
  trees_diameter_dp: {
    statement: 'Cho một cây gồm N đỉnh (gốc tại đỉnh 1) và N - 1 cạnh. Hãy tính kích thước cây con (subtree size) của từng đỉnh từ 1 đến N bằng DFS.',
    sampleInput: '4\n1 2\n1 3\n2 4\n',
    sampleOutput: '4 2 1 1\n',
    solutionCode: `#include <iostream>
#include <vector>
using namespace std;

void dfsTree(int u, int p, const vector<vector<int>> &adj, vector<int> &sz) {
    sz[u] = 1;
    for (int v : adj[u]) {
        if (v == p) continue;
        dfsTree(v, u, adj, sz);
        sz[u] += sz[v];
    }
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (cin >> n) {
        vector<vector<int>> adj(n + 1);
        for (int i = 0; i < n - 1; ++i) {
            int u, v;
            cin >> u >> v;
            adj[u].push_back(v);
            adj[v].push_back(u);
        }
        vector<int> sz(n + 1, 0);
        dfsTree(1, 0, adj, sz);
        for (int i = 1; i <= n; ++i) {
            cout << sz[i] << (i == n ? "\\n" : " ");
        }
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Trên cây, khi duyệt DFS từ đỉnh `u` sang các đỉnh kề `v`, ta chỉ cần truyền thêm đỉnh cha `p` và bỏ qua `v == p` (không cần mảng `visited`).',
      'Bước 2: Khởi tạo `sz[u] = 1` (tính chính đỉnh `u`), sau đó gọi đệ quy xuống các con `v`.',
      'Bước 3: Cộng dồn `sz[u] += sz[v]` khi quay lui từ các cây con lên.'
    ]
  },
  ds_range_queries: {
    statement: 'Cho mảng N số nguyên và Q thao tác gồm: (1 i v) cộng v vào phần tử thứ i; (2 l r) tính tổng đoạn [l, r] bằng cây Fenwick (BIT).',
    sampleInput: '5 3\n1 2 3 4 5\n2 1 3\n1 2 10\n2 1 3\n',
    sampleOutput: '6\n16\n',
    solutionCode: `#include <iostream>
#include <vector>
using namespace std;

struct Fenwick {
    int n;
    vector<long long> bit;
    Fenwick(int n) : n(n), bit(n + 1, 0) {}
    void add(int idx, long long val) {
        for (; idx <= n; idx += idx & -idx) bit[idx] += val;
    }
    long long sum(int idx) const {
        long long res = 0;
        for (; idx > 0; idx -= idx & -idx) res += bit[idx];
        return res;
    }
    long long rangeSum(int l, int r) const { return sum(r) - sum(l - 1); }
};

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n, q;
    if (cin >> n >> q) {
        Fenwick ft(n);
        for (int i = 1; i <= n; ++i) {
            long long x;
            cin >> x;
            ft.add(i, x);
        }
        while (q--) {
            int type;
            cin >> type;
            if (type == 1) {
                int i; long long v;
                cin >> i >> v;
                ft.add(i, v);
            } else {
                int l, r;
                cin >> l >> r;
                cout << ft.rangeSum(l, r) << "\\n";
            }
        }
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Phép toán `idx & -idx` trích xuất bit 1 thấp nhất của chỉ số `idx`.',
      'Bước 2: Hàm `add(idx, val)` cập nhật các nút quản lý `idx` bằng cách nhảy `idx += idx & -idx` trong O(log N).',
      'Bước 3: Hàm `sum(idx)` tính tổng tiền tố `[1..idx]` bằng cách nhảy `idx -= idx & -idx` trong O(log N).'
    ]
  },
  tree_lca: {
    statement: 'Cho cây N đỉnh có gốc tại 1. Hãy tiền xử lý bảng nhảy nhị phân up[u][j] để tìm tổ tiên thứ K của đỉnh U trong thời gian O(log N).',
    sampleInput: '4 1\n1 1 2\n4 2\n',
    sampleOutput: '1\n',
    solutionCode: `#include <iostream>
#include <vector>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n, q;
    if (cin >> n >> q) {
        const int LOG = 18;
        vector<vector<int>> up(n + 1, vector<int>(LOG, 1));
        for (int i = 2; i <= n; ++i) {
            cin >> up[i][0];
        }
        for (int j = 1; j < LOG; ++j) {
            for (int i = 1; i <= n; ++i) {
                up[i][j] = up[up[i][j - 1]][j - 1];
            }
        }
        while (q--) {
            int u, k;
            cin >> u >> k;
            for (int j = 0; j < LOG; ++j) {
                if ((k >> j) & 1) u = up[u][j];
            }
            cout << u << "\\n";
        }
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Đặt `up[u][0]` là cha trực tiếp của `u`, và `up[u][j] = up[up[u][j-1]][j-1]` là tổ tiên thứ 2^j của `u`.',
      'Bước 2: Phân tích bước nhảy `k` thành tổng các lũy thừa của 2.',
      'Bước 3: Với mỗi bit `j` bật trong `k`, nhảy `u = up[u][j]`.'
    ]
  },
  string_hash_kmp_trie: {
    statement: 'Cho xâu S và mẫu P. Hãy tìm số lần xuất hiện của mẫu P trong xâu S bằng thuật toán KMP (hàm tiền tố pi) trong thời gian O(|S| + |P|).',
    sampleInput: 'ABABABA\nABA\n',
    sampleOutput: '3\n',
    solutionCode: `#include <iostream>
#include <string>
#include <vector>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    string s, p;
    if (cin >> s >> p) {
        string t = p + "#" + s;
        int n = (int)t.size();
        vector<int> pi(n, 0);
        int matches = 0;
        for (int i = 1; i < n; ++i) {
            int j = pi[i - 1];
            while (j > 0 && t[i] != t[j]) j = pi[j - 1];
            if (t[i] == t[j]) j++;
            pi[i] = j;
            if (pi[i] == (int)p.size()) matches++;
        }
        cout << matches << "\\n";
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Ghép chuỗi `t = p + "#" + s` (với `#` không xuất hiện trong `p` và `s`).',
      'Bước 2: Tính mảng hàm tiền tố `pi[i]` (độ dài tiền tố dài nhất của `t[0..i]` trùng với hậu tố của nó) trong O(|t|).',
      'Bước 3: Mọi vị trí `i` có `pi[i] == p.size()` tương ứng với một lần xuất hiện của `p` trong `s`.'
    ]
  },
  cp_contest_mastery: {
    statement: 'Minh họa cấu trúc hàm giải theo từng Subtask (Subtask 1: N <= 2000 dùng O(N^2); Subtask 2: N <= 200000 dùng O(N)) để tối đa hóa điểm thành phần trong phòng thi.',
    sampleInput: '5\n1 2 3 4 5\n',
    sampleOutput: '15\n',
    solutionCode: `#include <iostream>
#include <vector>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int n;
    if (cin >> n) {
        long long sum = 0;
        for (int i = 0; i < n; ++i) {
            long long x;
            cin >> x;
            sum += x;
        }
        cout << sum << "\\n";
    }
    return 0;
}
`,
    explanationSteps: [
      'Bước 1: Đọc kỹ bảng phân bố điểm Subtask trong đề thi trước khi bắt đầu code.',
      'Bước 2: Viết hàm giải Subtask nhỏ (brute-force chắc chắn đúng) để lấy điểm nền và dùng làm bộ chấm đối chứng (stress test).',
      'Bước 3: Nâng cấp lên thuật toán tối ưu cho Subtask lớn sau khi đã đối chiếu kết quả trên các test nhỏ.'
    ]
  }
};

function makeLesson({
  id,
  stageId,
  week,
  stageOrder,
  title,
  priority = 'MUST',
  difficulty = 2,
  estimatedMinutes = 75,
  prerequisiteIds = [],
  newSkill,
  reviewSkills = [],
  problemIds = [],
  completionType = 'solve',
  customNote = ''
}) {
  const tpl = CATEGORY_WORKED_TEMPLATES[newSkill] || CATEGORY_WORKED_TEMPLATES.divisors_primes_sqrt;
  return {
    id,
    stageId,
    week,
    stageOrder,
    title,
    priority,
    difficulty,
    estimatedMinutes,
    prerequisiteIds,
    newSkills: newSkill ? [newSkill] : [],
    reviewSkills,
    problemIds,
    completionType,
    reviewStatus: 'needs_admin_review',
    theoryNote: `### ${title}
${customNote || `Bài học trọng tâm rèn luyện kỹ năng **\`${newSkill}\`** kết hợp ôn tập **${reviewSkills.map(s => `\`${s}\``).join(', ')}**.`}

\`\`\`cpp
${tpl.solutionCode.trim()}
\`\`\``,
    workedExample: {
      statement: tpl.statement,
      sampleInput: tpl.sampleInput,
      sampleOutput: tpl.sampleOutput,
      solutionCode: tpl.solutionCode,
      explanationSteps: tpl.explanationSteps,
      reviewStatus: 'needs_admin_review'
    },
    hints: [
      `Xác định giới hạn dữ liệu đầu vào để chọn cấu trúc dữ liệu và kiểu số nguyên (\`long long\`) phù hợp cho kỹ năng \`${newSkill}\`.`,
      `Áp dụng mẫu thuật toán chuẩn trong phần Ví dụ có lời giải và kiểm tra các trường hợp biên ($N = 1$, giá trị nhỏ nhất/lớn nhất).`,
      `Đối chiếu độ phức tạp thời gian và bộ nhớ trước khi nộp bài.`
    ]
  };
}

const STAGES_2_TO_9_LESSONS_SEED = [
  // ==========================================================================
  // STAGE 2: Number Theory & Basic Math (Weeks 4–7 | 24 Lessons: L2_01..L2_24)
  // ==========================================================================
  makeLesson({ id: 'L2_01', stageId: 'stage-2', week: 4, stageOrder: 1, title: 'Tính chất chia hết, đồng dư thức cơ bản & chu kỳ số dư', priority: 'MUST', difficulty: 2, estimatedMinutes: 60, prerequisiteIds: ['L1_24'], newSkill: 'divisors_primes_sqrt', reviewSkills: ['arithmetic_mod_cast', 'branch_logic'], problemIds: ['RM_MOD_CYCLE', 'RM_S2_LAST_DIGIT_POW'] }),
  makeLesson({ id: 'L2_02', stageId: 'stage-2', week: 4, stageOrder: 2, title: 'Liệt kê và đếm ước số trong O(sqrt N)', priority: 'MUST', difficulty: 2, estimatedMinutes: 75, prerequisiteIds: ['L2_01'], newSkill: 'divisors_primes_sqrt', reviewSkills: ['loops_basic', 'int_types_overflow'], problemIds: ['RM_DIVISORS', 'RM_DIVISOR_PAIR'] }),
  makeLesson({ id: 'L2_03', stageId: 'stage-2', week: 4, stageOrder: 3, title: 'Tổng các ước số & Số hoàn hảo trong O(sqrt N)', priority: 'MUST', difficulty: 2, estimatedMinutes: 60, prerequisiteIds: ['L2_02'], newSkill: 'divisors_primes_sqrt', reviewSkills: ['divisors_primes_sqrt', 'functions_ref'], problemIds: ['RM_PERFECT', 'RM_S2_DEFICIENT_ABUNDANT'] }),
  makeLesson({ id: 'L2_04', stageId: 'stage-2', week: 4, stageOrder: 4, title: 'Ước chung lớn nhất (GCD) & Thuật toán Euclid O(log(min(a,b)))', priority: 'MUST', difficulty: 2, estimatedMinutes: 75, prerequisiteIds: ['L2_03'], newSkill: 'gcd_lcm', reviewSkills: ['loops_basic', 'functions_ref'], problemIds: ['RM_GCD_ARR', 'RM_S2_MAX_GCD_REMOVE_ONE'] }),
  makeLesson({ id: 'L2_05', stageId: 'stage-2', week: 4, stageOrder: 5, title: 'Bội chung nhỏ nhất (LCM) & Kỹ thuật nhân chống tràn a / gcd(a,b) * b', priority: 'MUST', difficulty: 2, estimatedMinutes: 60, prerequisiteIds: ['L2_04'], newSkill: 'gcd_lcm', reviewSkills: ['gcd_lcm', 'int_types_overflow'], problemIds: ['RM_LCM_SUM', 'RM_S2_LCM_RANGE_CAP'] }),
  makeLesson({ id: 'L2_06', stageId: 'stage-2', week: 4, stageOrder: 6, title: 'Kiểm tra số nguyên tố trong O(sqrt N)', priority: 'MUST', difficulty: 2, estimatedMinutes: 75, prerequisiteIds: ['L2_05'], newSkill: 'divisors_primes_sqrt', reviewSkills: ['divisors_primes_sqrt', 'functions_ref'], problemIds: ['RM_PRIME', 'RM_PRIME_NEAR'] }),
  makeLesson({ id: 'L2_07', stageId: 'stage-2', week: 4, stageOrder: 7, title: 'Sàng nguyên tố Eratosthenes O(N log log N)', priority: 'MUST', difficulty: 2, estimatedMinutes: 90, prerequisiteIds: ['L2_06'], newSkill: 'sieve_spf', reviewSkills: ['divisors_primes_sqrt', 'freq_array'], problemIds: ['RM_SIEVE_SEG', 'RM_PRIME_PALIN'] }),
  makeLesson({ id: 'L2_08', stageId: 'stage-2', week: 5, stageOrder: 8, title: 'Phân tích thừa số nguyên tố trong O(sqrt N)', priority: 'MUST', difficulty: 2, estimatedMinutes: 75, prerequisiteIds: ['L2_07'], newSkill: 'divisors_primes_sqrt', reviewSkills: ['divisors_primes_sqrt', 'loops_basic'], problemIds: ['RM_FACTORIZE', 'RM_S2_SQUARE_FREE_PART'] }),
  makeLesson({ id: 'L2_09', stageId: 'stage-2', week: 5, stageOrder: 9, title: 'Sàng ước nguyên tố nhỏ nhất (SPF Sieve) & Phân tích nhiều truy vấn O(log N)', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L2_08'], newSkill: 'sieve_spf', reviewSkills: ['sieve_spf', 'divisors_primes_sqrt'], problemIds: ['RM_SPF_QUERIES', 'RM_S2_SPF_DISTINCT_COUNT'] }),
  makeLesson({ id: 'L2_10', stageId: 'stage-2', week: 5, stageOrder: 10, title: 'Công thức tính số lượng ước và tổng ước từ phân tích nguyên tố', priority: 'MUST', difficulty: 3, estimatedMinutes: 75, prerequisiteIds: ['L2_09'], newSkill: 'sieve_spf', reviewSkills: ['sieve_spf', 'divisors_primes_sqrt'], problemIds: ['RM_DIVISOR_PAIR', 'RM_S2_PRODUCT_DIVISORS_MOD'] }),
  makeLesson({ id: 'L2_11', stageId: 'stage-2', week: 5, stageOrder: 11, title: 'Số học đồng dư (Modular Arithmetic): Cộng, trừ, nhân modulo M', priority: 'MUST', difficulty: 2, estimatedMinutes: 75, prerequisiteIds: ['L2_10'], newSkill: 'mod_binpow_inv', reviewSkills: ['arithmetic_mod_cast', 'int_types_overflow'], problemIds: ['RM_MOD_ARITH', 'RM_S2_MOD_POLY_EVAL'] }),
  makeLesson({ id: 'L2_12', stageId: 'stage-2', week: 5, stageOrder: 12, title: 'Lũy thừa nhị phân (Binary Exponentiation) a^b mod M trong O(log b)', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L2_11'], newSkill: 'mod_binpow_inv', reviewSkills: ['mod_binpow_inv', 'loops_basic'], problemIds: ['RM_BINPOW', 'RM_S2_POWER_TOWER_MOD'] }),
  makeLesson({ id: 'L2_13', stageId: 'stage-2', week: 5, stageOrder: 13, title: 'Nghịch đảo modulo với định lý Fermat nhỏ (a^(p-2) mod p)', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L2_12'], newSkill: 'mod_binpow_inv', reviewSkills: ['mod_binpow_inv', 'divisors_primes_sqrt'], problemIds: ['RM_MOD_INV', 'RM_S2_MOD_FRAC_SUM'] }),
  makeLesson({ id: 'L2_14', stageId: 'stage-2', week: 5, stageOrder: 14, title: 'Giai thừa và Tổ hợp C(n, k) mod p với mảng tiền xử lý', priority: 'NICE', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L2_13'], newSkill: 'mod_binpow_inv', reviewSkills: ['mod_binpow_inv', 'array_1d'], problemIds: ['RM_COMB_MOD', 'RM_S2_GRID_PATHS_MOD'] }),
  makeLesson({ id: 'L2_15', stageId: 'stage-2', week: 6, stageOrder: 15, title: 'Hệ cơ số (Number Bases): Chuyển đổi thập phân, nhị phân và cơ số B', priority: 'MUST', difficulty: 2, estimatedMinutes: 60, prerequisiteIds: ['L2_11'], newSkill: 'bitwise_masks', reviewSkills: ['loops_basic', 'string_char'], problemIds: ['RM_BASE_CONV', 'RM_S2_BASE_PALINDROME'] }),
  makeLesson({ id: 'L2_16', stageId: 'stage-2', week: 6, stageOrder: 16, title: 'Phép toán Bit cơ bản: AND (&), OR (|), XOR (^), NOT (~), <<, >>', priority: 'MUST', difficulty: 2, estimatedMinutes: 75, prerequisiteIds: ['L2_15'], newSkill: 'bitwise_masks', reviewSkills: ['bitwise_masks', 'branch_logic'], problemIds: ['RM_BIT_OPS', 'RM_S2_BIT_PAIR_HAMMING'] }),
  makeLesson({ id: 'L2_17', stageId: 'stage-2', week: 6, stageOrder: 17, title: 'Bitmask cơ bản: Bật/tắt/kiểm tra bit thứ k và __builtin_popcountll', priority: 'MUST', difficulty: 2, estimatedMinutes: 75, prerequisiteIds: ['L2_16'], newSkill: 'bitwise_masks', reviewSkills: ['bitwise_masks', 'int_types_overflow'], problemIds: ['RM_SINGLE_NUM', 'RM_S2_BITMASK_QUERIES'] }),
  makeLesson({ id: 'L2_18', stageId: 'stage-2', week: 6, stageOrder: 18, title: 'Căn bậc hai số nguyên an toàn (isqrt) & Bài toán số chính phương lớn', priority: 'MUST', difficulty: 2, estimatedMinutes: 60, prerequisiteIds: ['L2_02'], newSkill: 'divisors_primes_sqrt', reviewSkills: ['int_types_overflow', 'functions_ref'], problemIds: ['RM_SAFE_SQRT', 'RM_S2_COUNT_SQUARES_LR'] }),
  makeLesson({ id: 'L2_19', stageId: 'stage-2', week: 6, stageOrder: 19, title: 'Cấp số cộng, cấp số nhân & Công thức tổng đóng O(1)', priority: 'MUST', difficulty: 2, estimatedMinutes: 60, prerequisiteIds: ['L2_11'], newSkill: 'mod_binpow_inv', reviewSkills: ['mod_binpow_inv', 'int_types_overflow'], problemIds: ['RM_AP_SUM', 'RM_S2_GP_SUM_MOD'] }),
  makeLesson({ id: 'L2_20', stageId: 'stage-2', week: 6, stageOrder: 20, title: 'Bài toán chữ số nâng cao (Đếm chữ số, tổng chữ số trên đoạn cơ bản)', priority: 'NICE', difficulty: 2, estimatedMinutes: 75, prerequisiteIds: ['L2_19'], newSkill: 'divisors_primes_sqrt', reviewSkills: ['loops_basic', 'mod_binpow_inv'], problemIds: ['RM_DIGIT_COUNT', 'RM_S2_TRAILING_ZEROS_FACT'] }),
  makeLesson({ id: 'L2_21', stageId: 'stage-2', week: 7, stageOrder: 21, title: 'Hàm phi Euler phi(n) và Sàng Euler', priority: 'NICE', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L2_10'], newSkill: 'sieve_spf', reviewSkills: ['divisors_primes_sqrt', 'sieve_spf'], problemIds: ['RM_PHI_EULER', 'RM_S2_PHI_PREFIX_SUM'] }),
  makeLesson({ id: 'L2_22', stageId: 'stage-2', week: 7, stageOrder: 22, title: 'Thuật toán Euclid mở rộng (extgcd) & Phương trình ax + by = c', priority: 'NICE', difficulty: 4, estimatedMinutes: 90, prerequisiteIds: ['L2_04'], newSkill: 'gcd_lcm', reviewSkills: ['gcd_lcm', 'functions_ref'], problemIds: ['RM_EXT_GCD', 'RM_S2_LINEAR_CONGRUENCE'] }),
  makeLesson({ id: 'L2_23', stageId: 'stage-2', week: 7, stageOrder: 23, title: 'Bài học Kết hợp & Ôn tập trộn Stage 2: Số học + Mảng tần suất + Xâu', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L2_13', 'L2_17', 'L2_18', 'L2_19'], newSkill: 'sieve_spf', reviewSkills: ['sieve_spf', 'freq_array', 'string_char', 'gcd_lcm'], problemIds: ['RM_PRIME_FREQ_STR', 'RM_S2_MIXED_PRIME_CHAR'] }),
  makeLesson({ id: 'L2_24', stageId: 'stage-2', week: 7, stageOrder: 24, title: 'Checkpoint Stage 2: Kiểm tra tổng hợp Số học & Toán cơ bản', priority: 'MUST', difficulty: 3, estimatedMinutes: 120, prerequisiteIds: ['L2_23'], newSkill: 'mod_binpow_inv', reviewSkills: ['divisors_primes_sqrt', 'gcd_lcm', 'sieve_spf', 'mod_binpow_inv', 'bitwise_masks'], problemIds: ['RM_S2_CP1', 'RM_S2_CP2', 'RM_S2_CP3'] }),

  // ==========================================================================
  // STAGE 3: Ad-Hoc & Implementation (Weeks 6–9 + W13, W17 | 16 Lessons: L3_01..L3_16)
  // ==========================================================================
  makeLesson({ id: 'L3_01', stageId: 'stage-3', week: 6, stageOrder: 1, title: 'Mô phỏng từng bước (Step-by-Step Simulation) & Quản lý trạng thái', priority: 'MUST', difficulty: 2, estimatedMinutes: 75, prerequisiteIds: ['L1_24'], newSkill: 'adhoc_simulation', reviewSkills: ['loops_basic', 'array_1d'], problemIds: ['RM_ROBOT_SIM', 'RM_S3_ELEVATOR_SIM'] }),
  makeLesson({ id: 'L3_02', stageId: 'stage-3', week: 6, stageOrder: 2, title: 'Mô phỏng trò chơi & Vòng tròn (Clock / Modulo Cycle Simulation)', priority: 'MUST', difficulty: 2, estimatedMinutes: 75, prerequisiteIds: ['L3_01'], newSkill: 'adhoc_simulation', reviewSkills: ['divisors_primes_sqrt', 'array_1d'], problemIds: ['RM_JOSEPHUS_CYCLE', 'RM_TRAFFIC_LIGHT'] }),
  makeLesson({ id: 'L3_03', stageId: 'stage-3', week: 7, stageOrder: 3, title: 'Tìm quy luật dãy số & Rút gọn chu kỳ lớn (N <= 10^18)', priority: 'MUST', difficulty: 2, estimatedMinutes: 75, prerequisiteIds: ['L3_02'], newSkill: 'adhoc_invariants_constructive', reviewSkills: ['divisors_primes_sqrt', 'mod_binpow_inv'], problemIds: ['RM_CYCLE_FAST', 'RM_S3_PERIODIC_JUMP'] }),
  makeLesson({ id: 'L3_04', stageId: 'stage-3', week: 7, stageOrder: 4, title: 'Tính chẵn lẻ (Parity) & Đại lượng bất biến (Invariants)', priority: 'MUST', difficulty: 2, estimatedMinutes: 75, prerequisiteIds: ['L3_03'], newSkill: 'adhoc_invariants_constructive', reviewSkills: ['bitwise_masks', 'branch_logic'], problemIds: ['RM_PARITY_INVARIANT', 'RM_COIN_FLIP_INV'] }),
  makeLesson({ id: 'L3_05', stageId: 'stage-3', week: 7, stageOrder: 5, title: 'Bài toán Kiến tạo (Constructive) có duy nhất một kết quả hợp lệ', priority: 'MUST', difficulty: 3, estimatedMinutes: 75, prerequisiteIds: ['L3_04'], newSkill: 'adhoc_invariants_constructive', reviewSkills: ['array_1d', 'adhoc_invariants_constructive'], problemIds: ['RM_CONSTRUCT_PERM', 'RM_GRID_CONSTRUCT'] }),
  makeLesson({ id: 'L3_06', stageId: 'stage-3', week: 8, stageOrder: 6, title: 'Đếm bằng lập luận chia trường hợp & Phần bù (Complementary Counting)', priority: 'MUST', difficulty: 2, estimatedMinutes: 75, prerequisiteIds: ['L3_05'], newSkill: 'adhoc_invariants_constructive', reviewSkills: ['mod_binpow_inv', 'branch_logic'], problemIds: ['RM_COMPLEMENT_COUNT', 'RM_S3_COMPLEMENT_TRIPLES'] }),
  makeLesson({ id: 'L3_07', stageId: 'stage-3', week: 8, stageOrder: 7, title: 'Mô phỏng trên lưới 2D & Mảng hướng di chuyển dx[], dy[]', priority: 'MUST', difficulty: 2, estimatedMinutes: 90, prerequisiteIds: ['L3_06'], newSkill: 'adhoc_simulation', reviewSkills: ['array_2d', 'adhoc_simulation'], problemIds: ['RM_GRID_WALK', 'RM_S3_GRID_OBSTACLE_WALK'] }),
  makeLesson({ id: 'L3_08', stageId: 'stage-3', week: 8, stageOrder: 8, title: 'Xoay ma trận, Lật ma trận & Duyệt biên / xoắn ốc trên bảng 2D', priority: 'NICE', difficulty: 2, estimatedMinutes: 75, prerequisiteIds: ['L3_07'], newSkill: 'adhoc_simulation', reviewSkills: ['array_2d', 'loop_nested'], problemIds: ['RM_MATRIX_ROTATE', 'RM_SPIRAL_MATRIX'] }),
  makeLesson({ id: 'L3_09', stageId: 'stage-3', week: 8, stageOrder: 9, title: 'Giải đố xâu ký tự (String Puzzles): Chuẩn hóa, nén RLE & xoay xâu', priority: 'MUST', difficulty: 2, estimatedMinutes: 75, prerequisiteIds: ['L3_07'], newSkill: 'adhoc_simulation', reviewSkills: ['string_char', 'freq_array'], problemIds: ['RM_RLE_COMPRESS', 'RM_STRING_ROLL'] }),
  makeLesson({ id: 'L3_10', stageId: 'stage-3', week: 9, stageOrder: 10, title: 'Duyệt vét cạn (Brute Force) có nhánh cận sớm (Early Pruning)', priority: 'MUST', difficulty: 2, estimatedMinutes: 75, prerequisiteIds: ['L3_09'], newSkill: 'bruteforce_pruning', reviewSkills: ['loops_basic', 'divisors_primes_sqrt'], problemIds: ['RM_PRUNE_SUM', 'RM_SUBSET_PRUNE'] }),
  makeLesson({ id: 'L3_11', stageId: 'stage-3', week: 9, stageOrder: 11, title: 'Duyệt cố định một biến để giảm bậc độ phức tạp (O(N^3) -> O(N^2))', priority: 'MUST', difficulty: 3, estimatedMinutes: 75, prerequisiteIds: ['L3_10'], newSkill: 'bruteforce_pruning', reviewSkills: ['freq_array', 'bruteforce_pruning'], problemIds: ['RM_FIX_ONE_VAR', 'RM_S3_FIX_MIDDLE_TRIPLES'] }),
  makeLesson({ id: 'L3_12', stageId: 'stage-3', week: 9, stageOrder: 12, title: 'Xử lý thời gian, ngày tháng & Giao của hai đoạn thẳng [L1, R1], [L2, R2]', priority: 'MUST', difficulty: 2, estimatedMinutes: 60, prerequisiteIds: ['L3_11'], newSkill: 'adhoc_simulation', reviewSkills: ['branch_logic', 'arithmetic_mod_cast'], problemIds: ['RM_TIME_DIFF', 'RM_INTERVAL_INTERSECT'] }),
  makeLesson({ id: 'L3_13', stageId: 'stage-3', week: 9, stageOrder: 13, title: 'Bài học Kết hợp & Ôn tập trộn Stage 3: Mô phỏng + Số học + Lưới 2D', priority: 'MUST', difficulty: 3, estimatedMinutes: 75, prerequisiteIds: ['L3_12'], newSkill: 'adhoc_simulation', reviewSkills: ['adhoc_simulation', 'adhoc_invariants_constructive', 'gcd_lcm'], problemIds: ['RM_AD_HOC_MIXED', 'RM_S3_MIXED_GRID_GCD'] }),
  makeLesson({ id: 'L3_14', stageId: 'stage-3', week: 9, stageOrder: 14, title: 'Checkpoint Stage 3: Kiểm tra tổng hợp Ad-Hoc & Kỹ năng cài đặt', priority: 'MUST', difficulty: 3, estimatedMinutes: 105, prerequisiteIds: ['L3_13'], newSkill: 'bruteforce_pruning', reviewSkills: ['adhoc_simulation', 'adhoc_invariants_constructive', 'bruteforce_pruning'], problemIds: ['RM_S3_CP1', 'RM_S3_CP2', 'RM_S3_CP3'] }),
  makeLesson({ id: 'L3_15', stageId: 'stage-3', week: 13, stageOrder: 15, title: 'Ad-Hoc Xen kẽ (Stage 5): Bất biến nâng cao & Trò chơi suy luận với Sắp xếp', priority: 'MUST', difficulty: 3, estimatedMinutes: 75, prerequisiteIds: ['L3_14', 'L4_20'], newSkill: 'adhoc_invariants_constructive', reviewSkills: ['adhoc_invariants_constructive', 'stl_sort_cmp'], problemIds: ['RM_PARITY_INVARIANT', 'RM_S3_PARITY_EQUALIZE'] }),
  makeLesson({ id: 'L3_16', stageId: 'stage-3', week: 17, stageOrder: 16, title: 'Ad-Hoc Xen kẽ (Stage 6): Kiến tạo mảng & Ma trận thỏa mãn ràng buộc', priority: 'NICE', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L3_15', 'L5_22'], newSkill: 'adhoc_invariants_constructive', reviewSkills: ['adhoc_invariants_constructive', 'prefix_diff_arrays'], problemIds: ['RM_GRID_CONSTRUCT', 'RM_S3_CONSTRUCT_SUM_MATRIX'] }),

  // ==========================================================================
  // STAGE 4: STL & Basic Data Structures (Weeks 8–11 | 20 Lessons: L4_01..L4_20)
  // ==========================================================================
  makeLesson({ id: 'L4_01', stageId: 'stage-4', week: 8, stageOrder: 1, title: 'std::vector: Mảng động, push_back, resize và duyệt mảng an toàn', priority: 'MUST', difficulty: 1, estimatedMinutes: 60, prerequisiteIds: ['L2_24'], newSkill: 'stl_vector_pair', reviewSkills: ['array_1d', 'functions_ref'], problemIds: ['RM_VEC_CUSTOM_SORT', 'RM_S4_VECTOR_PARTITION_MERGE'] }),
  makeLesson({ id: 'L4_02', stageId: 'stage-4', week: 8, stageOrder: 2, title: 'std::pair và std::tuple: Lưu trữ cặp tọa độ, khoảng và thứ tự từ điển', priority: 'MUST', difficulty: 2, estimatedMinutes: 60, prerequisiteIds: ['L4_01'], newSkill: 'stl_vector_pair', reviewSkills: ['struct_records', 'stl_vector_pair'], problemIds: ['RM_PAIR_SORT_COORDS', 'RM_S4_INTERVAL_PAIR_MERGE'] }),
  makeLesson({ id: 'L4_03', stageId: 'stage-4', week: 8, stageOrder: 3, title: 'std::sort cơ bản: Sắp xếp tăng/giảm dần trong O(N log N) & tìm trung vị', priority: 'MUST', difficulty: 2, estimatedMinutes: 60, prerequisiteIds: ['L4_02'], newSkill: 'stl_sort_cmp', reviewSkills: ['stl_vector_pair', 'array_1d'], problemIds: ['RM_SORT_MEDIAN_DIFF', 'RM_S4_SORT_MIN_GAP_COST'] }),
  makeLesson({ id: 'L4_04', stageId: 'stage-4', week: 9, stageOrder: 4, title: 'Sắp xếp với hàm so sánh tùy chỉnh (Comparator Sort) cho struct & pair', priority: 'MUST', difficulty: 2, estimatedMinutes: 90, prerequisiteIds: ['L4_03'], newSkill: 'stl_sort_cmp', reviewSkills: ['struct_records', 'stl_vector_pair'], problemIds: ['RM_STRUCT_LEADERBOARD', 'RM_INTERVAL_MERGE_BASIC'] }),
  makeLesson({ id: 'L4_05', stageId: 'stage-4', week: 9, stageOrder: 5, title: 'Tìm kiếm nhị phân trên mảng đã sắp xếp (binary_search, cài đặt tay)', priority: 'MUST', difficulty: 2, estimatedMinutes: 75, prerequisiteIds: ['L4_04'], newSkill: 'bsearch_bounds_compress', reviewSkills: ['stl_sort_cmp', 'loops_basic'], problemIds: ['RM_BSEARCH_COUNT_RANGE', 'RM_S4_BSEARCH_PAIR_LEQ'] }),
  makeLesson({ id: 'L4_06', stageId: 'stage-4', week: 9, stageOrder: 6, title: 'std::lower_bound & std::upper_bound: Truy vấn phần tử >= X, > X và đếm đoạn', priority: 'MUST', difficulty: 2, estimatedMinutes: 90, prerequisiteIds: ['L4_05'], newSkill: 'bsearch_bounds_compress', reviewSkills: ['bsearch_bounds_compress', 'stl_vector_pair'], problemIds: ['RM_LOWER_BOUND_QUERY', 'RM_CLOSEST_PAIR_DIFF'] }),
  makeLesson({ id: 'L4_07', stageId: 'stage-4', week: 10, stageOrder: 7, title: 'Iterator, std::unique + erase và Kỹ thuật Rời rạc hóa (Coordinate Compression)', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L4_06'], newSkill: 'bsearch_bounds_compress', reviewSkills: ['bsearch_bounds_compress', 'freq_array'], problemIds: ['RM_COORD_COMPRESS_RANKS', 'RM_S4_COORD_COMPRESS_FREQ'] }),
  makeLesson({ id: 'L4_08', stageId: 'stage-4', week: 10, stageOrder: 8, title: 'std::set: Tập hợp phần tử phân biệt tự sắp xếp & truy vấn lower_bound', priority: 'MUST', difficulty: 2, estimatedMinutes: 75, prerequisiteIds: ['L4_06'], newSkill: 'stl_set_map', reviewSkills: ['bsearch_bounds_compress', 'freq_array'], problemIds: ['RM_SET_DISTINCT_WINDOW', 'RM_S4_SET_NEAREST_QUERY'] }),
  makeLesson({ id: 'L4_09', stageId: 'stage-4', week: 10, stageOrder: 9, title: 'std::multiset: Tập hợp đa phần tử & Lưu ý xóa 1 phần tử ms.erase(ms.find(x))', priority: 'MUST', difficulty: 3, estimatedMinutes: 75, prerequisiteIds: ['L4_08'], newSkill: 'stl_set_map', reviewSkills: ['stl_set_map', 'bsearch_bounds_compress'], problemIds: ['RM_MULTISET_STREAM_MINMAX', 'RM_S4_MULTISET_ERASE_ONE'] }),
  makeLesson({ id: 'L4_10', stageId: 'stage-4', week: 10, stageOrder: 10, title: 'std::map: Bảng ánh xạ Key -> Value và đếm tần suất số lớn (10^18)', priority: 'MUST', difficulty: 2, estimatedMinutes: 75, prerequisiteIds: ['L4_08'], newSkill: 'stl_set_map', reviewSkills: ['freq_array', 'stl_vector_pair'], problemIds: ['RM_MAP_PAIR_SUM', 'RM_S4_MAP_LARGE_FREQ'] }),
  makeLesson({ id: 'L4_11', stageId: 'stage-4', week: 10, stageOrder: 11, title: 'std::unordered_map: Bảng băm O(1) trung bình, nguy cơ va chạm & reserve', priority: 'MUST', difficulty: 2, estimatedMinutes: 45, prerequisiteIds: ['L4_10'], newSkill: 'stl_set_map', reviewSkills: ['stl_set_map', 'cpp_io'], problemIds: ['RM_MAP_SUBARRAY_SUM0', 'RM_MAP_ANAGRAM_GROUPS'] }),
  makeLesson({ id: 'L4_12', stageId: 'stage-4', week: 10, stageOrder: 12, title: 'std::stack: Ngăn xếp LIFO, kiểm tra dãy ngoặc đúng & mô phỏng hoàn tác', priority: 'MUST', difficulty: 2, estimatedMinutes: 75, prerequisiteIds: ['L4_01'], newSkill: 'stl_stack_queue_deque', reviewSkills: ['string_char', 'stl_vector_pair'], problemIds: ['RM_VALID_BRACKETS_EXT', 'RM_NGE_BASIC'] }),
  makeLesson({ id: 'L4_13', stageId: 'stage-4', week: 10, stageOrder: 13, title: 'std::queue: Hàng đợi FIFO & Mô phỏng xử lý theo lượt', priority: 'MUST', difficulty: 2, estimatedMinutes: 60, prerequisiteIds: ['L4_12'], newSkill: 'stl_stack_queue_deque', reviewSkills: ['adhoc_simulation', 'stl_stack_queue_deque'], problemIds: ['RM_QUEUE_ROUND_ROBIN', 'RM_S4_QUEUE_TICKET_SIM'] }),
  makeLesson({ id: 'L4_14', stageId: 'stage-4', week: 10, stageOrder: 14, title: 'std::deque: Hàng đợi hai đầu (Double-ended Queue)', priority: 'MUST', difficulty: 2, estimatedMinutes: 75, prerequisiteIds: ['L4_13'], newSkill: 'stl_stack_queue_deque', reviewSkills: ['stl_stack_queue_deque', 'array_1d'], problemIds: ['RM_SLIDING_WINDOW_MIN_DEQUE', 'RM_S4_DEQUE_WINDOW_MAX'] }),
  makeLesson({ id: 'L4_15', stageId: 'stage-4', week: 11, stageOrder: 15, title: 'std::priority_queue: Hàng đợi ưu tiên (Max-Heap & Min-Heap greater<T>)', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L4_14'], newSkill: 'stl_pq', reviewSkills: ['stl_sort_cmp', 'stl_vector_pair'], problemIds: ['RM_MIN_CONNECT_ROPES', 'RM_S4_PQ_HALVE_MAX'] }),
  makeLesson({ id: 'L4_16', stageId: 'stage-4', week: 11, stageOrder: 16, title: 'Các hàm xử lý std::string nâng cao (substr, find, stringstream, stoll)', priority: 'NICE', difficulty: 2, estimatedMinutes: 75, prerequisiteIds: ['L4_01'], newSkill: 'string_char', reviewSkills: ['string_char', 'adhoc_simulation'], problemIds: ['RM_KTH_LARGEST_STREAM', 'RM_S4_STRINGSTREAM_CSV'] }),
  makeLesson({ id: 'L4_17', stageId: 'stage-4', week: 11, stageOrder: 17, title: 'Sinh hoán vị kế tiếp với std::next_permutation', priority: 'MUST', difficulty: 2, estimatedMinutes: 60, prerequisiteIds: ['L4_03'], newSkill: 'stl_sort_cmp', reviewSkills: ['stl_sort_cmp', 'bruteforce_pruning'], problemIds: ['RM_NEXT_PERMUTATION_KTH', 'RM_S4_NEXT_PERM_K_STEPS'] }),
  makeLesson({ id: 'L4_18', stageId: 'stage-4', week: 11, stageOrder: 18, title: 'std::bitset: Mảng bit tĩnh tốc độ cao O(N/64)', priority: 'NICE', difficulty: 3, estimatedMinutes: 75, prerequisiteIds: ['L4_01', 'L2_17'], newSkill: 'bitwise_masks', reviewSkills: ['bitwise_masks', 'sieve_spf'], problemIds: ['RM_BITSET_SUBSET_SUM', 'RM_S4_BITSET_COMMON_FRIENDS'] }),
  makeLesson({ id: 'L4_19', stageId: 'stage-4', week: 11, stageOrder: 19, title: 'Bài học Kết hợp & Ôn tập trộn Stage 4: Phối hợp map + set + priority_queue + Số học', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L4_07', 'L4_09', 'L4_11', 'L4_15', 'L4_17'], newSkill: 'stl_set_map', reviewSkills: ['stl_set_map', 'stl_pq', 'bsearch_bounds_compress', 'sieve_spf'], problemIds: ['RM_S4_CAPSTONE_STOCKS', 'RM_S4_CAPSTONE_PRIME_ORDERS'] }),
  makeLesson({ id: 'L4_20', stageId: 'stage-4', week: 11, stageOrder: 20, title: 'Checkpoint Stage 4: Kiểm tra tổng hợp STL & Cấu trúc dữ liệu cơ bản', priority: 'MUST', difficulty: 3, estimatedMinutes: 120, prerequisiteIds: ['L4_19'], newSkill: 'stl_pq', reviewSkills: ['stl_vector_pair', 'stl_sort_cmp', 'bsearch_bounds_compress', 'stl_set_map', 'stl_stack_queue_deque', 'stl_pq'], problemIds: ['RM_S4_CP1', 'RM_S4_CP2', 'RM_S4_CP3'] }),

  // ==========================================================================
  // STAGE 5: Core Techniques (Weeks 11–14 | 22 Lessons: L5_01..L5_22)
  // ==========================================================================
  makeLesson({ id: 'L5_01', stageId: 'stage-5', week: 11, stageOrder: 1, title: 'Mảng cộng dồn 1 chiều (1D Prefix Sums): Truy vấn tổng đoạn [L, R] trong O(1)', priority: 'MUST', difficulty: 2, estimatedMinutes: 75, prerequisiteIds: ['L4_20'], newSkill: 'prefix_diff_arrays', reviewSkills: ['array_1d', 'int_types_overflow'], problemIds: ['RM_S5_PREF1D', 'RM_S5_PREF_PRIME'] }),
  makeLesson({ id: 'L5_02', stageId: 'stage-5', week: 11, stageOrder: 2, title: 'Mảng cộng dồn kết hợp Đếm tần suất / map (Đếm đoạn con có tổng bằng K hoặc chia hết cho K)', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L5_01'], newSkill: 'prefix_diff_arrays', reviewSkills: ['prefix_diff_arrays', 'stl_set_map', 'mod_binpow_inv'], problemIds: ['RM_S5_SUBSUMK', 'RM_S5_SUBMODK'] }),
  makeLesson({ id: 'L5_03', stageId: 'stage-5', week: 12, stageOrder: 3, title: 'Mảng cộng dồn 2 chiều (2D Prefix Sums): Truy vấn tổng hình chữ nhật con O(1)', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L5_01'], newSkill: 'prefix_diff_arrays', reviewSkills: ['array_2d', 'prefix_diff_arrays'], problemIds: ['RM_S5_PREF2D', 'RM_S5_MAXSQ_SUM'] }),
  makeLesson({ id: 'L5_04', stageId: 'stage-5', week: 12, stageOrder: 4, title: 'Mảng hiệu (Difference Array 1D): Cập nhật cộng đoạn [L, R] offline trong O(1)', priority: 'MUST', difficulty: 3, estimatedMinutes: 75, prerequisiteIds: ['L5_01'], newSkill: 'prefix_diff_arrays', reviewSkills: ['prefix_diff_arrays', 'stl_vector_pair'], problemIds: ['RM_S5_DIFF1D', 'RM_S5_DIFF_REORDER'] }),
  makeLesson({ id: 'L5_05', stageId: 'stage-5', week: 12, stageOrder: 5, title: 'Kỹ thuật Hai con trỏ (Two Pointers) cùng chiều và ngược chiều', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L4_20'], newSkill: 'two_pointers_window', reviewSkills: ['stl_sort_cmp', 'loops_basic'], problemIds: ['RM_TWOPOINTERS', 'RM_S5_TP_TRIPLET'] }),
  makeLesson({ id: 'L5_06', stageId: 'stage-5', week: 12, stageOrder: 6, title: 'Cửa sổ trượt (Sliding Window) kích thước cố định và kích thước biến thiên', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L5_05'], newSkill: 'two_pointers_window', reviewSkills: ['two_pointers_window', 'freq_array', 'stl_set_map'], problemIds: ['RM_S5_SW_FIXED', 'RM_S5_SW_KDIST'] }),
  makeLesson({ id: 'L5_07', stageId: 'stage-5', week: 12, stageOrder: 7, title: 'Ngăn xếp đơn điệu (Monotonic Stack): Tìm phần tử lớn hơn/nhỏ hơn gần nhất', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L4_12', 'L5_05'], newSkill: 'two_pointers_window', reviewSkills: ['stl_stack_queue_deque', 'stl_vector_pair'], problemIds: ['RM_S5_NGE_LEFT', 'RM_S5_HISTOGRAM'] }),
  makeLesson({ id: 'L5_08', stageId: 'stage-5', week: 12, stageOrder: 8, title: 'Hàng đợi đơn điệu (Monotonic Deque): Tìm Min/Max trên cửa sổ trượt kích thước K', priority: 'NICE', difficulty: 4, estimatedMinutes: 90, prerequisiteIds: ['L5_07', 'L4_14'], newSkill: 'two_pointers_window', reviewSkills: ['stl_stack_queue_deque', 'two_pointers_window'], problemIds: ['RM_S5_DEQUE_MAX', 'RM_S5_DEQUE_SUBSUM'] }),
  makeLesson({ id: 'L5_09', stageId: 'stage-5', week: 13, stageOrder: 9, title: 'Tham lam (Greedy) dựa trên Sắp xếp & Tối ưu chọn phần tử', priority: 'MUST', difficulty: 2, estimatedMinutes: 75, prerequisiteIds: ['L4_04', 'L5_01'], newSkill: 'greedy_techniques', reviewSkills: ['stl_sort_cmp', 'prefix_diff_arrays'], problemIds: ['RM_GREEDY', 'RM_S5_GREEDY_BOAT'] }),
  makeLesson({ id: 'L5_10', stageId: 'stage-5', week: 13, stageOrder: 10, title: 'Tham lam chọn đoạn (Activity Selection / Interval Scheduling)', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L5_09'], newSkill: 'greedy_techniques', reviewSkills: ['stl_sort_cmp', 'adhoc_simulation'], problemIds: ['RM_S5_ACT_SELECT', 'RM_S5_MIN_ARROWS'] }),
  makeLesson({ id: 'L5_11', stageId: 'stage-5', week: 13, stageOrder: 11, title: 'Lập luận đổi chỗ (Exchange Argument) & Tham lam với priority_queue', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L5_10', 'L4_15'], newSkill: 'greedy_techniques', reviewSkills: ['stl_pq', 'stl_sort_cmp'], problemIds: ['RM_S5_PQ_ROPES', 'RM_S5_EXCHANGE_DEADLINE'] }),
  makeLesson({ id: 'L5_12', stageId: 'stage-5', week: 13, stageOrder: 12, title: 'Đệ quy (Recursion): Tư duy bài toán con, điều kiện dừng & cây gọi hàm', priority: 'MUST', difficulty: 2, estimatedMinutes: 75, prerequisiteIds: ['L1_18', 'L4_20'], newSkill: 'recursion_backtrack', reviewSkills: ['functions_ref', 'mod_binpow_inv'], problemIds: ['RM_S5_REC_HANOI_CNT', 'RM_S5_REC_KTH_BIT'] }),
  makeLesson({ id: 'L5_13', stageId: 'stage-5', week: 13, stageOrder: 13, title: 'Quay lui (Backtracking) sinh tập con và dãy nhị phân độ dài N', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L5_12'], newSkill: 'recursion_backtrack', reviewSkills: ['recursion_backtrack', 'stl_vector_pair'], problemIds: ['RM_S5_BT_BIN_NO11', 'RM_S5_BT_SUBSET_SUM'] }),
  makeLesson({ id: 'L5_14', stageId: 'stage-5', week: 13, stageOrder: 14, title: 'Quay lui sinh hoán vị & Bài toán xếp hậu (N-Queens) có nhánh cận', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L5_13'], newSkill: 'recursion_backtrack', reviewSkills: ['recursion_backtrack', 'bruteforce_pruning'], problemIds: ['RM_S5_BT_NQUEENS', 'RM_S5_BT_TSP_SMALL'] }),
  makeLesson({ id: 'L5_15', stageId: 'stage-5', week: 14, stageOrder: 15, title: 'Duyệt mọi tập con bằng Bitmask (0 .. 2^N - 1) cho N <= 20', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L2_17', 'L5_13'], newSkill: 'recursion_backtrack', reviewSkills: ['bitwise_masks', 'recursion_backtrack'], problemIds: ['RM_S5_BIT_PART_DIFF', 'RM_S5_BIT_MAX_OR_TEAM'] }),
  makeLesson({ id: 'L5_16', stageId: 'stage-5', week: 14, stageOrder: 16, title: 'Tìm kiếm nhị phân trên tập kết quả (Binary Search on Answer) — Phần 1: Hàm check(x) đơn điệu', priority: 'MUST', difficulty: 3, estimatedMinutes: 105, prerequisiteIds: ['L4_06', 'L5_09'], newSkill: 'bsearch_on_answer', reviewSkills: ['bsearch_bounds_compress', 'greedy_techniques'], problemIds: ['RM_S5_BSA_WOOD', 'RM_S5_BSA_MACHINES'] }),
  makeLesson({ id: 'L5_17', stageId: 'stage-5', week: 14, stageOrder: 17, title: 'Tìm kiếm nhị phân trên tập kết quả — Phần 2: Bài toán Min-Max / Max-Min', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L5_16'], newSkill: 'bsearch_on_answer', reviewSkills: ['bsearch_on_answer', 'two_pointers_window'], problemIds: ['RM_S5_BSA_AGGRCOW', 'RM_S5_BSA_SPLIT_ARR'] }),
  makeLesson({ id: 'L5_18', stageId: 'stage-5', week: 14, stageOrder: 18, title: 'Chia để trị (Divide and Conquer) cơ bản', priority: 'NICE', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L5_12'], newSkill: 'recursion_backtrack', reviewSkills: ['recursion_backtrack', 'bsearch_bounds_compress'], problemIds: ['RM_S5_DC_INVERSION', 'RM_S5_DC_REVPAIRS'] }),
  makeLesson({ id: 'L5_19', stageId: 'stage-5', week: 14, stageOrder: 19, title: 'Kỹ thuật Gặp nhau ở giữa (Meet-in-the-Middle) cho N <= 40', priority: 'NICE', difficulty: 4, estimatedMinutes: 105, prerequisiteIds: ['L5_15', 'L4_06'], newSkill: 'recursion_backtrack', reviewSkills: ['bitwise_masks', 'bsearch_bounds_compress'], problemIds: ['RM_S5_MITM_COUNT', 'RM_S5_MITM_MAXMOD'] }),
  makeLesson({ id: 'L5_20', stageId: 'stage-5', week: 14, stageOrder: 20, title: 'Kỹ thuật Quét đường thẳng (Sweep Line / Sự kiện đóng mở đoạn)', priority: 'NICE', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L5_10'], newSkill: 'greedy_techniques', reviewSkills: ['stl_sort_cmp', 'prefix_diff_arrays'], problemIds: ['RM_S5_SWEEP_MAXOV', 'RM_S5_SWEEP_UNION'] }),
  makeLesson({ id: 'L5_21', stageId: 'stage-5', week: 14, stageOrder: 21, title: 'Đọc giới hạn đề bài (N, Time Limit) để chọn đúng thuật toán & Độ phức tạp', priority: 'MUST', difficulty: 2, estimatedMinutes: 45, prerequisiteIds: ['L5_17'], newSkill: 'bsearch_on_answer', reviewSkills: ['cpp_io', 'bsearch_on_answer'], problemIds: ['RM_S5_COMP_TWOSUM_K', 'RM_S5_COMP_MOD_TRIPLE'], completionType: 'read' }),
  makeLesson({ id: 'L5_22', stageId: 'stage-5', week: 14, stageOrder: 22, title: 'Bài học Kết hợp, Ôn tập trộn & Checkpoint Stage 5: Các kỹ thuật cốt lõi', priority: 'MUST', difficulty: 3, estimatedMinutes: 150, prerequisiteIds: ['L5_02', 'L5_03', 'L5_04', 'L5_06', 'L5_07', 'L5_11', 'L5_14', 'L5_15', 'L5_21'], newSkill: 'bsearch_on_answer', reviewSkills: ['prefix_diff_arrays', 'two_pointers_window', 'greedy_techniques', 'recursion_backtrack', 'bsearch_on_answer'], problemIds: ['RM_S5_CP_KTH_SUM', 'RM_S5_CP_WATER_FLOW', 'RM_S5_CP_MAX_RECT_K'] }),

  // ==========================================================================
  // STAGE 6: Dynamic Programming (Weeks 15–18 | 22 Lessons: L6_01..L6_22)
  // ==========================================================================
  makeLesson({ id: 'L6_01', stageId: 'stage-6', week: 15, stageOrder: 1, title: 'Tư duy Quy hoạch động: Đệ quy có nhớ (Top-Down) vs. Bảng phương án (Bottom-Up)', priority: 'MUST', difficulty: 2, estimatedMinutes: 90, prerequisiteIds: ['L5_22'], newSkill: 'dp_1d_knapsack', reviewSkills: ['recursion_backtrack', 'stl_vector_pair'], problemIds: ['RM_S6_TRIBONACCI', 'RM_S6_BROKEN_STAIRS'] }),
  makeLesson({ id: 'L6_02', stageId: 'stage-6', week: 15, stageOrder: 2, title: 'QHĐ 1 chiều (1D DP): Bài toán chi phí tối thiểu nhảy bậc (Frog Jump)', priority: 'MUST', difficulty: 2, estimatedMinutes: 90, prerequisiteIds: ['L6_01'], newSkill: 'dp_1d_knapsack', reviewSkills: ['dp_1d_knapsack', 'array_1d'], problemIds: ['RM_FROGJUMP', 'RM_S6_FROG_KJUMP'] }),
  makeLesson({ id: 'L6_03', stageId: 'stage-6', week: 15, stageOrder: 3, title: 'Đoạn con liên tiếp có tổng lớn nhất (Kadane / Max Subarray DP)', priority: 'MUST', difficulty: 2, estimatedMinutes: 90, prerequisiteIds: ['L6_02'], newSkill: 'dp_1d_knapsack', reviewSkills: ['dp_1d_knapsack', 'prefix_diff_arrays'], problemIds: ['RM_MAXSUBARRAY', 'RM_S6_CIRCULAR_KADANE'] }),
  makeLesson({ id: 'L6_04', stageId: 'stage-6', week: 15, stageOrder: 4, title: 'QHĐ chọn / không chọn phần tử trên mảng (House Robber / Không chọn 2 phần tử kề nhau)', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L6_03'], newSkill: 'dp_1d_knapsack', reviewSkills: ['dp_1d_knapsack', 'int_types_overflow'], problemIds: ['RM_S6_HOUSE_ROBBER', 'RM_S6_ROBBER_CIRCLE'] }),
  makeLesson({ id: 'L6_05', stageId: 'stage-6', week: 15, stageOrder: 5, title: 'Bài toán Cái túi 0/1 (0/1 Knapsack): Trạng thái 2D và Tối ưu mảng 1D duyệt ngược', priority: 'MUST', difficulty: 3, estimatedMinutes: 120, prerequisiteIds: ['L6_04'], newSkill: 'dp_1d_knapsack', reviewSkills: ['dp_1d_knapsack', 'array_2d'], problemIds: ['RM_S6_KNAPSACK01', 'RM_S6_KNAPSACK_VALUE'] }),
  makeLesson({ id: 'L6_06', stageId: 'stage-6', week: 16, stageOrder: 6, title: 'QHĐ Tổng tập con (Subset Sum) & Chia đôi tập hợp chênh lệch nhỏ nhất', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L6_05'], newSkill: 'dp_1d_knapsack', reviewSkills: ['dp_1d_knapsack', 'prefix_diff_arrays'], problemIds: ['RM_S6_SUBSET_SUM', 'RM_S6_MIN_PARTITION'] }),
  makeLesson({ id: 'L6_07', stageId: 'stage-6', week: 16, stageOrder: 7, title: 'Cái túi không giới hạn (Unbounded Knapsack) & Đổi tiền số tờ ít nhất (Min Coins)', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L6_05'], newSkill: 'dp_1d_knapsack', reviewSkills: ['dp_1d_knapsack', 'loops_basic'], problemIds: ['RM_S6_MIN_COINS', 'RM_S6_UNBOUNDED_BAG'] }),
  makeLesson({ id: 'L6_08', stageId: 'stage-6', week: 16, stageOrder: 8, title: 'QHĐ Đếm số cách (Counting DP modulo 10^9+7): Thứ tự vòng lặp Tổ hợp vs. Chỉnh hợp', priority: 'MUST', difficulty: 3, estimatedMinutes: 105, prerequisiteIds: ['L6_07', 'L2_11'], newSkill: 'dp_1d_knapsack', reviewSkills: ['mod_binpow_inv', 'dp_1d_knapsack'], problemIds: ['RM_S6_DICE_WAYS', 'RM_S6_COIN_COMBO'] }),
  makeLesson({ id: 'L6_09', stageId: 'stage-6', week: 16, stageOrder: 9, title: 'Dãy con tăng dài nhất (LIS) trong O(N^2) và Truy vết nghiệm (Reconstruction)', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L6_02'], newSkill: 'dp_lis_lcs_grid', reviewSkills: ['dp_1d_knapsack', 'stl_vector_pair'], problemIds: ['RM_S6_LIS_TRACE', 'RM_S6_MSIS'] }),
  makeLesson({ id: 'L6_10', stageId: 'stage-6', week: 16, stageOrder: 10, title: 'Dãy con tăng dài nhất (LIS) trong O(N log N) bằng std::lower_bound', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L6_09', 'L4_06'], newSkill: 'dp_lis_lcs_grid', reviewSkills: ['dp_lis_lcs_grid', 'bsearch_bounds_compress'], problemIds: ['RM_S6_LIS_NLOGN', 'RM_S6_ENVELOPE_NEST'] }),
  makeLesson({ id: 'L6_11', stageId: 'stage-6', week: 17, stageOrder: 11, title: 'Dãy con chung dài nhất (LCS) của hai xâu trong O(N * M)', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L6_05'], newSkill: 'dp_lis_lcs_grid', reviewSkills: ['string_char', 'array_2d'], problemIds: ['RM_S6_LCS_LEN', 'RM_S6_LPS_INSERT'] }),
  makeLesson({ id: 'L6_12', stageId: 'stage-6', week: 17, stageOrder: 12, title: 'Khoảng cách chỉnh sửa xâu (Edit Distance / Levenshtein)', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L6_11'], newSkill: 'dp_lis_lcs_grid', reviewSkills: ['dp_lis_lcs_grid', 'string_char'], problemIds: ['RM_S6_EDIT_DIST', 'RM_S6_WEIGHTED_EDIT'] }),
  makeLesson({ id: 'L6_13', stageId: 'stage-6', week: 17, stageOrder: 13, title: 'QHĐ trên bảng lưới 2D (Grid DP): Đếm đường đi & Tối ưu chi phí trên ma trận', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L6_08'], newSkill: 'dp_lis_lcs_grid', reviewSkills: ['array_2d', 'dp_1d_knapsack'], problemIds: ['RM_S6_GRID_PATHS', 'RM_S6_GRID_MAX_GOLD'] }),
  makeLesson({ id: 'L6_14', stageId: 'stage-6', week: 17, stageOrder: 14, title: 'QHĐ với nhiều trạng thái tại mỗi vị trí (Multi-state DP / Vacation)', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L6_04'], newSkill: 'dp_1d_knapsack', reviewSkills: ['dp_1d_knapsack', 'array_2d'], problemIds: ['RM_S6_VACATION', 'RM_S6_STOCK_COOLDOWN'] }),
  makeLesson({ id: 'L6_15', stageId: 'stage-6', week: 17, stageOrder: 15, title: 'QHĐ trên đoạn (Range / Interval DP) cơ bản', priority: 'NICE', difficulty: 4, estimatedMinutes: 105, prerequisiteIds: ['L6_11'], newSkill: 'dp_advanced', reviewSkills: ['dp_lis_lcs_grid', 'prefix_diff_arrays'], problemIds: ['RM_S6_SLIME_MERGE', 'RM_S6_PALIN_CUT'] }),
  makeLesson({ id: 'L6_16', stageId: 'stage-6', week: 18, stageOrder: 16, title: 'QHĐ phân hoạch (Partition DP): Chia mảng thành K đoạn tối ưu', priority: 'NICE', difficulty: 4, estimatedMinutes: 90, prerequisiteIds: ['L6_14'], newSkill: 'dp_advanced', reviewSkills: ['prefix_diff_arrays', 'dp_1d_knapsack'], problemIds: ['RM_S6_PARTITION_MAXSUM', 'RM_S6_PARTITION_DIFF'] }),
  makeLesson({ id: 'L6_17', stageId: 'stage-6', week: 18, stageOrder: 17, title: 'QHĐ trạng thái Bitmask (Bitmask DP) cho N <= 20', priority: 'NICE', difficulty: 4, estimatedMinutes: 105, prerequisiteIds: ['L5_15', 'L6_06'], newSkill: 'dp_advanced', reviewSkills: ['bitwise_masks', 'dp_1d_knapsack'], problemIds: ['RM_S6_ASSIGN_JOBS', 'RM_S6_HAMILTON_PATH'] }),
  makeLesson({ id: 'L6_18', stageId: 'stage-6', week: 18, stageOrder: 18, title: 'QHĐ chữ số (Digit DP) nhập môn: Đếm số trong [L, R] thỏa mãn tính chất chữ số', priority: 'NICE', difficulty: 4, estimatedMinutes: 105, prerequisiteIds: ['L6_08', 'L2_15'], newSkill: 'dp_advanced', reviewSkills: ['dp_1d_knapsack', 'loops_basic'], problemIds: ['RM_S6_DIGIT_SUM_MOD', 'RM_S6_DIGIT_NO_ADJ'] }),
  makeLesson({ id: 'L6_19', stageId: 'stage-6', week: 18, stageOrder: 19, title: 'Định hướng QHĐ trên cây (Tree DP được học ngay sau bài Cây tại L7_16)', priority: 'NICE', difficulty: 3, estimatedMinutes: 30, prerequisiteIds: ['L6_14'], newSkill: 'dp_advanced', reviewSkills: ['recursion_backtrack', 'dp_1d_knapsack'], problemIds: ['RM_S6_TREE_SUBTREE', 'RM_S6_TREE_INDSET'], completionType: 'read' }),
  makeLesson({ id: 'L6_20', stageId: 'stage-6', week: 18, stageOrder: 20, title: 'Kỹ thuật Tối ưu bộ nhớ QHĐ (Rolling Array 2 dòng)', priority: 'NICE', difficulty: 3, estimatedMinutes: 75, prerequisiteIds: ['L6_05', 'L6_11'], newSkill: 'dp_lis_lcs_grid', reviewSkills: ['dp_1d_knapsack', 'dp_lis_lcs_grid'], problemIds: ['RM_S6_ROLLING_LCS', 'RM_S6_ROLLING_GRID'] }),
  makeLesson({ id: 'L6_21', stageId: 'stage-6', week: 18, stageOrder: 21, title: 'Bài học Kết hợp & Ôn tập trộn Stage 6: Nhận diện mẫu QHĐ + Tìm kiếm nhị phân + Số học', priority: 'MUST', difficulty: 3, estimatedMinutes: 120, prerequisiteIds: ['L6_06', 'L6_10', 'L6_12', 'L6_13', 'L6_14'], newSkill: 'dp_lis_lcs_grid', reviewSkills: ['dp_1d_knapsack', 'dp_lis_lcs_grid', 'sieve_spf', 'bsearch_bounds_compress'], problemIds: ['RM_S6_WEIGHTED_INTERVAL', 'RM_S6_PRIME_JUMPS'] }),
  makeLesson({ id: 'L6_22', stageId: 'stage-6', week: 18, stageOrder: 22, title: 'Checkpoint Stage 6: Kiểm tra tổng hợp Quy hoạch động', priority: 'MUST', difficulty: 4, estimatedMinutes: 135, prerequisiteIds: ['L6_21'], newSkill: 'dp_1d_knapsack', reviewSkills: ['dp_1d_knapsack', 'dp_lis_lcs_grid', 'mod_binpow_inv', 'bsearch_bounds_compress'], problemIds: ['RM_S6_CP1', 'RM_S6_CP2', 'RM_S6_CP3'] }),

  // ==========================================================================
  // STAGE 7: Graphs (Weeks 19–22 | 20 Lessons: L7_01..L7_20)
  // ==========================================================================
  makeLesson({ id: 'L7_01', stageId: 'stage-7', week: 19, stageOrder: 1, title: 'Biểu diễn đồ thị: Danh sách kề (vector<int> adj[]) vs. Ma trận kề', priority: 'MUST', difficulty: 2, estimatedMinutes: 75, prerequisiteIds: ['L6_22'], newSkill: 'graph_traversal_topo', reviewSkills: ['stl_vector_pair', 'array_2d'], problemIds: ['RM_S7_ADJ_DEG', 'RM_S7_MAT_TO_ADJ'] }),
  makeLesson({ id: 'L7_02', stageId: 'stage-7', week: 19, stageOrder: 2, title: 'Duyệt đồ thị theo chiều sâu (DFS) & Đếm thành phần liên thông', priority: 'MUST', difficulty: 2, estimatedMinutes: 90, prerequisiteIds: ['L7_01'], newSkill: 'graph_traversal_topo', reviewSkills: ['recursion_backtrack', 'graph_traversal_topo'], problemIds: ['RM_S7_DFS_COMP', 'RM_S7_DFS_COMP_COST'] }),
  makeLesson({ id: 'L7_03', stageId: 'stage-7', week: 19, stageOrder: 3, title: 'Duyệt đồ thị theo chiều rộng (BFS) & Đường đi ngắn nhất không trọng số', priority: 'MUST', difficulty: 3, estimatedMinutes: 105, prerequisiteIds: ['L7_01', 'L4_13'], newSkill: 'graph_traversal_topo', reviewSkills: ['stl_stack_queue_deque', 'graph_traversal_topo'], problemIds: ['RM_S7_BFS_DIST', 'RM_S7_BFS_TRACE'] }),
  makeLesson({ id: 'L7_04', stageId: 'stage-7', week: 19, stageOrder: 4, title: 'Loang trên bảng lưới 2D (Grid Flood Fill / Grid BFS) & BFS đa nguồn', priority: 'MUST', difficulty: 3, estimatedMinutes: 105, prerequisiteIds: ['L7_03', 'L3_07'], newSkill: 'graph_traversal_topo', reviewSkills: ['adhoc_simulation', 'graph_traversal_topo'], problemIds: ['RM_S7_GRID_ROOMS', 'RM_S7_GRID_FIRE'] }),
  makeLesson({ id: 'L7_05', stageId: 'stage-7', week: 19, stageOrder: 5, title: 'Kiểm tra đồ thị hai phía (Bipartite Graph Check / Tô màu 2 màu)', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L7_02', 'L7_03'], newSkill: 'graph_traversal_topo', reviewSkills: ['graph_traversal_topo', 'adhoc_invariants_constructive'], problemIds: ['RM_S7_BIPARTITE', 'RM_S7_BIPARTITE_MAX'] }),
  makeLesson({ id: 'L7_06', stageId: 'stage-7', week: 20, stageOrder: 6, title: 'Phát hiện chu trình trên đồ thị vô hướng và có hướng (3 trạng thái màu)', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L7_02'], newSkill: 'graph_traversal_topo', reviewSkills: ['graph_traversal_topo', 'recursion_backtrack'], problemIds: ['RM_S7_CYCLE_UNDIR', 'RM_S7_CYCLE_DIR'] }),
  makeLesson({ id: 'L7_07', stageId: 'stage-7', week: 20, stageOrder: 7, title: 'Sắp xếp Tô-pô (Topological Sort: Kahn BFS & DFS) + QHĐ trên DAG', priority: 'MUST', difficulty: 3, estimatedMinutes: 105, prerequisiteIds: ['L7_06'], newSkill: 'graph_traversal_topo', reviewSkills: ['graph_traversal_topo', 'dp_1d_knapsack'], problemIds: ['RM_S7_TOPO_LEX', 'RM_S7_DAG_LONGEST'] }),
  makeLesson({ id: 'L7_08', stageId: 'stage-7', week: 20, stageOrder: 8, title: 'Thuật toán Dijkstra: Đường đi ngắn nhất trọng số không âm O((V+E) log V)', priority: 'MUST', difficulty: 3, estimatedMinutes: 120, prerequisiteIds: ['L7_03', 'L4_15'], newSkill: 'graph_shortest_paths', reviewSkills: ['stl_pq', 'stl_vector_pair'], problemIds: ['RM_DIJKSTRA', 'RM_S7_DIJK_WAYS'] }),
  makeLesson({ id: 'L7_09', stageId: 'stage-7', week: 20, stageOrder: 9, title: 'Dijkstra nâng cao: Truy vết đường đi & Mở rộng trạng thái (State-Space Dijkstra)', priority: 'MUST', difficulty: 4, estimatedMinutes: 105, prerequisiteIds: ['L7_08'], newSkill: 'graph_shortest_paths', reviewSkills: ['graph_shortest_paths', 'dp_1d_knapsack'], problemIds: ['RM_S7_DIJK_TRACE', 'RM_S7_DIJK_COUPON'] }),
  makeLesson({ id: 'L7_10', stageId: 'stage-7', week: 21, stageOrder: 10, title: 'Thuật toán Floyd-Warshall: Đường đi ngắn nhất mọi cặp đỉnh O(V^3)', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L7_08'], newSkill: 'graph_shortest_paths', reviewSkills: ['array_2d', 'dp_lis_lcs_grid'], problemIds: ['RM_S7_FLOYD_APSP', 'RM_S7_FLOYD_CENTER'] }),
  makeLesson({ id: 'L7_11', stageId: 'stage-7', week: 21, stageOrder: 11, title: 'Thuật toán Bellman-Ford & Phát hiện chu trình âm', priority: 'NICE', difficulty: 4, estimatedMinutes: 90, prerequisiteIds: ['L7_08'], newSkill: 'graph_shortest_paths', reviewSkills: ['graph_shortest_paths', 'struct_records'], problemIds: ['RM_S7_BF_DIST', 'RM_S7_BF_NEGCYCLE'] }),
  makeLesson({ id: 'L7_12', stageId: 'stage-7', week: 21, stageOrder: 12, title: 'Cấu trúc Các tập hợp rời nhau (DSU / Union-Find): Nén đường đi & Gộp theo kích thước', priority: 'MUST', difficulty: 3, estimatedMinutes: 105, prerequisiteIds: ['L7_02'], newSkill: 'graph_dsu_mst', reviewSkills: ['recursion_backtrack', 'stl_vector_pair'], problemIds: ['RM_S7_DSU_CONN', 'RM_S7_DSU_ROADS'] }),
  makeLesson({ id: 'L7_13', stageId: 'stage-7', week: 21, stageOrder: 13, title: 'Cây khung nhỏ nhất (Minimum Spanning Tree): Thuật toán Kruskal + DSU', priority: 'MUST', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L7_12', 'L4_04'], newSkill: 'graph_dsu_mst', reviewSkills: ['graph_dsu_mst', 'stl_sort_cmp'], problemIds: ['RM_S7_KRUSKAL_MST', 'RM_S7_KRUSKAL_MAXEDGE'] }),
  makeLesson({ id: 'L7_14', stageId: 'stage-7', week: 21, stageOrder: 14, title: 'Cây khung nhỏ nhất: Thuật toán Prim với priority_queue', priority: 'NICE', difficulty: 3, estimatedMinutes: 75, prerequisiteIds: ['L7_13', 'L7_08'], newSkill: 'graph_dsu_mst', reviewSkills: ['stl_pq', 'graph_dsu_mst'], problemIds: ['RM_S7_PRIM_MST', 'RM_S7_PRIM_COORDS'] }),
  makeLesson({ id: 'L7_15', stageId: 'stage-7', week: 22, stageOrder: 15, title: 'Thuật toán trên Cây (Trees): Độ sâu (depth), Kích thước cây con (sz) & Đường kính cây', priority: 'MUST', difficulty: 3, estimatedMinutes: 105, prerequisiteIds: ['L7_02'], newSkill: 'trees_diameter_dp', reviewSkills: ['graph_traversal_topo', 'recursion_backtrack'], problemIds: ['RM_S7_TREE_SUB', 'RM_S7_TREE_DIAM'] }),
  makeLesson({ id: 'L7_16', stageId: 'stage-7', week: 22, stageOrder: 16, title: 'Quy hoạch động trên Cây (Tree DP cơ bản: Tập độc lập lớn nhất / Đường đi trên cây)', priority: 'MUST', difficulty: 4, estimatedMinutes: 105, prerequisiteIds: ['L7_15', 'L6_04'], newSkill: 'trees_diameter_dp', reviewSkills: ['trees_diameter_dp', 'dp_1d_knapsack'], problemIds: ['RM_S7_TREEDP_IND', 'RM_S7_TREEDP_MATCH'] }),
  makeLesson({ id: 'L7_17', stageId: 'stage-7', week: 22, stageOrder: 17, title: 'Khớp và Cầu (Bridges & Articulation Points — Thuật toán Tarjan num[], low[])', priority: 'NICE', difficulty: 4, estimatedMinutes: 105, prerequisiteIds: ['L7_06'], newSkill: 'trees_diameter_dp', reviewSkills: ['graph_traversal_topo', 'trees_diameter_dp'], problemIds: ['RM_S7_TARJAN_BA', 'RM_S7_BRIDGE_COMP'] }),
  makeLesson({ id: 'L7_18', stageId: 'stage-7', week: 22, stageOrder: 18, title: 'Thành phần liên thông mạnh (SCC — Tarjan / Kosaraju) & Thu gọn DAG', priority: 'NICE', difficulty: 4, estimatedMinutes: 105, prerequisiteIds: ['L7_17', 'L7_07'], newSkill: 'graph_traversal_topo', reviewSkills: ['graph_traversal_topo', 'stl_stack_queue_deque'], problemIds: ['RM_S7_SCC_COUNT', 'RM_S7_SCC_COND'] }),
  makeLesson({ id: 'L7_19', stageId: 'stage-7', week: 22, stageOrder: 19, title: 'BFS 0-1 với std::deque (Đồ thị trọng số chỉ gồm 0 và 1)', priority: 'NICE', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L7_08', 'L4_14'], newSkill: 'graph_shortest_paths', reviewSkills: ['stl_stack_queue_deque', 'graph_traversal_topo'], problemIds: ['RM_S7_BFS01_GRAPH', 'RM_S7_BFS01_GRID'] }),
  makeLesson({ id: 'L7_20', stageId: 'stage-7', week: 22, stageOrder: 20, title: 'Bài học Kết hợp, Ôn tập trộn & Checkpoint Stage 7: Đồ thị + Chặt nhị phân + QHĐ', priority: 'MUST', difficulty: 4, estimatedMinutes: 150, prerequisiteIds: ['L7_04', 'L7_05', 'L7_07', 'L7_09', 'L7_10', 'L7_13', 'L7_16'], newSkill: 'graph_shortest_paths', reviewSkills: ['graph_traversal_topo', 'graph_shortest_paths', 'graph_dsu_mst', 'trees_diameter_dp', 'bsearch_on_answer'], problemIds: ['RM_S7_CP1', 'RM_S7_CP2', 'RM_S7_CP3'] }),

  // ==========================================================================
  // STAGE 8: Advanced Structures, Strings & Math (Weeks 23–25 | 14 Lessons: L8_01..L8_14)
  // ==========================================================================
  makeLesson({ id: 'L8_01', stageId: 'stage-8', week: 23, stageOrder: 1, title: 'Cây Fenwick (Binary Indexed Tree — BIT): Cập nhật điểm & Truy vấn tổng đoạn O(log N)', priority: 'MUST', difficulty: 3, estimatedMinutes: 120, prerequisiteIds: ['L7_20', 'L5_01', 'L2_17'], newSkill: 'ds_range_queries', reviewSkills: ['prefix_diff_arrays', 'bitwise_masks', 'bsearch_bounds_compress'], problemIds: ['RM_S8_BIT_SUM', 'RM_S8_BIT_INV'] }),
  makeLesson({ id: 'L8_02', stageId: 'stage-8', week: 23, stageOrder: 2, title: 'Cây Phân đoạn (Segment Tree): Cập nhật điểm & Truy vấn đoạn (Min/Max/Sum/GCD)', priority: 'MUST', difficulty: 4, estimatedMinutes: 135, prerequisiteIds: ['L8_01'], newSkill: 'ds_range_queries', reviewSkills: ['recursion_backtrack', 'ds_range_queries'], problemIds: ['RM_S8_SEG_RMQ', 'RM_S8_SEG_GCD'] }),
  makeLesson({ id: 'L8_03', stageId: 'stage-8', week: 23, stageOrder: 3, title: 'Segment Tree cập nhật đoạn (Lazy Propagation)', priority: 'NICE', difficulty: 4, estimatedMinutes: 120, prerequisiteIds: ['L8_02', 'L5_04'], newSkill: 'ds_range_queries', reviewSkills: ['ds_range_queries', 'prefix_diff_arrays'], problemIds: ['RM_S8_LAZY_SUM', 'RM_S8_LAZY_MAX'] }),
  makeLesson({ id: 'L8_04', stageId: 'stage-8', week: 23, stageOrder: 4, title: 'Bảng thưa (Sparse Table): Truy vấn RMQ / GCD tĩnh trong O(1)', priority: 'MUST', difficulty: 3, estimatedMinutes: 105, prerequisiteIds: ['L8_01'], newSkill: 'ds_range_queries', reviewSkills: ['bitwise_masks', 'dp_1d_knapsack'], problemIds: ['RM_S8_SP_RMQ', 'RM_S8_SP_GCD'] }),
  makeLesson({ id: 'L8_05', stageId: 'stage-8', week: 24, stageOrder: 5, title: 'Tổ tiên chung gần nhất (LCA) bằng Kỹ thuật Nhảy nhị phân (Binary Lifting) & Khoảng cách trên cây', priority: 'MUST', difficulty: 4, estimatedMinutes: 135, prerequisiteIds: ['L7_15', 'L8_04'], newSkill: 'tree_lca', reviewSkills: ['trees_diameter_dp', 'bitwise_masks'], problemIds: ['RM_S8_LCA_BASIC', 'RM_S8_LCA_WDIST'] }),
  makeLesson({ id: 'L8_06', stageId: 'stage-8', week: 24, stageOrder: 6, title: 'Băm xâu (Polynomial String Hashing): So sánh hai xâu con bất kỳ trong O(1)', priority: 'MUST', difficulty: 3, estimatedMinutes: 120, prerequisiteIds: ['L2_12', 'L5_01', 'L8_04'], newSkill: 'string_hash_kmp_trie', reviewSkills: ['mod_binpow_inv', 'prefix_diff_arrays', 'string_char'], problemIds: ['RM_S8_HASH_EQ', 'RM_S8_HASH_PALIN'] }),
  makeLesson({ id: 'L8_07', stageId: 'stage-8', week: 24, stageOrder: 7, title: 'Thuật toán KMP / Hàm Z (Z-Function): Tìm kiếm mẫu xâu trong O(N + M)', priority: 'NICE', difficulty: 4, estimatedMinutes: 105, prerequisiteIds: ['L8_06'], newSkill: 'string_hash_kmp_trie', reviewSkills: ['string_char', 'two_pointers_window'], problemIds: ['RM_S8_KMP_MATCH', 'RM_S8_Z_PERIOD'] }),
  makeLesson({ id: 'L8_08', stageId: 'stage-8', week: 24, stageOrder: 8, title: 'Cây tiền tố (Trie) cho xâu ký tự & Trie nhị phân (Bài toán Max XOR Pair)', priority: 'MUST', difficulty: 4, estimatedMinutes: 105, prerequisiteIds: ['L7_01', 'L2_17', 'L8_06'], newSkill: 'string_hash_kmp_trie', reviewSkills: ['string_char', 'bitwise_masks'], problemIds: ['RM_S8_TRIE_PREF', 'RM_S8_TRIE_XOR'] }),
  makeLesson({ id: 'L8_09', stageId: 'stage-8', week: 24, stageOrder: 9, title: 'Tổ hợp nâng cao: Nguyên lý Bù trừ (Inclusion-Exclusion) & Số Catalan', priority: 'NICE', difficulty: 4, estimatedMinutes: 105, prerequisiteIds: ['L2_13', 'L5_15'], newSkill: 'string_hash_kmp_trie', reviewSkills: ['mod_binpow_inv', 'bitwise_masks'], problemIds: ['RM_S8_COMB_IE', 'RM_S8_COMB_CATALAN'] }),
  makeLesson({ id: 'L8_10', stageId: 'stage-8', week: 25, stageOrder: 10, title: 'Nhân ma trận & Lũy thừa ma trận O(K^3 log N) tăng tốc truy hồi tuyến tính', priority: 'NICE', difficulty: 4, estimatedMinutes: 105, prerequisiteIds: ['L2_12', 'L6_01'], newSkill: 'string_hash_kmp_trie', reviewSkills: ['mod_binpow_inv', 'array_2d', 'dp_1d_knapsack'], problemIds: ['RM_S8_MAT_FIB', 'RM_S8_MAT_PATHS'] }),
  makeLesson({ id: 'L8_11', stageId: 'stage-8', week: 25, stageOrder: 11, title: 'Hình học tính toán cơ bản: Tích có hướng (Cross Product), Diện tích đa giác & Bao lồi', priority: 'NICE', difficulty: 4, estimatedMinutes: 105, prerequisiteIds: ['L4_04'], newSkill: 'string_hash_kmp_trie', reviewSkills: ['stl_sort_cmp', 'int_types_overflow'], problemIds: ['RM_S8_GEO_AREA', 'RM_S8_GEO_HULL'] }),
  makeLesson({ id: 'L8_12', stageId: 'stage-8', week: 25, stageOrder: 12, title: 'Lý thuyết trò chơi (Game Theory): Trạng thái Thắng/Thua (W/L) & Định lý trò chơi Nim (XOR)', priority: 'NICE', difficulty: 3, estimatedMinutes: 90, prerequisiteIds: ['L2_16', 'L6_01'], newSkill: 'string_hash_kmp_trie', reviewSkills: ['bitwise_masks', 'adhoc_invariants_constructive'], problemIds: ['RM_S8_GAME_NIM', 'RM_S8_GAME_GRUNDY'] }),
  makeLesson({ id: 'L8_13', stageId: 'stage-8', week: 25, stageOrder: 13, title: 'Xác suất & Kỳ vọng toán học (Expected Value — Tính tuyến tính của kỳ vọng)', priority: 'NICE', difficulty: 4, estimatedMinutes: 90, prerequisiteIds: ['L6_08', 'L2_13'], newSkill: 'string_hash_kmp_trie', reviewSkills: ['dp_1d_knapsack', 'mod_binpow_inv'], problemIds: ['RM_S8_PROB_EXP', 'RM_S8_PROB_PAIRS'] }),
  makeLesson({ id: 'L8_14', stageId: 'stage-8', week: 25, stageOrder: 14, title: 'Bài học Kết hợp, Ôn tập trộn & Checkpoint Stage 8: Cấu trúc dữ liệu nâng cao & Xâu', priority: 'MUST', difficulty: 4, estimatedMinutes: 180, prerequisiteIds: ['L8_02', 'L8_05', 'L8_08'], newSkill: 'ds_range_queries', reviewSkills: ['ds_range_queries', 'tree_lca', 'string_hash_kmp_trie'], problemIds: ['RM_S8_CP1', 'RM_S8_CP2', 'RM_S8_CP3'] }),

  // ==========================================================================
  // STAGE 9: Contest Practice & Virtual Arena (Weeks 25–26 | 6 Lessons: L9_01..L9_06)
  // ==========================================================================
  makeLesson({
    id: 'L9_01',
    stageId: 'stage-9',
    week: 25,
    stageOrder: 1,
    title: 'Chiến thuật phòng thi: Đọc subtask, lấy điểm thành phần & Sinh test đối chứng (Stress Testing)',
    priority: 'MUST',
    difficulty: 3,
    estimatedMinutes: 120,
    prerequisiteIds: ['L8_14'],
    newSkill: 'cp_contest_mastery',
    reviewSkills: ['bsearch_on_answer', 'bruteforce_pruning', 'cpp_io'], problemIds: ['RM_S9_SUBTASK_SPLIT', 'RM_S9_STRESS_PAIR'],
    completionType: 'read',
    customNote: `Trong một kỳ thi Tin học trẻ hoặc OLP kéo dài 150–180 phút:
1. **Đọc bảng Subtask trước tiên:** Nếu Subtask 1 ($N \\le 2000$, 40% số điểm) giải được bằng $O(N^2)$ trong 5 phút, hãy viết nhánh \`if (n <= 2000)\` để cầm chắc 40 điểm trước khi cài thuật toán phức tạp.
2. **Sinh test đối chứng (Stress Testing):** Dùng \`mt19937_64 rng(1337);\` để sinh các test nhỏ ngẫu nhiên và so sánh kết quả giữa hàm \`solveBrute()\` và \`solveFast()\`.`
  }),
  makeLesson({
    id: 'L9_02',
    stageId: 'stage-9',
    week: 25,
    stageOrder: 2,
    title: 'Đề thi thử hỗn hợp #1 (Tin học trẻ Bảng B — Mức Cơ bản / Trung bình, 150 phút)',
    priority: 'MUST',
    difficulty: 3,
    estimatedMinutes: 180,
    prerequisiteIds: ['L9_01'],
    newSkill: 'cp_contest_mastery',
    reviewSkills: ['prefix_diff_arrays', 'stl_sort_cmp', 'sieve_spf', 'dp_1d_knapsack'], problemIds: ['RM_S9_MOCK1_PRIME', 'RM_S9_MOCK1_SCHED']
  }),
  makeLesson({
    id: 'L9_03',
    stageId: 'stage-9',
    week: 26,
    stageOrder: 3,
    title: 'Đề thi thử hỗn hợp #2 (Tin học trẻ Bảng B/C — Mức Trung bình / Khá, 180 phút)',
    priority: 'MUST',
    difficulty: 4,
    estimatedMinutes: 240,
    prerequisiteIds: ['L9_02'],
    newSkill: 'cp_contest_mastery',
    reviewSkills: ['bsearch_on_answer', 'dp_1d_knapsack', 'graph_traversal_topo', 'greedy_techniques'], problemIds: ['RM_S9_MOCK2_COW', 'RM_S9_MOCK2_DAGVAL']
  }),
  makeLesson({
    id: 'L9_04',
    stageId: 'stage-9',
    week: 26,
    stageOrder: 4,
    title: 'Đề thi thử hỗn hợp #3 (OLP / HSG Tin học — Tổng hợp Toàn khóa, 180 phút — Final Checkpoint)',
    priority: 'MUST',
    difficulty: 4,
    estimatedMinutes: 300,
    prerequisiteIds: ['L9_03'],
    newSkill: 'cp_contest_mastery',
    reviewSkills: ['sieve_spf', 'dp_lis_lcs_grid', 'graph_shortest_paths', 'ds_range_queries'], problemIds: ['RM_S9_CP1', 'RM_S9_CP2', 'RM_S9_CP3']
  }),
  makeLesson({
    id: 'L9_05',
    stageId: 'stage-9',
    week: 26,
    stageOrder: 5,
    title: 'Đề luyện mở rộng #4 (Nâng cao: Cây + Segment Tree + QHĐ trạng thái)',
    priority: 'NICE',
    difficulty: 5,
    estimatedMinutes: 210,
    prerequisiteIds: ['L8_14', 'L9_01'],
    newSkill: 'cp_contest_mastery',
    reviewSkills: ['ds_range_queries', 'tree_lca', 'trees_diameter_dp'], problemIds: ['RM_S9_EXT_TREE', 'RM_S9_EXT_BITMASK']
  }),
  makeLesson({
    id: 'L9_06',
    stageId: 'stage-9',
    week: 26,
    stageOrder: 6,
    title: 'Danh mục tham khảo Đề thi Tin học trẻ & OLP chính thức các năm (Title + Link Only)',
    priority: 'NICE',
    difficulty: 3,
    estimatedMinutes: 0,
    prerequisiteIds: ['L9_01'],
    newSkill: 'cp_contest_mastery',
    reviewSkills: ['cp_contest_mastery'], problemIds: ['RM_S9_OLP_OFFLINE', 'RM_S9_OLP_DSU_REV'],
    completionType: 'read',
    customNote: `### Danh mục Tài liệu & Đề thi Chính thức Tham khảo (Chỉ dẫn Tên bài & Liên kết ngoài)
> Lưu ý bản quyền: ChauCaoJudge chỉ dẫn tên kỳ thi và liên kết tới kho lưu trữ công khai chính thức, tuyệt đối không sao chép nguyên văn đề thi của các kỳ thi này.

- **Hội thi Tin học trẻ Toàn quốc (VNOI Archive):** \`https://oj.vnoi.info/problems/?search=tht\`
- **Olympic Tin học Sinh viên Việt Nam & Chuyên Tin (OLP Archive):** \`https://oj.vnoi.info/problems/?search=olp\`
- **Học sinh giỏi Quốc gia THPT (VOI Archive):** \`https://oj.vnoi.info/problems/?search=voi\``
  })
];

module.exports = {
  STAGES_2_TO_9_LESSONS_SEED,
  CATEGORY_WORKED_TEMPLATES
};
