#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Script khởi tạo toàn bộ nội dung mẫu cho Topic-6: Prefix Sum & Range Queries.
Bao gồm 19 bài tập chuẩn (Gốc, Biến thể, Tìm lỗi, Kiểm tra, Đệm, Ôn lại),
mỗi bài có metadata JSON, statement.md, solution.cpp, brute.cpp, gen.py, và >= 12 testcases.
"""

import os
import sys
import json
import random

if sys.stdout.encoding.lower() != 'utf-8':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:
        pass

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'content', 'topic-6'))
PROBLEMS_DIR = os.path.join(BASE_DIR, 'problems')
os.makedirs(PROBLEMS_DIR, exist_ok=True)

PROBLEMS_DEF = [
    # ─── 3 BÀI GỐC ───────────────────────────────────────────────────────────
    {
        "code": "PS6_GOC_1",
        "title": "Tổng Đoạn Con Liên Tiếp (Range Sum Query)",
        "loai_bai": "goc",
        "bai_goc_id": None,
        "difficulty": "Easy",
        "points": 100,
        "time_limit": 1000,
        "memory_limit": 256,
        "thoi_gian_toi_thieu_giay": 45,
        "gioi_han_phut": None,
        "hints": [
            "Đừng dùng vòng lặp for mỗi khi nhận một câu hỏi vì N, Q lên tới 10^5 (tổng phép tính sẽ là 10^10 gây TLE). Hãy nghĩ cách tiền xử lý mảng.",
            "Xây dựng mảng tiền tố pref[i] = pref[i-1] + a[i] với pref[0] = 0. Tổng các phần tử từ L đến R chính là pref[R] - pref[L-1]. Chú ý dùng kiểu dữ liệu long long để tránh tràn số.",
            "// Khung code gợi ý:\n#include <iostream>\n#include <vector>\nusing namespace std;\n\nint main() {\n    ios_base::sync_with_stdio(false); cin.tie(NULL);\n    int n, q; cin >> n >> q;\n    vector<long long> a(n + 1), pref(n + 1, 0);\n    for (int i = 1; i <= n; i++) {\n        cin >> a[i];\n        pref[i] = /* TODO: pref[i - 1] + a[i] */;\n    }\n    while (q--) {\n        int l, r;\n        cin >> l >> r;\n        cout << /* TODO: pref[r] - pref[l - 1] */ << \"\\n\";\n    }\n    return 0;\n}"
        ],
        "statement": """### Mô Tả Bài Toán
Cho một dãy số nguyên $A$ gồm $N$ phần tử: $A_1, A_2, \\dots, A_N$.
Bạn cần trả lời $Q$ câu hỏi. Mỗi câu hỏi gồm hai số nguyên $L$ và $R$ ($1 \\le L \\le R \\le N$), yêu cầu tính tổng các phần tử từ chỉ số $L$ đến chỉ số $R$:
$$S = \\sum_{i=L}^{R} A_i = A_L + A_{L+1} + \\dots + A_R$$

### Dữ Liệu Vào
- Dòng đầu tiên chứa hai số nguyên $N$ và $Q$ ($1 \\le N, Q \\le 10^5$).
- Dòng thứ hai chứa $N$ số nguyên $A_1, A_2, \\dots, A_N$ ($-10^9 \\le A_i \\le 10^9$).
- $Q$ dòng tiếp theo, mỗi dòng chứa hai số nguyên $L$ và $R$ ($1 \\le L \\le R \\le N$).

### Dữ Liệu Ra
- Gồm $Q$ dòng, mỗi dòng in ra một số nguyên duy nhất là kết quả của câu hỏi tương ứng.

### Ví Dụ
**Input:**
```
5 3
3 1 4 1 5
1 3
2 4
1 5
```

**Output:**
```
8
6
14
```

### Giải Thích Ví Dụ
- Câu hỏi 1: $A[1] + A[2] + A[3] = 3 + 1 + 4 = 8$.
- Câu hỏi 2: $A[2] + A[3] + A[4] = 1 + 4 + 1 = 6$.
- Câu hỏi 3: Tổng toàn mảng $= 3 + 1 + 4 + 1 + 5 = 14$.

### Ràng Buộc
- Subtask 1 (30% số điểm): $N, Q \\le 1000$.
- Subtask 2 (70% số điểm): $N, Q \\le 10^5$, tổng các phần tử có thể vượt quá $2 \\cdot 10^9$ (bắt buộc dùng kiểu dữ liệu 64-bit `long long`).
""",
        "solution_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, q;
    if (!(cin >> n >> q)) return 0;

    vector<long long> a(n + 1);
    vector<long long> pref(n + 1, 0);

    for (int i = 1; i <= n; i++) {
        cin >> a[i];
        pref[i] = pref[i - 1] + a[i];
    }

    while (q--) {
        int l, r;
        cin >> l >> r;
        cout << pref[r] - pref[l - 1] << "\\n";
    }

    return 0;
}
""",
        "brute_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, q;
    if (!(cin >> n >> q)) return 0;

    vector<long long> a(n + 1);
    for (int i = 1; i <= n; i++) cin >> a[i];

    while (q--) {
        int l, r;
        cin >> l >> r;
        long long sum = 0;
        for (int i = l; i <= r; i++) {
            sum += a[i];
        }
        cout << sum << "\\n";
    }

    return 0;
}
""",
        "gen_type": "range_sum"
    },

    {
        "code": "PS6_GOC_2",
        "title": "Đếm Ký Tự Trong Đoạn (Range Character Count)",
        "loai_bai": "goc",
        "bai_goc_id": None,
        "difficulty": "Easy-Medium",
        "points": 100,
        "time_limit": 1000,
        "memory_limit": 256,
        "thoi_gian_toi_thieu_giay": 60,
        "gioi_han_phut": None,
        "hints": [
            "Có tất cả bao nhiêu chữ cái tiếng Anh? Chỉ có 26 chữ cái từ 'a' đến 'z'. Ta có thể chuẩn bị mảng tiền tố riêng cho từng chữ cái không?",
            "Tạo mảng 2 chiều pref[26][N + 1], trong đó pref[c][i] lưu số lần xuất hiện của chữ cái c trong xâu con S[1..i]. Khi truy vấn (c, L, R), kết quả là pref[c][R] - pref[c][L - 1].",
            "// Khung code gợi ý:\n#include <iostream>\n#include <string>\n#include <vector>\nusing namespace std;\n\nint pref[26][200005];\n\nint main() {\n    ios_base::sync_with_stdio(false); cin.tie(NULL);\n    int n, q; cin >> n >> q;\n    string s; cin >> s;\n    for (int i = 1; i <= n; i++) {\n        for (int c = 0; c < 26; c++) pref[c][i] = pref[c][i - 1];\n        pref[s[i - 1] - 'a'][i]++;\n    }\n    while (q--) {\n        char ch; int l, r;\n        cin >> ch >> l >> r;\n        cout << pref[ch - 'a'][r] - pref[ch - 'a'][l - 1] << \"\\n\";\n    }\n    return 0;\n}"
        ],
        "statement": """### Mô Tả Bài Toán
Cho một xâu ký tự $S$ có độ dài $N$ chỉ gồm các chữ cái tiếng Anh in thường (`'a'` đến `'z'`). Các ký tự được đánh số từ $1$ đến $N$.
Bạn có $Q$ truy vấn. Mỗi truy vấn gồm một ký tự $C$ và hai số nguyên $L, R$ ($1 \\le L \\le R \\le N$).
Yêu cầu: Hãy đếm số lần ký tự $C$ xuất hiện trong đoạn con từ chỉ số $L$ đến $R$ của xâu $S$.

### Dữ Liệu Vào
- Dòng 1: Hai số nguyên $N$ và $Q$ ($1 \\le N, Q \\le 10^5$).
- Dòng 2: Xâu $S$ gồm $N$ ký tự in thường.
- $Q$ dòng tiếp theo, mỗi dòng chứa một ký tự $C$ và hai số nguyên $L, R$ cách nhau bởi dấu cách.

### Dữ Liệu Ra
- Gồm $Q$ dòng, mỗi dòng in ra số lần xuất hiện của ký tự $C$ trong đoạn $S[L..R]$.

### Ví Dụ
**Input:**
```
8 3
abacabaa
a 1 7
b 2 4
c 4 8
```

**Output:**
```
4
1
1
```
""",
        "solution_cpp": """#include <iostream>
#include <string>
#include <vector>

using namespace std;

int pref[26][200005];

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, q;
    if (!(cin >> n >> q)) return 0;

    string s;
    cin >> s;

    for (int i = 1; i <= n; i++) {
        for (int c = 0; c < 26; c++) {
            pref[c][i] = pref[c][i - 1];
        }
        int charIdx = s[i - 1] - 'a';
        pref[charIdx][i]++;
    }

    while (q--) {
        char ch;
        int l, r;
        cin >> ch >> l >> r;
        int c = ch - 'a';
        cout << pref[c][r] - pref[c][l - 1] << "\\n";
    }

    return 0;
}
""",
        "brute_cpp": """#include <iostream>
