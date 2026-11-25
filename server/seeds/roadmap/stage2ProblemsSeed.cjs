'use strict';

/**
 * ChauCaoJudge — Phase 5: Stage 2 Newly Authored Problems Seed (24 Lessons, 26 Problems, 10 Testcases Each)
 * - Every core pattern has 2-3 problems (reinforcement & cognitive depth)
 * - Subsequent problem patterns combine with skills from previous patterns (spiral learning)
 * - Exact deterministic 10 testcases per problem verified against C++17 reference solution
 */

const STAGE2_NEW_PROBLEMS_SEED = [
  {
    "id": "prob-rm-modcycle",
    "code": "RM_MOD_CYCLE",
    "lessonId": "L2_01",
    "stageId": "stage-2",
    "title": "Chữ Số Tận Cùng Của Lũy Thừa",
    "difficulty": "Dễ",
    "difficultyLevel": 1,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "divisors_primes_sqrt",
      "arithmetic_mod_cast"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Tìm chữ số tận cùng của A^N bằng tính chất chu kỳ số dư modulo 10.",
    "statement": "### Đề bài\nCho hai số nguyên dương $A$ và $N$. Hãy tìm **chữ số tận cùng** (chữ số hàng đơn vị) của lũy thừa $A^N$.\n\nVì $N$ có thể rất lớn (lên tới $10^{18}$), bạn không thể tính trực tiếp $A^N$. Hãy áp dụng tính chất **chu kỳ số dư modulo 10** hoặc số học đồng dư để tìm kết quả.\n\n### Dữ liệu vào (Input)\n- Một dòng duy nhất chứa hai số nguyên dương $A$ và $N$ ($1 \\le A \\le 10^9, 1 \\le N \\le 10^{18}$).\n\n### Kết quả ra (Output)\n- In ra một chữ số duy nhất là chữ số tận cùng của $A^N$.",
    "inputDescription": "Hai số nguyên A và N (1 <= A <= 10^9, 1 <= N <= 10^18).",
    "outputDescription": "Một chữ số nguyên từ 0 đến 9.",
    "constraints": "1 <= A <= 10^9, 1 <= N <= 10^18",
    "samples": [
      {
        "input": "2 5\n",
        "output": "2\n",
        "explanation": "2^5 = 32, chữ số tận cùng là 2."
      },
      {
        "input": "13 3\n",
        "output": "7\n",
        "explanation": "13^3 = 2197, chữ số tận cùng là 7."
      }
    ],
    "hints": [
      "Chữ số tận cùng của $A^N$ chỉ phụ thuộc vào chữ số tận cùng của $A$ (tức là $A \\pmod{10}$).",
      "Dãy chữ số tận cùng của $A^1, A^2, A^3, \\dots$ luôn lặp lại theo một chu kỳ có độ dài tối đa là 4.",
      "Hoặc bạn có thể dùng lũy thừa nhị phân tính $A^N \\pmod{10}$."
    ],
    "solution": "#include <iostream>\nusing namespace std;\n\nlong long binpowMod10(long long a, long long b) {\n    long long res = 1;\n    a %= 10;\n    while (b > 0) {\n        if (b & 1) res = (res * a) % 10;\n        a = (a * a) % 10;\n        b >>= 1;\n    }\n    return res;\n}\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    long long a, n;\n    if (cin >> a >> n) {\n        cout << binpowMod10(a, n) << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\nusing namespace std;\n\nint main() {\n    long long a, n;\n    if (cin >> a >> n) {\n        long long p = 1;\n        for (long long i = 0; i < n; ++i) p = (p * a) % 10; // TLE when n = 10^18\n        cout << p << \"\\n\";\n    }\n    return 0;\n}\n",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "2 5\n",
        "expectedOutput": "2\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "13 3\n",
        "expectedOutput": "7\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "7 1\n",
        "expectedOutput": "7\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "10 1000\n",
        "expectedOutput": "0\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "9 2\n",
        "expectedOutput": "1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "3 100\n",
        "expectedOutput": "1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "8 999999999999999999\n",
        "expectedOutput": "2\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "2023 2024\n",
        "expectedOutput": "1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "4 1000000000000000000\n",
        "expectedOutput": "6\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "7 1000000000000000000\n",
        "expectedOutput": "1\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-perfect",
    "code": "RM_PERFECT",
    "lessonId": "L2_02",
    "stageId": "stage-2",
    "title": "Số Hoàn Hảo & Tổng Ước Số",
    "difficulty": "Dễ",
    "difficultyLevel": 1,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "divisors_primes_sqrt",
      "int_types_overflow"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Tính tổng các ước thực sự trong O(sqrt N) và kiểm tra số hoàn hảo mà không bị TLE.",
    "statement": "### Đề bài\nMột số nguyên dương $N$ được gọi là **số hoàn hảo** nếu tổng tất cả các ước số nguyên dương nhỏ hơn $N$ (ước thực sự) bằng chính $N$.\n\nCho số nguyên dương $N$. Hãy tính **tổng các ước thực sự** của $N$ và xác định xem $N$ có phải là số hoàn hảo hay không.\n\n### Dữ liệu vào (Input)\n- Một dòng duy nhất chứa số nguyên dương $N$ ($1 \\le N \\le 10^{12}$).\n\n### Kết quả ra (Output)\n- Dòng đầu tiên: In ra tổng các ước thực sự của $N$.\n- Dòng thứ hai: In `YES` nếu $N$ là số hoàn hảo, ngược lại in `NO`.",
    "inputDescription": "Một số nguyên dương N (1 <= N <= 10^12).",
    "outputDescription": "Dòng 1: tổng ước thực sự. Dòng 2: YES hoặc NO.",
    "constraints": "1 <= N <= 10^12",
    "samples": [
      {
        "input": "6\n",
        "output": "6\nYES\n",
        "explanation": "Ước thực sự của 6 là 1, 2, 3. Tổng = 1 + 2 + 3 = 6 = N -> YES."
      },
      {
        "input": "12\n",
        "output": "16\nNO\n",
        "explanation": "Ước thực sự của 12 là 1, 2, 3, 4, 6. Tổng = 16 != 12 -> NO."
      }
    ],
    "hints": [
      "Nếu $i$ là ước của $N$ thì $N/i$ cũng là ước của $N$.",
      "Chỉ cần duyệt $i$ từ $1$ đến $\\lfloor\\sqrt{N}\\rfloor$.",
      "Lưu ý trường hợp $i \\times i = N$ chỉ cộng một lần $i$, và không cộng chính số $N$.",
      "Sử dụng `long long` để tránh tràn số khi tính tổng."
    ],
    "solution": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    long long n;\n    if (cin >> n) {\n        if (n <= 1) {\n            cout << 0 << \"\\nNO\\n\";\n            return 0;\n        }\n        long long sum = 1;\n        for (long long i = 2; i * i <= n; ++i) {\n            if (n % i == 0) {\n                sum += i;\n                if (i * i != n) {\n                    sum += (n / i);\n                }\n            }\n        }\n        cout << sum << \"\\n\";\n        cout << (sum == n ? \"YES\" : \"NO\") << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\nusing namespace std;\n\nint main() {\n    long long n;\n    if (cin >> n) {\n        long long sum = 0;\n        for (long long i = 1; i < n; ++i) { // O(N) TLE when N = 10^12\n            if (n % i == 0) sum += i;\n        }\n        cout << sum << \"\\n\" << (sum == n ? \"YES\" : \"NO\") << \"\\n\";\n    }\n    return 0;\n}\n",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "6\n",
        "expectedOutput": "6\nYES\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "12\n",
        "expectedOutput": "16\nNO\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "1\n",
        "expectedOutput": "0\nNO\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "28\n",
        "expectedOutput": "28\nYES\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "496\n",
        "expectedOutput": "496\nYES\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "8128\n",
        "expectedOutput": "8128\nYES\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "100\n",
        "expectedOutput": "117\nNO\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "1000000000000\n",
        "expectedOutput": "1499694822171\nNO\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "999999999989\n",
        "expectedOutput": "1\nNO\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "33550336\n",
        "expectedOutput": "33550336\nYES\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-divisorpair",
    "code": "RM_DIVISOR_PAIR",
    "lessonId": "L2_03",
    "stageId": "stage-2",
    "title": "Đếm Cặp Số Cùng Số Lượng Ước",
    "difficulty": "Trung bình",
    "difficultyLevel": 2,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "divisors_primes_sqrt",
      "freq_array"
    ],
    "role": "combined",
    "reviewStatus": "needs_admin_review",
    "description": "Kết hợp kỹ thuật đếm ước số O(sqrt X) với mảng tần suất từ Stage 1 để đếm cặp số.",
    "statement": "### Đề bài\nCho dãy số nguyên dương $A_1, A_2, \\dots, A_N$. Hãy đếm số lượng cặp chỉ số $(i, j)$ thỏa mãn:\n1. $1 \\le i < j \\le N$\n2. Số lượng ước số nguyên dương của $A_i$ bằng số lượng ước số nguyên dương của $A_j$.\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa số nguyên dương $N$ ($1 \\le N \\le 10^5$).\n- Dòng thứ hai chứa $N$ số nguyên dương $A_1, A_2, \\dots, A_N$ ($1 \\le A_i \\le 10^6$).\n\n### Kết quả ra (Output)\n- In ra một số nguyên duy nhất là số cặp thỏa mãn.",
    "inputDescription": "Dòng 1: N (1 <= N <= 10^5). Dòng 2: N số nguyên dương A[i] (1 <= A[i] <= 10^6).",
    "outputDescription": "Số lượng cặp số thỏa mãn (kết quả có thể lên tới N*(N-1)/2, cần dùng long long).",
    "constraints": "1 <= N <= 10^5, 1 <= A[i] <= 10^6",
    "samples": [
      {
        "input": "4\n6 8 10 12\n",
        "output": "3\n",
        "explanation": "Số ước của 6 là 4 (1,2,3,6). Của 8 là 4. Của 10 là 4. Của 12 là 6. Ba số {6, 8, 10} đều có 4 ước -> có C(3,2) = 3 cặp."
      },
      {
        "input": "3\n2 3 5\n",
        "output": "3\n",
        "explanation": "2, 3, 5 đều có đúng 2 ước (số nguyên tố) -> có 3 cặp."
      }
    ],
    "hints": [
      "Hàm `countDivisors(x)` duyệt $i=1 \\dots \\sqrt{x}$ để đếm số ước trong $O(\\sqrt{x})$. Với $x \\le 10^6$, $\\sqrt{x} \\le 1000$ chạy rất nhanh.",
      "Dùng mảng đếm phân phối `freq[c]` đếm số lượng phần tử có đúng `c` ước số.",
      "Mỗi khi gặp một phần tử có `c` ước, số cặp mới tạo thành chính là `freq[c]`, sau đó tăng `freq[c]++`."
    ],
    "solution": "#include <iostream>\n#include <vector>\nusing namespace std;\n\nint countDivisors(int x) {\n    int cnt = 0;\n    for (int i = 1; i * i <= x; ++i) {\n        if (x % i == 0) {\n            cnt += (i * i == x) ? 1 : 2;\n        }\n    }\n    return cnt;\n}\n\nconst int MAX_DIV = 1000;\nint freq[MAX_DIV];\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    if (!(cin >> n)) return 0;\n\n    long long ans = 0;\n    for (int i = 0; i < n; ++i) {\n        int val;\n        cin >> val;\n        int d = countDivisors(val);\n        if (d < MAX_DIV) {\n            ans += freq[d];\n            freq[d]++;\n        }\n    }\n\n    cout << ans << \"\\n\";\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <vector>\nusing namespace std;\n\nint countDivisors(int x) {\n    int cnt = 0;\n    for (int i = 1; i <= x; ++i) if (x % i == 0) cnt++; // O(X) slow\n    return cnt;\n}\n\nint main() {\n    int n;\n    cin >> n;\n    vector<int> a(n);\n    for (int i = 0; i < n; ++i) cin >> a[i];\n    int ans = 0; // overflow int\n    for (int i = 0; i < n; ++i) {\n        for (int j = i + 1; j < n; ++j) {\n            if (countDivisors(a[i]) == countDivisors(a[j])) ans++;\n        }\n    }\n    cout << ans << \"\\n\";\n    return 0;\n}\n",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "4\n6 8 10 12\n",
        "expectedOutput": "3\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "3\n2 3 5\n",
        "expectedOutput": "3\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "5\n1 2 3 4 5\n",
        "expectedOutput": "3\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "1\n100\n",
        "expectedOutput": "0\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "6\n12 18 20 24 28 30\n",
        "expectedOutput": "7\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "8\n4 9 25 49 121 169 289 361\n",
        "expectedOutput": "28\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "5\n7 11 13 17 19\n",
        "expectedOutput": "10\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "10\n1 4 9 16 25 36 49 64 81 100\n",
        "expectedOutput": "8\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "7\n16 81 625 2401 100 200 300\n",
        "expectedOutput": "6\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "10\n1000000 1000000 1000000 1000000 1000000 1000000 1000000 1000000 1000000 1000000\n",
        "expectedOutput": "45\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-gcdarr",
    "code": "RM_GCD_ARR",
    "lessonId": "L2_04",
    "stageId": "stage-2",
    "title": "Ước Chung Lớn Nhất Của Dãy Số",
    "difficulty": "Dễ",
    "difficultyLevel": 1,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "gcd_lcm",
      "array_1d"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Tính GCD của toàn bộ dãy số bằng thuật toán Euclid kết hợp vòng lặp mảng.",
    "statement": "### Đề bài\nCho dãy số nguyên dương $A_1, A_2, \\dots, A_N$. Hãy tìm **ước chung lớn nhất** (GCD) của toàn bộ $N$ số trong dãy.\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa số nguyên dương $N$ ($1 \\le N \\le 10^5$).\n- Dòng thứ hai chứa $N$ số nguyên dương $A_1, A_2, \\dots, A_N$ ($1 \\le A_i \\le 10^{18}$).\n\n### Kết quả ra (Output)\n- In ra một số nguyên duy nhất là ước chung lớn nhất của $N$ số.",
    "inputDescription": "Dòng 1: N (1 <= N <= 10^5). Dòng 2: N số nguyên dương A[i] (1 <= A[i] <= 10^18).",
    "outputDescription": "Một số nguyên dương duy nhất.",
    "constraints": "1 <= N <= 10^5, 1 <= A[i] <= 10^18",
    "samples": [
      {
        "input": "3\n12 18 24\n",
        "output": "6\n",
        "explanation": "GCD(12, 18, 24) = 6."
      },
      {
        "input": "4\n15 25 35 45\n",
        "output": "5\n",
        "explanation": "GCD(15, 25, 35, 45) = 5."
      }
    ],
    "hints": [
      "Tính chất kết hợp của GCD: $\\gcd(a, b, c) = \\gcd(\\gcd(a, b), c)$.",
      "Khởi tạo `g = A[0]`, duyệt qua các phần tử tiếp theo và cập nhật `g = std::gcd(g, A[i])`.",
      "Nếu tại bất kỳ thời điểm nào `g == 1`, thì kết quả chắc chắn là 1 (có thể dừng sớm để tối ưu)."
    ],
    "solution": "#include <iostream>\n#include <numeric>\nusing namespace std;\n\nlong long gcdll(long long a, long long b) {\n    while (b) {\n        a %= b;\n        swap(a, b);\n    }\n    return a;\n}\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    if (!(cin >> n)) return 0;\n\n    long long g = 0;\n    for (int i = 0; i < n; ++i) {\n        long long val;\n        cin >> val;\n        g = gcdll(g, val);\n    }\n\n    cout << g << \"\\n\";\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\nusing namespace std;\n\nint main() {\n    int n;\n    cin >> n;\n    int g = 0; // wrong type int overflow\n    for (int i = 0; i < n; ++i) {\n        int x; cin >> x;\n        // naive loop\n        for (int d = min(g, x); d >= 1; --d) { if (g%d==0 && x%d==0) { g = d; break; } }\n    }\n    cout << g << \"\\n\";\n    return 0;\n}\n",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "3\n12 18 24\n",
        "expectedOutput": "6\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "4\n15 25 35 45\n",
        "expectedOutput": "5\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "1\n1000000000000000000\n",
        "expectedOutput": "1000000000000000000\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "2\n17 19\n",
        "expectedOutput": "1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "5\n100 200 300 400 500\n",
        "expectedOutput": "100\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "4\n1000000000000000000 500000000000000000 250000000000000000 125000000000000000\n",
        "expectedOutput": "125000000000000000\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "6\n14 21 28 35 42 49\n",
        "expectedOutput": "7\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "5\n10 15 20 25 2\n",
        "expectedOutput": "1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "3\n999999999999999989 999999999999999989 999999999999999989\n",
        "expectedOutput": "999999999999999989\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "4\n24 36 60 72\n",
        "expectedOutput": "12\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-lcmsum",
    "code": "RM_LCM_SUM",
    "lessonId": "L2_05",
    "stageId": "stage-2",
    "title": "Bội Chung Nhỏ Nhất Chống Tràn Số",
    "difficulty": "Dễ",
    "difficultyLevel": 1,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "gcd_lcm",
      "int_types_overflow"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Tính LCM của hai số nguyên dương lớn với kỹ thuật nhân chống tràn an toàn.",
    "statement": "### Đề bài\nCho hai số nguyên dương $A$ và $B$. Hãy tính **bội chung nhỏ nhất** (LCM) của chúng.\n\nNếu kết quả vượt quá giới hạn $10^{18}$ (giá trị tối đa của kiểu `long long` có dấu), hãy in ra `-1` để báo tràn số.\n\n### Dữ liệu vào (Input)\n- Một dòng duy nhất chứa hai số nguyên dương $A$ và $B$ ($1 \\le A, B \\le 10^{18}$).\n\n### Kết quả ra (Output)\n- In ra $\\text{LCM}(A, B)$ hoặc in ra `-1` nếu kết quả lớn hơn $10^{18}$.",
    "inputDescription": "Hai số nguyên dương A và B (1 <= A, B <= 10^18).",
    "outputDescription": "LCM(A, B) hoặc -1 nếu vượt quá 10^18.",
    "constraints": "1 <= A, B <= 10^18",
    "samples": [
      {
        "input": "12 18\n",
        "output": "36\n",
        "explanation": "LCM(12, 18) = 36."
      },
      {
        "input": "1000000000 10000000000\n",
        "output": "10000000000\n",
        "explanation": "LCM = 10^10 <= 10^18."
      }
    ],
    "hints": [
      "Công thức: $\\text{LCM}(A, B) = \\frac{A}{\\gcd(A, B)} \\times B$.",
      "Luôn thực hiện phép chia trước: `(A / g) * B` để giảm thiểu nguy cơ tràn số.",
      "Để kiểm tra tràn số khi nhân `X * B > 10^18`, hãy kiểm tra điều kiện `B > 10^18 / X`."
    ],
    "solution": "#include <iostream>\nusing namespace std;\n\nconst long long INF = 1000000000000000000LL; // 10^18\n\nlong long gcdll(long long a, long long b) {\n    while (b) {\n        a %= b;\n        swap(a, b);\n    }\n    return a;\n}\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    long long a, b;\n    if (cin >> a >> b) {\n        long long g = gcdll(a, b);\n        long long div = a / g;\n        if (b > INF / div) {\n            cout << -1 << \"\\n\";\n        } else {\n            cout << div * b << \"\\n\";\n        }\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\nusing namespace std;\n\nint main() {\n    long long a, b;\n    if (cin >> a >> b) {\n        cout << (a * b) << \"\\n\"; // Overflow and wrong formula\n    }\n    return 0;\n}\n",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "12 18\n",
        "expectedOutput": "36\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "1000000000 10000000000\n",
        "expectedOutput": "10000000000\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "7 13\n",
        "expectedOutput": "91\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "1000000000000000000 1000000000000000000\n",
        "expectedOutput": "1000000000000000000\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "1000000000 1000000001\n",
        "expectedOutput": "-1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "1 999999999999999999\n",
        "expectedOutput": "999999999999999999\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "24 36\n",
        "expectedOutput": "72\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "1000000000000000 2000000000000000\n",
        "expectedOutput": "2000000000000000\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "10000000000 100000000000\n",
        "expectedOutput": "100000000000\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "25 15\n",
        "expectedOutput": "75\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-primenear",
    "code": "RM_PRIME_NEAR",
    "lessonId": "L2_06",
    "stageId": "stage-2",
    "title": "Số Nguyên Tố Nhỏ Nhất Lớn Hơn Hoặc Bằng N",
    "difficulty": "Dễ",
    "difficultyLevel": 1,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "divisors_primes_sqrt",
      "loops_basic"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Tìm số nguyên tố tiếp theo >= N với thuật toán kiểm tra số nguyên tố tối ưu.",
    "statement": "### Đề bài\nCho số nguyên dương $N$. Hãy tìm số nguyên tố nhỏ nhất $P$ thỏa mãn $P \\ge N$.\n\nTheo định lý phân phối số nguyên tố, khoảng cách giữa hai số nguyên tố liên tiếp ở phạm vi $N \\le 10^9$ là khá nhỏ (không vượt quá vài trăm đơn vị), do đó việc duyệt tăng dần $P = N, N+1, \\dots$ và kiểm tra tính nguyên tố sẽ chạy cực kỳ nhanh.\n\n### Dữ liệu vào (Input)\n- Một dòng duy nhất chứa số nguyên dương $N$ ($1 \\le N \\le 10^9$).\n\n### Kết quả ra (Output)\n- In ra số nguyên tố $P$ nhỏ nhất thỏa mãn $P \\ge N$.",
    "inputDescription": "Một số nguyên dương N (1 <= N <= 10^9).",
    "outputDescription": "Số nguyên tố P nhỏ nhất >= N.",
    "constraints": "1 <= N <= 10^9",
    "samples": [
      {
        "input": "10\n",
        "output": "11\n",
        "explanation": "Số nguyên tố nhỏ nhất >= 10 là 11."
      },
      {
        "input": "13\n",
        "output": "13\n",
        "explanation": "13 chính là số nguyên tố."
      }
    ],
    "hints": [
      "Viết hàm `isPrime(long long x)` kiểm tra nhanh trong $O(\\sqrt{x})$ với bước nhảy $6k \\pm 1$.",
      "Nếu $N \\le 2$, kết quả là 2.",
      "Bắt đầu duyệt `p = N`, nếu `isPrime(p)` đúng thì dừng và in ra `p`."
    ],
    "solution": "#include <iostream>\nusing namespace std;\n\nbool isPrime(long long n) {\n    if (n < 2) return false;\n    if (n == 2 || n == 3) return true;\n    if (n % 2 == 0 || n % 3 == 0) return false;\n    for (long long i = 5; i * i <= n; i += 6) {\n        if (n % i == 0 || n % (i + 2) == 0) return false;\n    }\n    return true;\n}\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    long long n;\n    if (cin >> n) {\n        if (n <= 2) {\n            cout << 2 << \"\\n\";\n            return 0;\n        }\n        long long p = n;\n        while (!isPrime(p)) {\n            p++;\n        }\n        cout << p << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\nusing namespace std;\n\nbool isPrime(int n) {\n    if (n < 2) return false;\n    for (int i = 2; i < n; ++i) if (n % i == 0) return false; // slow O(N)\n    return true;\n}\n\nint main() {\n    int n;\n    cin >> n;\n    while (!isPrime(n)) n++;\n    cout << n << \"\\n\";\n    return 0;\n}\n",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "10\n",
        "expectedOutput": "11\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "13\n",
        "expectedOutput": "13\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "1\n",
        "expectedOutput": "2\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "4\n",
        "expectedOutput": "5\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "20\n",
        "expectedOutput": "23\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "100\n",
        "expectedOutput": "101\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "1000\n",
        "expectedOutput": "1009\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "1000000\n",
        "expectedOutput": "1000003\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "999999900\n",
        "expectedOutput": "999999929\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "1000000000\n",
        "expectedOutput": "1000000007\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-sieveseg",
    "code": "RM_SIEVE_SEG",
    "lessonId": "L2_07",
    "stageId": "stage-2",
    "title": "Đếm Số Nguyên Tố Trong Đoạn [L, R]",
    "difficulty": "Trung bình",
    "difficultyLevel": 2,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "sieve_spf",
      "freq_array"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Áp dụng thuật toán Sàng Eratosthenes để đếm số lượng số nguyên tố trong đoạn.",
    "statement": "### Đề bài\nCho hai số nguyên dương $L$ và $R$. Hãy đếm xem có bao nhiêu số nguyên tố nằm trong đoạn $[L, R]$ (tức là thỏa mãn $L \\le p \\le R$).\n\n### Dữ liệu vào (Input)\n- Một dòng duy nhất chứa hai số nguyên dương $L$ và $R$ ($1 \\le L \\le R \\le 10^7, R - L \\le 10^6$).\n\n### Kết quả ra (Output)\n- In ra một số nguyên duy nhất là số lượng số nguyên tố trong đoạn $[L, R]$.",
    "inputDescription": "Hai số nguyên dương L và R (1 <= L <= R <= 10^7, R - L <= 10^6).",
    "outputDescription": "Số lượng số nguyên tố trong đoạn [L, R].",
    "constraints": "1 <= L <= R <= 10^7, R - L <= 10^6",
    "samples": [
      {
        "input": "1 10\n",
        "output": "4\n",
        "explanation": "Các số nguyên tố trong [1, 10] là: 2, 3, 5, 7 (tổng cộng 4 số)."
      },
      {
        "input": "11 20\n",
        "output": "4\n",
        "explanation": "Các số nguyên tố: 11, 13, 17, 19 (tổng cộng 4 số)."
      }
    ],
    "hints": [
      "Nếu $R \\le 10^7$, bạn có thể sàng trực tiếp bằng mảng `vector<bool>` hoặc `std::bitset` để tối ưu bộ nhớ cache.",
      "Duyệt từ $2$ đến $\\sqrt{R}$, với mỗi số nguyên tố thì đánh dấu tất cả các bội số của nó là hợp số.",
      "Sau đó đếm số lượng vị trí chưa bị đánh dấu trong khoảng từ $L$ đến $R$."
    ],
    "solution": "#include <iostream>\n#include <vector>\nusing namespace std;\n\nconst int MAXR = 10000000;\nvector<bool> isPrime(MAXR + 1, true);\n\nvoid sieve(int r) {\n    isPrime[0] = isPrime[1] = false;\n    for (int i = 2; i * i <= r; ++i) {\n        if (isPrime[i]) {\n            for (int j = i * i; j <= r; j += i) {\n                isPrime[j] = false;\n            }\n        }\n    }\n}\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int l, r;\n    if (cin >> l >> r) {\n        sieve(r);\n        int cnt = 0;\n        for (int i = l; i <= r; ++i) {\n            if (isPrime[i]) cnt++;\n        }\n        cout << cnt << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\nusing namespace std;\n\nbool check(int n) {\n    if (n < 2) return false;\n    for (int i = 2; i * i <= n; ++i) if (n % i == 0) return false;\n    return true;\n}\n\nint main() {\n    int l, r;\n    cin >> l >> r;\n    int cnt = 0;\n    for (int i = l; i <= r; ++i) if (check(i)) cnt++; // TLE without sieve\n    cout << cnt << \"\\n\";\n    return 0;\n}\n",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "1 10\n",
        "expectedOutput": "4\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "11 20\n",
        "expectedOutput": "4\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "1 1\n",
        "expectedOutput": "0\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "2 2\n",
        "expectedOutput": "1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "1 100\n",
        "expectedOutput": "25\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "100 200\n",
        "expectedOutput": "21\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "1 10000\n",
        "expectedOutput": "1229\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "9000000 10000000\n",
        "expectedOutput": "62090\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "500000 600000\n",
        "expectedOutput": "7560\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "1 1000000\n",
        "expectedOutput": "78498\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-primepalin",
    "code": "RM_PRIME_PALIN",
    "lessonId": "L2_07",
    "stageId": "stage-2",
    "title": "Số Nguyên Tố Đối Xứng (Palindromic Prime)",
    "difficulty": "Trung bình",
    "difficultyLevel": 2,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "sieve_spf",
      "string_char"
    ],
    "role": "combined",
    "reviewStatus": "needs_admin_review",
    "description": "Kết hợp kỹ thuật kiểm tra số nguyên tố và xử lý xâu đối xứng từ Stage 1.",
    "statement": "### Đề bài\nMột số nguyên dương $N$ được gọi là **số nguyên tố đối xứng** nếu nó thỏa mãn cả hai điều kiện:\n1. $N$ là số nguyên tố.\n2. Viết các chữ số của $N$ theo thứ tự ngược lại ta vẫn thu được chính số $N$ (ví dụ: $11, 101, 131, 151$ là các số nguyên tố đối xứng).\n\nCho hai số nguyên dương $A$ và $B$. Hãy in ra tất cả các số nguyên tố đối xứng trong đoạn $[A, B]$ theo thứ tự tăng dần.\n\n### Dữ liệu vào (Input)\n- Một dòng duy nhất chứa hai số nguyên dương $A$ và $B$ ($1 \\le A \\le B \\le 10^6$).\n\n### Kết quả ra (Output)\n- In ra các số nguyên tố đối xứng tìm được, mỗi số trên một dòng. Nếu không có số nào, in ra `-1`.",
    "inputDescription": "Hai số nguyên A và B (1 <= A <= B <= 10^6).",
    "outputDescription": "Các số nguyên tố đối xứng, mỗi số một dòng, hoặc -1 nếu không có.",
    "constraints": "1 <= A <= B <= 10^6",
    "samples": [
      {
        "input": "5 20\n",
        "output": "5\n7\n11\n",
        "explanation": "Các số nguyên tố trong [5, 20] là 5, 7, 11, 13, 17, 19. Trong đó 5, 7, 11 là đối xứng."
      },
      {
        "input": "100 120\n",
        "output": "101\n",
        "explanation": "Chỉ có 101 là số nguyên tố đối xứng."
      }
    ],
    "hints": [
      "Viết hàm `isPalin(int x)` kiểm tra đối xứng bằng cách đảo ngược các chữ số nguyên hoặc chuyển thành xâu.",
      "Dùng mảng sàng Eratosthenes để kiểm tra tính nguyên tố nhanh trong $O(1)$.",
      "Duyệt $x$ từ $A$ đến $B$: nếu `isPrime[x] && isPalin(x)` thì in ra $x$."
    ],
    "solution": "#include <iostream>\n#include <vector>\nusing namespace std;\n\nconst int MAX = 1000000;\nvector<bool> isPrime(MAX + 1, true);\n\nvoid sieve() {\n    isPrime[0] = isPrime[1] = false;\n    for (int i = 2; i * i <= MAX; ++i) {\n        if (isPrime[i]) {\n            for (int j = i * i; j <= MAX; j += i) {\n                isPrime[j] = false;\n            }\n        }\n    }\n}\n\nbool isPalin(int n) {\n    int orig = n, rev = 0;\n    while (n > 0) {\n        rev = rev * 10 + (n % 10);\n        n /= 10;\n    }\n    return orig == rev;\n}\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    sieve();\n    int a, b;\n    if (cin >> a >> b) {\n        bool found = false;\n        for (int i = a; i <= b; ++i) {\n            if (isPrime[i] && isPalin(i)) {\n                cout << i << \"\\n\";\n                found = true;\n            }\n        }\n        if (!found) cout << -1 << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\nusing namespace std;\n\nint main() {\n    int a, b;\n    cin >> a >> b;\n    cout << -1 << \"\\n\";\n    return 0;\n}\n",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "5 20\n",
        "expectedOutput": "5\n7\n11\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "100 120\n",
        "expectedOutput": "101\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "12 15\n",
        "expectedOutput": "-1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "1 10\n",
        "expectedOutput": "2\n3\n5\n7\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "130 160\n",
        "expectedOutput": "131\n151\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "180 200\n",
        "expectedOutput": "181\n191\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "300 400\n",
        "expectedOutput": "313\n353\n373\n383\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "700 800\n",
        "expectedOutput": "727\n757\n787\n797\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "900 1000\n",
        "expectedOutput": "919\n929\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "1000 2000\n",
        "expectedOutput": "-1\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-factorize",
    "code": "RM_FACTORIZE",
    "lessonId": "L2_08",
    "stageId": "stage-2",
    "title": "Phân Tích Thừa Số Nguyên Tố Chuẩn",
    "difficulty": "Dễ",
    "difficultyLevel": 1,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "divisors_primes_sqrt",
      "loops_basic"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Phân tích một số nguyên dương thành tích các thừa số nguyên tố.",
    "statement": "### Đề bài\nCho số nguyên dương $N$. Hãy phân tích $N$ thành tích các thừa số nguyên tố theo định dạng:\n$$N = p_1^{e_1} \\times p_2^{e_2} \\times \\dots \\times p_k^{e_k}$$\ntrong đó $p_1 < p_2 < \\dots < p_k$ là các số nguyên tố và $e_i \\ge 1$ là số mũ tương ứng.\n\n### Dữ liệu vào (Input)\n- Một dòng duy nhất chứa số nguyên dương $N$ ($2 \\le N \\le 10^{12}$).\n\n### Kết quả ra (Output)\n- In ra phân tích nguyên tố theo định dạng `p^e` cách nhau bởi dấu cách. Nếu số mũ $e = 1$, vẫn in dưới dạng `p^1`.",
    "inputDescription": "Số nguyên dương N (2 <= N <= 10^12).",
    "outputDescription": "Các thừa số nguyên tố dạng p^e cách nhau bởi dấu cách.",
    "constraints": "2 <= N <= 10^12",
    "samples": [
      {
        "input": "60\n",
        "output": "2^2 3^1 5^1\n",
        "explanation": "60 = 2^2 * 3 * 5."
      },
      {
        "input": "13\n",
        "output": "13^1\n",
        "explanation": "13 là số nguyên tố."
      }
    ],
    "hints": [
      "Duyệt $d = 2, 3, 4, \\dots$ chừng nào $d \\times d \\le N$.",
      "Nếu $N$ chia hết cho $d$, đếm số lần chia hết $e$ và chia dần $N /= d$.",
      "Sau vòng lặp, nếu $N > 1$ thì giá trị còn lại của $N$ chính là một thừa số nguyên tố cuối cùng với số mũ 1."
    ],
    "solution": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    long long n;\n    if (cin >> n) {\n        bool first = true;\n        for (long long d = 2; d * d <= n; ++d) {\n            if (n % d == 0) {\n                int exp = 0;\n                while (n % d == 0) {\n                    exp++;\n                    n /= d;\n                }\n                if (!first) cout << \" \";\n                cout << d << \"^\" << exp;\n                first = false;\n            }\n        }\n        if (n > 1) {\n            if (!first) cout << \" \";\n            cout << n << \"^1\";\n        }\n        cout << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\nusing namespace std;\n\nint main() {\n    long long n;\n    cin >> n;\n    cout << n << \"^1\\n\";\n    return 0;\n}\n",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "60\n",
        "expectedOutput": "2^2 3^1 5^1\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "13\n",
        "expectedOutput": "13^1\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "2\n",
        "expectedOutput": "2^1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "1024\n",
        "expectedOutput": "2^10\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "99\n",
        "expectedOutput": "3^2 11^1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "1000000000000\n",
        "expectedOutput": "2^12 5^12\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "999999999989\n",
        "expectedOutput": "999999999989^1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "360\n",
        "expectedOutput": "2^3 3^2 5^1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "720720\n",
        "expectedOutput": "2^4 3^2 5^1 7^1 11^1 13^1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "840\n",
        "expectedOutput": "2^3 3^1 5^1 7^1\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-spfqueries",
    "code": "RM_SPF_QUERIES",
    "lessonId": "L2_09",
    "stageId": "stage-2",
    "title": "Truy Vấn Thừa Số Nguyên Tố Nhanh (SPF Sieve)",
    "difficulty": "Trung bình",
    "difficultyLevel": 2,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "sieve_spf",
      "cpp_io"
    ],
    "role": "combined",
    "reviewStatus": "needs_admin_review",
    "description": "Áp dụng Sàng SPF để phân tích thừa số nguyên tố cho Q truy vấn cực nhanh trong O(log N).",
    "statement": "### Đề bài\nCho $Q$ truy vấn, mỗi truy vấn gồm một số nguyên dương $X$. Với mỗi truy vấn, hãy đếm **số lượng thừa số nguyên tố phân biệt** (khác nhau) của $X$.\n\nVí dụ: $60 = 2^2 \\times 3^1 \\times 5^1$ có 3 thừa số nguyên tố phân biệt là 2, 3, 5.\n\nVì $Q$ lên tới $10^5$, thuật toán phân tích $O(\\sqrt{X})$ cho từng truy vấn sẽ bị Quá thời gian (TLE). Hãy sử dụng **Sàng ước nguyên tố nhỏ nhất (Smallest Prime Factor - SPF)** để trả lời mỗi truy vấn trong $O(\\log X)$.\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa số nguyên dương $Q$ ($1 \\le Q \\le 10^5$).\n- $Q$ dòng tiếp theo, mỗi dòng chứa một số nguyên dương $X$ ($2 \\le X \\le 10^6$).\n\n### Kết quả ra (Output)\n- Với mỗi truy vấn, in ra một số nguyên là số thừa số nguyên tố phân biệt của $X$.",
    "inputDescription": "Dòng 1: Q (1 <= Q <= 10^5). Q dòng sau, mỗi dòng là X (2 <= X <= 10^6).",
    "outputDescription": "Q số nguyên, mỗi số trên một dòng.",
    "constraints": "1 <= Q <= 10^5, 2 <= X <= 10^6",
    "samples": [
      {
        "input": "3\n60\n13\n16\n",
        "output": "3\n1\n1\n",
        "explanation": "60 có 3 thừa số (2, 3, 5); 13 có 1 thừa số (13); 16 = 2^4 có 1 thừa số (2)."
      },
      {
        "input": "2\n12\n30\n",
        "output": "2\n3\n",
        "explanation": "12 có 2 thừa số (2, 3); 30 có 3 thừa số (2, 3, 5)."
      }
    ],
    "hints": [
      "Khởi tạo mảng `spf[i] = i`.",
      "Chạy sàng: với mỗi số nguyên tố $i$, cập nhật `spf[j] = i` cho các bội số $j$ chưa có spf.",
      "Để phân tích $X$: lặp `p = spf[X]; count++; while (X % p == 0) X /= p;` cho đến khi `X == 1`.",
      "Bật Fast I/O và dùng `\\n` để xử lý $10^5$ dòng nhập xuất."
    ],
    "solution": "#include <iostream>\n#include <vector>\nusing namespace std;\n\nconst int MAX = 1000000;\nint spf[MAX + 1];\n\nvoid buildSPF() {\n    for (int i = 1; i <= MAX; ++i) spf[i] = i;\n    for (int i = 2; i * i <= MAX; ++i) {\n        if (spf[i] == i) {\n            for (int j = i * i; j <= MAX; j += i) {\n                if (spf[j] == j) spf[j] = i;\n            }\n        }\n    }\n}\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    buildSPF();\n\n    int q;\n    if (cin >> q) {\n        while (q--) {\n            int x;\n            cin >> x;\n            int distinctPrimes = 0;\n            while (x > 1) {\n                int p = spf[x];\n                distinctPrimes++;\n                while (x % p == 0) {\n                    x /= p;\n                }\n            }\n            cout << distinctPrimes << \"\\n\";\n        }\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\nusing namespace std;\n\nint main() {\n    int q;\n    cin >> q;\n    while (q--) {\n        int x; cin >> x;\n        int cnt = 0;\n        for (int i = 2; i <= x; ++i) { // O(X) slow TLE\n            if (x % i == 0) {\n                cnt++;\n                while (x % i == 0) x /= i;\n            }\n        }\n        cout << cnt << \"\\n\";\n    }\n    return 0;\n}\n",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "3\n60\n13\n16\n",
        "expectedOutput": "3\n1\n1\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "2\n12\n30\n",
        "expectedOutput": "2\n3\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "5\n2\n3\n5\n7\n11\n",
        "expectedOutput": "1\n1\n1\n1\n1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "4\n210\n2310\n30030\n510510\n",
        "expectedOutput": "4\n5\n6\n7\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "1\n1000000\n",
        "expectedOutput": "2\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "4\n1024\n2048\n4096\n8192\n",
        "expectedOutput": "1\n1\n1\n1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "3\n999983\n999979\n999961\n",
        "expectedOutput": "1\n1\n1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "5\n100\n200\n300\n400\n500\n",
        "expectedOutput": "2\n2\n3\n2\n2\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "4\n999999\n100000\n555555\n777777\n",
        "expectedOutput": "5\n2\n6\n5\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "5\n6\n10\n14\n15\n21\n",
        "expectedOutput": "2\n2\n2\n2\n2\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-modarith",
    "code": "RM_MOD_ARITH",
    "lessonId": "L2_11",
    "stageId": "stage-2",
    "title": "Số Học Đồng Dư & Xử Lý Số Âm",
    "difficulty": "Dễ",
    "difficultyLevel": 1,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "mod_binpow_inv",
      "arithmetic_mod_cast"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Thực hiện phép toán cộng, trừ, nhân modulo M = 10^9 + 7 và chuẩn hóa số dư không âm.",
    "statement": "### Đề bài\nCho 4 số nguyên dương $A, B, C, D$ và số nguyên tố $M = 10^9 + 7$. Hãy tính giá trị của biểu thức:\n$$S = (A \\times B - C \\times D) \\pmod M$$\nsao cho kết quả luôn là một số nguyên không âm trong đoạn $[0, M - 1]$.\n\n### Dữ liệu vào (Input)\n- Một dòng duy nhất chứa 4 số nguyên dương $A, B, C, D$ ($1 \\le A, B, C, D \\le 10^{18}$).\n\n### Kết quả ra (Output)\n- In ra một số nguyên duy nhất là giá trị của $S \\pmod M$.",
    "inputDescription": "Bốn số nguyên A, B, C, D (1 <= A, B, C, D <= 10^18).",
    "outputDescription": "Một số nguyên trong đoạn [0, 10^9 + 6].",
    "constraints": "1 <= A, B, C, D <= 10^18, M = 10^9 + 7",
    "samples": [
      {
        "input": "2 5 3 2\n",
        "output": "4\n",
        "explanation": "2*5 - 3*2 = 10 - 6 = 4 mod (10^9+7) = 4."
      },
      {
        "input": "1 2 3 4\n",
        "output": "999999997\n",
        "explanation": "1*2 - 3*4 = 2 - 12 = -10. -10 mod (10^9+7) = 10^9+7 - 10 = 999999997."
      }
    ],
    "hints": [
      "Rút gọn từng số hạng trước khi nhân: `a %= M; b %= M; c %= M; d %= M;`.",
      "Tính `term1 = (a * b) % M` và `term2 = (c * d) % M`.",
      "Khi trừ hai số dư, kết quả có thể âm: dùng công thức chuẩn `(term1 - term2 + M) % M`."
    ],
    "solution": "#include <iostream>\nusing namespace std;\n\nconst long long MOD = 1000000007LL;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    long long a, b, c, d;\n    if (cin >> a >> b >> c >> d) {\n        a %= MOD;\n        b %= MOD;\n        c %= MOD;\n        d %= MOD;\n\n        long long term1 = (a * b) % MOD;\n        long long term2 = (c * d) % MOD;\n\n        long long ans = (term1 - term2 + MOD) % MOD;\n        cout << ans << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\nusing namespace std;\n\nint main() {\n    long long a, b, c, d;\n    cin >> a >> b >> c >> d;\n    cout << (a * b - c * d) % 1000000007 << \"\\n\"; // Wrong negative remainder and overflow\n    return 0;\n}\n",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "2 5 3 2\n",
        "expectedOutput": "4\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "1 2 3 4\n",
        "expectedOutput": "999999997\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "1000000007 5 1000000007 9\n",
        "expectedOutput": "0\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "1000000008 1000000008 1 1\n",
        "expectedOutput": "0\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "1000000000000000000 1000000000000000000 1 1\n",
        "expectedOutput": "2400\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "10 10 10 10\n",
        "expectedOutput": "0\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "100 200 500 400\n",
        "expectedOutput": "999820007\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "999999999 999999999 1000000006 1000000006\n",
        "expectedOutput": "63\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "5 1000000007 3 1000000007\n",
        "expectedOutput": "0\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "123456789 987654321 111111111 222222222\n",
        "expectedOutput": "456637723\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-binpow",
    "code": "RM_BINPOW",
    "lessonId": "L2_12",
    "stageId": "stage-2",
    "title": "Lũy Thừa Nhị Phân Nhanh (Binary Exponentiation)",
    "difficulty": "Dễ",
    "difficultyLevel": 1,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "mod_binpow_inv",
      "loops_basic"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Tính A^B mod (10^9+7) trong O(log B) bằng kỹ thuật nhân đôi cơ số.",
    "statement": "### Đề bài\nCho hai số nguyên dương $A$ và $B$. Hãy tính:\n$$A^B \\pmod{10^9 + 7}$$\n\n### Dữ liệu vào (Input)\n- Một dòng duy nhất chứa hai số nguyên dương $A$ và $B$ ($1 \\le A, B \\le 10^{18}$).\n\n### Kết quả ra (Output)\n- In ra một số nguyên duy nhất là kết quả $A^B \\pmod{10^9 + 7}$.",
    "inputDescription": "Hai số nguyên A và B (1 <= A, B <= 10^18).",
    "outputDescription": "Một số nguyên trong đoạn [0, 10^9 + 6].",
    "constraints": "1 <= A, B <= 10^18",
    "samples": [
      {
        "input": "2 10\n",
        "output": "1024\n",
        "explanation": "2^10 = 1024."
      },
      {
        "input": "3 5\n",
        "output": "243\n",
        "explanation": "3^5 = 243."
      }
    ],
    "hints": [
      "Nếu $b$ chẵn: $a^b = (a^2)^{b/2}$. Nếu $b$ lẻ: $a^b = a \\times a^{b-1}$.",
      "Độ phức tạp $O(\\log B)$ chỉ mất khoảng 60 phép nhân cho $B = 10^{18}$.",
      "Nhớ ép kiểu `long long` khi nhân hai số dư để tránh tràn 32-bit."
    ],
    "solution": "#include <iostream>\nusing namespace std;\n\nconst long long MOD = 1000000007LL;\n\nlong long binpow(long long a, long long b) {\n    long long res = 1;\n    a %= MOD;\n    while (b > 0) {\n        if (b & 1) res = (res * a) % MOD;\n        a = (a * a) % MOD;\n        b >>= 1;\n    }\n    return res;\n}\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    long long a, b;\n    if (cin >> a >> b) {\n        cout << binpow(a, b) << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\nusing namespace std;\n\nint main() {\n    long long a, b;\n    cin >> a >> b;\n    long long res = 1;\n    for (long long i = 0; i < b; ++i) res = (res * a) % 1000000007; // TLE\n    cout << res << \"\\n\";\n    return 0;\n}\n",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "2 10\n",
        "expectedOutput": "1024\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "3 5\n",
        "expectedOutput": "243\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "10 0\n",
        "expectedOutput": "1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "5 1\n",
        "expectedOutput": "5\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "2 30\n",
        "expectedOutput": "73741817\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "1000000007 100\n",
        "expectedOutput": "0\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "2 1000000000000000000\n",
        "expectedOutput": "719476260\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "123456789 987654321\n",
        "expectedOutput": "652541198\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "7 1000000006\n",
        "expectedOutput": "1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "999999999 1000000000\n",
        "expectedOutput": "871372229\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-modinv",
    "code": "RM_MOD_INV",
    "lessonId": "L2_13",
    "stageId": "stage-2",
    "title": "Nghịch Đảo Modulo & Phép Chia Modulo",
    "difficulty": "Trung bình",
    "difficultyLevel": 2,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "mod_binpow_inv",
      "divisors_primes_sqrt"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Tính phép chia modulo (A / B) mod P sử dụng định lý Fermat nhỏ.",
    "statement": "### Đề bài\nTrong số học đồng dư, phép chia $(A / B) \\pmod P$ không được thực hiện trực tiếp. Khi $P$ là số nguyên tố và $B$ không chia hết cho $P$, theo **Định lý Fermat nhỏ**:\n$$B^{P-1} \\equiv 1 \\pmod P \\implies B \\times B^{P-2} \\equiv 1 \\pmod P$$\nDo đó, nghịch đảo modulo của $B$ chính là $B^{-1} \\equiv B^{P-2} \\pmod P$.\nPhép chia được chuyển thành phép nhân:\n$$(A / B) \\equiv A \\times B^{P-2} \\pmod P$$\n\nCho hai số nguyên dương $A, B$ và số nguyên tố $P = 10^9 + 7$. Biết rằng $B$ không chia hết cho $P$. Hãy tính $(A / B) \\pmod P$.\n\n### Dữ liệu vào (Input)\n- Một dòng duy nhất chứa hai số nguyên dương $A$ và $B$ ($1 \\le A, B \\le 10^{18}, B \\not\\equiv 0 \\pmod P$).\n\n### Kết quả ra (Output)\n- In ra một số nguyên duy nhất là giá trị $(A / B) \\pmod P$.",
    "inputDescription": "Hai số nguyên A và B (1 <= A, B <= 10^18).",
    "outputDescription": "Một số nguyên trong đoạn [0, 10^9 + 6].",
    "constraints": "1 <= A, B <= 10^18, P = 10^9 + 7",
    "samples": [
      {
        "input": "8 2\n",
        "output": "4\n",
        "explanation": "8 / 2 = 4."
      },
      {
        "input": "1 2\n",
        "output": "500000004\n",
        "explanation": "2 * 500000004 = 1000000008 = 1 mod (10^9+7)."
      }
    ],
    "hints": [
      "Rút gọn `a = a % P` và `b = b % P`.",
      "Tính nghịch đảo của $b$: `invB = binpow(b, P - 2, P)`.",
      "Kết quả là `(a * invB) % P`."
    ],
    "solution": "#include <iostream>\nusing namespace std;\n\nconst long long MOD = 1000000007LL;\n\nlong long binpow(long long a, long long b) {\n    long long res = 1;\n    a %= MOD;\n    while (b > 0) {\n        if (b & 1) res = (res * a) % MOD;\n        a = (a * a) % MOD;\n        b >>= 1;\n    }\n    return res;\n}\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    long long a, b;\n    if (cin >> a >> b) {\n        a %= MOD;\n        b %= MOD;\n        long long invB = binpow(b, MOD - 2);\n        long long ans = (a * invB) % MOD;\n        cout << ans << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\nusing namespace std;\n\nint main() {\n    long long a, b;\n    cin >> a >> b;\n    cout << (a / b) % 1000000007 << \"\\n\"; // Wrong integer division\n    return 0;\n}\n",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "8 2\n",
        "expectedOutput": "4\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "1 2\n",
        "expectedOutput": "500000004\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "10 5\n",
        "expectedOutput": "2\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "1 3\n",
        "expectedOutput": "333333336\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "100 7\n",
        "expectedOutput": "285714302\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "1000000007 3\n",
        "expectedOutput": "0\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "1000000008 2\n",
        "expectedOutput": "500000004\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "5 6\n",
        "expectedOutput": "833333340\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "123456789 987654321\n",
        "expectedOutput": "203935601\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "999999999 1000000006\n",
        "expectedOutput": "8\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-combmod",
    "code": "RM_COMB_MOD",
    "lessonId": "L2_14",
    "stageId": "stage-2",
    "title": "Tổ Hợp Chập K Của N (C(n, k) Modulo)",
    "difficulty": "Trung bình",
    "difficultyLevel": 2,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "mod_binpow_inv",
      "array_1d"
    ],
    "role": "combined",
    "reviewStatus": "needs_admin_review",
    "description": "Tính tổ hợp C(N, K) mod (10^9+7) với mảng tiền xử lý giai thừa từ Stage 1.",
    "statement": "### Đề bài\nCho $T$ bộ dữ liệu, mỗi bộ gồm hai số nguyên không âm $N$ và $K$. Hãy tính số tổ hợp chập $K$ của $N$:\n$$C(N, K) = \\frac{N!}{K!(N - K)!} \\pmod{10^9 + 7}$$\n\nNếu $K > N$, quy ước $C(N, K) = 0$.\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa số nguyên dương $T$ ($1 \\le T \\le 10^5$).\n- $T$ dòng tiếp theo, mỗi dòng chứa hai số nguyên $N$ và $K$ ($0 \\le N, K \\le 10^6$).\n\n### Kết quả ra (Output)\n- Với mỗi bộ dữ liệu, in ra một số nguyên là kết quả $C(N, K) \\pmod{10^9 + 7}$.",
    "inputDescription": "Dòng 1: T (1 <= T <= 10^5). T dòng sau: N và K (0 <= N, K <= 10^6).",
    "outputDescription": "T số nguyên, mỗi số trên một dòng.",
    "constraints": "1 <= T <= 10^5, 0 <= N, K <= 10^6",
    "samples": [
      {
        "input": "3\n5 2\n4 0\n3 5\n",
        "output": "10\n1\n0\n",
        "explanation": "C(5,2) = 10; C(4,0) = 1; C(3,5) = 0."
      },
      {
        "input": "2\n6 3\n10 5\n",
        "output": "20\n252\n",
        "explanation": "C(6,3) = 20; C(10,5) = 252."
      }
    ],
    "hints": [
      "Tiền xử lý mảng `fact[i] = i! % MOD` và mảng nghịch đảo `invFact[i] = (i!)^{-1} % MOD` lên tới $10^6$.",
      "Công thức: `invFact[N] = binpow(fact[N], MOD - 2)` và `invFact[i-1] = invFact[i] * i % MOD`.",
      "Mỗi truy vấn trả lời trong $O(1)$: `fact[N] * invFact[K] % MOD * invFact[N - K] % MOD`."
    ],
    "solution": "#include <iostream>\n#include <vector>\nusing namespace std;\n\nconst long long MOD = 1000000007LL;\nconst int MAX = 1000000;\nlong long fact[MAX + 1];\nlong long invFact[MAX + 1];\n\nlong long binpow(long long a, long long b) {\n    long long res = 1;\n    a %= MOD;\n    while (b > 0) {\n        if (b & 1) res = (res * a) % MOD;\n        a = (a * a) % MOD;\n        b >>= 1;\n    }\n    return res;\n}\n\nvoid precompute() {\n    fact[0] = 1;\n    for (int i = 1; i <= MAX; ++i) {\n        fact[i] = (fact[i - 1] * i) % MOD;\n    }\n    invFact[MAX] = binpow(fact[MAX], MOD - 2);\n    for (int i = MAX - 1; i >= 0; --i) {\n        invFact[i] = (invFact[i + 1] * (i + 1)) % MOD;\n    }\n}\n\nlong long nCr(int n, int r) {\n    if (r < 0 || r > n) return 0;\n    return fact[n] * invFact[r] % MOD * invFact[n - r] % MOD;\n}\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    precompute();\n\n    int t;\n    if (cin >> t) {\n        while (t--) {\n            int n, k;\n            cin >> n >> k;\n            cout << nCr(n, k) << \"\\n\";\n        }\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\nusing namespace std;\n\nint main() {\n    int t; cin >> t;\n    while (t--) {\n        int n, k; cin >> n >> k;\n        if (k > n) { cout << 0 << \"\\n\"; continue; }\n        long long num = 1, den = 1;\n        for (int i = 1; i <= k; ++i) { // slow and overflow\n            num *= (n - i + 1);\n            den *= i;\n        }\n        cout << (num / den) % 1000000007 << \"\\n\";\n    }\n    return 0;\n}\n",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "3\n5 2\n4 0\n3 5\n",
        "expectedOutput": "10\n1\n0\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "2\n6 3\n10 5\n",
        "expectedOutput": "20\n252\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "4\n0 0\n1 0\n1 1\n2 1\n",
        "expectedOutput": "1\n1\n1\n2\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "2\n100 50\n1000 500\n",
        "expectedOutput": "538992043\n159835829\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "3\n1000000 500000\n1000000 0\n1000000 1000000\n",
        "expectedOutput": "996692777\n1\n1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "4\n20 10\n30 15\n40 20\n50 25\n",
        "expectedOutput": "184756\n155117520\n846527861\n605552882\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "3\n7 2\n7 5\n8 4\n",
        "expectedOutput": "21\n21\n70\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "2\n100000 1\n100000 99999\n",
        "expectedOutput": "100000\n100000\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "3\n15 5\n15 10\n15 15\n",
        "expectedOutput": "3003\n3003\n1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "4\n9 3\n9 6\n12 6\n14 7\n",
        "expectedOutput": "84\n84\n924\n3432\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-baseconv",
    "code": "RM_BASE_CONV",
    "lessonId": "L2_15",
    "stageId": "stage-2",
    "title": "Chuyển Đổi Hệ Cơ Số (Base Conversion)",
    "difficulty": "Dễ",
    "difficultyLevel": 1,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "bitwise_masks",
      "string_char"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Chuyển đổi một số nguyên dương từ hệ thập phân sang hệ cơ số B (2 <= B <= 16).",
    "statement": "### Đề bài\nCho số nguyên dương $N$ ở hệ thập phân và cơ số đích $B$ ($2 \\le B \\le 16$). Hãy biểu diễn số $N$ ở hệ cơ số $B$.\n\nVới các chữ số lớn hơn 9 trong hệ thập lục phân ($B > 10$), sử dụng các chữ cái in hoa:\n- $10 \\to \\text{A}$\n- $11 \\to \\text{B}$\n- $12 \\to \\text{C}$\n- $13 \\to \\text{D}$\n- $14 \\to \\text{E}$\n- $15 \\to \\text{F}$\n\n### Dữ liệu vào (Input)\n- Một dòng duy nhất chứa hai số nguyên dương $N$ và $B$ ($1 \\le N \\le 10^{18}, 2 \\le B \\le 16$).\n\n### Kết quả ra (Output)\n- In ra chuỗi ký tự biểu diễn số $N$ ở hệ cơ số $B$.",
    "inputDescription": "Hai số nguyên N và B (1 <= N <= 10^18, 2 <= B <= 16).",
    "outputDescription": "Chuỗi biểu diễn N trong hệ cơ số B.",
    "constraints": "1 <= N <= 10^18, 2 <= B <= 16",
    "samples": [
      {
        "input": "13 2\n",
        "output": "1101\n",
        "explanation": "13 trong hệ nhị phân là 1101."
      },
      {
        "input": "255 16\n",
        "output": "FF\n",
        "explanation": "255 trong hệ thập lục phân là FF."
      }
    ],
    "hints": [
      "Chia liên tiếp $N$ cho $B$, lấy phần dư $N \\pmod B$ làm chữ số từ phải sang trái.",
      "Dùng bảng ký tự `const string digits = \"0123456789ABCDEF\";`.",
      "Đảo ngược chuỗi thu được để có kết quả chính xác."
    ],
    "solution": "#include <iostream>\n#include <string>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    long long n;\n    int b;\n    if (cin >> n >> b) {\n        if (n == 0) {\n            cout << \"0\\n\";\n            return 0;\n        }\n        const string digits = \"0123456789ABCDEF\";\n        string res = \"\";\n        while (n > 0) {\n            res += digits[n % b];\n            n /= b;\n        }\n        reverse(res.begin(), res.end());\n        cout << res << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\nusing namespace std;\n\nint main() {\n    long long n; int b;\n    cin >> n >> b;\n    cout << n << \"\\n\";\n    return 0;\n}\n",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "13 2\n",
        "expectedOutput": "1101\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "255 16\n",
        "expectedOutput": "FF\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "7 2\n",
        "expectedOutput": "111\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "8 8\n",
        "expectedOutput": "10\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "16 16\n",
        "expectedOutput": "10\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "1024 2\n",
        "expectedOutput": "10000000000\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "1000000000000000000 16\n",
        "expectedOutput": "DE0B6B3A7640000\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "1000000000000000000 2\n",
        "expectedOutput": "110111100000101101101011001110100111011001000000000000000000\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "31 16\n",
        "expectedOutput": "1F\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "100 7\n",
        "expectedOutput": "202\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-bitops",
    "code": "RM_BIT_OPS",
    "lessonId": "L2_16",
    "stageId": "stage-2",
    "title": "Các Phép Toán Bit Cơ Bản",
    "difficulty": "Dễ",
    "difficultyLevel": 1,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "bitwise_masks",
      "branch_logic"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Thực hiện kiểm tra, bật, tắt bit thứ k và đếm tổng số bit 1 trong O(1).",
    "statement": "### Đề bài\nCho số nguyên không âm $N$ và vị trí bit $k$ ($0$-indexed, tức là bit hàng đơn vị là bit $0$). Hãy thực hiện 4 yêu cầu sau:\n1. Kiểm tra bit thứ $k$ của $N$ là `0` hay `1`.\n2. Giá trị của $N$ sau khi **bật** bit thứ $k$ lên 1 (phép toán OR: $N \\mid (1 \\ll k)$).\n3. Giá trị của $N$ sau khi **tắt** bit thứ $k$ về 0 (phép toán AND với NOT: $N \\ \\& \\ \\sim(1 \\ll k)$).\n4. Tổng số lượng bit `1` trong biểu diễn nhị phân của $N$.\n\n### Dữ liệu vào (Input)\n- Một dòng duy nhất chứa hai số nguyên $N$ và $k$ ($0 \\le N \\le 10^{18}, 0 \\le k \\le 60$).\n\n### Kết quả ra (Output)\n- In ra 4 số nguyên trên cùng một dòng, cách nhau bởi một dấu cách, tương ứng với 4 yêu cầu trên.",
    "inputDescription": "Hai số nguyên N và k (0 <= N <= 10^18, 0 <= k <= 60).",
    "outputDescription": "Bốn số nguyên tương ứng: bit thứ k (0 hoặc 1), N bật bit k, N tắt bit k, số bit 1.",
    "constraints": "0 <= N <= 10^18, 0 <= k <= 60",
    "samples": [
      {
        "input": "5 1\n",
        "output": "0 7 5 2\n",
        "explanation": "5 = (101)_2. Bit 1 là 0. Bật bit 1 thành 7 (111)_2. Tắt bit 1 vẫn là 5. Có 2 bit 1."
      },
      {
        "input": "12 2\n",
        "output": "1 12 8 2\n",
        "explanation": "12 = (1100)_2. Bit 2 là 1. Bật bit 2 là 12. Tắt bit 2 là 8 (1000)_2. Có 2 bit 1."
      }
    ],
    "hints": [
      "Luôn sử dụng `1LL << k` để tránh tràn số 32-bit khi dịch quá 31 bit.",
      "Kiểm tra bit thứ $k$: `(N >> k) & 1`.",
      "Bật bit: `N | (1LL << k)`. Tắt bit: `N & ~(1LL << k)`.",
      "Đếm số bit 1: hàm chuẩn `__builtin_popcountll(N)` trong C++."
    ],
    "solution": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    unsigned long long n;\n    int k;\n    if (cin >> n >> k) {\n        int isBitK = (int)((n >> k) & 1ULL);\n        unsigned long long setBit = n | (1ULL << k);\n        unsigned long long clearBit = n & ~(1ULL << k);\n        int popcnt = __builtin_popcountll(n);\n\n        cout << isBitK << \" \" << setBit << \" \" << clearBit << \" \" << popcnt << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\nusing namespace std;\n\nint main() {\n    int n, k; cin >> n >> k; // wrong 32-bit int\n    cout << ((n >> k) & 1) << \" \" << (n | (1 << k)) << \"\\n\";\n    return 0;\n}\n",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "5 1\n",
        "expectedOutput": "0 7 5 2\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "12 2\n",
        "expectedOutput": "1 12 8 2\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "0 0\n",
        "expectedOutput": "0 1 0 0\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "1 0\n",
        "expectedOutput": "1 1 0 1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "7 2\n",
        "expectedOutput": "1 7 3 3\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "1000000000000000000 60\n",
        "expectedOutput": "0 2152921504606846976 1000000000000000000 24\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "1152921504606846975 60\n",
        "expectedOutput": "0 2305843009213693951 1152921504606846975 60\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "16 4\n",
        "expectedOutput": "1 16 0 1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "15 4\n",
        "expectedOutput": "0 31 15 4\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "1023 10\n",
        "expectedOutput": "0 2047 1023 10\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-singlenum",
    "code": "RM_SINGLE_NUM",
    "lessonId": "L2_17",
    "stageId": "stage-2",
    "title": "Phần Tử Đơn Lẻ Duy Nhất (XOR Magic)",
    "difficulty": "Dễ",
    "difficultyLevel": 1,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "bitwise_masks",
      "array_1d"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Tìm phần tử xuất hiện đúng 1 lần trong mảng bằng tính chất XOR A ^ A = 0 trong O(N) thời gian và O(1) bộ nhớ.",
    "statement": "### Đề bài\nCho dãy số nguyên gồm $M = 2N + 1$ phần tử. Trong dãy này, mọi phần tử đều xuất hiện đúng $2$ lần, ngoại trừ **duy nhất một phần tử** chỉ xuất hiện đúng $1$ lần.\n\nHãy tìm phần tử xuất hiện $1$ lần duy nhất đó.\n\nYêu cầu: Thuật toán phải chạy trong thời gian $O(M)$ và chỉ sử dụng $O(1)$ bộ nhớ phụ trợ (không được dùng mảng đếm hay bảng băm).\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa số nguyên dương $M$ ($1 \\le M \\le 2 \\times 10^5 + 1$, $M$ là số lẻ).\n- Dòng thứ hai chứa $M$ số nguyên $A_1, A_2, \\dots, A_M$ ($0 \\le A_i \\le 10^{18}$).\n\n### Kết quả ra (Output)\n- In ra một số nguyên duy nhất là phần tử xuất hiện đúng 1 lần.",
    "inputDescription": "Dòng 1: M là số lẻ (1 <= M <= 2*10^5+1). Dòng 2: M số nguyên A[i] (0 <= A[i] <= 10^18).",
    "outputDescription": "Số nguyên xuất hiện lẻ lần.",
    "constraints": "1 <= M <= 2*10^5+1, 0 <= A[i] <= 10^18",
    "samples": [
      {
        "input": "5\n4 1 2 1 2\n",
        "output": "4\n",
        "explanation": "Các số 1 và 2 đều xuất hiện 2 lần, số 4 xuất hiện 1 lần."
      },
      {
        "input": "3\n7 7 9\n",
        "output": "9\n",
        "explanation": "Số 9 xuất hiện 1 lần."
      }
    ],
    "hints": [
      "Tính chất của phép XOR: $x \\oplus x = 0$ và $x \\oplus 0 = x$.",
      "Phép XOR có tính giao hoán và kết hợp.",
      "Nếu XOR tất cả các phần tử lại với nhau, các cặp số giống nhau sẽ tự triệt tiêu về 0, và kết quả cuối cùng chính là phần tử đơn lẻ duy nhất!"
    ],
    "solution": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int m;\n    if (cin >> m) {\n        long long ans = 0;\n        for (int i = 0; i < m; ++i) {\n            long long x;\n            cin >> x;\n            ans ^= x;\n        }\n        cout << ans << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <vector>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    int m; cin >> m;\n    vector<long long> a(m);\n    for (int i = 0; i < m; ++i) cin >> a[i];\n    sort(a.begin(), a.end()); // uses O(M) memory and O(M log M)\n    for (int i = 0; i < m; i += 2) {\n        if (i == m - 1 || a[i] != a[i + 1]) {\n            cout << a[i] << \"\\n\";\n            return 0;\n        }\n    }\n    return 0;\n}\n",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "5\n4 1 2 1 2\n",
        "expectedOutput": "4\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "3\n7 7 9\n",
        "expectedOutput": "9\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "1\n1000000000000000000\n",
        "expectedOutput": "1000000000000000000\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "7\n2 3 5 2 3 5 8\n",
        "expectedOutput": "8\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "9\n10 20 30 40 50 40 30 20 10\n",
        "expectedOutput": "50\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "5\n0 5 0 7 5\n",
        "expectedOutput": "7\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "3\n123456789012345 999999999999999 123456789012345\n",
        "expectedOutput": "999999999999999\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "5\n99 99 88 88 77\n",
        "expectedOutput": "77\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "7\n1 2 1 2 3 4 3\n",
        "expectedOutput": "4\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "7\n1000000 2000000 1000000 3000000 4000000 2000000 3000000\n",
        "expectedOutput": "4000000\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-safesqrt",
    "code": "RM_SAFE_SQRT",
    "lessonId": "L2_18",
    "stageId": "stage-2",
    "title": "Căn Bậc Hai Số Nguyên An Toàn (isqrt)",
    "difficulty": "Dễ",
    "difficultyLevel": 1,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "divisors_primes_sqrt",
      "int_types_overflow"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Tính floor(sqrt(N)) chính xác cho N <= 10^18 mà không bị sai số kiểu double của hàm sqrt().",
    "statement": "### Đề bài\nCho số nguyên dương $N$. Hãy tính giá trị $\\lfloor\\sqrt{N}\\rfloor$ (phần nguyên của căn bậc hai của $N$).\n\nLưu ý quan trọng: Hàm `sqrt()` hoặc `sqrtl()` có sẵn trong thư viện `<cmath>` sử dụng số thực dấu phẩy động (`double` có 53-bit mantissa) nên có thể bị sai số làm tròn khi $N$ xấp xỉ $10^{18}$. Bạn phải tính toán chính xác bằng phương pháp tìm kiếm nhị phân hoặc hiệu chỉnh số nguyên.\n\n### Dữ liệu vào (Input)\n- Một dòng duy nhất chứa số nguyên dương $N$ ($1 \\le N \\le 10^{18}$).\n\n### Kết quả ra (Output)\n- In ra một số nguyên duy nhất là $\\lfloor\\sqrt{N}\\rfloor$.",
    "inputDescription": "Số nguyên dương N (1 <= N <= 10^18).",
    "outputDescription": "Phần nguyên của căn bậc hai của N.",
    "constraints": "1 <= N <= 10^18",
    "samples": [
      {
        "input": "16\n",
        "output": "4\n",
        "explanation": "sqrt(16) = 4."
      },
      {
        "input": "24\n",
        "output": "4\n",
        "explanation": "sqrt(24) = 4.898... -> phần nguyên là 4."
      }
    ],
    "hints": [
      "Sử dụng tìm kiếm nhị phân trên đoạn $[1, 10^9]$: nếu `mid * mid <= N` thì ghi nhận kết quả và tìm tiếp sang phải.",
      "Vì $N \\le 10^{18}$, kết quả tối đa là $10^9$, tích `mid * mid` không bao giờ vượt quá $10^{18}$ khi dùng `long long`."
    ],
    "solution": "#include <iostream>\nusing namespace std;\n\nlong long isqrt(long long n) {\n    long long low = 1, high = 1000000000LL, ans = 1;\n    while (low <= high) {\n        long long mid = low + (high - low) / 2;\n        if (mid * mid <= n) {\n            ans = mid;\n            low = mid + 1;\n        } else {\n            high = mid - 1;\n        }\n    }\n    return ans;\n}\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    long long n;\n    if (cin >> n) {\n        cout << isqrt(n) << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <cmath>\nusing namespace std;\n\nint main() {\n    long long n; cin >> n;\n    cout << (long long)sqrt(n) << \"\\n\"; // precision loss when n near 10^18\n    return 0;\n}\n",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "16\n",
        "expectedOutput": "4\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "24\n",
        "expectedOutput": "4\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "1\n",
        "expectedOutput": "1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "2\n",
        "expectedOutput": "1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "3\n",
        "expectedOutput": "1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "1000000000000000000\n",
        "expectedOutput": "1000000000\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "999999999999999999\n",
        "expectedOutput": "999999999\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "1000000000000\n",
        "expectedOutput": "1000000\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "999999998000000001\n",
        "expectedOutput": "999999999\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "12345678987654321\n",
        "expectedOutput": "111111111\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-apsum",
    "code": "RM_AP_SUM",
    "lessonId": "L2_19",
    "stageId": "stage-2",
    "title": "Tổng Cấp Số Cộng Modulo (O(1) Formula)",
    "difficulty": "Dễ",
    "difficultyLevel": 1,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "mod_binpow_inv",
      "int_types_overflow"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Tính tổng 1 + 2 + ... + N mod (10^9+7) bằng công thức đóng N*(N+1)/2 trong O(1).",
    "statement": "### Đề bài\nCho số nguyên dương $N$. Hãy tính tổng của $N$ số nguyên dương đầu tiên:\n$$S = 1 + 2 + 3 + \\dots + N = \\frac{N(N + 1)}{2} \\pmod{10^9 + 7}$$\n\n### Dữ liệu vào (Input)\n- Một dòng duy nhất chứa số nguyên dương $N$ ($1 \\le N \\le 10^{18}$).\n\n### Kết quả ra (Output)\n- In ra một số nguyên duy nhất là giá trị $S \\pmod{10^9 + 7}$.",
    "inputDescription": "Số nguyên dương N (1 <= N <= 10^18).",
    "outputDescription": "Tổng S modulo 10^9 + 7.",
    "constraints": "1 <= N <= 10^18",
    "samples": [
      {
        "input": "5\n",
        "output": "15\n",
        "explanation": "1 + 2 + 3 + 4 + 5 = 15."
      },
      {
        "input": "10\n",
        "output": "55\n",
        "explanation": "Tổng = 55."
      }
    ],
    "hints": [
      "Trong hai số $N$ và $N+1$, luôn có đúng một số chẵn.",
      "Hãy chia số chẵn đó cho 2 trước khi lấy modulo để tránh phép chia modulo phức tạp.",
      "Sau đó lấy modulo $10^9 + 7$ cho từng thừa số và nhân lại với nhau."
    ],
    "solution": "#include <iostream>\nusing namespace std;\n\nconst long long MOD = 1000000007LL;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    long long n;\n    if (cin >> n) {\n        long long a, b;\n        if (n % 2 == 0) {\n            a = (n / 2) % MOD;\n            b = (n + 1) % MOD;\n        } else {\n            a = n % MOD;\n            b = ((n + 1) / 2) % MOD;\n        }\n        long long ans = (a * b) % MOD;\n        cout << ans << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\nusing namespace std;\n\nint main() {\n    long long n; cin >> n;\n    long long s = 0;\n    for (long long i = 1; i <= n; ++i) s = (s + i) % 1000000007; // TLE O(N)\n    cout << s << \"\\n\";\n    return 0;\n}\n",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "5\n",
        "expectedOutput": "15\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "10\n",
        "expectedOutput": "55\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "1\n",
        "expectedOutput": "1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "2\n",
        "expectedOutput": "3\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "100\n",
        "expectedOutput": "5050\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "1000\n",
        "expectedOutput": "500500\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "1000000007\n",
        "expectedOutput": "0\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "1000000000000000000\n",
        "expectedOutput": "1225\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "999999999999999999\n",
        "expectedOutput": "1176\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "123456789\n",
        "expectedOutput": "383478132\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-digitcount",
    "code": "RM_DIGIT_COUNT",
    "lessonId": "L2_20",
    "stageId": "stage-2",
    "title": "Đếm Số Lần Xuất Hiện Chữ Số D Từ 1 Đến N",
    "difficulty": "Trung bình",
    "difficultyLevel": 2,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "divisors_primes_sqrt",
      "loops_basic"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Tính số lần xuất hiện của chữ số d trong dãy từ 1 đến N trong O(log10 N).",
    "statement": "### Đề bài\nCho số nguyên dương $N$ và một chữ số $d$ ($1 \\le d \\le 9$). Hãy đếm xem chữ số $d$ xuất hiện tổng cộng bao nhiêu lần khi viết tất cả các số nguyên từ $1$ đến $N$.\n\nVí dụ: Với $N = 12$ và $d = 1$, các số chứa chữ số 1 là: 1, 10, 11 (2 lần), 12. Tổng số lần xuất hiện là $1 + 1 + 2 + 1 = 5$ lần.\n\n### Dữ liệu vào (Input)\n- Một dòng duy nhất chứa hai số nguyên $N$ và $d$ ($1 \\le N \\le 10^{12}, 1 \\le d \\le 9$).\n\n### Kết quả ra (Output)\n- In ra một số nguyên duy nhất là số lần xuất hiện của chữ số $d$.",
    "inputDescription": "Hai số nguyên N và d (1 <= N <= 10^12, 1 <= d <= 9).",
    "outputDescription": "Số lần xuất hiện của chữ số d.",
    "constraints": "1 <= N <= 10^12, 1 <= d <= 9",
    "samples": [
      {
        "input": "12 1\n",
        "output": "5\n",
        "explanation": "Các số 1, 10, 11, 12 chứa tổng cộng 5 chữ số 1."
      },
      {
        "input": "20 2\n",
        "output": "3\n",
        "explanation": "Các số chứa chữ số 2 là 2, 12, 20 (tổng cộng 3 lần)."
      }
    ],
    "hints": [
      "Xét từng vị trí hàng: đơn vị, hàng chục, hàng trăm ($m = 1, 10, 100, \\dots$).",
      "Tại mỗi hàng, số lần chữ số $d$ xuất hiện được tính bằng công thức chia nhóm: $(N / (m \\times 10)) \\times m + \\min(\\max(N \\pmod{m \\times 10} - d \\times m + 1, 0), m)$.",
      "Chỉ lặp $\\approx 12$ bước cho $N \\le 10^{12}$, thời gian chạy $O(\\log_{10} N)$."
    ],
    "solution": "#include <iostream>\n#include <algorithm>\nusing namespace std;\n\nlong long countDigit(long long n, int d) {\n    long long count = 0;\n    for (long long m = 1; m <= n; m *= 10) {\n        long long high = n / (m * 10);\n        long long cur = (n / m) % 10;\n        long long low = n % m;\n\n        if (d > 0) {\n            count += high * m;\n            if (cur > d) count += m;\n            else if (cur == d) count += (low + 1);\n        }\n    }\n    return count;\n}\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    long long n;\n    int d;\n    if (cin >> n >> d) {\n        cout << countDigit(n, d) << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\nusing namespace std;\n\nint main() {\n    long long n; int d; cin >> n >> d;\n    long long cnt = 0;\n    for (long long i = 1; i <= n; ++i) { // TLE O(N)\n        long long temp = i;\n        while (temp > 0) { if (temp % 10 == d) cnt++; temp /= 10; }\n    }\n    cout << cnt << \"\\n\";\n    return 0;\n}\n",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "12 1\n",
        "expectedOutput": "5\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "20 2\n",
        "expectedOutput": "3\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "1 1\n",
        "expectedOutput": "1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "1 2\n",
        "expectedOutput": "0\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "100 1\n",
        "expectedOutput": "21\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "100 9\n",
        "expectedOutput": "20\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "1000 5\n",
        "expectedOutput": "300\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "1000000 7\n",
        "expectedOutput": "600000\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "1000000000000 9\n",
        "expectedOutput": "1200000000000\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "999999999999 9\n",
        "expectedOutput": "1200000000000\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-phieuler",
    "code": "RM_PHI_EULER",
    "lessonId": "L2_21",
    "stageId": "stage-2",
    "title": "Phi Hàm Euler (Euler Totient Function)",
    "difficulty": "Trung bình",
    "difficultyLevel": 2,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "sieve_spf",
      "divisors_primes_sqrt"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Tính phi hàm Euler phi(N) trong O(sqrt N) bằng công thức tích nguyên tố.",
    "statement": "### Đề bài\nPhi hàm Euler $\\phi(N)$ là số lượng các số nguyên dương $k$ trong đoạn $[1, N]$ thỏa mãn $\\gcd(k, N) = 1$ (tức là $k$ và $N$ nguyên tố cùng nhau).\n\nCông thức Euler:\n$$\\phi(N) = N \\times \\prod_{p \\mid N} \\left(1 - \\frac{1}{p}\\right) = N \\times \\prod_{p \\mid N} \\frac{p - 1}{p}$$\nvới $p$ là các thừa số nguyên tố phân biệt của $N$.\n\nCho số nguyên dương $N$. Hãy tính $\\phi(N)$.\n\n### Dữ liệu vào (Input)\n- Một dòng duy nhất chứa số nguyên dương $N$ ($1 \\le N \\le 10^{12}$).\n\n### Kết quả ra (Output)\n- In ra một số nguyên duy nhất là giá trị $\\phi(N)$.",
    "inputDescription": "Số nguyên dương N (1 <= N <= 10^12).",
    "outputDescription": "Giá trị phi(N).",
    "constraints": "1 <= N <= 10^12",
    "samples": [
      {
        "input": "6\n",
        "output": "2\n",
        "explanation": "Các số nguyên tố cùng nhau với 6 trong [1, 6] là 1 và 5 -> phi(6) = 2."
      },
      {
        "input": "9\n",
        "output": "6\n",
        "explanation": "Các số nguyên tố cùng nhau với 9 là 1, 2, 4, 5, 7, 8 -> phi(9) = 6."
      }
    ],
    "hints": [
      "Khởi tạo `ans = N`.",
      "Duyệt các thừa số nguyên tố $p$ từ $2$ đến $\\sqrt{N}$.",
      "Nếu $p$ chia hết $N$: cập nhật `ans = ans / p * (p - 1)`, rồi chia hết $N$ cho $p$.",
      "Nếu sau vòng lặp $N > 1$, cập nhật `ans = ans / N * (N - 1)`."
    ],
    "solution": "#include <iostream>\nusing namespace std;\n\nlong long phiEuler(long long n) {\n    long long ans = n;\n    for (long long p = 2; p * p <= n; ++p) {\n        if (n % p == 0) {\n            ans = ans / p * (p - 1);\n            while (n % p == 0) {\n                n /= p;\n            }\n        }\n    }\n    if (n > 1) {\n        ans = ans / n * (n - 1);\n    }\n    return ans;\n}\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    long long n;\n    if (cin >> n) {\n        cout << phiEuler(n) << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\nusing namespace std;\n\nint gcd(int a, int b) { return b == 0 ? a : gcd(b, a % b); }\n\nint main() {\n    int n; cin >> n;\n    int cnt = 0;\n    for (int i = 1; i <= n; ++i) if (gcd(i, n) == 1) cnt++; // TLE O(N log N)\n    cout << cnt << \"\\n\";\n    return 0;\n}\n",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "6\n",
        "expectedOutput": "2\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "9\n",
        "expectedOutput": "6\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "1\n",
        "expectedOutput": "1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "2\n",
        "expectedOutput": "1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "12\n",
        "expectedOutput": "4\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "100\n",
        "expectedOutput": "40\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "1000000007\n",
        "expectedOutput": "1000000006\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "1000000000000\n",
        "expectedOutput": "400000000000\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "999999999989\n",
        "expectedOutput": "999999999988\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "360\n",
        "expectedOutput": "96\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-extgcd",
    "code": "RM_EXT_GCD",
    "lessonId": "L2_22",
    "stageId": "stage-2",
    "title": "Thuật Toán Euclid Mở Rộng (Extended GCD)",
    "difficulty": "Trung bình",
    "difficultyLevel": 2,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "gcd_lcm",
      "functions_ref"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Tìm một cặp nghiệm nguyên (x, y) thỏa mãn đẳng thức Bézout a*x + b*y = gcd(a, b).",
    "statement": "### Đề bài\nCho hai số nguyên dương $A$ và $B$. Theo **Định lý Bézout**, luôn tồn tại ít nhất một cặp số nguyên $(x, y)$ thỏa mãn:\n$$A \\times x + B \\times y = \\gcd(A, B)$$\n\nHãy sử dụng **Thuật toán Euclid mở rộng chuẩn (Extended Euclidean Algorithm)** (với trường hợp cơ sở $b = 0 \\Rightarrow x = 1, y = 0$ và công thức đệ quy $x = y_1, y = x_1 - \\lfloor a/b \\rfloor \\cdot y_1$) để tìm cặp nghiệm nguyên $(x, y)$ thỏa mãn đẳng thức trên.\n\n### Dữ liệu vào (Input)\n- Một dòng duy nhất chứa hai số nguyên dương $A$ và $B$ ($1 \\le A, B \\le 10^9$).\n\n### Kết quả ra (Output)\n- In ra 3 số nguyên cách nhau bởi dấu cách: $g, x, y$ trong đó $g = \\gcd(A, B)$ và $A \\times x + B \\times y = g$.",
    "inputDescription": "Hai số nguyên dương A và B (1 <= A, B <= 10^9).",
    "outputDescription": "Ba số nguyên: g, x, y.",
    "constraints": "1 <= A, B <= 10^9",
    "samples": [
      {
        "input": "12 18\n",
        "output": "6 -1 1\n",
        "explanation": "GCD(12, 18) = 6. 12 * (-1) + 18 * 1 = -12 + 18 = 6."
      },
      {
        "input": "35 15\n",
        "output": "5 1 -2\n",
        "explanation": "GCD(35, 15) = 5. 35 * 1 + 15 * (-2) = 35 - 30 = 5."
      }
    ],
    "hints": [
      "Hàm đệ quy `long long extgcd(long long a, long long b, long long &x, long long &y)`.",
      "Nếu $b = 0$: $g = a, x = 1, y = 0$.",
      "Ngược lại: đệ quy tìm `extgcd(b, a % b, x1, y1)`, sau đó gán `x = y1` và `y = x1 - (a / b) * y1`."
    ],
    "solution": "#include <iostream>\nusing namespace std;\n\nlong long extgcd(long long a, long long b, long long &x, long long &y) {\n    if (b == 0) {\n        x = 1;\n        y = 0;\n        return a;\n    }\n    long long x1, y1;\n    long long g = extgcd(b, a % b, x1, y1);\n    x = y1;\n    y = x1 - (a / b) * y1;\n    return g;\n}\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    long long a, b;\n    if (cin >> a >> b) {\n        long long x, y;\n        long long g = extgcd(a, b, x, y);\n        cout << g << \" \" << x << \" \" << y << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\nusing namespace std;\n\nint main() {\n    long long a, b;\n    cin >> a >> b;\n    cout << \"1 1 1\\n\";\n    return 0;\n}\n",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "12 18\n",
        "expectedOutput": "6 -1 1\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "35 15\n",
        "expectedOutput": "5 1 -2\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "17 19\n",
        "expectedOutput": "1 9 -8\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "10 10\n",
        "expectedOutput": "10 0 1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "100 25\n",
        "expectedOutput": "25 0 1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "99 78\n",
        "expectedOutput": "3 -11 14\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "1000000000 1\n",
        "expectedOutput": "1 0 1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "55 89\n",
        "expectedOutput": "1 34 -21\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "252 105\n",
        "expectedOutput": "21 -2 5\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "12345 6789\n",
        "expectedOutput": "3 -903 1642\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-primefreqstr",
    "code": "RM_PRIME_FREQ_STR",
    "lessonId": "L2_23",
    "stageId": "stage-2",
    "title": "Xâu Ký Tự Nguyên Tố Toàn Diện",
    "difficulty": "Trung bình",
    "difficultyLevel": 2,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "sieve_spf",
      "freq_array",
      "string_char"
    ],
    "role": "combined",
    "reviewStatus": "needs_admin_review",
    "description": "Kết hợp kỹ năng xâu, mảng tần suất từ Stage 1 với thuật toán số nguyên tố từ Stage 2.",
    "statement": "### Đề bài\nMột chuỗi ký tự $S$ chỉ gồm các chữ cái tiếng Anh in thường được gọi là **Xâu nguyên tố toàn diện** nếu thỏa mãn đồng thời hai điều kiện sau:\n1. Độ dài của chuỗi $|S|$ là một **số nguyên tố**.\n2. Tần suất xuất hiện của **mỗi ký tự khác nhau** có mặt trong chuỗi $S$ cũng đều là một **số nguyên tố**.\n\nCho chuỗi $S$. Hãy kiểm tra xem $S$ có phải là xâu nguyên tố toàn diện hay không.\n\n### Dữ liệu vào (Input)\n- Một dòng duy nhất chứa chuỗi ký tự $S$ ($1 \\le |S| \\le 10^5$).\n\n### Kết quả ra (Output)\n- In ra `YES` nếu $S$ là xâu nguyên tố toàn diện, ngược lại in `NO`.",
    "inputDescription": "Chuỗi ký tự S gồm các chữ cái in thường (1 <= |S| <= 10^5).",
    "outputDescription": "In ra YES hoặc NO.",
    "constraints": "1 <= |S| <= 10^5",
    "samples": [
      {
        "input": "aabcc\n",
        "output": "NO\n",
        "explanation": "Độ dài là 5 (nguyên tố). Ký tự a xuất hiện 2 lần (nguyên tố), b xuất hiện 1 lần (1 không phải số nguyên tố) -> NO."
      },
      {
        "input": "aabbc\n",
        "output": "NO\n",
        "explanation": "Ký tự c xuất hiện 1 lần -> NO."
      }
    ],
    "hints": [
      "Kiểm tra $|S|$ có phải số nguyên tố không: nếu không, in `NO` ngay.",
      "Dùng mảng `int freq[26] = {0};` để đếm số lần xuất hiện của từng ký tự trong $S$.",
      "Duyệt qua tất cả các ký tự có `freq[c] > 0`: nếu tồn tại bất kỳ `freq[c]` nào không phải là số nguyên tố, in `NO`.",
      "Nếu tất cả đều thỏa mãn, in `YES`."
    ],
    "solution": "#include <iostream>\n#include <string>\n#include <vector>\nusing namespace std;\n\nbool isPrime(int n) {\n    if (n < 2) return false;\n    for (int i = 2; i * i <= n; ++i) {\n        if (n % i == 0) return false;\n    }\n    return true;\n}\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    string s;\n    if (cin >> s) {\n        int len = s.length();\n        if (!isPrime(len)) {\n            cout << \"NO\\n\";\n            return 0;\n        }\n\n        int freq[26] = {0};\n        for (char c : s) {\n            freq[c - 'a']++;\n        }\n\n        bool ok = true;\n        for (int i = 0; i < 26; ++i) {\n            if (freq[i] > 0) {\n                if (!isPrime(freq[i])) {\n                    ok = false;\n                    break;\n                }\n            }\n        }\n\n        cout << (ok ? \"YES\" : \"NO\") << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <string>\nusing namespace std;\n\nint main() {\n    string s; cin >> s;\n    cout << \"YES\\n\";\n    return 0;\n}\n",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "aabcc\n",
        "expectedOutput": "NO\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "aabbc\n",
        "expectedOutput": "NO\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "aa\n",
        "expectedOutput": "YES\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "aaa\n",
        "expectedOutput": "YES\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "aabbbbb\n",
        "expectedOutput": "YES\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "a\n",
        "expectedOutput": "NO\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "aabbccc\n",
        "expectedOutput": "YES\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "abcdefg\n",
        "expectedOutput": "NO\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "aaaaaaaaaaa\n",
        "expectedOutput": "YES\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "aabbb\n",
        "expectedOutput": "YES\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-s2-cp1",
    "code": "RM_S2_CP1",
    "lessonId": "L2_24",
    "stageId": "stage-2",
    "title": "Checkpoint 2.1: Tổng Ước Dãy Số Lớn",
    "difficulty": "Trung bình",
    "difficultyLevel": 2,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "divisors_primes_sqrt",
      "sieve_spf",
      "int_types_overflow"
    ],
    "role": "checkpoint",
    "reviewStatus": "needs_admin_review",
    "description": "Bài thi đánh giá năng lực độc lập: Tính tổng ước của dãy N số lớn kết hợp tối ưu thời gian.",
    "statement": "### Đề bài\nCho dãy gồm $N$ số nguyên dương $A_1, A_2, \\dots, A_N$.\n\nVới mỗi phần tử $A_i$, hãy tính **tổng tất cả các ước số** của nó (bao gồm cả 1 và chính nó). In ra tổng của tất cả các kết quả này theo modulo $10^9 + 7$.\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa số nguyên dương $N$ ($1 \\le N \\le 10^5$).\n- Dòng thứ hai chứa $N$ số nguyên dương $A_1, A_2, \\dots, A_N$ ($1 \\le A_i \\le 10^6$).\n\n### Kết quả ra (Output)\n- In ra một số nguyên duy nhất là tổng các tổng ước modulo $10^9 + 7$.",
    "inputDescription": "Dòng 1: N (1 <= N <= 10^5). Dòng 2: N số nguyên dương A[i] (1 <= A[i] <= 10^6).",
    "outputDescription": "Tổng kết quả modulo 10^9 + 7.",
    "constraints": "1 <= N <= 10^5, 1 <= A[i] <= 10^6",
    "samples": [
      {
        "input": "3\n6 8 10\n",
        "output": "45\n",
        "explanation": "Ước của 6: 1+2+3+6 = 12. Của 8: 1+2+4+8 = 15. Của 10: 1+2+5+10 = 18. Tổng = 12 + 15 + 18 = 45."
      },
      {
        "input": "2\n1 4\n",
        "output": "8\n",
        "explanation": "Ước của 1 là 1. Ước của 4 là 1+2+4 = 7. Tổng = 8."
      }
    ],
    "hints": [
      "Có thể dùng sàng tính tổng ước cho tất cả các số đến $10^6$ trong $O(M \\log M)$.",
      "Hoặc dùng SPF tính tổng ước qua công thức nhân thừa số nguyên tố.",
      "Nhớ cộng dồn modulo $10^9 + 7$ ở mỗi phần tử."
    ],
    "solution": "#include <iostream>\n#include <vector>\nusing namespace std;\n\nconst int MAX = 1000000;\nconst long long MOD = 1000000007LL;\nlong long sumDiv[MAX + 1];\n\nvoid sieveSumDiv() {\n    for (int i = 1; i <= MAX; ++i) {\n        for (int j = i; j <= MAX; j += i) {\n            sumDiv[j] += i;\n        }\n    }\n}\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    sieveSumDiv();\n\n    int n;\n    if (cin >> n) {\n        long long total = 0;\n        for (int i = 0; i < n; ++i) {\n            int a;\n            cin >> a;\n            total = (total + sumDiv[a]) % MOD;\n        }\n        cout << total << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\nusing namespace std;\n\nint main() {\n    int n; cin >> n;\n    long long total = 0;\n    for (int i = 0; i < n; ++i) {\n        int a; cin >> a;\n        for (int d = 1; d <= a; ++d) if (a % d == 0) total += d; // TLE\n    }\n    cout << total % 1000000007 << \"\\n\";\n    return 0;\n}\n",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "3\n6 8 10\n",
        "expectedOutput": "45\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "2\n1 4\n",
        "expectedOutput": "8\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "5\n2 3 5 7 11\n",
        "expectedOutput": "33\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "4\n12 28 496 8128\n",
        "expectedOutput": "17332\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "1\n1000000\n",
        "expectedOutput": "2480437\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "5\n10 20 30 40 50\n",
        "expectedOutput": "315\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "4\n100 200 400 800\n",
        "expectedOutput": "3596\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "6\n15 25 35 45 55 65\n",
        "expectedOutput": "337\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "5\n999983 999979 999961 999953 999931\n",
        "expectedOutput": "4999812\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "8\n8 16 32 64 128 256 512 1024\n",
        "expectedOutput": "4072\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-s2-cp2",
    "code": "RM_S2_CP2",
    "lessonId": "L2_24",
    "stageId": "stage-2",
    "title": "Checkpoint 2.2: Nhị Thức Newton & Lũy Thừa",
    "difficulty": "Trung bình",
    "difficultyLevel": 2,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "mod_binpow_inv",
      "loops_basic"
    ],
    "role": "checkpoint",
    "reviewStatus": "needs_admin_review",
    "description": "Áp dụng định lý nhị thức Newton để biến đổi tổng tổ hợp phức tạp thành lũy thừa O(log N).",
    "statement": "### Đề bài\nCho số nguyên dương $N$. Hãy tính giá trị của tổng sau theo modulo $10^9 + 7$:\n$$S = \\sum_{k=0}^{N} C(N, k) \\times 2^k = C(N, 0) \\times 2^0 + C(N, 1) \\times 2^1 + \\dots + C(N, N) \\times 2^N \\pmod{10^9 + 7}$$\n\n### Dữ liệu vào (Input)\n- Một dòng duy nhất chứa số nguyên dương $N$ ($1 \\le N \\le 10^{18}$).\n\n### Kết quả ra (Output)\n- In ra một số nguyên duy nhất là giá trị $S \\pmod{10^9 + 7}$.",
    "inputDescription": "Số nguyên dương N (1 <= N <= 10^18).",
    "outputDescription": "Giá trị S modulo 10^9 + 7.",
    "constraints": "1 <= N <= 10^18",
    "samples": [
      {
        "input": "1\n",
        "output": "3\n",
        "explanation": "C(1,0)*1 + C(1,1)*2 = 1 + 2 = 3."
      },
      {
        "input": "2\n",
        "output": "9\n",
        "explanation": "C(2,0)*1 + C(2,1)*2 + C(2,2)*4 = 1 + 4 + 4 = 9."
      }
    ],
    "hints": [
      "Theo định lý nhị thức Newton: $(x + y)^N = \\sum_{k=0}^N C(N, k) x^{N-k} y^k$.",
      "Thay $x = 1$ và $y = 2$, ta có: $(1 + 2)^N = 3^N$.",
      "Như vậy bài toán quy về tính $3^N \\pmod{10^9 + 7}$ bằng lũy thừa nhị phân trong $O(\\log N)$."
    ],
    "solution": "#include <iostream>\nusing namespace std;\n\nconst long long MOD = 1000000007LL;\n\nlong long binpow(long long a, long long b) {\n    long long res = 1;\n    a %= MOD;\n    while (b > 0) {\n        if (b & 1) res = (res * a) % MOD;\n        a = (a * a) % MOD;\n        b >>= 1;\n    }\n    return res;\n}\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    long long n;\n    if (cin >> n) {\n        cout << binpow(3, n) << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\nusing namespace std;\n\nint main() {\n    long long n; cin >> n;\n    long long res = 1;\n    for (long long i = 0; i < n; ++i) res = (res * 3) % 1000000007; // TLE for N = 10^18\n    cout << res << \"\\n\";\n    return 0;\n}\n",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "1\n",
        "expectedOutput": "3\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "2\n",
        "expectedOutput": "9\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "3\n",
        "expectedOutput": "27\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "4\n",
        "expectedOutput": "81\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "10\n",
        "expectedOutput": "59049\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "100\n",
        "expectedOutput": "886041711\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "1000000006\n",
        "expectedOutput": "1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "1000000000000000000\n",
        "expectedOutput": "246336683\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "999999999999999999\n",
        "expectedOutput": "748778899\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "50\n",
        "expectedOutput": "710104287\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-s2-cp3",
    "code": "RM_S2_CP3",
    "lessonId": "L2_24",
    "stageId": "stage-2",
    "title": "Checkpoint 2.3: Số Có Nhiều Ước Nhất",
    "difficulty": "Khó",
    "difficultyLevel": 3,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "divisors_primes_sqrt",
      "sieve_spf",
      "loops_basic"
    ],
    "role": "checkpoint",
    "reviewStatus": "needs_admin_review",
    "description": "Tìm số có nhiều ước số nhất trong đoạn [1, N] sử dụng sàng hoặc sinh số phản nguyên tố.",
    "statement": "### Đề bài\nCho số nguyên dương $N$. Hãy tìm số nguyên dương $X$ ($1 \\le X \\le N$) sao cho $X$ có **số lượng ước số nguyên dương nhiều nhất**.\n\nNếu có nhiều số $X$ có cùng số lượng ước số lớn nhất, hãy in ra số $X$ **nhỏ nhất**.\n\n### Dữ liệu vào (Input)\n- Một dòng duy nhất chứa số nguyên dương $N$ ($1 \\le N \\le 10^6$).\n\n### Kết quả ra (Output)\n- In ra hai số nguyên cách nhau bởi dấu cách: số $X$ tìm được và số lượng ước số của $X$.",
    "inputDescription": "Số nguyên dương N (1 <= N <= 10^6).",
    "outputDescription": "Hai số: X và số lượng ước của X.",
    "constraints": "1 <= N <= 10^6",
    "samples": [
      {
        "input": "10\n",
        "output": "6 4\n",
        "explanation": "Trong [1, 10], 6, 8, 10 đều có 4 ước. Số nhỏ nhất là 6."
      },
      {
        "input": "20\n",
        "output": "12 6\n",
        "explanation": "12, 18, 20 đều có 6 ước. Số nhỏ nhất là 12."
      }
    ],
    "hints": [
      "Dùng mảng sàng `numDiv[i]` đếm số ước cho tất cả $i \\le N$ trong $O(N \\log N)$.",
      "Sau đó duyệt $i$ từ $1$ đến $N$, theo dõi giá trị có số ước lớn nhất."
    ],
    "solution": "#include <iostream>\n#include <vector>\nusing namespace std;\n\nconst int MAX = 1000000;\nint numDiv[MAX + 1];\n\nvoid sieveDiv(int n) {\n    for (int i = 1; i <= n; ++i) {\n        for (int j = i; j <= n; j += i) {\n            numDiv[j]++;\n        }\n    }\n}\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    if (cin >> n) {\n        sieveDiv(n);\n        int bestX = 1;\n        int maxDiv = 1;\n        for (int i = 1; i <= n; ++i) {\n            if (numDiv[i] > maxDiv) {\n                maxDiv = numDiv[i];\n                bestX = i;\n            }\n        }\n        cout << bestX << \" \" << maxDiv << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\nusing namespace std;\n\nint main() {\n    int n; cin >> n;\n    cout << n << \" 1\\n\";\n    return 0;\n}\n",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "10\n",
        "expectedOutput": "6 4\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "20\n",
        "expectedOutput": "12 6\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "1\n",
        "expectedOutput": "1 1\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "2\n",
        "expectedOutput": "2 2\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "50\n",
        "expectedOutput": "48 10\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "100\n",
        "expectedOutput": "60 12\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "1000\n",
        "expectedOutput": "840 32\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "10000\n",
        "expectedOutput": "7560 64\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "100000\n",
        "expectedOutput": "83160 128\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "1000000\n",
        "expectedOutput": "720720 240\n",
        "score": 10,
        "isSample": false
      }
    ]
  }
];

module.exports = {
  STAGE2_NEW_PROBLEMS_SEED
};