#include <string>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, q;
    if (!(cin >> n >> q)) return 0;

    string s;
    cin >> s;

    while (q--) {
        char ch;
        int l, r;
        cin >> ch >> l >> r;
        int cnt = 0;
        for (int i = l - 1; i <= r - 1; i++) {
            if (s[i] == ch) cnt++;
        }
        cout << cnt << "\\n";
    }

    return 0;
}
""",
        "gen_type": "char_count"
    },

    {
        "code": "PS6_GOC_3",
        "title": "Đoạn Con Có Tổng Bằng K (Subarray Sum Equals K)",
        "loai_bai": "goc",
        "bai_goc_id": None,
        "difficulty": "Medium",
        "points": 100,
        "time_limit": 1000,
        "memory_limit": 256,
        "thoi_gian_toi_thieu_giay": 90,
        "gioi_han_phut": None,
        "hints": [
            "Tổng đoạn con [L, R] bằng K tương đương với biểu thức gì theo mảng tiền tố? pref[R] - pref[L - 1] = K <=> pref[L - 1] = pref[R] - K.",
            "Khi duyệt qua từng vị trí i từ 1 đến N, ta cần biết trước đó đã có bao nhiêu vị trí có giá trị tiền tố bằng (pref[i] - K). Dùng std::map hoặc bảng băm để đếm số lần xuất hiện của các giá trị tiền tố đã đi qua.",
            "// Khung code gợi ý:\n#include <iostream>\n#include <vector>\n#include <map>\nusing namespace std;\n\nint main() {\n    ios_base::sync_with_stdio(false); cin.tie(NULL);\n    int n; long long k; cin >> n >> k;\n    map<long long, int> freq;\n    freq[0] = 1; // Khởi tạo tiền tố rỗng pref[0] = 0\n    long long pref = 0, ans = 0;\n    for (int i = 1; i <= n; i++) {\n        long long x; cin >> x;\n        pref += x;\n        if (freq.count(pref - k)) ans += freq[pref - k];\n        freq[pref]++;\n    }\n    cout << ans << \"\\n\";\n    return 0;\n}"
        ],
        "statement": """### Mô Tả Bài Toán
Cho một mảng số nguyên $A$ gồm $N$ phần tử: $A_1, A_2, \\dots, A_N$ và một số nguyên $K$.
Hãy đếm số lượng đoạn con liên tiếp $[L, R]$ ($1 \\le L \\le R \\le N$) sao cho tổng các phần tử trong đoạn đúng bằng $K$:
$$\\sum_{i=L}^{R} A_i = K$$

*Lưu ý:* Các phần tử trong mảng có thể mang giá trị âm, dương hoặc bằng $0$.

### Dữ Liệu Vào
- Dòng 1: Hai số nguyên $N$ và $K$ ($1 \\le N \\le 10^5, -10^{14} \\le K \\le 10^{14}$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \\dots, A_N$ ($-10^9 \\le A_i \\le 10^9$).

### Dữ Liệu Ra
- In ra một số nguyên duy nhất là số lượng đoạn con liên tiếp có tổng bằng $K$.

### Ví Dụ
**Input:**
```
5 3
1 2 3 -2 5
```

**Output:**
```
2
```

### Giải Thích Ví Dụ
Có 2 đoạn con liên tiếp có tổng bằng 3:
1. Đoạn $[1, 2]$: $A[1] + A[2] = 1 + 2 = 3$.
2. Đoạn $[3, 3]$: $A[3] = 3$.
""",
        "solution_cpp": """#include <iostream>
#include <vector>
#include <map>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n;
    long long k;
    if (!(cin >> n >> k)) return 0;

    map<long long, int> freq;
    freq[0] = 1;

    long long currentPref = 0;
    long long ans = 0;

    for (int i = 1; i <= n; i++) {
        long long x;
        cin >> x;
        currentPref += x;

        long long target = currentPref - k;
        auto it = freq.find(target);
        if (it != freq.end()) {
            ans += it->second;
        }

        freq[currentPref]++;
    }

    cout << ans << "\\n";
    return 0;
}
""",
        "brute_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n;
    long long k;
    if (!(cin >> n >> k)) return 0;

    vector<long long> a(n);
    for (int i = 0; i < n; i++) cin >> a[i];

    long long ans = 0;
    for (int i = 0; i < n; i++) {
        long long sum = 0;
        for (int j = i; j < n; j++) {
            sum += a[j];
            if (sum == k) ans++;
        }
    }

    cout << ans << "\\n";
    return 0;
}
""",
        "gen_type": "sum_k"
    },

    # ─── 2 BÀI BIẾN THỂ ───────────────────────────────────────────────────────
    {
        "code": "PS6_BT_1",
        "title": "Đếm Số Lượng Số Chẵn Trong Đoạn (Range Even Count)",
        "loai_bai": "bien_the",
        "bai_goc_id": "PS6_GOC_1",
        "difficulty": "Easy-Medium",
        "points": 100,
        "time_limit": 1000,
        "memory_limit": 256,
        "thoi_gian_toi_thieu_giay": 60,
        "gioi_han_phut": None,
        "hints": [
            "Nếu bạn chép code tính tổng từ bài gốc, bạn sẽ bị Wrong Answer! Đề bài hỏi số lượng số chẵn, không phải tính tổng các số.",
            "Hãy biến đổi mảng A thành mảng nhị phân B: B[i] = 1 nếu A[i] là số chẵn (A[i] % 2 == 0), ngược lại B[i] = 0. Sau đó tính mảng tiền tố trên mảng B.",
            "// Khung code gợi ý:\n#include <iostream>\n#include <vector>\nusing namespace std;\n\nint main() {\n    ios_base::sync_with_stdio(false); cin.tie(NULL);\n    int n, q; cin >> n >> q;\n    vector<int> pref(n + 1, 0);\n    for (int i = 1; i <= n; i++) {\n        long long x; cin >> x;\n        int isEven = (x % 2 == 0) ? 1 : 0;\n        pref[i] = pref[i - 1] + isEven;\n    }\n    while (q--) {\n        int l, r;\n        cin >> l >> r;\n        cout << pref[r] - pref[l - 1] << \"\\n\";\n    }\n    return 0;\n}"
        ],
        "statement": """### Mô Tả Bài Toán
Cho một mảng số nguyên $A$ gồm $N$ phần tử: $A_1, A_2, \\dots, A_N$.
Bạn có $Q$ truy vấn. Mỗi truy vấn gồm hai số nguyên $L$ và $R$ ($1 \\le L \\le R \\le N$).
Yêu cầu: Hãy đếm xem trong đoạn con từ chỉ số $L$ đến $R$ có bao nhiêu phần tử mang giá trị chẵn.

### Dữ Liệu Vào
- Dòng 1: Hai số nguyên $N$ và $Q$ ($1 \\le N, Q \\le 10^5$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \\dots, A_N$ ($-10^9 \\le A_i \\le 10^9$).
- $Q$ dòng tiếp theo, mỗi dòng chứa hai số nguyên $L$ và $R$ ($1 \\le L \\le R \\le N$).

### Dữ Liệu Ra
- Gồm $Q$ dòng, mỗi dòng in ra số lượng số chẵn trong đoạn $[L, R]$.

### Ví Dụ
**Input:**
```
6 3
4 7 2 9 6 8
1 3
2 4
1 6
```

**Output:**
```
2
1
4
```
""",
        "solution_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, q;
    if (!(cin >> n >> q)) return 0;

    vector<int> pref(n + 1, 0);

    for (int i = 1; i <= n; i++) {
        long long x;
        cin >> x;
        int isEven = (x % 2 == 0) ? 1 : 0;
        pref[i] = pref[i - 1] + isEven;
    }

    while (q--) {
        int l, r;
        cin >> l >> r;
        cout << pref[r] - pref[l - 1] << "\\n";
    }

    return 0;
}
""",
        "brute_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, q;
    if (!(cin >> n >> q)) return 0;

    vector<long long> a(n + 1);
    for (int i = 1; i <= n; i++) cin >> a[i];

    while (q--) {
        int l, r;
        cin >> l >> r;
        int cnt = 0;
        for (int i = l; i <= r; i++) {
            if (a[i] % 2 == 0) cnt++;
        }
        cout << cnt << "\\n";
    }

    return 0;
}
""",
        "gen_type": "range_even"
    },

    {
        "code": "PS6_BT_2",
        "title": "Đoạn Con Độ Dài K Có Tổng Lớn Nhất (Max Sum Subarray of Length K)",
        "loai_bai": "bien_the",
        "bai_goc_id": "PS6_GOC_1",
        "difficulty": "Medium",
        "points": 100,
        "time_limit": 1000,
        "memory_limit": 256,
        "thoi_gian_toi_thieu_giay": 60,
        "gioi_han_phut": None,
        "hints": [
            "Bài toán không có truy vấn Q, mà yêu cầu tìm max tổng đoạn con có độ dài đúng bằng K. Đoạn con kết thúc tại i có độ dài K sẽ bắt đầu từ vị trí nào?",
            "Đoạn con kết thúc tại i có độ dài K bắt đầu từ i - K + 1. Tổng của nó là pref[i] - pref[i - K]. Chỉ cần duyệt i từ K đến N và lấy max.",
            "// Khung code gợi ý:\n#include <iostream>\n#include <vector>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    ios_base::sync_with_stdio(false); cin.tie(NULL);\n    int n, k; cin >> n >> k;\n    vector<long long> pref(n + 1, 0);\n    for (int i = 1; i <= n; i++) {\n        long long x; cin >> x;\n        pref[i] = pref[i - 1] + x;\n    }\n    long long maxVal = -1e18; // Khởi tạo âm vô cùng vì phần tử có thể âm\n    for (int i = k; i <= n; i++) {\n        long long cur = pref[i] - pref[i - k];\n        maxVal = max(maxVal, cur);\n    }\n    cout << maxVal << \"\\n\";\n    return 0;\n}"
        ],
        "statement": """### Mô Tả Bài Toán
Cho một mảng số nguyên $A$ gồm $N$ phần tử: $A_1, A_2, \\dots, A_N$ và một số nguyên dương $K$ ($1 \\le K \\le N$).
Yêu cầu: Hãy tìm tổng lớn nhất của một đoạn con gồm đúng $K$ phần tử liên tiếp:
$$S = \\max_{1 \\le i \\le N - K + 1} \\sum_{j=i}^{i+K-1} A_j$$

*Lưu ý:* Các phần tử có thể mang giá trị âm, do đó tổng lớn nhất có thể là số âm.

### Dữ Liệu Vào
- Dòng 1: Hai số nguyên $N$ và $K$ ($1 \\le K \\le N \\le 10^5$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \\dots, A_N$ ($-10^9 \\le A_i \\le 10^9$).

### Dữ Liệu Ra
- In ra một số nguyên duy nhất là tổng lớn nhất tìm được.

### Ví Dụ
**Input:**
```
7 3
2 -1 5 4 -3 6 1
```

**Output:**
```
8
```

### Giải Thích Ví Dụ
Các đoạn con có độ dài 3 là:
- $[2, -1, 5] \\to$ tổng $= 6$
- $[-1, 5, 4] \\to$ tổng $= 8$ (Lớn nhất)
- $[5, 4, -3] \\to$ tổng $= 6$
- $[4, -3, 6] \\to$ tổng $= 7$
- $[-3, 6, 1] \\to$ tổng $= 4$
Kết quả lớn nhất là 8.
""",
        "solution_cpp": """#include <iostream>
#include <vector>
#include <algorithm>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, k;
    if (!(cin >> n >> k)) return 0;

    vector<long long> pref(n + 1, 0);
    for (int i = 1; i <= n; i++) {
        long long x;
        cin >> x;
        pref[i] = pref[i - 1] + x;
    }

    long long maxVal = -2e18; // Khởi tạo âm vô cùng
    for (int i = k; i <= n; i++) {
        long long cur = pref[i] - pref[i - k];
        if (cur > maxVal) maxVal = cur;
    }

    cout << maxVal << "\\n";
    return 0;
}
""",
        "brute_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, k;
    if (!(cin >> n >> k)) return 0;

    vector<long long> a(n + 1);
    for (int i = 1; i <= n; i++) cin >> a[i];

    long long maxVal = -2e18;
    for (int i = 1; i <= n - k + 1; i++) {
        long long cur = 0;
        for (int j = i; j < i + k; j++) {
            cur += a[j];
        }
        if (cur > maxVal) maxVal = cur;
    }

    cout << maxVal << "\\n";
    return 0;
}
""",
        "gen_type": "max_k"
    },

    # ─── 1 BÀI TÌM LỖI ────────────────────────────────────────────────────────
    {
        "code": "PS6_TL_1",
        "title": "Sửa Lỗi Code: Tổng Doanh Thu Siêu Thị",
        "loai_bai": "tim_loi",
        "bai_goc_id": "PS6_GOC_1",
        "difficulty": "Easy",
        "points": 100,
        "time_limit": 1000,
        "memory_limit": 256,
        "thoi_gian_toi_thieu_giay": 45,
        "gioi_han_phut": None,
        "code_loi": """#include <iostream>
#include <vector>
using namespace std;

// ĐOẠN CODE CỦA HỌC SINH MẮC LỖI
int main() {
    int n, q;
    cin >> n >> q;
    vector<int> a(n); // Lỗi 1: dùng kiểu int gây tràn số khi doanh thu lớn
    for (int i = 0; i < n; i++) cin >> a[i];

    vector<int> pref(n);
    pref[0] = a[0];
    for (int i = 1; i < n; i++) pref[i] = pref[i - 1] + a[i];

    while (q--) {
        int l, r;
        cin >> l >> r;
        // Lỗi 2: đề bài đánh số 1-indexed nhưng mảng 0-indexed
        // Lỗi 3: pref[r] - pref[l] làm mất phần tử a[l] và sai biên
        cout << pref[r] - pref[l] << "\\n";
    }
    return 0;
}
""",
        "hints": [
            "Xem xét kỹ kiểu dữ liệu của biến lưu tổng và mảng pref: doanh thu mỗi ngày có thể lên tới 10^9, 10^5 ngày sẽ là 10^14. Kiểu int chỉ chứa được đến 2*10^9.",
            "Xem lại công thức truy vấn: Đề bài cho L, R từ 1 đến N. Nếu truy vấn đoạn [L, R] thì công thức đúng phải là pref[R] - pref[L - 1].",
            "Đổi sang mảng 1-based index (kích thước N + 1) với pref[0] = 0 và dùng long long. Khung sửa:\nvector<long long> pref(n + 1, 0);\nfor (int i = 1; i <= n; i++) { cin >> a[i]; pref[i] = pref[i - 1] + a[i]; }\ncout << pref[r] - pref[l - 1] << \"\\n\";"
        ],
        "statement": """### Mô Tả Bài Toán
Một chuỗi siêu thị cần tính tổng doanh thu trong các khoảng ngày khác nhau. Có $N$ ngày kinh doanh với doanh thu ngày thứ $i$ là $A_i$.
Người quản lý đưa ra $Q$ yêu cầu tính tổng doanh thu từ ngày thứ $L$ đến ngày thứ $R$.

Một lập trình viên mới vào nghề đã viết sẵn đoạn code C++ (hiển thị trong tab Code Lỗi). Tuy nhiên khi nộp lên hệ thống chấm tự động, code này bị:
1. **Wrong Answer** ở hầu hết các testcase.
2. **Integer Overflow (Tràn số)** thành các số âm kỳ quặc ở các test lớn.

**Yêu cầu:** Hãy phân tích các lỗi sai trong đoạn code, sửa lại thành chương trình C++ hoàn chỉnh và nộp bài để đạt điểm tối đa!

### Dữ Liệu Vào
- Dòng 1: Hai số nguyên $N$ và $Q$ ($1 \\le N, Q \\le 10^5$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \\dots, A_N$ ($0 \\le A_i \\le 10^9$).
- $Q$ dòng tiếp theo, mỗi dòng chứa hai số nguyên $L$ và $R$ ($1 \\le L \\le R \\le N$).

### Dữ Liệu Ra
- Gồm $Q$ dòng, mỗi dòng in ra tổng doanh thu từ ngày $L$ đến ngày $R$.

### Ví Dụ
**Input:**
```
4 2
1000000000 1000000000 1000000000 1000000000
1 4
2 3
```

**Output:**
```
4000000000
2000000000
```
""",
        "solution_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, q;
    if (!(cin >> n >> q)) return 0;

    vector<long long> pref(n + 1, 0);
    for (int i = 1; i <= n; i++) {
        long long x;
        cin >> x;
        pref[i] = pref[i - 1] + x;
    }

    while (q--) {
        int l, r;
        cin >> l >> r;
        cout << pref[r] - pref[l - 1] << "\\n";
    }

    return 0;
}
""",
        "brute_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, q;
    if (!(cin >> n >> q)) return 0;

    vector<long long> a(n + 1);
    for (int i = 1; i <= n; i++) cin >> a[i];

    while (q--) {
        int l, r;
        cin >> l >> r;
        long long sum = 0;
        for (int i = l; i <= r; i++) sum += a[i];
        cout << sum << "\\n";
    }

    return 0;
}
""",
        "gen_type": "range_sum_pos"
    },

    # ─── 6 BÀI KIỂM TRA (EXAM POOL) ───────────────────────────────────────────
    {
        "code": "PS6_KT_1",
        "title": "Tổng Vùng Chữ Nhật 2D (2D Range Sum Query)",
        "loai_bai": "kiem_tra",
        "bai_goc_id": None,
        "difficulty": "Medium",
        "points": 100,
        "time_limit": 1000,
        "memory_limit": 256,
        "thoi_gian_toi_thieu_giay": 90,
        "gioi_han_phut": 40,
        "hints": [
            "Áp dụng nguyên lý bao hàm - loại trừ (Inclusion-Exclusion Principle) cho bảng 2 chiều.",
            "pref[r][c] = a[r][c] + pref[r - 1][c] + pref[r][c - 1] - pref[r - 1][c - 1]. Khi truy vấn vùng (x1, y1) đến (x2, y2), công thức là: pref[x2][y2] - pref[x1 - 1][y2] - pref[x2][y1 - 1] + pref[x1 - 1][y1 - 1].",
            "// Khung code gợi ý:\n#include <iostream>\n#include <vector>\nusing namespace std;\nlong long pref[1005][1005];\nint main() {\n    ios_base::sync_with_stdio(false); cin.tie(NULL);\n    int n, m, q; cin >> n >> m >> q;\n    for (int i = 1; i <= n; i++) {\n        for (int j = 1; j <= m; j++) {\n            long long x; cin >> x;\n            pref[i][j] = x + pref[i - 1][j] + pref[i][j - 1] - pref[i - 1][j - 1];\n        }\n    }\n    while (q--) {\n        int x1, y1, x2, y2;\n        cin >> x1 >> y1 >> x2 >> y2;\n        cout << pref[x2][y2] - pref[x1 - 1][y2] - pref[x2][y1 - 1] + pref[x1 - 1][y1 - 1] << \"\\n\";\n    }\n    return 0;\n}"
        ],
        "statement": """### Mô Tả Bài Toán
Cho một ma trận số nguyên $A$ kích thước $N \\times M$. Các hàng đánh số từ $1$ đến $N$, các cột đánh số từ $1$ đến $M$.
Có $Q$ truy vấn. Mỗi truy vấn gồm bốn số nguyên $x_1, y_1, x_2, y_2$ ($1 \\le x_1 \\le x_2 \\le N, 1 \\le y_1 \\le y_2 \\le M$), đại diện cho một hình chữ nhật con có góc trên-trái tại $(x_1, y_1)$ và góc dưới-phải tại $(x_2, y_2)$.
Yêu cầu: Hãy tính tổng tất cả các phần tử trong hình chữ nhật con đó:
$$S = \\sum_{i=x_1}^{x_2} \\sum_{j=y_1}^{y_2} A_{i, j}$$

### Dữ Liệu Vào
- Dòng 1: Ba số nguyên $N, M, Q$ ($1 \\le N, M \\le 1000, 1 \\le N \\times M \\le 10^5, 1 \\le Q \\le 10^5$).
- $N$ dòng tiếp theo, mỗi dòng chứa $M$ số nguyên $A_{i, j}$ ($-10^9 \\le A_{i, j} \\le 10^9$).
- $Q$ dòng tiếp theo, mỗi dòng chứa bốn số nguyên $x_1, y_1, x_2, y_2$.

### Dữ Liệu Ra
- Gồm $Q$ dòng, mỗi dòng in ra kết quả của truy vấn tương ứng.

### Ví Dụ
**Input:**
```
3 3 2
1 2 3
4 5 6
7 8 9
1 1 2 2
2 2 3 3
```

**Output:**
```
12
28
```
""",
        "solution_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, m, q;
    if (!(cin >> n >> m >> q)) return 0;

    vector<vector<long long>> pref(n + 1, vector<long long>(m + 1, 0));

    for (int i = 1; i <= n; i++) {
        for (int j = 1; j <= m; j++) {
            long long x;
            cin >> x;
            pref[i][j] = x + pref[i - 1][j] + pref[i][j - 1] - pref[i - 1][j - 1];
        }
    }

    while (q--) {
        int x1, y1, x2, y2;
        cin >> x1 >> y1 >> x2 >> y2;
        long long ans = pref[x2][y2] - pref[x1 - 1][y2] - pref[x2][y1 - 1] + pref[x1 - 1][y1 - 1];
        cout << ans << "\\n";
    }

    return 0;
}
""",
        "brute_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, m, q;
    if (!(cin >> n >> m >> q)) return 0;

    vector<vector<long long>> a(n + 1, vector<long long>(m + 1, 0));
    for (int i = 1; i <= n; i++) {
        for (int j = 1; j <= m; j++) cin >> a[i][j];
    }

    while (q--) {
        int x1, y1, x2, y2;
        cin >> x1 >> y1 >> x2 >> y2;
        long long sum = 0;
        for (int i = x1; i <= x2; i++) {
            for (int j = y1; j <= y2; j++) {
                sum += a[i][j];
            }
        }
        cout << sum << "\\n";
    }

    return 0;
}
""",
        "gen_type": "prefix_2d"
    },

    {
        "code": "PS6_KT_2",
        "title": "Cập Nhật Đoạn Bằng Mảng Hiệu (Difference Array Range Update)",
        "loai_bai": "kiem_tra",
        "bai_goc_id": None,
        "difficulty": "Medium",
        "points": 100,
        "time_limit": 1000,
        "memory_limit": 256,
        "thoi_gian_toi_thieu_giay": 75,
        "gioi_han_phut": 35,
        "hints": [
            "Nếu mỗi truy vấn cộng V vào đoạn [L, R] bạn dùng vòng lặp for thì sẽ bị TLE. Mảng hiệu (Difference Array) là phép biến đổi ngược của Mảng cộng dồn.",
            "Tạo mảng diff có kích thước N + 2 ban đầu toàn 0. Mỗi thao tác cộng V vào [L, R], ta chỉ cần: diff[L] += V và diff[R + 1] -= V. Sau khi xong toàn bộ Q thao tác, mảng kết quả chính là mảng cộng dồn của diff!",
            "// Khung code gợi ý:\n#include <iostream>\n#include <vector>\nusing namespace std;\n\nint main() {\n    ios_base::sync_with_stdio(false); cin.tie(NULL);\n    int n, q; cin >> n >> q;\n    vector<long long> diff(n + 2, 0);\n    while (q--) {\n        int l, r; long long v;\n        cin >> l >> r >> v;\n        diff[l] += v;\n        diff[r + 1] -= v;\n    }\n    long long cur = 0;\n    for (int i = 1; i <= n; i++) {\n        cur += diff[i];\n        cout << cur << (i == n ? \"\" : \" \");\n    }\n    cout << \"\\n\";\n    return 0;\n}"
        ],
        "statement": """### Mô Tả Bài Toán
Ban đầu bạn có một mảng $A$ gồm $N$ số nguyên đều bằng $0$: $A_1 = A_2 = \\dots = A_N = 0$.
Có $Q$ thao tác cập nhật. Mỗi thao tác cho ba số $L, R, V$ ($1 \\le L \\le R \\le N, -10^9 \\le V \\le 10^9$), yêu cầu cộng thêm giá trị $V$ vào tất cả các phần tử từ chỉ số $L$ đến $R$:
$$A_i \\leftarrow A_i + V \\quad (\\forall i \\in [L, R])$$

Yêu cầu: Hãy in ra các phần tử của mảng $A$ sau khi đã thực hiện xong toàn bộ $Q$ thao tác.

### Dữ Liệu Vào
- Dòng 1: Hai số nguyên $N$ và $Q$ ($1 \\le N, Q \\le 10^5$).
- $Q$ dòng tiếp theo, mỗi dòng chứa ba số nguyên $L, R, V$.

### Dữ Liệu Ra
- In ra một dòng duy nhất chứa $N$ số nguyên cách nhau bởi dấu cách, đại diện cho mảng $A$ sau $Q$ thao tác.

### Ví Dụ
**Input:**
```
5 3
1 3 2
2 4 3
3 5 -1
```

**Output:**
```
2 5 4 2 -1
```
""",
        "solution_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, q;
    if (!(cin >> n >> q)) return 0;

    vector<long long> diff(n + 2, 0);

    while (q--) {
        int l, r;
        long long v;
        cin >> l >> r >> v;
        diff[l] += v;
        diff[r + 1] -= v;
    }

    long long cur = 0;
    for (int i = 1; i <= n; i++) {
        cur += diff[i];
        cout << cur << (i == n ? "" : " ");
    }
    cout << "\\n";

    return 0;
}
""",
        "brute_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, q;
    if (!(cin >> n >> q)) return 0;

    vector<long long> a(n + 1, 0);

    while (q--) {
        int l, r;
        long long v;
        cin >> l >> r >> v;
        for (int i = l; i <= r; i++) {
            a[i] += v;
        }
    }

    for (int i = 1; i <= n; i++) {
        cout << a[i] << (i == n ? "" : " ");
    }
    cout << "\\n";

    return 0;
}
""",
        "gen_type": "diff_array"
    },

    {
        "code": "PS6_KT_3",
        "title": "Chỉ Số Cân Bằng (Equilibrium Pivot Index)",
        "loai_bai": "kiem_tra",
        "bai_goc_id": None,
        "difficulty": "Easy-Medium",
        "points": 100,
        "time_limit": 1000,
        "memory_limit": 256,
        "thoi_gian_toi_thieu_giay": 60,
        "gioi_han_phut": 30,
        "hints": [
            "Tại mỗi vị trí i, tổng các số bên trái là gì và tổng các số bên phải là gì?",
            "Gọi S là tổng toàn bộ mảng. Duyệt i từ 1 đến N và duy trì left_sum là tổng các phần tử trước i. Khi đó, tổng bên phải chính là (S - left_sum - A[i]). Ta chỉ cần kiểm tra xem left_sum == S - left_sum - A[i].",
            "// Khung code gợi ý:\n#include <iostream>\n#include <vector>\nusing namespace std;\n\nint main() {\n    ios_base::sync_with_stdio(false); cin.tie(NULL);\n    int n; cin >> n;\n    vector<long long> a(n + 1);\n    long long total = 0;\n    for (int i = 1; i <= n; i++) { cin >> a[i]; total += a[i]; }\n    long long left_sum = 0;\n    for (int i = 1; i <= n; i++) {\n        long long right_sum = total - left_sum - a[i];\n        if (left_sum == right_sum) { cout << i << \"\\n\"; return 0; }\n        left_sum += a[i];\n    }\n    cout << -1 << \"\\n\";\n    return 0;\n}"
        ],
        "statement": """### Mô Tả Bài Toán
Cho một mảng số nguyên $A$ gồm $N$ phần tử: $A_1, A_2, \\dots, A_N$.
Một chỉ số $i$ ($1 \\le i \\le N$) được gọi là **chỉ số cân bằng** nếu tổng các phần tử đứng trước nó bằng tổng các phần tử đứng sau nó:
$$\\sum_{j=1}^{i-1} A_j = \\sum_{j=i+1}^{N} A_j$$
*(Quy ước: Nếu $i = 1$ thì tổng bên trái bằng $0$; nếu $i = N$ thì tổng bên phải bằng $0$).*

Yêu cầu: Hãy tìm chỉ số cân bằng nhỏ nhất. Nếu không tồn tại chỉ số nào thỏa mãn, in ra `-1`.

### Dữ Liệu Vào
- Dòng 1: Một số nguyên $N$ ($1 \\le N \\le 2 \\cdot 10^5$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \\dots, A_N$ ($-10^9 \\le A_i \\le 10^9$).

### Dữ Liệu Ra
- In ra chỉ số cân bằng $i$ nhỏ nhất tìm được, hoặc `-1` nếu không có.

### Ví Dụ
**Input:**
```
7
-7 1 5 2 -4 3 0
```

**Output:**
```
4
```

### Giải Thích Ví Dụ
Tại vị trí $i = 4$:
- Tổng bên trái: $A[1] + A[2] + A[3] = (-7) + 1 + 5 = -1$.
- Tổng bên phải: $A[5] + A[6] + A[7] = (-4) + 3 + 0 = -1$.
Hai tổng bằng nhau nên $4$ là chỉ số cân bằng.
""",
        "solution_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n;
    if (!(cin >> n)) return 0;

    vector<long long> a(n + 1);
    long long total = 0;

    for (int i = 1; i <= n; i++) {
        cin >> a[i];
        total += a[i];
    }

    long long left_sum = 0;
    for (int i = 1; i <= n; i++) {
        long long right_sum = total - left_sum - a[i];
        if (left_sum == right_sum) {
            cout << i << "\\n";
            return 0;
        }
        left_sum += a[i];
    }

    cout << -1 << "\\n";
    return 0;
}
""",
        "brute_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n;
    if (!(cin >> n)) return 0;

    vector<long long> a(n + 1);
    for (int i = 1; i <= n; i++) cin >> a[i];

    for (int i = 1; i <= n; i++) {
        long long left_sum = 0, right_sum = 0;
        for (int j = 1; j < i; j++) left_sum += a[j];
        for (int j = i + 1; j <= n; j++) right_sum += a[j];
        if (left_sum == right_sum) {
            cout << i << "\\n";
            return 0;
        }
    }

    cout << -1 << "\\n";
    return 0;
}
""",
        "gen_type": "equilibrium"
    },

    {
        "code": "PS6_KT_4",
        "title": "Đoạn Con Chia Hết Cho K (Subarray Divisible by K)",
        "loai_bai": "kiem_tra",
        "bai_goc_id": None,
        "difficulty": "Medium",
        "points": 100,
        "time_limit": 1000,
        "memory_limit": 256,
        "thoi_gian_toi_thieu_giay": 90,
        "gioi_han_phut": 40,
        "hints": [
            "Tổng đoạn [L, R] chia hết cho K khi và chỉ khi hai giá trị tiền tố pref[R] và pref[L-1] có cùng số dư khi chia cho K: pref[R] ≡ pref[L-1] (mod K).",
            "Đếm số lần xuất hiện của mỗi số dư rem (từ 0 đến K - 1). Chú ý khi tính số dư của số âm: dùng công thức ((pref % K) + K) % K để số dư luôn không âm.",
            "// Khung code gợi ý:\n#include <iostream>\n#include <vector>\nusing namespace std;\n\nint main() {\n    ios_base::sync_with_stdio(false); cin.tie(NULL);\n    int n; long long k; cin >> n >> k;\n    vector<long long> cnt(k, 0);\n    cnt[0] = 1; // pref[0] = 0 chia K dư 0\n    long long pref = 0, ans = 0;\n    for (int i = 1; i <= n; i++) {\n        long long x; cin >> x;\n        pref += x;\n        long long rem = ((pref % k) + k) % k;\n        ans += cnt[rem];\n        cnt[rem]++;\n    }\n    cout << ans << \"\\n\";\n    return 0;\n}"
        ],
        "statement": """### Mô Tả Bài Toán
Cho một mảng số nguyên $A$ gồm $N$ phần tử: $A_1, A_2, \\dots, A_N$ và một số nguyên dương $K$.
Yêu cầu: Hãy đếm số lượng đoạn con liên tiếp $[L, R]$ ($1 \\le L \\le R \\le N$) sao cho tổng các phần tử trong đoạn chia hết cho $K$:
$$\\left(\\sum_{i=L}^{R} A_i\\right) \\pmod K = 0$$

### Dữ Liệu Vào
- Dòng 1: Hai số nguyên $N$ và $K$ ($1 \\le N \\le 10^5, 2 \\le K \\le 10^4$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \\dots, A_N$ ($-10^9 \\le A_i \\le 10^9$).

### Dữ Liệu Ra
- In ra một số nguyên duy nhất là số lượng đoạn con có tổng chia hết cho $K$.

### Ví Dụ
**Input:**
```
6 5
4 5 0 -2 -3 1
```

**Output:**
```
7
```
""",
        "solution_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n;
    long long k;
    if (!(cin >> n >> k)) return 0;

    vector<long long> cnt(k, 0);
    cnt[0] = 1;

    long long currentPref = 0;
    long long ans = 0;

    for (int i = 1; i <= n; i++) {
        long long x;
        cin >> x;
        currentPref += x;

        long long rem = ((currentPref % k) + k) % k;
        ans += cnt[rem];
        cnt[rem]++;
    }

    cout << ans << "\\n";
    return 0;
}
""",
        "brute_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n;
    long long k;
    if (!(cin >> n >> k)) return 0;

    vector<long long> a(n);
    for (int i = 0; i < n; i++) cin >> a[i];

    long long ans = 0;
    for (int i = 0; i < n; i++) {
        long long sum = 0;
        for (int j = i; j < n; j++) {
            sum += a[j];
            if (sum % k == 0) ans++;
        }
    }

    cout << ans << "\\n";
    return 0;
}
""",
        "gen_type": "divisible_k"
    },

    {
        "code": "PS6_KT_5",
        "title": "Đoạn Con Nhị Phân Cân Bằng Dài Nhất (Longest Balanced Subarray)",
        "loai_bai": "kiem_tra",
        "bai_goc_id": None,
        "difficulty": "Medium",
        "points": 100,
        "time_limit": 1000,
        "memory_limit": 256,
        "thoi_gian_toi_thieu_giay": 75,
        "gioi_han_phut": 35,
        "hints": [
            "Số lượng số 0 bằng số lượng số 1 nghĩa là: nếu ta coi số 0 là -1 và số 1 là +1, thì tổng của đoạn con đó bằng 0!",
            "Khi mảng chuyển thành -1 và +1, bài toán quy về: Tìm đoạn con có tổng bằng 0 dài nhất. Đoạn [L, R] có tổng bằng 0 khi pref[R] == pref[L-1]. Ghi nhớ vị trí xuất hiện ĐẦU TIÊN của mỗi giá trị pref.",
            "// Khung code gợi ý:\n#include <iostream>\n#include <vector>\n#include <map>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    ios_base::sync_with_stdio(false); cin.tie(NULL);\n    int n; cin >> n;\n    map<int, int> first_idx;\n    first_idx[0] = 0; // pref[0] xuất hiện tại vị trí 0\n    int pref = 0, maxLen = 0;\n    for (int i = 1; i <= n; i++) {\n        int x; cin >> x;\n        pref += (x == 1 ? 1 : -1);\n        if (first_idx.count(pref)) maxLen = max(maxLen, i - first_idx[pref]);\n        else first_idx[pref] = i;\n    }\n    cout << maxLen << \"\\n\";\n    return 0;\n}"
        ],
        "statement": """### Mô Tả Bài Toán
Cho một mảng nhị phân $A$ gồm $N$ phần tử, mỗi phần tử chỉ nhận giá trị $0$ hoặc $1$.
Yêu cầu: Hãy tìm độ dài lớn nhất của một đoạn con liên tiếp chứa số lượng số $0$ đúng bằng số lượng số $1$. Nếu không có đoạn nào, in ra $0$.

### Dữ Liệu Vào
- Dòng 1: Một số nguyên $N$ ($1 \\le N \\le 2 \\cdot 10^5$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \\dots, A_N$ ($A_i \\in \\{0, 1\\}$).

### Dữ Liệu Ra
- In ra một số nguyên duy nhất là độ dài lớn nhất tìm được.

### Ví Dụ
**Input:**
```
6
0 1 0 0 1 1
```

**Output:**
```
6
```

### Giải Thích Ví Dụ
Toàn bộ đoạn con từ 1 đến 6 có ba số 0 và ba số 1, vậy độ dài lớn nhất là 6.
""",
        "solution_cpp": """#include <iostream>
#include <vector>
#include <map>
#include <algorithm>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n;
    if (!(cin >> n)) return 0;

    map<int, int> first_idx;
    first_idx[0] = 0;

    int pref = 0;
    int maxLen = 0;

    for (int i = 1; i <= n; i++) {
        int x;
        cin >> x;
        pref += (x == 1 ? 1 : -1);

        auto it = first_idx.find(pref);
        if (it != first_idx.end()) {
            maxLen = max(maxLen, i - it->second);
        } else {
            first_idx[pref] = i;
        }
    }

    cout << maxLen << "\\n";
    return 0;
}
""",
        "brute_cpp": """#include <iostream>
#include <vector>
#include <algorithm>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n;
    if (!(cin >> n)) return 0;

    vector<int> a(n + 1);
    for (int i = 1; i <= n; i++) cin >> a[i];

    int maxLen = 0;
    for (int i = 1; i <= n; i++) {
        int c0 = 0, c1 = 0;
        for (int j = i; j <= n; j++) {
            if (a[j] == 0) c0++;
            else c1++;
            if (c0 == c1) {
                maxLen = max(maxLen, j - i + 1);
            }
        }
    }

    cout << maxLen << "\\n";
    return 0;
}
""",
        "gen_type": "binary_balanced"
    },

    {
        "code": "PS6_KT_6",
        "title": "Tổng Đoạn Con Có Trọng Số (Weighted Range Sum)",
        "loai_bai": "kiem_tra",
        "bai_goc_id": None,
        "difficulty": "Medium-Hard",
        "points": 100,
        "time_limit": 1000,
        "memory_limit": 256,
        "thoi_gian_toi_thieu_giay": 90,
        "gioi_han_phut": 45,
        "hints": [
            "Khai triển biểu thức (i - L + 1) * A[i] = i * A[i] - (L - 1) * A[i].",
            "Ta cần 2 mảng tiền tố: P1[i] = sum(A[1..i]) và P2[i] = sum(j * A[j] for j=1..i). Khi đó tổng cần tính trong đoạn [L, R] là (P2[R] - P2[L - 1]) - (L - 1) * (P1[R] - P1[L - 1]). Cả hai mảng tiền tố đều tính được trong O(1).",
            "// Khung code gợi ý:\n#include <iostream>\n#include <vector>\nusing namespace std;\n\nint main() {\n    ios_base::sync_with_stdio(false); cin.tie(NULL);\n    int n, q; cin >> n >> q;\n    vector<long long> p1(n + 1, 0), p2(n + 1, 0);\n    for (int i = 1; i <= n; i++) {\n        long long x; cin >> x;\n        p1[i] = p1[i - 1] + x;\n        p2[i] = p2[i - 1] + 1LL * i * x;\n    }\n    while (q--) {\n        long long l, r;\n        cin >> l >> r;\n        long long sum2 = p2[r] - p2[l - 1];\n        long long sum1 = p1[r] - p1[l - 1];\n        cout << sum2 - (l - 1) * sum1 << \"\\n\";\n    }\n    return 0;\n}"
        ],
        "statement": """### Mô Tả Bài Toán
Cho một mảng số nguyên $A$ gồm $N$ phần tử: $A_1, A_2, \\dots, A_N$.
Bạn có $Q$ truy vấn. Mỗi truy vấn gồm hai số nguyên $L$ và $R$ ($1 \\le L \\le R \\le N$).
Yêu cầu: Hãy tính tổng có trọng số tăng dần trong đoạn $[L, R]$:
$$W = \\sum_{i=L}^{R} (i - L + 1) \\cdot A_i = 1 \\cdot A_L + 2 \\cdot A_{L+1} + \\dots + (R - L + 1) \\cdot A_R$$

### Dữ Liệu Vào
- Dòng 1: Hai số nguyên $N$ và $Q$ ($1 \\le N, Q \\le 10^5$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \\dots, A_N$ ($-10^6 \\le A_i \\le 10^6$).
- $Q$ dòng tiếp theo, mỗi dòng chứa hai số nguyên $L$ và $R$ ($1 \\le L \\le R \\le N$).

### Dữ Liệu Ra
- Gồm $Q$ dòng, mỗi dòng in ra giá trị của tổng có trọng số tương ứng.

### Ví Dụ
**Input:**
```
4 2
3 2 4 1
1 3
2 4
```

**Output:**
```
19
13
```

### Giải Thích Ví Dụ
- Truy vấn 1: $[1, 3] \\to 1 \\cdot 3 + 2 \\cdot 2 + 3 \\cdot 4 = 3 + 4 + 12 = 19$.
- Truy vấn 2: $[2, 4] \\to 1 \\cdot 2 + 2 \\cdot 4 + 3 \\cdot 1 = 2 + 8 + 3 = 13$.
""",
        "solution_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, q;
    if (!(cin >> n >> q)) return 0;

    vector<long long> p1(n + 1, 0);
    vector<long long> p2(n + 1, 0);

    for (int i = 1; i <= n; i++) {
        long long x;
        cin >> x;
        p1[i] = p1[i - 1] + x;
        p2[i] = p2[i - 1] + 1LL * i * x;
    }

    while (q--) {
        long long l, r;
        cin >> l >> r;
        long long sum2 = p2[r] - p2[l - 1];
        long long sum1 = p1[r] - p1[l - 1];
        long long ans = sum2 - (l - 1) * sum1;
        cout << ans << "\\n";
    }

    return 0;
}
""",
        "brute_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, q;
    if (!(cin >> n >> q)) return 0;

    vector<long long> a(n + 1);
    for (int i = 1; i <= n; i++) cin >> a[i];

    while (q--) {
        long long l, r;
        cin >> l >> r;
        long long ans = 0;
        for (long long i = l; i <= r; i++) {
            ans += (i - l + 1) * a[i];
        }
        cout << ans << "\\n";
    }

    return 0;
}
""",
        "gen_type": "weighted_range"
    },

    # ─── 3 BÀI ĐỆM ────────────────────────────────────────────────────────────
    {
        "code": "PS6_DEM_1",
        "title": "Xây Dựng Mảng Tiền Tố (Prefix Sum Array Construction)",
        "loai_bai": "dem",
        "bai_goc_id": "PS6_GOC_1",
        "difficulty": "Very Easy",
        "points": 100,
        "time_limit": 1000,
        "memory_limit": 256,
        "thoi_gian_toi_thieu_giay": 30,
        "gioi_han_phut": None,
        "hints": [
            "Tạo một biến tổng dồn pref = 0. Mỗi khi đọc vào một phần tử A[i], ta cộng A[i] vào pref và in giá trị đó ra.",
            "Dùng công thức: pref[i] = pref[i-1] + a[i] với pref[0] = 0. In pref[1], pref[2], ..., pref[N] cách nhau dấu cách.",
            "// Khung code gợi ý:\n#include <iostream>\nusing namespace std;\nint main() {\n    int n; cin >> n;\n    long long sum = 0;\n    for (int i = 1; i <= n; i++) {\n        long long x; cin >> x;\n        sum += x;\n        cout << sum << (i == n ? \"\" : \" \");\n    }\n    cout << \"\\n\";\n    return 0;\n}"
        ],
        "statement": """### Mô Tả Bài Toán
Cho một dãy số nguyên $A$ gồm $N$ phần tử: $A_1, A_2, \\dots, A_N$.
Hãy xây dựng và in ra mảng tiền tố $P$ của dãy số này, trong đó:
$$P_i = \\sum_{j=1}^{i} A_j = A_1 + A_2 + \\dots + A_i \\quad (1 \\le i \\le N)$$

### Dữ Liệu Vào
- Dòng 1: Một số nguyên $N$ ($1 \\le N \\le 10^5$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \\dots, A_N$ ($-10^9 \\le A_i \\le 10^9$).

### Dữ Liệu Ra
- In ra $N$ số nguyên $P_1, P_2, \\dots, P_N$ cách nhau bởi dấu cách trên một dòng.

### Ví Dụ
**Input:**
```
5
2 4 1 7 3
```

**Output:**
```
2 6 7 14 17
```
""",
        "solution_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n;
    if (!(cin >> n)) return 0;

    long long cur = 0;
    for (int i = 1; i <= n; i++) {
        long long x;
        cin >> x;
        cur += x;
        cout << cur << (i == n ? "" : " ");
    }
    cout << "\\n";

    return 0;
}
""",
        "brute_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n;
    if (!(cin >> n)) return 0;

    vector<long long> a(n + 1);
    for (int i = 1; i <= n; i++) cin >> a[i];

    for (int i = 1; i <= n; i++) {
        long long s = 0;
        for (int j = 1; j <= i; j++) s += a[j];
        cout << s << (i == n ? "" : " ");
    }
    cout << "\\n";

    return 0;
}
""",
        "gen_type": "prefix_construct"
    },

    {
        "code": "PS6_DEM_2",
        "title": "Đếm Số Dương Trong Đoạn (Range Positive Count)",
        "loai_bai": "dem",
        "bai_goc_id": "PS6_GOC_1",
        "difficulty": "Easy",
        "points": 100,
        "time_limit": 1000,
        "memory_limit": 256,
        "thoi_gian_toi_thieu_giay": 45,
        "gioi_han_phut": None,
        "hints": [
            "Chuyển đổi mỗi phần tử A[i] thành 1 nếu A[i] > 0, và thành 0 nếu A[i] <= 0.",
            "Tạo mảng tiền tố đếm số dương: pref[i] = pref[i-1] + (A[i] > 0). Kết quả truy vấn [L, R] là pref[R] - pref[L-1].",
            "// Khung code gợi ý:\n#include <iostream>\n#include <vector>\nusing namespace std;\nint main() {\n    ios_base::sync_with_stdio(false); cin.tie(NULL);\n    int n, q; cin >> n >> q;\n    vector<int> pref(n + 1, 0);\n    for (int i = 1; i <= n; i++) {\n        long long x; cin >> x;\n        pref[i] = pref[i - 1] + (x > 0 ? 1 : 0);\n    }\n    while (q--) {\n        int l, r; cin >> l >> r;\n        cout << pref[r] - pref[l - 1] << \"\\n\";\n    }\n    return 0;\n}"
        ],
        "statement": """### Mô Tả Bài Toán
Cho một dãy số nguyên $A$ gồm $N$ phần tử: $A_1, A_2, \\dots, A_N$.
Có $Q$ truy vấn. Mỗi truy vấn gồm hai số $L, R$ ($1 \\le L \\le R \\le N$).
Yêu cầu: Hãy đếm số lượng số dương ($A_i > 0$) trong đoạn con từ chỉ số $L$ đến $R$.

### Dữ Liệu Vào
- Dòng 1: Hai số nguyên $N$ và $Q$ ($1 \\le N, Q \\le 10^5$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \\dots, A_N$ ($-10^9 \\le A_i \\le 10^9$).
- $Q$ dòng tiếp theo, mỗi dòng chứa hai số $L, R$.

### Dữ Liệu Ra
- Gồm $Q$ dòng, mỗi dòng in ra số lượng số dương trong đoạn $[L, R]$.

### Ví Dụ
**Input:**
```
5 2
-3 2 0 5 -1
1 4
3 5
```

**Output:**
```
2
1
```
""",
        "solution_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, q;
    if (!(cin >> n >> q)) return 0;

    vector<int> pref(n + 1, 0);
    for (int i = 1; i <= n; i++) {
        long long x;
        cin >> x;
        pref[i] = pref[i - 1] + (x > 0 ? 1 : 0);
    }

    while (q--) {
        int l, r;
        cin >> l >> r;
        cout << pref[r] - pref[l - 1] << "\\n";
    }

    return 0;
}
""",
        "brute_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, q;
    if (!(cin >> n >> q)) return 0;

    vector<long long> a(n + 1);
    for (int i = 1; i <= n; i++) cin >> a[i];

    while (q--) {
        int l, r;
        cin >> l >> r;
        int cnt = 0;
        for (int i = l; i <= r; i++) {
            if (a[i] > 0) cnt++;
        }
        cout << cnt << "\\n";
    }

    return 0;
}
""",
        "gen_type": "range_positive"
    },

    {
        "code": "PS6_DEM_3",
        "title": "Tính Tổng Từ Đầu Đến R (Prefix Range Sum From 1 to R)",
        "loai_bai": "dem",
        "bai_goc_id": "PS6_GOC_1",
        "difficulty": "Very Easy",
        "points": 100,
        "time_limit": 1000,
        "memory_limit": 256,
        "thoi_gian_toi_thieu_giay": 30,
        "gioi_han_phut": None,
        "hints": [
            "Mỗi câu hỏi chỉ hỏi tổng từ 1 đến R, không có L! Giá trị này chính là gì trong mảng tiền tố?",
            "Tổng từ 1 đến R chính là pref[R]. Bạn không cần trừ bất cứ thứ gì!",
            "// Khung code gợi ý:\n#include <iostream>\n#include <vector>\nusing namespace std;\nint main() {\n    ios_base::sync_with_stdio(false); cin.tie(NULL);\n    int n, q; cin >> n >> q;\n    vector<long long> pref(n + 1, 0);\n    for (int i = 1; i <= n; i++) {\n        long long x; cin >> x;\n        pref[i] = pref[i - 1] + x;\n    }\n    while (q--) {\n        int r; cin >> r;\n        cout << pref[r] << \"\\n\";\n    }\n    return 0;\n}"
        ],
        "statement": """### Mô Tả Bài Toán
Cho một dãy số nguyên $A$ gồm $N$ phần tử: $A_1, A_2, \\dots, A_N$.
Bạn có $Q$ truy vấn. Mỗi truy vấn chỉ gồm một số nguyên $R$ ($1 \\le R \\le N$), yêu cầu tính tổng tất cả các phần tử từ vị trí đầu tiên đến vị trí thứ $R$:
$$S = \\sum_{i=1}^{R} A_i = A_1 + A_2 + \\dots + A_R$$

### Dữ Liệu Vào
- Dòng 1: Hai số nguyên $N$ và $Q$ ($1 \\le N, Q \\le 10^5$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \\dots, A_N$ ($-10^9 \\le A_i \\le 10^9$).
- $Q$ dòng tiếp theo, mỗi dòng chứa một số nguyên $R$.

### Dữ Liệu Ra
- Gồm $Q$ dòng, mỗi dòng in ra kết quả của truy vấn tương ứng.

### Ví Dụ
**Input:**
```
4 3
5 -2 8 3
1
3
4
```

**Output:**
```
5
11
14
```
""",
        "solution_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, q;
    if (!(cin >> n >> q)) return 0;

    vector<long long> pref(n + 1, 0);
    for (int i = 1; i <= n; i++) {
        long long x;
        cin >> x;
        pref[i] = pref[i - 1] + x;
    }

    while (q--) {
        int r;
        cin >> r;
        cout << pref[r] << "\\n";
    }

    return 0;
}
""",
        "brute_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, q;
    if (!(cin >> n >> q)) return 0;

    vector<long long> a(n + 1);
    for (int i = 1; i <= n; i++) cin >> a[i];

    while (q--) {
        int r;
        cin >> r;
        long long sum = 0;
        for (int i = 1; i <= r; i++) sum += a[i];
        cout << sum << "\\n";
    }

    return 0;
}
""",
        "gen_type": "prefix_to_r"
    },

    # ─── 4 BÀI ÔN LẠI (SPACED REVIEW) ─────────────────────────────────────────
    {
        "code": "PS6_ON_1",
        "title": "Kiểm Tra Đoạn Toàn Số Một (Range All Ones Check)",
        "loai_bai": "on_lai",
        "bai_goc_id": None,
        "difficulty": "Easy",
        "points": 100,
        "time_limit": 1000,
        "memory_limit": 256,
        "thoi_gian_toi_thieu_giay": 45,
        "gioi_han_phut": None,
        "hints": [
            "Đoạn [L, R] có độ dài là bao nhiêu? Độ dài là (R - L + 1). Nếu tất cả các phần tử trong đoạn đều là số 1 thì tổng của đoạn đó phải bằng bao nhiêu?",
            "Tổng của đoạn [L, R] toàn số 1 phải bằng đúng độ dài (R - L + 1). Tính tổng đoạn bằng pref[R] - pref[L-1]. Nếu pref[R] - pref[L-1] == R - L + 1 thì in YES, ngược lại in NO.",
            "// Khung code gợi ý:\n#include <iostream>\n#include <vector>\nusing namespace std;\nint main() {\n    ios_base::sync_with_stdio(false); cin.tie(NULL);\n    int n, q; cin >> n >> q;\n    vector<int> pref(n + 1, 0);\n    for (int i = 1; i <= n; i++) {\n        int x; cin >> x;\n        pref[i] = pref[i - 1] + x;\n    }\n    while (q--) {\n        int l, r; cin >> l >> r;\n        if (pref[r] - pref[l - 1] == r - l + 1) cout << \"YES\\n\";\n        else cout << \"NO\\n\";\n    }\n    return 0;\n}"
        ],
        "statement": """### Mô Tả Bài Toán
Cho một mảng nhị phân $A$ gồm $N$ phần tử ($A_i \\in \\{0, 1\\}$).
Có $Q$ truy vấn. Mỗi truy vấn gồm hai số $L$ và $R$ ($1 \\le L \\le R \\le N$).
Yêu cầu: Hãy kiểm tra xem trong đoạn con từ chỉ số $L$ đến $R$, tất cả các phần tử có đều bằng $1$ hay không?
In ra `YES` nếu đúng, ngược lại in ra `NO`.

### Dữ Liệu Vào
- Dòng 1: Hai số nguyên $N$ và $Q$ ($1 \\le N, Q \\le 10^5$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \\dots, A_N$ ($A_i \\in \\{0, 1\\}$).
- $Q$ dòng tiếp theo, mỗi dòng chứa hai số $L, R$.

### Dữ Liệu Ra
- Gồm $Q$ dòng, mỗi dòng in ra `YES` hoặc `NO`.

### Ví Dụ
**Input:**
```
6 3
1 1 1 0 1 1
1 3
2 4
5 6
```

**Output:**
```
YES
NO
YES
```
""",
        "solution_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, q;
    if (!(cin >> n >> q)) return 0;

    vector<int> pref(n + 1, 0);
    for (int i = 1; i <= n; i++) {
        int x;
        cin >> x;
        pref[i] = pref[i - 1] + x;
    }

    while (q--) {
        int l, r;
        cin >> l >> r;
        if (pref[r] - pref[l - 1] == r - l + 1) {
            cout << "YES\\n";
        } else {
            cout << "NO\\n";
        }
    }

    return 0;
}
""",
        "brute_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, q;
    if (!(cin >> n >> q)) return 0;

    vector<int> a(n + 1);
    for (int i = 1; i <= n; i++) cin >> a[i];

    while (q--) {
        int l, r;
        cin >> l >> r;
        bool allOne = true;
        for (int i = l; i <= r; i++) {
            if (a[i] != 1) {
                allOne = false;
                break;
            }
        }
        cout << (allOne ? "YES" : "NO") << "\\n";
    }

    return 0;
}
""",
        "gen_type": "all_ones"
    },

    {
        "code": "PS6_ON_2",
        "title": "Tồn Tại Đoạn Con Tổng Bằng Không (Zero Sum Subarray Exists)",
        "loai_bai": "on_lai",
        "bai_goc_id": None,
        "difficulty": "Easy-Medium",
        "points": 100,
        "time_limit": 1000,
        "memory_limit": 256,
        "thoi_gian_toi_thieu_giay": 60,
        "gioi_han_phut": None,
        "hints": [
            "Đoạn con [L, R] có tổng bằng 0 khi pref[R] - pref[L-1] = 0 <=> pref[R] == pref[L-1].",
            "Nếu trong mảng tiền tố có hai vị trí mang cùng một giá trị (hoặc có pref[i] == 0), thì chắc chắn tồn tại một đoạn con có tổng bằng 0. Dùng std::set để kiểm tra sự trùng lặp.",
            "// Khung code gợi ý:\n#include <iostream>\n#include <vector>\n#include <set>\nusing namespace std;\nint main() {\n    ios_base::sync_with_stdio(false); cin.tie(NULL);\n    int n; cin >> n;\n    set<long long> seen;\n    seen.insert(0);\n    long long pref = 0;\n    for (int i = 1; i <= n; i++) {\n        long long x; cin >> x;\n        pref += x;\n        if (seen.count(pref)) { cout << \"YES\\n\"; return 0; }\n        seen.insert(pref);\n    }\n    cout << \"NO\\n\";\n    return 0;\n}"
        ],
        "statement": """### Mô Tả Bài Toán
Cho một mảng số nguyên $A$ gồm $N$ phần tử: $A_1, A_2, \\dots, A_N$.
Yêu cầu: Hãy kiểm tra xem trong mảng có tồn tại ít nhất một đoạn con liên tiếp khác rỗng $[L, R]$ ($1 \\le L \\le R \\le N$) sao cho tổng các phần tử trong đoạn đúng bằng $0$ hay không:
$$\\sum_{i=L}^{R} A_i = 0$$

In ra `YES` nếu có, ngược lại in ra `NO`.

### Dữ Liệu Vào
- Dòng 1: Một số nguyên $N$ ($1 \\le N \\le 10^5$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \\dots, A_N$ ($-10^9 \\le A_i \\le 10^9$).

### Dữ Liệu Ra
- In ra `YES` hoặc `NO`.

### Ví Dụ
**Input:**
```
5
4 2 -3 1 6
```

**Output:**
```
YES
```

### Giải Thích Ví Dụ
Đoạn $[2, 4]$ có tổng là $2 + (-3) + 1 = 0$. Do đó kết quả là `YES`.
""",
        "solution_cpp": """#include <iostream>
#include <vector>
#include <set>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n;
    if (!(cin >> n)) return 0;

    set<long long> seen;
    seen.insert(0);

    long long pref = 0;
    for (int i = 1; i <= n; i++) {
        long long x;
        cin >> x;
        pref += x;
        if (seen.find(pref) != seen.end()) {
            cout << "YES\\n";
            return 0;
        }
        seen.insert(pref);
    }

    cout << "NO\\n";
    return 0;
}
""",
        "brute_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n;
    if (!(cin >> n)) return 0;

    vector<long long> a(n);
    for (int i = 0; i < n; i++) cin >> a[i];

    for (int i = 0; i < n; i++) {
        long long sum = 0;
        for (int j = i; j < n; j++) {
            sum += a[j];
            if (sum == 0) {
                cout << "YES\\n";
                return 0;
            }
        }
    }

    cout << "NO\\n";
    return 0;
}
""",
        "gen_type": "zero_sum"
    },

    {
        "code": "PS6_ON_3",
        "title": "Điểm Chia Đôi Cân Bằng (Equal Split Point)",
        "loai_bai": "on_lai",
        "bai_goc_id": None,
        "difficulty": "Easy",
        "points": 100,
        "time_limit": 1000,
        "memory_limit": 256,
        "thoi_gian_toi_thieu_giay": 45,
        "gioi_han_phut": None,
        "hints": [
            "Nếu tổng toàn bộ mảng là một số lẻ thì có thể chia thành hai nửa có tổng bằng nhau được không? Chắc chắn không!",
            "Tính tổng toàn mảng là S. Nếu S lẻ, in -1. Nếu S chẵn, mục tiêu là tìm chỉ số k nhỏ nhất sao cho pref[k] == S / 2.",
            "// Khung code gợi ý:\n#include <iostream>\n#include <vector>\nusing namespace std;\nint main() {\n    ios_base::sync_with_stdio(false); cin.tie(NULL);\n    int n; cin >> n;\n    vector<long long> a(n + 1);\n    long long total = 0;\n    for (int i = 1; i <= n; i++) { cin >> a[i]; total += a[i]; }\n    if (total % 2 != 0) { cout << -1 << \"\\n\"; return 0; }\n    long long target = total / 2, cur = 0;\n    for (int i = 1; i < n; i++) {\n        cur += a[i];\n        if (cur == target) { cout << i << \"\\n\"; return 0; }\n    }\n    cout << -1 << \"\\n\";\n    return 0;\n}"
        ],
        "statement": """### Mô Tả Bài Toán
Cho một mảng $A$ gồm $N$ số nguyên dương: $A_1, A_2, \\dots, A_N$ ($A_i \\ge 1$).
Yêu cầu: Hãy tìm một vị trí chia $k$ ($1 \\le k < N$) nhỏ nhất sao cho tổng nửa đầu $[1..k]$ bằng đúng tổng nửa sau $[k+1..N]$:
$$\\sum_{i=1}^{k} A_i = \\sum_{i=k+1}^{N} A_i$$

Nếu tìm được, hãy in ra chỉ số $k$. Nếu không thể chia, in ra `-1`.

### Dữ Liệu Vào
- Dòng 1: Một số nguyên $N$ ($2 \\le N \\le 10^5$).
- Dòng 2: $N$ số nguyên dương $A_1, A_2, \\dots, A_N$ ($1 \\le A_i \\le 10^9$).

### Dữ Liệu Ra
- In ra chỉ số $k$ nhỏ nhất, hoặc `-1` nếu không có.

### Ví Dụ
**Input:**
```
5
1 3 2 4 2
```

**Output:**
```
3
```

### Giải Thích Ví Dụ
Với $k = 3$:
- Nửa đầu: $A[1] + A[2] + A[3] = 1 + 3 + 2 = 6$.
- Nửa sau: $A[4] + A[5] = 4 + 2 = 6$.
Hai nửa có tổng bằng nhau, do đó kết quả là $3$.
""",
        "solution_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n;
    if (!(cin >> n)) return 0;

    vector<long long> a(n + 1);
    long long total = 0;

    for (int i = 1; i <= n; i++) {
        cin >> a[i];
        total += a[i];
    }

    if (total % 2 != 0) {
        cout << -1 << "\\n";
        return 0;
    }

    long long target = total / 2;
    long long cur = 0;

    for (int i = 1; i < n; i++) {
        cur += a[i];
        if (cur == target) {
            cout << i << "\\n";
            return 0;
        }
    }

    cout << -1 << "\\n";
    return 0;
}
""",
        "brute_cpp": """#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n;
    if (!(cin >> n)) return 0;

    vector<long long> a(n + 1);
    for (int i = 1; i <= n; i++) cin >> a[i];

    for (int k = 1; k < n; k++) {
        long long s1 = 0, s2 = 0;
        for (int i = 1; i <= k; i++) s1 += a[i];
        for (int i = k + 1; i <= n; i++) s2 += a[i];
        if (s1 == s2) {
            cout << k << "\\n";
            return 0;
        }
    }

    cout << -1 << "\\n";
    return 0;
}
""",
        "gen_type": "split_point"
    },

    {
        "code": "PS6_ON_4",
        "title": "Đếm Ký Tự Nguyên Âm Trong Đoạn (Range Vowel Count)",
        "loai_bai": "on_lai",
        "bai_goc_id": None,
        "difficulty": "Easy",
        "points": 100,
        "time_limit": 1000,
        "memory_limit": 256,
        "thoi_gian_toi_thieu_giay": 45,
        "gioi_han_phut": None,
        "hints": [
            "Các ký tự nguyên âm trong bảng chữ cái tiếng Anh là: 'a', 'e', 'i', 'o', 'u'.",
            "Tạo một hàm kiểm tra xem ký tự có phải nguyên âm không: bool isVowel(char c). Tạo mảng tiền tố pref[i] = pref[i-1] + isVowel(S[i-1]). Kết quả truy vấn [L, R] là pref[R] - pref[L-1].",
            "// Khung code gợi ý:\n#include <iostream>\n#include <string>\n#include <vector>\nusing namespace std;\nbool isVowel(char c) {\n    return c == 'a' || c == 'e' || c == 'i' || c == 'o' || c == 'u';\n}\nint main() {\n    ios_base::sync_with_stdio(false); cin.tie(NULL);\n    int n, q; cin >> n >> q;\n    string s; cin >> s;\n    vector<int> pref(n + 1, 0);\n    for (int i = 1; i <= n; i++) pref[i] = pref[i - 1] + (isVowel(s[i - 1]) ? 1 : 0);\n    while (q--) {\n        int l, r; cin >> l >> r;\n        cout << pref[r] - pref[l - 1] << \"\\n\";\n    }\n    return 0;\n}"
        ],
        "statement": """### Mô Tả Bài Toán
Cho một xâu ký tự $S$ có độ dài $N$ gồm các chữ cái tiếng Anh in thường.
Có $Q$ truy vấn. Mỗi truy vấn gồm hai số $L, R$ ($1 \\le L \\le R \\le N$).
Yêu cầu: Hãy đếm số lượng ký tự nguyên âm (`'a'`, `'e'`, `'i'`, `'o'`, `'u'`) xuất hiện trong đoạn con $S[L..R]$.

### Dữ Liệu Vào
- Dòng 1: Hai số nguyên $N$ và $Q$ ($1 \\le N, Q \\le 10^5$).
- Dòng 2: Xâu $S$ gồm $N$ ký tự in thường.
- $Q$ dòng tiếp theo, mỗi dòng chứa hai số $L, R$.

### Dữ Liệu Ra
- Gồm $Q$ dòng, mỗi dòng in ra số lượng nguyên âm trong đoạn $[L, R]$.

### Ví Dụ
**Input:**
```
7 3
chaucau
1 4
3 7
1 7
```

**Output:**
```
2
3
4
```
""",
        "solution_cpp": """#include <iostream>
#include <string>
#include <vector>

using namespace std;

bool isVowel(char c) {
    return c == 'a' || c == 'e' || c == 'i' || c == 'o' || c == 'u';
}

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, q;
    if (!(cin >> n >> q)) return 0;

    string s;
    cin >> s;

    vector<int> pref(n + 1, 0);
    for (int i = 1; i <= n; i++) {
        pref[i] = pref[i - 1] + (isVowel(s[i - 1]) ? 1 : 0);
    }

    while (q--) {
        int l, r;
        cin >> l >> r;
        cout << pref[r] - pref[l - 1] << "\\n";
    }

    return 0;
}
""",
        "brute_cpp": """#include <iostream>
#include <string>
#include <vector>

using namespace std;

bool isVowel(char c) {
    return c == 'a' || c == 'e' || c == 'i' || c == 'o' || c == 'u';
}

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, q;
    if (!(cin >> n >> q)) return 0;

    string s;
    cin >> s;

    while (q--) {
        int l, r;
        cin >> l >> r;
        int cnt = 0;
        for (int i = l - 1; i <= r - 1; i++) {
            if (isVowel(s[i])) cnt++;
        }
        cout << cnt << "\\n";
    }

    return 0;
}
""",
        "gen_type": "range_vowel"
    }
]

print(f"Tổng số bài tập đã định nghĩa: {len(PROBLEMS_DEF)}")
with open(os.path.join(BASE_DIR, 'problems_spec.json'), 'w', encoding='utf-8') as f:
    json.dump(PROBLEMS_DEF, f, ensure_ascii=False, indent=2)
print("Đã lưu problems_spec.json thành công!")
