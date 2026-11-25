'use strict';

/**
 * ChauCaoJudge — Phase 7: Stage 4 Newly Authored Problems Seed (20 Lessons, 26 Problems, 10 Testcases Each)
 * - Every core pattern has 2-4 problems (reinforcement & cognitive depth)
 * - Subsequent problem patterns combine with skills from Stages 1-3 (spiral learning)
 * - Exact deterministic 10 testcases per problem verified against compiled C++17 reference solution
 */

const STAGE4_NEW_PROBLEMS_SEED = [
  {
    "id": "prob-rm-rmveccustomsort",
    "code": "RM_VEC_CUSTOM_SORT",
    "lessonId": "L4_01",
    "stageId": "stage-4",
    "title": "Thao Tác Cơ Bản Với Mảng Động Vector",
    "difficulty": "Dễ",
    "difficultyLevel": 1,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "stl_vector_pair",
      "array_1d"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Thực hiện các thao tác thêm cuối, xóa cuối, đảo ngược và truy vấn trên mảng động std::vector.",
    "statement": "### Đề bài\nCho một mảng động ban đầu rỗng. Bạn cần xử lý $Q$ truy vấn thuộc các loại sau:\n- `1 x`: Thêm phần tử $x$ vào cuối mảng (`push_back`).\n- `2`: Nếu mảng không rỗng, xóa phần tử cuối cùng (`pop_back`).\n- `3`: Đảo ngược toàn bộ mảng hiện tại (`std::reverse`).\n- `4 k`: In ra giá trị phần tử tại chỉ số $k$ (chỉ số tính từ $0$). Nếu $k$ nằm ngoài phạm vi mảng, in `-1`.\n- `5`: In ra số lượng phần tử hiện tại của mảng và danh sách các phần tử theo thứ tự. Nếu mảng rỗng, in `0 EMPTY`.\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa số nguyên $Q$ ($1 \\le Q \\le 10^5$) là số lượng thao tác.\n- $Q$ dòng tiếp theo, mỗi dòng mô tả một thao tác như trên. Giá trị phần tử $x$ thỏa mãn $-10^9 \\le x \\le 10^9$.\n\n### Kết quả ra (Output)\n- Với mỗi thao tác loại `4` hoặc `5`, in ra kết quả trên một dòng.",
    "inputDescription": "Dòng đầu chứa Q. Q dòng sau là các thao tác 1..5.",
    "outputDescription": "Kết quả các thao tác 4 và 5.",
    "constraints": "1 <= Q <= 10^5, -10^9 <= x <= 10^9",
    "samples": [
      {
        "input": "8\n1 10\n1 20\n1 30\n4 1\n3\n4 0\n2\n5\n",
        "output": "20\r\n30\r\n2 30 20\r\n",
        "explanation": "Thêm 10, 20, 30. Phần tử index 1 là 20. Đảo ngược mảng thành [30, 20, 10]. Index 0 là 30. Xóa 10. Mảng còn [30, 20]."
      },
      {
        "input": "4\n4 0\n2\n5\n1 99\n",
        "output": "-1\r\n0 EMPTY\r\n",
        "explanation": "Mảng rỗng: truy vấn index 0 in -1. Xóa không lỗi. Mảng in 0 EMPTY."
      }
    ],
    "hints": [
      "Dùng `std::vector<long long> v` để lưu trữ.",
      "Đảo ngược mảng bằng `reverse(v.begin(), v.end())`."
    ],
    "solution": "#include <iostream>\n#include <vector>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int q;\n    if (!(cin >> q)) return 0;\n\n    vector<long long> v;\n    while (q--) {\n        int type;\n        cin >> type;\n        if (type == 1) {\n            long long x;\n            cin >> x;\n            v.push_back(x);\n        } else if (type == 2) {\n            if (!v.empty()) v.pop_back();\n        } else if (type == 3) {\n            reverse(v.begin(), v.end());\n        } else if (type == 4) {\n            int k;\n            cin >> k;\n            if (k >= 0 && k < (int)v.size()) {\n                cout << v[k] << \"\\n\";\n            } else {\n                cout << -1 << \"\\n\";\n            }\n        } else if (type == 5) {\n            cout << v.size();\n            if (v.empty()) {\n                cout << \" EMPTY\\n\";\n            } else {\n                for (long long val : v) cout << \" \" << val;\n                cout << \"\\n\";\n            }\n        }\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <vector>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int q;\n    if (!(cin >> q)) return 0;\n\n    vector<long long> v;\n    while (q--) {\n        int type;\n        cin >> type;\n        if (type == 1) {\n            long long x;\n            cin >> x;\n            v.push_back(x);\n        } else if (type == 2) {\n            if (!v.empty()) v.pop_back();\n        } else if (type == 3) {\n            reverse(v.begin(), v.end());\n        } else if (type == 4) {\n            int k;\n            cin >> k;\n            if (k >= 0 && k < (int)v.size()) {\n                cout << v[k] << \"\\n\";\n            } else {\n                cout << -1 << \"\\n\";\n            }\n        } else if (type == 5) {\n            cout << v.size();\n            if (v.empty()) {\n                cout << \" EMPTY\\n\";\n            } else {\n                for (long long val : v) cout << \" \" << val;\n                cout << \"\\n\";\n            }\n        }\n    }\n    return 0;\n}\n",
    "hasSolution": true,
    "solutionVisible": false,
    "sampleCode": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n",
    "pdfUrl": "",
    "pdfFileName": "",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "8\n1 10\n1 20\n1 30\n4 1\n3\n4 0\n2\n5\n",
        "expectedOutput": "20\r\n30\r\n2 30 20\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "4\n4 0\n2\n5\n1 99\n",
        "expectedOutput": "-1\r\n0 EMPTY\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "3\n1 5\n1 15\n5\n",
        "expectedOutput": "2 5 15\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "5\n1 1\n1 2\n3\n5\n4 2\n",
        "expectedOutput": "2 2 1\r\n-1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "6\n1 100\n2\n2\n5\n1 200\n5\n",
        "expectedOutput": "0 EMPTY\r\n1 200\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "7\n1 7\n1 8\n1 9\n3\n3\n4 1\n5\n",
        "expectedOutput": "8\r\n3 7 8 9\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "6\n1 -10\n1 -20\n1 -30\n4 0\n4 2\n5\n",
        "expectedOutput": "-10\r\n-30\r\n3 -10 -20 -30\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "5\n1 42\n2\n1 43\n4 0\n5\n",
        "expectedOutput": "43\r\n1 43\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "10\n1 1\n1 2\n1 3\n1 4\n1 5\n3\n2\n4 0\n4 3\n5\n",
        "expectedOutput": "5\r\n2\r\n4 5 4 3 2\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "8\n1 1000000000\n1 -1000000000\n4 0\n4 1\n3\n4 0\n4 1\n5\n",
        "expectedOutput": "1000000000\r\n-1000000000\r\n-1000000000\r\n1000000000\r\n2 -1000000000 1000000000\r\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-rmpairsortcoords",
    "code": "RM_PAIR_SORT_COORDS",
    "lessonId": "L4_02",
    "stageId": "stage-4",
    "title": "Sắp Xếp Tọa Độ 2D Theo Bán Kính & Góc",
    "difficulty": "Dễ",
    "difficultyLevel": 1,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "stl_vector_pair",
      "stl_sort_cmp"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Sắp xếp danh sách điểm 2D theo khoảng cách bình phương tới gốc tọa độ tăng dần, sau đó theo hoành độ và tung độ.",
    "statement": "### Đề bài\nCho $N$ điểm trên mặt phẳng tọa độ $Oxy$. Điểm thứ $i$ có tọa độ nguyên $(X_i, Y_i)$.\nKhoảng cách Euclid bình phương từ gốc tọa độ $(0, 0)$ đến điểm $(X_i, Y_i)$ được tính theo công thức:\n$$D_i = X_i^2 + Y_i^2$$\n\nHãy sắp xếp các điểm theo tiêu chí:\n1. $D_i$ tăng dần (điểm gần gốc tọa độ hơn đứng trước).\n2. Nếu $D_i$ bằng nhau, sắp xếp theo hoành độ $X_i$ tăng dần.\n3. Nếu cả $D_i$ và $X_i$ bằng nhau, sắp xếp theo tung độ $Y_i$ tăng dần.\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa số nguyên $N$ ($1 \\le N \\le 10^5$).\n- $N$ dòng tiếp theo, mỗi dòng chứa hai số nguyên $X_i, Y_i$ ($-10^6 \\le X_i, Y_i \\le 10^6$).\n\n### Kết quả ra (Output)\n- In ra $N$ dòng, mỗi dòng chứa ba số nguyên $X_i, Y_i, D_i$ sau khi đã sắp xếp.",
    "inputDescription": "Dòng đầu chứa N. N dòng tiếp theo chứa X_i, Y_i.",
    "outputDescription": "N dòng chứa X_i Y_i D_i đã sắp xếp.",
    "constraints": "1 <= N <= 10^5, -10^6 <= X_i, Y_i <= 10^6",
    "samples": [
      {
        "input": "4\n3 4\n0 0\n-3 4\n0 5\n",
        "output": "0 0 0\r\n-3 4 25\r\n0 5 25\r\n3 4 25\r\n",
        "explanation": "(0,0) có D=0. Các điểm (-3,4), (3,4), (0,5) đều có D=25. Xếp theo X: (-3,4), (0,5), (3,4)."
      },
      {
        "input": "3\n1 1\n-1 -1\n1 -1\n",
        "output": "-1 -1 2\r\n1 -1 2\r\n1 1 2\r\n",
        "explanation": "Cả 3 điểm có D=2. Xếp theo X tăng dần: (-1,-1), sau đó (1,-1) và (1,1)."
      }
    ],
    "hints": [
      "Dùng `struct Point { long long x, y, d; };` hoặc `std::pair`. Lưu ý bình phương có thể lên tới $2 \\cdot 10^{12}$, dùng `long long`.",
      "Viết hàm comparator `bool cmp(const Point& a, const Point& b)` so sánh `d`, sau đó `x`, sau đó `y`."
    ],
    "solution": "#include <iostream>\n#include <vector>\n#include <algorithm>\nusing namespace std;\n\nstruct Point {\n    long long x, y, d;\n};\n\nbool cmp(const Point& a, const Point& b) {\n    if (a.d != b.d) return a.d < b.d;\n    if (a.x != b.x) return a.x < b.x;\n    return a.y < b.y;\n}\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    if (!(cin >> n)) return 0;\n\n    vector<Point> pts(n);\n    for (int i = 0; i < n; i++) {\n        cin >> pts[i].x >> pts[i].y;\n        pts[i].d = pts[i].x * pts[i].x + pts[i].y * pts[i].y;\n    }\n\n    sort(pts.begin(), pts.end(), cmp);\n\n    for (const auto& p : pts) {\n        cout << p.x << \" \" << p.y << \" \" << p.d << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <vector>\n#include <algorithm>\nusing namespace std;\n\nstruct Point {\n    long long x, y, d;\n};\n\nbool cmp(const Point& a, const Point& b) {\n    if (a.d != b.d) return a.d < b.d;\n    if (a.x != b.x) return a.x < b.x;\n    return a.y < b.y;\n}\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    if (!(cin >> n)) return 0;\n\n    vector<Point> pts(n);\n    for (int i = 0; i < n; i++) {\n        cin >> pts[i].x >> pts[i].y;\n        pts[i].d = pts[i].x * pts[i].x + pts[i].y * pts[i].y;\n    }\n\n    sort(pts.begin(), pts.end(), cmp);\n\n    for (const auto& p : pts) {\n        cout << p.x << \" \" << p.y << \" \" << p.d << \"\\n\";\n    }\n    return 0;\n}\n",
    "hasSolution": true,
    "solutionVisible": false,
    "sampleCode": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n",
    "pdfUrl": "",
    "pdfFileName": "",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "4\n3 4\n0 0\n-3 4\n0 5\n",
        "expectedOutput": "0 0 0\r\n-3 4 25\r\n0 5 25\r\n3 4 25\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "3\n1 1\n-1 -1\n1 -1\n",
        "expectedOutput": "-1 -1 2\r\n1 -1 2\r\n1 1 2\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "1\n0 0\n",
        "expectedOutput": "0 0 0\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "2\n10 0\n0 10\n",
        "expectedOutput": "0 10 100\r\n10 0 100\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "5\n1 2\n2 1\n-1 2\n-2 -1\n0 0\n",
        "expectedOutput": "0 0 0\r\n-2 -1 5\r\n-1 2 5\r\n1 2 5\r\n2 1 5\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "4\n5 5\n-5 5\n5 -5\n-5 -5\n",
        "expectedOutput": "-5 -5 50\r\n-5 5 50\r\n5 -5 50\r\n5 5 50\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "3\n1000 0\n0 1000\n-1000 0\n",
        "expectedOutput": "-1000 0 1000000\r\n0 1000 1000000\r\n1000 0 1000000\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "6\n1 0\n-1 0\n0 1\n0 -1\n2 0\n0 2\n",
        "expectedOutput": "-1 0 1\r\n0 -1 1\r\n0 1 1\r\n1 0 1\r\n0 2 4\r\n2 0 4\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "5\n3 3\n1 4\n4 1\n0 5\n5 0\n",
        "expectedOutput": "1 4 17\r\n4 1 17\r\n3 3 18\r\n0 5 25\r\n5 0 25\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "4\n1000000 1000000\n-1000000 1000000\n1000000 -1000000\n0 0\n",
        "expectedOutput": "0 0 0\r\n-1000000 1000000 2000000000000\r\n1000000 -1000000 2000000000000\r\n1000000 1000000 2000000000000\r\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-rmsortmediandiff",
    "code": "RM_SORT_MEDIAN_DIFF",
    "lessonId": "L4_03",
    "stageId": "stage-4",
    "title": "Tìm Trung Vị & Độ Lệch Cặp Nhỏ Nhất",
    "difficulty": "Dễ",
    "difficultyLevel": 1,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "stl_sort_cmp",
      "array_1d"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Sắp xếp mảng số nguyên trong O(N log N) để tìm phần tử trung vị và khoảng cách nhỏ nhất giữa hai số bất kỳ.",
    "statement": "### Đề bài\nCho mảng $A$ gồm $N$ số nguyên.\nHãy sắp xếp mảng theo thứ tự tăng dần và xác định hai thông số quan trọng:\n1. **Phần tử trung vị**: Là phần tử đứng tại vị trí chỉ số $\\lfloor N / 2 \\rfloor$ (chỉ số tính từ $0$) của mảng sau khi sắp xếp.\n2. **Độ lệch nhỏ nhất**: Giá trị nhỏ nhất của $|A_i - A_j|$ với mọi cặp $i \\ne j$. Sau khi sắp xếp, độ lệch này chỉ có thể xuất hiện giữa hai phần tử kề nhau: $\\min_{i=1}^{N-1} (A_i - A_{i-1})$.\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa số nguyên $N$ ($2 \\le N \\le 10^5$).\n- Dòng thứ hai chứa $N$ số nguyên $A_0, A_1, \\dots, A_{N-1}$ ($-10^9 \\le A_i \\le 10^9$).\n\n### Kết quả ra (Output)\n- In ra hai số nguyên: Giá trị trung vị và Độ lệch nhỏ nhất, cách nhau bởi một dấu cách.",
    "inputDescription": "Dòng đầu chứa N. Dòng 2 chứa N số nguyên.",
    "outputDescription": "In ra: median minDiff.",
    "constraints": "2 <= N <= 10^5, -10^9 <= A_i <= 10^9",
    "samples": [
      {
        "input": "5\n10 3 15 7 8\n",
        "output": "8 1\r\n",
        "explanation": "Mảng sau khi sắp xếp: [3, 7, 8, 10, 15]. N = 5 -> trung vị tại index 2 là 8. Hiệu nhỏ nhất là 8 - 7 = 1."
      },
      {
        "input": "4\n100 -50 100 20\n",
        "output": "100 0\r\n",
        "explanation": "Mảng xếp: [-50, 20, 100, 100]. N = 4 -> index 2 là 100. Hiệu nhỏ nhất là 100 - 100 = 0."
      }
    ],
    "hints": [
      "Dùng `std::sort(A.begin(), A.end())` mất $O(N \\log N)$.",
      "Trung vị nằm tại `A[N / 2]`. Duyệt qua $i$ từ $1$ đến $N-1$ để tìm `min(minDiff, A[i] - A[i-1])`."
    ],
    "solution": "#include <iostream>\n#include <vector>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    if (!(cin >> n)) return 0;\n\n    vector<long long> a(n);\n    for (int i = 0; i < n; i++) cin >> a[i];\n\n    sort(a.begin(), a.end());\n\n    long long median = a[n / 2];\n    long long minDiff = a[1] - a[0];\n    for (int i = 2; i < n; i++) {\n        minDiff = min(minDiff, a[i] - a[i - 1]);\n    }\n\n    cout << median << \" \" << minDiff << \"\\n\";\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <vector>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    if (!(cin >> n)) return 0;\n\n    vector<long long> a(n);\n    for (int i = 0; i < n; i++) cin >> a[i];\n\n    sort(a.begin(), a.end());\n\n    long long median = a[n / 2];\n    long long minDiff = a[1] - a[0];\n    for (int i = 2; i < n; i++) {\n        minDiff = min(minDiff, a[i] - a[i - 1]);\n    }\n\n    cout << median << \" \" << minDiff << \"\\n\";\n    return 0;\n}\n",
    "hasSolution": true,
    "solutionVisible": false,
    "sampleCode": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n",
    "pdfUrl": "",
    "pdfFileName": "",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "5\n10 3 15 7 8\n",
        "expectedOutput": "8 1\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "4\n100 -50 100 20\n",
        "expectedOutput": "100 0\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "2\n5 12\n",
        "expectedOutput": "12 7\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "3\n1 2 3\n",
        "expectedOutput": "2 1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "6\n9 9 9 9 9 9\n",
        "expectedOutput": "9 0\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "5\n-10 -20 -30 -40 -50\n",
        "expectedOutput": "-30 10\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "7\n1000000000 -1000000000 0 500000000 -500000000 1 2\n",
        "expectedOutput": "1 1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "4\n1 100 2 200\n",
        "expectedOutput": "100 1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "8\n30 10 50 20 60 40 80 70\n",
        "expectedOutput": "50 10\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "5\n10 25 15 20 5\n",
        "expectedOutput": "15 5\r\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-rmstructleaderboard",
    "code": "RM_STRUCT_LEADERBOARD",
    "lessonId": "L4_04",
    "stageId": "stage-4",
    "title": "Bảng Xếp Hạng Với Comparator Tùy Chỉnh",
    "difficulty": "Trung bình",
    "difficultyLevel": 2,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "stl_sort_cmp",
      "struct_records"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Sắp xếp bảng xếp hạng thí sinh theo nhiều tiêu chí ưu tiên: Điểm giảm dần, Penalty tăng dần, Tên từ điển tăng dần.",
    "statement": "### Đề bài\nTrong một kỳ thi lập trình, mỗi thí sinh có 3 thông tin:\n- Tên thí sinh (`name`): Chuỗi ký tự không chứa dấu cách.\n- Tổng điểm (`score`): Số nguyên.\n- Thời gian phạt (`penalty`): Số nguyên tính bằng phút.\n\nQuy tắc xếp hạng chuẩn:\n1. Thí sinh có **Điểm cao hơn** xếp trước.\n2. Nếu Điểm bằng nhau, thí sinh có **Thời gian phạt ít hơn** xếp trước.\n3. Nếu cả Điểm và Thời gian phạt bằng nhau, xếp theo **Tên theo thứ tự từ điển tăng dần**.\n\nHãy in ra bảng xếp hạng từ hạng $1$ đến $N$.\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa số nguyên $N$ ($1 \\le N \\le 10^5$).\n- $N$ dòng tiếp theo, mỗi dòng chứa một chuỗi `name` và hai số nguyên `score` ($0 \\le score \\le 1000$), `penalty` ($0 \\le penalty \\le 10^5$).\n\n### Kết quả ra (Output)\n- In ra $N$ dòng, mỗi dòng gồm thứ hạng từ $1$ đến $N$, tên thí sinh, điểm và penalty cách nhau bởi dấu cách.",
    "inputDescription": "Dòng đầu chứa N. N dòng sau chứa name score penalty.",
    "outputDescription": "N dòng chứa rank name score penalty.",
    "constraints": "1 <= N <= 10^5, score <= 1000, penalty <= 10^5",
    "samples": [
      {
        "input": "4\nAlice 300 120\nBob 300 95\nCharlie 200 50\nDavid 300 95\n",
        "output": "1 Bob 300 95\r\n2 David 300 95\r\n3 Alice 300 120\r\n4 Charlie 200 50\r\n",
        "explanation": "Bob và David cùng 300 điểm, 95 penalty. Bob xếp trước David vì \"Bob\" < \"David\". Alice cùng 300 điểm nhưng penalty 120 xếp thứ 3."
      },
      {
        "input": "2\nUserA 100 10\nUserB 200 20\n",
        "output": "1 UserB 200 20\r\n2 UserA 100 10\r\n",
        "explanation": "UserB 200 điểm xếp hạng 1, UserA 100 điểm xếp hạng 2."
      }
    ],
    "hints": [
      "Định nghĩa struct `Student { string name; int score, penalty; };`",
      "Comparator: `if (a.score != b.score) return a.score > b.score;` v.v."
    ],
    "solution": "#include <iostream>\n#include <string>\n#include <vector>\n#include <algorithm>\nusing namespace std;\n\nstruct Student {\n    string name;\n    int score;\n    int penalty;\n};\n\nbool cmp(const Student& a, const Student& b) {\n    if (a.score != b.score) return a.score > b.score;\n    if (a.penalty != b.penalty) return a.penalty < b.penalty;\n    return a.name < b.name;\n}\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    if (!(cin >> n)) return 0;\n\n    vector<Student> a(n);\n    for (int i = 0; i < n; i++) {\n        cin >> a[i].name >> a[i].score >> a[i].penalty;\n    }\n\n    sort(a.begin(), a.end(), cmp);\n\n    for (int i = 0; i < n; i++) {\n        cout << (i + 1) << \" \" << a[i].name << \" \" << a[i].score << \" \" << a[i].penalty << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <string>\n#include <vector>\n#include <algorithm>\nusing namespace std;\n\nstruct Student {\n    string name;\n    int score;\n    int penalty;\n};\n\nbool cmp(const Student& a, const Student& b) {\n    if (a.score != b.score) return a.score > b.score;\n    if (a.penalty != b.penalty) return a.penalty < b.penalty;\n    return a.name < b.name;\n}\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    if (!(cin >> n)) return 0;\n\n    vector<Student> a(n);\n    for (int i = 0; i < n; i++) {\n        cin >> a[i].name >> a[i].score >> a[i].penalty;\n    }\n\n    sort(a.begin(), a.end(), cmp);\n\n    for (int i = 0; i < n; i++) {\n        cout << (i + 1) << \" \" << a[i].name << \" \" << a[i].score << \" \" << a[i].penalty << \"\\n\";\n    }\n    return 0;\n}\n",
    "hasSolution": true,
    "solutionVisible": false,
    "sampleCode": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n",
    "pdfUrl": "",
    "pdfFileName": "",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "4\nAlice 300 120\nBob 300 95\nCharlie 200 50\nDavid 300 95\n",
        "expectedOutput": "1 Bob 300 95\r\n2 David 300 95\r\n3 Alice 300 120\r\n4 Charlie 200 50\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "2\nUserA 100 10\nUserB 200 20\n",
        "expectedOutput": "1 UserB 200 20\r\n2 UserA 100 10\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "1\nSolo 500 0\n",
        "expectedOutput": "1 Solo 500 0\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "3\nZeta 100 50\nAlpha 100 50\nBeta 100 50\n",
        "expectedOutput": "1 Alpha 100 50\r\n2 Beta 100 50\r\n3 Zeta 100 50\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "5\nP1 400 100\nP2 500 200\nP3 400 90\nP4 500 150\nP5 500 150\n",
        "expectedOutput": "1 P4 500 150\r\n2 P5 500 150\r\n3 P2 500 200\r\n4 P3 400 90\r\n5 P1 400 100\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "4\nA 100 10\nB 100 20\nC 90 5\nD 110 50\n",
        "expectedOutput": "1 D 110 50\r\n2 A 100 10\r\n3 B 100 20\r\n4 C 90 5\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "3\nAlex 0 0\nBen 0 0\nCarl 0 0\n",
        "expectedOutput": "1 Alex 0 0\r\n2 Ben 0 0\r\n3 Carl 0 0\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "5\nT1 300 10\nT2 300 10\nT3 300 10\nT4 300 10\nT5 300 10\n",
        "expectedOutput": "1 T1 300 10\r\n2 T2 300 10\r\n3 T3 300 10\r\n4 T4 300 10\r\n5 T5 300 10\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "6\nTom 100 20\nJerry 100 15\nSpike 200 50\nTyke 200 30\nButch 50 10\nNibbles 300 100\n",
        "expectedOutput": "1 Nibbles 300 100\r\n2 Tyke 200 30\r\n3 Spike 200 50\r\n4 Jerry 100 15\r\n5 Tom 100 20\r\n6 Butch 50 10\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "4\nWinner 1000 0\nSecond 900 10\nThird 800 20\nLast 0 1000\n",
        "expectedOutput": "1 Winner 1000 0\r\n2 Second 900 10\r\n3 Third 800 20\r\n4 Last 0 1000\r\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-rmintervalmergebasic",
    "code": "RM_INTERVAL_MERGE_BASIC",
    "lessonId": "L4_04",
    "stageId": "stage-4",
    "title": "Hợp Nhất Các Khoảng Thời Gian Trùng Lặp",
    "difficulty": "Trung bình",
    "difficultyLevel": 2,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "stl_sort_cmp",
      "stl_vector_pair"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Sắp xếp các đoạn [L, R] và gộp các đoạn giao nhau hoặc kề nhau thành danh sách các đoạn liên tục.",
    "statement": "### Đề bài\nCho $N$ khoảng thời gian $[L_i, R_i]$ ($L_i \\le R_i$). Hai khoảng $[A, B]$ và $[C, D]$ được coi là giao nhau hoặc kề nhau nếu $C \\le B$ (giả sử $A \\le C$), và chúng có thể hợp nhất thành một khoảng lớn hơn $[A, \\max(B, D)]$.\n\nHãy hợp nhất toàn bộ các khoảng trùng lặp và in ra danh sách các khoảng sau khi hợp nhất theo thứ tự thời gian bắt đầu tăng dần.\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa số nguyên $N$ ($1 \\le N \\le 10^5$).\n- $N$ dòng tiếp theo, mỗi dòng chứa hai số nguyên $L_i, R_i$ ($0 \\le L_i \\le R_i \\le 10^9$).\n\n### Kết quả ra (Output)\n- Dòng đầu in số nguyên $M$ là số lượng khoảng thời gian sau khi hợp nhất.\n- $M$ dòng tiếp theo, mỗi dòng in hai số nguyên $L, R$ mô tả một khoảng.",
    "inputDescription": "Dòng đầu chứa N. N dòng tiếp theo chứa L_i R_i.",
    "outputDescription": "Dòng đầu in M. M dòng sau in L R.",
    "constraints": "1 <= N <= 10^5, 0 <= L_i <= R_i <= 10^9",
    "samples": [
      {
        "input": "4\n1 3\n2 6\n8 10\n15 18\n",
        "output": "3\r\n1 6\r\n8 10\r\n15 18\r\n",
        "explanation": "[1,3] và [2,6] hợp nhất thành [1,6]. [8,10] và [15,18] độc lập. Kết quả có 3 khoảng: [1,6], [8,10], [15,18]."
      },
      {
        "input": "2\n1 4\n4 5\n",
        "output": "1\r\n1 5\r\n",
        "explanation": "Hai khoảng kề nhau chạm tại 4 hợp nhất thành [1,5]."
      }
    ],
    "hints": [
      "Sắp xếp các khoảng theo $L_i$ tăng dần bằng `std::sort`.",
      "Duyệt tuần tự: nếu $L_{mới} \\le R_{hiện\\_tại}$, mở rộng $R_{hiện\\_tại} = \\max(R_{hiện\\_tại}, R_{mới})$. Ngược lại, chốt khoảng cũ và mở khoảng mới."
    ],
    "solution": "#include <iostream>\n#include <vector>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    if (!(cin >> n)) return 0;\n\n    vector<pair<long long, long long>> intervals(n);\n    for (int i = 0; i < n; i++) {\n        cin >> intervals[i].first >> intervals[i].second;\n    }\n\n    sort(intervals.begin(), intervals.end());\n\n    vector<pair<long long, long long>> merged;\n    long long curL = intervals[0].first;\n    long long curR = intervals[0].second;\n\n    for (int i = 1; i < n; i++) {\n        if (intervals[i].first <= curR) {\n            curR = max(curR, intervals[i].second);\n        } else {\n            merged.push_back({curL, curR});\n            curL = intervals[i].first;\n            curR = intervals[i].second;\n        }\n    }\n    merged.push_back({curL, curR});\n\n    cout << merged.size() << \"\\n\";\n    for (const auto& p : merged) {\n        cout << p.first << \" \" << p.second << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <vector>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    if (!(cin >> n)) return 0;\n\n    vector<pair<long long, long long>> intervals(n);\n    for (int i = 0; i < n; i++) {\n        cin >> intervals[i].first >> intervals[i].second;\n    }\n\n    sort(intervals.begin(), intervals.end());\n\n    vector<pair<long long, long long>> merged;\n    long long curL = intervals[0].first;\n    long long curR = intervals[0].second;\n\n    for (int i = 1; i < n; i++) {\n        if (intervals[i].first <= curR) {\n            curR = max(curR, intervals[i].second);\n        } else {\n            merged.push_back({curL, curR});\n            curL = intervals[i].first;\n            curR = intervals[i].second;\n        }\n    }\n    merged.push_back({curL, curR});\n\n    cout << merged.size() << \"\\n\";\n    for (const auto& p : merged) {\n        cout << p.first << \" \" << p.second << \"\\n\";\n    }\n    return 0;\n}\n",
    "hasSolution": true,
    "solutionVisible": false,
    "sampleCode": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n",
    "pdfUrl": "",
    "pdfFileName": "",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "4\n1 3\n2 6\n8 10\n15 18\n",
        "expectedOutput": "3\r\n1 6\r\n8 10\r\n15 18\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "2\n1 4\n4 5\n",
        "expectedOutput": "1\r\n1 5\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "1\n10 20\n",
        "expectedOutput": "1\r\n10 20\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "3\n1 10\n2 5\n3 7\n",
        "expectedOutput": "1\r\n1 10\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "5\n1 2\n3 4\n5 6\n7 8\n9 10\n",
        "expectedOutput": "5\r\n1 2\r\n3 4\r\n5 6\r\n7 8\r\n9 10\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "4\n1 10\n11 20\n2 15\n18 25\n",
        "expectedOutput": "1\r\n1 25\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "3\n0 0\n0 1\n1 2\n",
        "expectedOutput": "1\r\n0 2\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "5\n100 200\n50 150\n0 300\n400 500\n450 600\n",
        "expectedOutput": "2\r\n0 300\r\n400 600\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "4\n10 20\n5 15\n1 5\n20 30\n",
        "expectedOutput": "1\r\n1 30\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "2\n0 1000000000\n500000000 1000000000\n",
        "expectedOutput": "1\r\n0 1000000000\r\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-rmbsearchcountrange",
    "code": "RM_BSEARCH_COUNT_RANGE",
    "lessonId": "L4_05",
    "stageId": "stage-4",
    "title": "Đếm Số Lượng Phần Tử Trong Đoạn Bằng Tìm Kiếm Nhị Phân",
    "difficulty": "Trung bình",
    "difficultyLevel": 2,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "bsearch_bounds_compress",
      "stl_sort_cmp"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Dùng tìm kiếm nhị phân trên mảng đã sắp xếp để trả lời Q truy vấn đếm số phần tử trong khoảng [L, R] trong O(log N).",
    "statement": "### Đề bài\nCho mảng $A$ gồm $N$ số nguyên và $Q$ truy vấn. Mảng $A$ chưa được sắp xếp.\nMỗi truy vấn gồm hai số nguyên $L$ và $R$ ($L \\le R$).\nHãy đếm có bao nhiêu phần tử trong mảng thỏa mãn:\n$$L \\le A_i \\le R$$\n\nYêu cầu độ phức tạp tiền xử lý $O(N \\log N)$ và mỗi truy vấn trả lời trong $O(\\log N)$.\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa hai số nguyên $N, Q$ ($1 \\le N, Q \\le 10^5$).\n- Dòng thứ hai chứa $N$ số nguyên $A_0, A_1, \\dots, A_{N-1}$ ($-10^9 \\le A_i \\le 10^9$).\n- $Q$ dòng tiếp theo, mỗi dòng chứa hai số nguyên $L, R$ ($-10^9 \\le L \\le R \\le 10^9$).\n\n### Kết quả ra (Output)\n- Với mỗi truy vấn, in ra số lượng phần tử tìm được trên một dòng.",
    "inputDescription": "Dòng 1: N Q. Dòng 2: N số nguyên. Q dòng sau: L R.",
    "outputDescription": "Q dòng, mỗi dòng là số lượng phần tử thuộc [L, R].",
    "constraints": "1 <= N, Q <= 10^5, -10^9 <= A_i, L, R <= 10^9",
    "samples": [
      {
        "input": "5 3\n10 5 2 8 7\n1 6\n7 10\n11 20\n",
        "output": "2\r\n3\r\n0\r\n",
        "explanation": "Mảng xếp: [2, 5, 7, 8, 10]. Đoạn [1, 6] có {2, 5} -> 2. Đoạn [7, 10] có {7, 8, 10} -> 3. Đoạn [11, 20] -> 0."
      },
      {
        "input": "4 2\n5 5 5 5\n5 5\n1 4\n",
        "output": "4\r\n0\r\n",
        "explanation": "[5, 5] chứa cả 4 phần tử -> 4. [1, 4] không có phần tử nào -> 0."
      }
    ],
    "hints": [
      "Sắp xếp mảng $A$ trước.",
      "Dùng `upper_bound(A.begin(), A.end(), R) - lower_bound(A.begin(), A.end(), L)` để đếm trong $O(\\log N)$."
    ],
    "solution": "#include <iostream>\n#include <vector>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n, q;\n    if (!(cin >> n >> q)) return 0;\n\n    vector<long long> a(n);\n    for (int i = 0; i < n; i++) cin >> a[i];\n\n    sort(a.begin(), a.end());\n\n    while (q--) {\n        long long l, r;\n        cin >> l >> r;\n        auto it1 = lower_bound(a.begin(), a.end(), l);\n        auto it2 = upper_bound(a.begin(), a.end(), r);\n        cout << (it2 - it1) << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <vector>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n, q;\n    if (!(cin >> n >> q)) return 0;\n\n    vector<long long> a(n);\n    for (int i = 0; i < n; i++) cin >> a[i];\n\n    sort(a.begin(), a.end());\n\n    while (q--) {\n        long long l, r;\n        cin >> l >> r;\n        auto it1 = lower_bound(a.begin(), a.end(), l);\n        auto it2 = upper_bound(a.begin(), a.end(), r);\n        cout << (it2 - it1) << \"\\n\";\n    }\n    return 0;\n}\n",
    "hasSolution": true,
    "solutionVisible": false,
    "sampleCode": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n",
    "pdfUrl": "",
    "pdfFileName": "",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "5 3\n10 5 2 8 7\n1 6\n7 10\n11 20\n",
        "expectedOutput": "2\r\n3\r\n0\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "4 2\n5 5 5 5\n5 5\n1 4\n",
        "expectedOutput": "4\r\n0\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "3 2\n1 2 3\n2 2\n0 4\n",
        "expectedOutput": "1\r\n3\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "1 3\n100\n50 150\n100 100\n101 200\n",
        "expectedOutput": "1\r\n1\r\n0\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "6 3\n-10 -5 0 5 10 15\n-6 6\n-20 -15\n-10 15\n",
        "expectedOutput": "3\r\n0\r\n6\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "5 4\n1 3 5 7 9\n2 4\n6 8\n10 12\n0 10\n",
        "expectedOutput": "1\r\n1\r\n0\r\n5\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "4 2\n10 20 30 40\n15 35\n20 30\n",
        "expectedOutput": "2\r\n2\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "5 3\n-1000000000 0 1000000000 0 500\n-500 500\n-1000000000 1000000000\n1 100\n",
        "expectedOutput": "3\r\n5\r\n0\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "4 2\n2 4 6 8\n1 3\n5 7\n",
        "expectedOutput": "1\r\n1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "5 2\n100 100 100 200 200\n100 199\n150 250\n",
        "expectedOutput": "3\r\n2\r\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-rmlowerboundquery",
    "code": "RM_LOWER_BOUND_QUERY",
    "lessonId": "L4_06",
    "stageId": "stage-4",
    "title": "Truy Vấn Ngưỡng Nhỏ Nhất Với std::lower_bound",
    "difficulty": "Dễ",
    "difficultyLevel": 1,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "bsearch_bounds_compress",
      "stl_vector_pair"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Tìm giá trị và vị trí của phần tử nhỏ nhất lớn hơn hoặc bằng X trong mảng đã sắp xếp.",
    "statement": "### Đề bài\nCho mảng $A$ gồm $N$ số nguyên đã được sắp xếp tăng dần và $Q$ truy vấn.\nMỗi truy vấn gồm một số nguyên $X$.\nHãy tìm phần tử đầu tiên trong mảng có giá trị $\\ge X$.\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa hai số nguyên $N, Q$ ($1 \\le N, Q \\le 10^5$).\n- Dòng thứ hai chứa $N$ số nguyên đã sắp xếp tăng dần $A_0, A_1, \\dots, A_{N-1}$ ($-10^9 \\le A_i \\le 10^9$).\n- $Q$ dòng tiếp theo, mỗi dòng chứa một số nguyên $X$ ($-10^9 \\le X \\le 10^9$).\n\n### Kết quả ra (Output)\n- Với mỗi truy vấn:\n  - Nếu tìm thấy phần tử $\\ge X$, in ra chỉ số $1$-based và giá trị của phần tử đó (cách nhau bởi dấu cách).\n  - Nếu tất cả các phần tử đều nhỏ hơn $X$, in ra `-1`.",
    "inputDescription": "Dòng 1: N Q. Dòng 2: N số nguyên tăng dần. Q dòng sau: X.",
    "outputDescription": "Q dòng: index val hoặc -1.",
    "constraints": "1 <= N, Q <= 10^5, -10^9 <= A_i, X <= 10^9",
    "samples": [
      {
        "input": "5 3\n2 5 8 12 19\n5\n7\n20\n",
        "output": "2 5\r\n3 8\r\n-1\r\n",
        "explanation": "5 có tại index 2 giá trị 5. >= 7 là 8 tại index 3. >= 20 không có, in -1."
      },
      {
        "input": "3 2\n10 20 30\n5\n30\n",
        "output": "1 10\r\n3 30\r\n",
        "explanation": ">= 5 là 10 tại index 1. >= 30 là 30 tại index 3."
      }
    ],
    "hints": [
      "Dùng `auto it = lower_bound(a.begin(), a.end(), x);`",
      "Nếu `it == a.end()` -> in -1. Ngược lại index là `(it - a.begin() + 1)` và giá trị là `*it`."
    ],
    "solution": "#include <iostream>\n#include <vector>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n, q;\n    if (!(cin >> n >> q)) return 0;\n\n    vector<long long> a(n);\n    for (int i = 0; i < n; i++) cin >> a[i];\n\n    while (q--) {\n        long long x;\n        cin >> x;\n        auto it = lower_bound(a.begin(), a.end(), x);\n        if (it == a.end()) {\n            cout << -1 << \"\\n\";\n        } else {\n            int idx = (int)(it - a.begin()) + 1;\n            cout << idx << \" \" << *it << \"\\n\";\n        }\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <vector>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n, q;\n    if (!(cin >> n >> q)) return 0;\n\n    vector<long long> a(n);\n    for (int i = 0; i < n; i++) cin >> a[i];\n\n    while (q--) {\n        long long x;\n        cin >> x;\n        auto it = lower_bound(a.begin(), a.end(), x);\n        if (it == a.end()) {\n            cout << -1 << \"\\n\";\n        } else {\n            int idx = (int)(it - a.begin()) + 1;\n            cout << idx << \" \" << *it << \"\\n\";\n        }\n    }\n    return 0;\n}\n",
    "hasSolution": true,
    "solutionVisible": false,
    "sampleCode": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n",
    "pdfUrl": "",
    "pdfFileName": "",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "5 3\n2 5 8 12 19\n5\n7\n20\n",
        "expectedOutput": "2 5\r\n3 8\r\n-1\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "3 2\n10 20 30\n5\n30\n",
        "expectedOutput": "1 10\r\n3 30\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "1 2\n42\n42\n43\n",
        "expectedOutput": "1 42\r\n-1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "4 3\n1 3 5 7\n0\n4\n8\n",
        "expectedOutput": "1 1\r\n3 5\r\n-1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "5 3\n-20 -10 0 10 20\n-15\n0\n25\n",
        "expectedOutput": "2 -10\r\n3 0\r\n-1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "4 2\n100 100 200 300\n100\n150\n",
        "expectedOutput": "1 100\r\n3 200\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "3 2\n-1000000000 0 1000000000\n-500\n1000000001\n",
        "expectedOutput": "2 0\r\n-1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "5 2\n2 4 6 8 10\n1\n10\n",
        "expectedOutput": "1 2\r\n5 10\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "4 2\n5 10 15 20\n6\n16\n",
        "expectedOutput": "2 10\r\n4 20\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "6 3\n1 2 3 4 5 6\n1\n6\n7\n",
        "expectedOutput": "1 1\r\n6 6\r\n-1\r\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-rmclosestpairdiff",
    "code": "RM_CLOSEST_PAIR_DIFF",
    "lessonId": "L4_06",
    "stageId": "stage-4",
    "title": "Tìm Phần Tử Gần Nhất Bằng std::lower_bound",
    "difficulty": "Trung bình",
    "difficultyLevel": 2,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "bsearch_bounds_compress",
      "stl_vector_pair"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Với mỗi truy vấn X, tìm phần tử trong mảng có khoảng cách tuyệt đối |A_i - X| nhỏ nhất.",
    "statement": "### Đề bài\nCho mảng $A$ gồm $N$ số nguyên đã sắp xếp tăng dần và $Q$ truy vấn.\nMỗi truy vấn gồm một số nguyên $X$.\nHãy tìm một phần tử $A_i$ trong mảng sao cho độ lệch $|A_i - X|$ là **nhỏ nhất có thể**.\nNếu có hai phần tử cùng đạt độ lệch nhỏ nhất, hãy chọn phần tử có giá trị **nhỏ hơn**.\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa hai số nguyên $N, Q$ ($1 \\le N, Q \\le 10^5$).\n- Dòng thứ hai chứa $N$ số nguyên tăng dần $A_0, A_1, \\dots, A_{N-1}$ ($-10^9 \\le A_i \\le 10^9$).\n- $Q$ dòng tiếp theo, mỗi dòng chứa một số nguyên $X$ ($-10^9 \\le X \\le 10^9$).\n\n### Kết quả ra (Output)\n- Với mỗi truy vấn, in ra giá trị $A_i$ tìm được và khoảng cách $|A_i - X|$, cách nhau bởi dấu cách.",
    "inputDescription": "Dòng 1: N Q. Dòng 2: N số nguyên tăng dần. Q dòng sau: X.",
    "outputDescription": "Q dòng: val diff.",
    "constraints": "1 <= N, Q <= 10^5, -10^9 <= A_i, X <= 10^9",
    "samples": [
      {
        "input": "5 3\n10 20 30 40 50\n24\n25\n5\n",
        "output": "20 4\r\n20 5\r\n10 5\r\n",
        "explanation": "Gần 24 nhất là 20 (cách 4, 30 cách 6). Gần 25 có 20 và 30 đều cách 5, chọn số nhỏ hơn là 20. Gần 5 nhất là 10 (cách 5)."
      },
      {
        "input": "2 2\n100 200\n150\n300\n",
        "output": "100 50\r\n200 100\r\n",
        "explanation": "150 cách 100 và 200 đều 50, chọn 100. 300 gần 200 nhất (cách 100)."
      }
    ],
    "hints": [
      "Dùng `lower_bound` tìm vị trí phần tử $\\ge X$. Ứng viên tốt nhất chỉ có thể là phần tử đó (`*it`) hoặc phần tử ngay trước nó (`*(it - 1)`)."
    ],
    "solution": "#include <iostream>\n#include <vector>\n#include <algorithm>\n#include <cmath>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n, q;\n    if (!(cin >> n >> q)) return 0;\n\n    vector<long long> a(n);\n    for (int i = 0; i < n; i++) cin >> a[i];\n\n    while (q--) {\n        long long x;\n        cin >> x;\n        auto it = lower_bound(a.begin(), a.end(), x);\n\n        long long bestVal = a[0];\n        long long bestDiff = llabs(a[0] - x);\n\n        if (it != a.end()) {\n            long long d = llabs(*it - x);\n            if (d < bestDiff || (d == bestDiff && *it < bestVal)) {\n                bestDiff = d;\n                bestVal = *it;\n            }\n        }\n        if (it != a.begin()) {\n            auto prevIt = prev(it);\n            long long d = llabs(*prevIt - x);\n            if (d < bestDiff || (d == bestDiff && *prevIt < bestVal)) {\n                bestDiff = d;\n                bestVal = *prevIt;\n            }\n        }\n\n        cout << bestVal << \" \" << bestDiff << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <vector>\n#include <algorithm>\n#include <cmath>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n, q;\n    if (!(cin >> n >> q)) return 0;\n\n    vector<long long> a(n);\n    for (int i = 0; i < n; i++) cin >> a[i];\n\n    while (q--) {\n        long long x;\n        cin >> x;\n        auto it = lower_bound(a.begin(), a.end(), x);\n\n        long long bestVal = a[0];\n        long long bestDiff = llabs(a[0] - x);\n\n        if (it != a.end()) {\n            long long d = llabs(*it - x);\n            if (d < bestDiff || (d == bestDiff && *it < bestVal)) {\n                bestDiff = d;\n                bestVal = *it;\n            }\n        }\n        if (it != a.begin()) {\n            auto prevIt = prev(it);\n            long long d = llabs(*prevIt - x);\n            if (d < bestDiff || (d == bestDiff && *prevIt < bestVal)) {\n                bestDiff = d;\n                bestVal = *prevIt;\n            }\n        }\n\n        cout << bestVal << \" \" << bestDiff << \"\\n\";\n    }\n    return 0;\n}\n",
    "hasSolution": true,
    "solutionVisible": false,
    "sampleCode": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n",
    "pdfUrl": "",
    "pdfFileName": "",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "5 3\n10 20 30 40 50\n24\n25\n5\n",
        "expectedOutput": "20 4\r\n20 5\r\n10 5\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "2 2\n100 200\n150\n300\n",
        "expectedOutput": "100 50\r\n200 100\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "1 2\n50\n40\n60\n",
        "expectedOutput": "50 10\r\n50 10\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "4 3\n1 5 9 13\n7\n3\n15\n",
        "expectedOutput": "5 2\r\n1 2\r\n13 2\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "5 3\n-50 -20 0 20 50\n-35\n10\n-100\n",
        "expectedOutput": "-50 15\r\n0 10\r\n-50 50\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "3 2\n10 10 10\n10\n15\n",
        "expectedOutput": "10 0\r\n10 5\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "4 2\n-1000000000 0 500000000 1000000000\n250000000\n-800000000\n",
        "expectedOutput": "0 250000000\r\n-1000000000 200000000\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "3 2\n2 8 14\n5\n11\n",
        "expectedOutput": "2 3\r\n8 3\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "5 2\n1 2 4 8 16\n6\n12\n",
        "expectedOutput": "4 2\r\n8 4\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "6 3\n10 30 50 70 90 110\n40\n80\n0\n",
        "expectedOutput": "30 10\r\n70 10\r\n10 10\r\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-rmcoordcompressranks",
    "code": "RM_COORD_COMPRESS_RANKS",
    "lessonId": "L4_07",
    "stageId": "stage-4",
    "title": "Rời Rạc Hóa Tọa Độ & Thứ Hạng",
    "difficulty": "Trung bình",
    "difficultyLevel": 2,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "bsearch_bounds_compress",
      "freq_array"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Áp dụng std::sort, std::unique và std::lower_bound để ánh xạ các số nguyên lớn thành thứ hạng từ 1 đến K.",
    "statement": "### Đề bài\nKỹ thuật **Rời rạc hóa (Coordinate Compression)** là phương pháp ánh xạ một tập hợp các giá trị lớn (lên tới $10^9$ hoặc $10^{18}$) về các số nguyên nhỏ trong đoạn $[1, K]$ ($K \\le N$) mà vẫn giữ nguyên quan hệ thứ tự:\n$$A_i < A_j \\iff \\text{rank}(A_i) < \\text{rank}(A_j)$$\n\nCho mảng $A$ gồm $N$ số nguyên. Hãy thực hiện rời rạc hóa mảng $A$ sao cho giá trị nhỏ nhất được gán thứ hạng $1$, giá trị nhỏ tiếp theo được gán $2$, v.v. Các phần tử có cùng giá trị ban đầu sẽ có cùng thứ hạng.\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa số nguyên $N$ ($1 \\le N \\le 10^5$).\n- Dòng thứ hai chứa $N$ số nguyên $A_0, A_1, \\dots, A_{N-1}$ ($-10^9 \\le A_i \\le 10^9$).\n\n### Kết quả ra (Output)\n- Dòng đầu in số nguyên $K$ là số lượng giá trị phân biệt.\n- Dòng thứ hai in $N$ số nguyên là mảng sau khi đã rời rạc hóa (mỗi giá trị từ $1$ đến $K$).",
    "inputDescription": "Dòng 1: N. Dòng 2: N số nguyên.",
    "outputDescription": "Dòng 1: K. Dòng 2: N số nguyên sau rời rạc hóa.",
    "constraints": "1 <= N <= 10^5, -10^9 <= A_i <= 10^9",
    "samples": [
      {
        "input": "5\n1000 50 1000 200 50\n",
        "output": "3\r\n3 1 3 2 1\r\n",
        "explanation": "Các giá trị phân biệt theo thứ tự tăng dần: {50, 200, 1000} (K=3). 50 -> 1, 200 -> 2, 1000 -> 3. Mảng kết quả: 3 1 3 2 1."
      },
      {
        "input": "3\n-10 0 10\n",
        "output": "3\r\n1 2 3\r\n",
        "explanation": "3 giá trị phân biệt {-10, 0, 10} ánh xạ thành 1 2 3."
      }
    ],
    "hints": [
      "Tạo bản sao `vector<long long> vals = a;`",
      "`sort(vals.begin(), vals.end());` rồi `vals.erase(unique(vals.begin(), vals.end()), vals.end());`",
      "Với mỗi phần tử `a[i]`, thứ hạng là `lower_bound(vals.begin(), vals.end(), a[i]) - vals.begin() + 1`."
    ],
    "solution": "#include <iostream>\n#include <vector>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    if (!(cin >> n)) return 0;\n\n    vector<long long> a(n);\n    for (int i = 0; i < n; i++) cin >> a[i];\n\n    vector<long long> vals = a;\n    sort(vals.begin(), vals.end());\n    vals.erase(unique(vals.begin(), vals.end()), vals.end());\n\n    cout << vals.size() << \"\\n\";\n    for (int i = 0; i < n; i++) {\n        int rank = (int)(lower_bound(vals.begin(), vals.end(), a[i]) - vals.begin()) + 1;\n        cout << rank << (i == n - 1 ? \"\" : \" \");\n    }\n    cout << \"\\n\";\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <vector>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    if (!(cin >> n)) return 0;\n\n    vector<long long> a(n);\n    for (int i = 0; i < n; i++) cin >> a[i];\n\n    vector<long long> vals = a;\n    sort(vals.begin(), vals.end());\n    vals.erase(unique(vals.begin(), vals.end()), vals.end());\n\n    cout << vals.size() << \"\\n\";\n    for (int i = 0; i < n; i++) {\n        int rank = (int)(lower_bound(vals.begin(), vals.end(), a[i]) - vals.begin()) + 1;\n        cout << rank << (i == n - 1 ? \"\" : \" \");\n    }\n    cout << \"\\n\";\n    return 0;\n}\n",
    "hasSolution": true,
    "solutionVisible": false,
    "sampleCode": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n",
    "pdfUrl": "",
    "pdfFileName": "",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "5\n1000 50 1000 200 50\n",
        "expectedOutput": "3\r\n3 1 3 2 1\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "3\n-10 0 10\n",
        "expectedOutput": "3\r\n1 2 3\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "1\n999999999\n",
        "expectedOutput": "1\r\n1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "4\n5 5 5 5\n",
        "expectedOutput": "1\r\n1 1 1 1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "6\n10 20 30 40 50 60\n",
        "expectedOutput": "6\r\n1 2 3 4 5 6\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "5\n-1000000000 1000000000 0 -500000000 500000000\n",
        "expectedOutput": "5\r\n1 5 3 2 4\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "4\n1 100 10 1000\n",
        "expectedOutput": "4\r\n1 3 2 4\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "5\n7 3 1 9 5\n",
        "expectedOutput": "5\r\n4 2 1 5 3\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "6\n2 2 1 1 3 3\n",
        "expectedOutput": "3\r\n2 2 1 1 3 3\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "7\n15 20 15 30 20 10 10\n",
        "expectedOutput": "4\r\n2 3 2 4 3 1 1\r\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-rmsetdistinctwindow",
    "code": "RM_SET_DISTINCT_WINDOW",
    "lessonId": "L4_08",
    "stageId": "stage-4",
    "title": "Tập Hợp Phân Biệt Với std::set",
    "difficulty": "Dễ",
    "difficultyLevel": 1,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "stl_set_map",
      "bsearch_bounds_compress"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Sử dụng std::set để quản lý tập hợp động: thêm phần tử, xóa phần tử, truy vấn phần tử >= X và kích thước tập hợp.",
    "statement": "### Đề bài\nCho một tập hợp số nguyên ban đầu rỗng. Hãy xử lý $Q$ thao tác thuộc các loại sau:\n- `1 x`: Thêm số nguyên $x$ vào tập hợp (nếu $x$ đã có, tập hợp không đổi).\n- `2 x`: Xóa số nguyên $x$ khỏi tập hợp (nếu có).\n- `3 x`: Tìm phần tử nhỏ nhất trong tập hợp mà $\\ge x$. Nếu không có, in `-1`.\n- `4`: In ra số lượng phần tử hiện tại trong tập hợp.\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa số nguyên $Q$ ($1 \\le Q \\le 10^5$).\n- $Q$ dòng tiếp theo, mỗi dòng chứa một thao tác. Giá trị $x$ thỏa mãn $-10^9 \\le x \\le 10^9$.\n\n### Kết quả ra (Output)\n- Với mỗi thao tác loại `3` hoặc `4`, in kết quả trên một dòng.",
    "inputDescription": "Dòng 1: Q. Q dòng sau là các thao tác 1..4.",
    "outputDescription": "Kết quả các thao tác 3 và 4.",
    "constraints": "1 <= Q <= 10^5, -10^9 <= x <= 10^9",
    "samples": [
      {
        "input": "7\n1 10\n1 20\n1 30\n3 15\n2 20\n3 15\n4\n",
        "output": "20\r\n30\r\n2\r\n",
        "explanation": "Thêm 10, 20, 30. >= 15 là 20. Xóa 20. Giờ >= 15 là 30. Số phần tử còn 2."
      },
      {
        "input": "4\n1 5\n1 5\n4\n3 6\n",
        "output": "1\r\n-1\r\n",
        "explanation": "Thêm 5 hai lần, kích thước là 1. >= 6 không có, in -1."
      }
    ],
    "hints": [
      "Dùng `std::set<long long> s`.",
      "Truy vấn 3: `auto it = s.lower_bound(x);` Nếu `it == s.end()` in -1, ngược lại in `*it`."
    ],
    "solution": "#include <iostream>\n#include <set>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int q;\n    if (!(cin >> q)) return 0;\n\n    set<long long> s;\n    while (q--) {\n        int type;\n        cin >> type;\n        if (type == 1) {\n            long long x;\n            cin >> x;\n            s.insert(x);\n        } else if (type == 2) {\n            long long x;\n            cin >> x;\n            s.erase(x);\n        } else if (type == 3) {\n            long long x;\n            cin >> x;\n            auto it = s.lower_bound(x);\n            if (it == s.end()) {\n                cout << -1 << \"\\n\";\n            } else {\n                cout << *it << \"\\n\";\n            }\n        } else if (type == 4) {\n            cout << s.size() << \"\\n\";\n        }\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <set>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int q;\n    if (!(cin >> q)) return 0;\n\n    set<long long> s;\n    while (q--) {\n        int type;\n        cin >> type;\n        if (type == 1) {\n            long long x;\n            cin >> x;\n            s.insert(x);\n        } else if (type == 2) {\n            long long x;\n            cin >> x;\n            s.erase(x);\n        } else if (type == 3) {\n            long long x;\n            cin >> x;\n            auto it = s.lower_bound(x);\n            if (it == s.end()) {\n                cout << -1 << \"\\n\";\n            } else {\n                cout << *it << \"\\n\";\n            }\n        } else if (type == 4) {\n            cout << s.size() << \"\\n\";\n        }\n    }\n    return 0;\n}\n",
    "hasSolution": true,
    "solutionVisible": false,
    "sampleCode": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n",
    "pdfUrl": "",
    "pdfFileName": "",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "7\n1 10\n1 20\n1 30\n3 15\n2 20\n3 15\n4\n",
        "expectedOutput": "20\r\n30\r\n2\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "4\n1 5\n1 5\n4\n3 6\n",
        "expectedOutput": "1\r\n-1\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "3\n4\n3 10\n4\n",
        "expectedOutput": "0\r\n-1\r\n0\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "6\n1 100\n1 50\n1 150\n3 75\n3 200\n4\n",
        "expectedOutput": "100\r\n-1\r\n3\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "5\n1 -10\n1 0\n1 10\n3 -5\n3 5\n",
        "expectedOutput": "0\r\n10\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "6\n1 42\n2 42\n4\n2 42\n3 42\n4\n",
        "expectedOutput": "0\r\n-1\r\n0\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "6\n1 1\n1 2\n1 3\n2 1\n2 3\n4\n",
        "expectedOutput": "1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "8\n1 10\n1 20\n1 30\n1 40\n3 25\n3 35\n2 30\n3 25\n",
        "expectedOutput": "30\r\n40\r\n40\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "4\n1 1000000000\n3 500000000\n2 1000000000\n3 500000000\n",
        "expectedOutput": "1000000000\r\n-1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "6\n1 5\n1 10\n1 15\n3 0\n3 10\n3 20\n",
        "expectedOutput": "5\r\n10\r\n-1\r\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-rmmultisetstreamminmax",
    "code": "RM_MULTISET_STREAM_MINMAX",
    "lessonId": "L4_09",
    "stageId": "stage-4",
    "title": "Đa Tập Hợp Động Với std::multiset",
    "difficulty": "Trung bình",
    "difficultyLevel": 2,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "stl_set_map",
      "bsearch_bounds_compress"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Quản lý đa tập hợp: thêm phần tử, xóa ĐÚNG MỘT lần xuất hiện ms.erase(ms.find(x)), truy vấn Min/Max.",
    "statement": "### Đề bài\nTrong C++, gọi `ms.erase(x)` trên `std::multiset` sẽ xóa **tất cả** các phần tử có giá trị bằng $x$.\nĐể chỉ xóa **đúng 1 phần tử** có giá trị $x$, ta phải dùng:\n```cpp\nauto it = ms.find(x);\nif (it != ms.end()) ms.erase(it);\n```\n\nCho một đa tập hợp ban đầu rỗng. Bạn hãy xử lý $Q$ thao tác:\n- `1 x`: Thêm một phần tử $x$ vào đa tập hợp.\n- `2 x`: Xóa ĐÚNG MỘT phần tử có giá trị $x$ khỏi đa tập hợp (nếu có ít nhất một phần tử $x$).\n- `3`: In ra giá trị nhỏ nhất (`*ms.begin()`) và giá trị lớn nhất (`*prev(ms.end())`) hiện tại. Nếu đa tập hợp rỗng, in `EMPTY`.\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa số nguyên $Q$ ($1 \\le Q \\le 10^5$).\n- $Q$ dòng tiếp theo chứa các thao tác. Giá trị $x$ thỏa mãn $-10^9 \\le x \\le 10^9$.\n\n### Kết quả ra (Output)\n- Với mỗi thao tác loại `3`, in kết quả trên một dòng.",
    "inputDescription": "Dòng 1: Q. Q dòng sau là các thao tác 1..3.",
    "outputDescription": "Kết quả các thao tác 3: min max hoặc EMPTY.",
    "constraints": "1 <= Q <= 10^5, -10^9 <= x <= 10^9",
    "samples": [
      {
        "input": "8\n1 10\n1 20\n1 10\n3\n2 10\n3\n2 10\n3\n",
        "output": "10 20\r\n10 20\r\n20 20\r\n",
        "explanation": "Thêm 10, 20, 10. Min=10, Max=20. Xóa 1 số 10, tập còn {10, 20} -> Min=10, Max=20. Xóa nốt số 10, tập còn {20} -> Min=20, Max=20."
      },
      {
        "input": "3\n3\n1 5\n3\n",
        "output": "EMPTY\r\n5 5\r\n",
        "explanation": "Ban đầu rỗng in EMPTY. Thêm 5 in 5 5."
      }
    ],
    "hints": [
      "Lưu ý: `ms.erase(ms.find(x))` chỉ xóa 1 iterator, độ phức tạp $O(\\log N)$."
    ],
    "solution": "#include <iostream>\n#include <set>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int q;\n    if (!(cin >> q)) return 0;\n\n    multiset<long long> ms;\n    while (q--) {\n        int type;\n        cin >> type;\n        if (type == 1) {\n            long long x;\n            cin >> x;\n            ms.insert(x);\n        } else if (type == 2) {\n            long long x;\n            cin >> x;\n            auto it = ms.find(x);\n            if (it != ms.end()) {\n                ms.erase(it);\n            }\n        } else if (type == 3) {\n            if (ms.empty()) {\n                cout << \"EMPTY\\n\";\n            } else {\n                long long mn = *ms.begin();\n                long long mx = *prev(ms.end());\n                cout << mn << \" \" << mx << \"\\n\";\n            }\n        }\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <set>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int q;\n    if (!(cin >> q)) return 0;\n\n    multiset<long long> ms;\n    while (q--) {\n        int type;\n        cin >> type;\n        if (type == 1) {\n            long long x;\n            cin >> x;\n            ms.insert(x);\n        } else if (type == 2) {\n            long long x;\n            cin >> x;\n            auto it = ms.find(x);\n            if (it != ms.end()) {\n                ms.erase(it);\n            }\n        } else if (type == 3) {\n            if (ms.empty()) {\n                cout << \"EMPTY\\n\";\n            } else {\n                long long mn = *ms.begin();\n                long long mx = *prev(ms.end());\n                cout << mn << \" \" << mx << \"\\n\";\n            }\n        }\n    }\n    return 0;\n}\n",
    "hasSolution": true,
    "solutionVisible": false,
    "sampleCode": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n",
    "pdfUrl": "",
    "pdfFileName": "",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "8\n1 10\n1 20\n1 10\n3\n2 10\n3\n2 10\n3\n",
        "expectedOutput": "10 20\r\n10 20\r\n20 20\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "3\n3\n1 5\n3\n",
        "expectedOutput": "EMPTY\r\n5 5\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "4\n1 100\n2 100\n3\n2 100\n",
        "expectedOutput": "EMPTY\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "6\n1 30\n1 10\n1 20\n3\n2 10\n3\n",
        "expectedOutput": "10 30\r\n20 30\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "5\n1 -5\n1 -10\n1 0\n3\n2 0\n",
        "expectedOutput": "-10 0\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "7\n1 4\n1 4\n1 4\n3\n2 4\n3\n2 4\n",
        "expectedOutput": "4 4\r\n4 4\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "6\n1 1000000000\n1 -1000000000\n3\n2 1000000000\n3\n2 -1000000000\n",
        "expectedOutput": "-1000000000 1000000000\r\n-1000000000 -1000000000\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "5\n1 7\n1 9\n2 7\n1 11\n3\n",
        "expectedOutput": "9 11\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "6\n1 1\n1 2\n1 3\n1 4\n1 5\n3\n",
        "expectedOutput": "1 5\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "4\n1 50\n2 60\n3\n2 50\n",
        "expectedOutput": "50 50\r\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-rmmappairsum",
    "code": "RM_MAP_PAIR_SUM",
    "lessonId": "L4_10",
    "stageId": "stage-4",
    "title": "Đếm Cặp Số Có Tổng Bằng S Với std::map",
    "difficulty": "Trung bình",
    "difficultyLevel": 2,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "stl_set_map",
      "freq_array"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Đếm số cặp (i, j) với i < j sao cho A[i] + A[j] = S trong O(N log N) bằng std::map với giá trị số lên tới 10^18.",
    "statement": "### Đề bài\nCho mảng $A$ gồm $N$ số nguyên và một số nguyên mục tiêu $S$.\nCác phần tử trong mảng có thể rất lớn (lên tới $10^{18}$), do đó không thể sử dụng mảng đánh dấu tần suất thông thường.\n\nHãy đếm số lượng cặp chỉ số $(i, j)$ thỏa mãn đồng thời:\n1. $0 \\le i < j < N$\n2. $A_i + A_j = S$\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa hai số nguyên $N$ và $S$ ($1 \\le N \\le 10^5$, $-2 \\cdot 10^{18} \\le S \\le 2 \\cdot 10^{18}$).\n- Dòng thứ hai chứa $N$ số nguyên $A_0, A_1, \\dots, A_{N-1}$ ($-10^{18} \\le A_i \\le 10^{18}$).\n\n### Kết quả ra (Output)\n- In ra một số nguyên duy nhất là số lượng cặp $(i, j)$ tìm được. Kết quả có thể vượt quá $2^{31}-1$, hãy dùng kiểu số nguyên 64-bit (`long long`).",
    "inputDescription": "Dòng 1: N S. Dòng 2: N số nguyên A_i.",
    "outputDescription": "Số lượng cặp (i, j) có tổng bằng S.",
    "constraints": "1 <= N <= 10^5, -10^18 <= A_i <= 10^18",
    "samples": [
      {
        "input": "5 10\n2 8 5 5 2\n",
        "output": "3\r\n",
        "explanation": "Các cặp có tổng bằng 10: (2, 8), (5, 5), (8, 2) -> tổng cộng 3 cặp: (A0, A1), (A1, A4), (A2, A3)."
      },
      {
        "input": "4 6\n3 3 3 3\n",
        "output": "6\r\n",
        "explanation": "Cả 4 số đều bằng 3. Số cặp là C(4, 2) = 6 cặp."
      }
    ],
    "hints": [
      "Dùng `map<long long, int> freq;`",
      "Khi duyệt tới phần tử `x`, số cặp tạo được với các phần tử đứng trước là `freq[S - x]`. Sau đó tăng `freq[x]++`."
    ],
    "solution": "#include <iostream>\n#include <map>\n#include <vector>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    long long s;\n    if (!(cin >> n >> s)) return 0;\n\n    map<long long, int> freq;\n    long long ans = 0;\n\n    for (int i = 0; i < n; i++) {\n        long long x;\n        cin >> x;\n        long long complement = s - x;\n        auto it = freq.find(complement);\n        if (it != freq.end()) {\n            ans += it->second;\n        }\n        freq[x]++;\n    }\n\n    cout << ans << \"\\n\";\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <map>\n#include <vector>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    long long s;\n    if (!(cin >> n >> s)) return 0;\n\n    map<long long, int> freq;\n    long long ans = 0;\n\n    for (int i = 0; i < n; i++) {\n        long long x;\n        cin >> x;\n        long long complement = s - x;\n        auto it = freq.find(complement);\n        if (it != freq.end()) {\n            ans += it->second;\n        }\n        freq[x]++;\n    }\n\n    cout << ans << \"\\n\";\n    return 0;\n}\n",
    "hasSolution": true,
    "solutionVisible": false,
    "sampleCode": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n",
    "pdfUrl": "",
    "pdfFileName": "",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "5 10\n2 8 5 5 2\n",
        "expectedOutput": "3\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "4 6\n3 3 3 3\n",
        "expectedOutput": "6\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "3 0\n-5 0 5\n",
        "expectedOutput": "1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "2 100\n50 40\n",
        "expectedOutput": "0\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "6 100\n10 90 20 80 30 70\n",
        "expectedOutput": "3\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "5 0\n0 0 0 0 0\n",
        "expectedOutput": "10\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "4 2000000000000000000\n1000000000000000000 1000000000000000000 0 2000000000000000000\n",
        "expectedOutput": "2\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "5 -10\n-3 -7 -5 -5 0\n",
        "expectedOutput": "2\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "6 8\n1 2 3 4 5 6\n",
        "expectedOutput": "2\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "1 10\n10\n",
        "expectedOutput": "0\r\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-rmmapsubarraysum0",
    "code": "RM_MAP_SUBARRAY_SUM0",
    "lessonId": "L4_11",
    "stageId": "stage-4",
    "title": "Đoạn Con Có Tổng Bằng K Với Map & Prefix Sum",
    "difficulty": "Trung bình",
    "difficultyLevel": 2,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "stl_set_map",
      "prefix_sum_1d"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Kết hợp mảng cộng dồn với bảng băm std::map để đếm số lượng đoạn con liên tiếp có tổng đúng bằng K trong O(N log N).",
    "statement": "### Đề bài\nCho mảng $A$ gồm $N$ số nguyên (có thể âm, dương hoặc bằng $0$) và một số nguyên $K$.\nMột đoạn con liên tiếp từ vị trí $l$ đến $r$ ($0 \\le l \\le r < N$) có tổng được tính là:\n$$S(l, r) = \\sum_{i=l}^{r} A_i$$\n\nHãy đếm số lượng đoạn con liên tiếp có tổng đúng bằng $K$: $S(l, r) = K$.\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa hai số nguyên $N$ và $K$ ($1 \\le N \\le 10^5$, $-10^{14} \\le K \\le 10^{14}$).\n- Dòng thứ hai chứa $N$ số nguyên $A_0, A_1, \\dots, A_{N-1}$ ($-10^9 \\le A_i \\le 10^9$).\n\n### Kết quả ra (Output)\n- In ra một số nguyên duy nhất là số lượng đoạn con có tổng bằng $K$.",
    "inputDescription": "Dòng 1: N K. Dòng 2: N số nguyên.",
    "outputDescription": "Số lượng đoạn con có tổng bằng K.",
    "constraints": "1 <= N <= 10^5, -10^9 <= A_i <= 10^9",
    "samples": [
      {
        "input": "5 3\n1 2 3 -3 3\n",
        "output": "5\r\n",
        "explanation": "Các đoạn con có tổng = 3: [1, 2], [3], [3, -3, 3], [-3, 3] không được (tổng=0), [1, 2, 3, -3] (tổng=3). Tổng cộng 4 đoạn con."
      },
      {
        "input": "3 0\n0 0 0\n",
        "output": "6\r\n",
        "explanation": "Mọi đoạn con đều có tổng bằng 0. Số đoạn con là 3 * 4 / 2 = 6 đoạn."
      }
    ],
    "hints": [
      "Đặt $P_i = \\sum_{j=0}^i A_j$ là mảng cộng dồn. Tổng đoạn con $A[l..r] = P_r - P_{l-1}$.",
      "Đoạn con có tổng $K \\iff P_r - P_{l-1} = K \\iff P_{l-1} = P_r - K$.",
      "Dùng `map<long long, int> cnt; cnt[0] = 1;` và duyệt $r$ từ $0$ đến $N-1$."
    ],
    "solution": "#include <iostream>\n#include <map>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    long long k;\n    if (!(cin >> n >> k)) return 0;\n\n    map<long long, int> prefixCounts;\n    prefixCounts[0] = 1;\n\n    long long currentSum = 0;\n    long long ans = 0;\n\n    for (int i = 0; i < n; i++) {\n        long long x;\n        cin >> x;\n        currentSum += x;\n        long long target = currentSum - k;\n        auto it = prefixCounts.find(target);\n        if (it != prefixCounts.end()) {\n            ans += it->second;\n        }\n        prefixCounts[currentSum]++;\n    }\n\n    cout << ans << \"\\n\";\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <map>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    long long k;\n    if (!(cin >> n >> k)) return 0;\n\n    map<long long, int> prefixCounts;\n    prefixCounts[0] = 1;\n\n    long long currentSum = 0;\n    long long ans = 0;\n\n    for (int i = 0; i < n; i++) {\n        long long x;\n        cin >> x;\n        currentSum += x;\n        long long target = currentSum - k;\n        auto it = prefixCounts.find(target);\n        if (it != prefixCounts.end()) {\n            ans += it->second;\n        }\n        prefixCounts[currentSum]++;\n    }\n\n    cout << ans << \"\\n\";\n    return 0;\n}\n",
    "hasSolution": true,
    "solutionVisible": false,
    "sampleCode": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n",
    "pdfUrl": "",
    "pdfFileName": "",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "5 3\n1 2 3 -3 3\n",
        "expectedOutput": "5\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "3 0\n0 0 0\n",
        "expectedOutput": "6\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "4 5\n2 3 1 4\n",
        "expectedOutput": "2\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "5 0\n1 -1 1 -1 1\n",
        "expectedOutput": "6\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "3 10\n1 2 3\n",
        "expectedOutput": "0\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "6 6\n1 2 3 1 2 3\n",
        "expectedOutput": "4\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "4 -2\n-1 -1 2 -2\n",
        "expectedOutput": "3\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "5 7\n3 4 7 -7 7\n",
        "expectedOutput": "5\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "4 100\n50 50 25 75\n",
        "expectedOutput": "2\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "1 5\n5\n",
        "expectedOutput": "1\r\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-rmmapanagramgroups",
    "code": "RM_MAP_ANAGRAM_GROUPS",
    "lessonId": "L4_11",
    "stageId": "stage-4",
    "title": "Gom Nhóm Từ Đồng Phân Bằng Map",
    "difficulty": "Dễ",
    "difficultyLevel": 1,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "stl_set_map",
      "string_char"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Sử dụng chữ ký chuỗi sắp xếp làm khóa trong std::map để gom nhóm các từ đồng phân và tìm kích thước nhóm lớn nhất.",
    "statement": "### Đề bài\nHai chuỗi ký tự được gọi là **đồng phân (Anagram)** của nhau nếu chúng chứa các ký tự giống hệt nhau với số lần xuất hiện như nhau, chỉ khác về thứ tự sắp đặt (ví dụ: `\"eat\"`, `\"tea\"`, `\"ate\"` là các từ đồng phân vì khi sắp xếp đều ra `\"aet\"`).\n\nCho $N$ từ gồm các chữ cái tiếng Anh in thường. Hãy gom các từ đồng phân vào cùng một nhóm và xác định:\n1. Số lượng nhóm từ đồng phân phân biệt.\n2. Kích thước (số lượng từ) của nhóm lớn nhất.\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa số nguyên $N$ ($1 \\le N \\le 10^5$).\n- $N$ dòng tiếp theo, mỗi dòng chứa một từ chỉ gồm chữ cái thường (độ dài mỗi từ từ $1$ đến $20$).\n\n### Kết quả ra (Output)\n- In ra hai số nguyên: Số lượng nhóm và Kích thước nhóm lớn nhất, cách nhau bởi dấu cách.",
    "inputDescription": "Dòng 1: N. N dòng sau chứa các từ.",
    "outputDescription": "In ra: numGroups maxGroupSize.",
    "constraints": "1 <= N <= 10^5, length <= 20",
    "samples": [
      {
        "input": "6\neat\ntea\ntan\nate\nnat\nbat\n",
        "output": "3 3\r\n",
        "explanation": "Có 3 nhóm: {\"eat\", \"tea\", \"ate\"} (size 3), {\"tan\", \"nat\"} (size 2), {\"bat\"} (size 1). Số nhóm = 3, max size = 3."
      },
      {
        "input": "3\na\nb\nc\n",
        "output": "3 1\r\n",
        "explanation": "3 từ khác nhau tạo thành 3 nhóm, mỗi nhóm size 1."
      }
    ],
    "hints": [
      "Với mỗi từ `s`, tạo khóa `key = s; sort(key.begin(), key.end());`",
      "Dùng `map<string, int> groups; groups[key]++;`"
    ],
    "solution": "#include <iostream>\n#include <string>\n#include <map>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    if (!(cin >> n)) return 0;\n\n    map<string, int> groups;\n    for (int i = 0; i < n; i++) {\n        string s;\n        cin >> s;\n        string key = s;\n        sort(key.begin(), key.end());\n        groups[key]++;\n    }\n\n    int numGroups = (int)groups.size();\n    int maxSize = 0;\n    for (const auto& p : groups) {\n        maxSize = max(maxSize, p.second);\n    }\n\n    cout << numGroups << \" \" << maxSize << \"\\n\";\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <string>\n#include <map>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    if (!(cin >> n)) return 0;\n\n    map<string, int> groups;\n    for (int i = 0; i < n; i++) {\n        string s;\n        cin >> s;\n        string key = s;\n        sort(key.begin(), key.end());\n        groups[key]++;\n    }\n\n    int numGroups = (int)groups.size();\n    int maxSize = 0;\n    for (const auto& p : groups) {\n        maxSize = max(maxSize, p.second);\n    }\n\n    cout << numGroups << \" \" << maxSize << \"\\n\";\n    return 0;\n}\n",
    "hasSolution": true,
    "solutionVisible": false,
    "sampleCode": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n",
    "pdfUrl": "",
    "pdfFileName": "",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "6\neat\ntea\ntan\nate\nnat\nbat\n",
        "expectedOutput": "3 3\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "3\na\nb\nc\n",
        "expectedOutput": "3 1\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "1\nhello\n",
        "expectedOutput": "1 1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "4\nabcd\ndcba\nbcad\nabdc\n",
        "expectedOutput": "1 4\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "5\ncat\ndog\ntac\ngod\nact\n",
        "expectedOutput": "2 3\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "4\naaa\naaa\naaa\naaa\n",
        "expectedOutput": "1 4\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "5\nab\nba\nabc\nbca\ncab\n",
        "expectedOutput": "2 3\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "4\nlisten\nsilent\nenlist\ninlets\n",
        "expectedOutput": "1 4\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "3\nxyz\nzyx\nxyz\n",
        "expectedOutput": "1 3\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "6\nmom\ndad\nmad\ndam\nomm\nadd\n",
        "expectedOutput": "3 2\r\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-rmvalidbracketsext",
    "code": "RM_VALID_BRACKETS_EXT",
    "lessonId": "L4_12",
    "stageId": "stage-4",
    "title": "Kiểm Tra Dãy Ngoặc Mở Rộng Bằng std::stack",
    "difficulty": "Dễ",
    "difficultyLevel": 1,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "stl_stack_queue_deque",
      "string_char"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Kiểm tra tính đúng đắn của chuỗi dấu ngoặc gồm 3 loại: tròn (), vuông [], nhọn {} bằng ngăn xếp LIFO.",
    "statement": "### Đề bài\nMột chuỗi dấu ngoặc gồm các ký tự `(`, `)`, `[`, `]`, `{`, `}` được gọi là **hợp lệ (Valid)** nếu:\n1. Mọi dấu mở ngoặc đều được đóng bởi dấu đóng ngoặc cùng loại tương ứng.\n2. Các dấu ngoặc được đóng theo đúng thứ tự mở (ngoặc mở sau phải đóng trước).\n3. Chuỗi rỗng được coi là hợp lệ.\n\nCho $T$ chuỗi ký tự. Với mỗi chuỗi, hãy kiểm tra xem nó có hợp lệ hay không.\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa số nguyên $T$ ($1 \\le T \\le 100$) là số lượng bộ test.\n- $T$ dòng tiếp theo, mỗi dòng chứa một chuỗi $S$ ($1 \\le |S| \\le 10^5$). Tổng độ dài các chuỗi không quá $3 \\cdot 10^5$.\n\n### Kết quả ra (Output)\n- Với mỗi chuỗi, in ra `YES` nếu chuỗi hợp lệ, ngược lại in `NO`.",
    "inputDescription": "Dòng 1: T. T dòng sau chứa chuỗi ngoặc.",
    "outputDescription": "T dòng: YES hoặc NO.",
    "constraints": "1 <= T <= 100, |S| <= 10^5",
    "samples": [
      {
        "input": "3\n{[()]}\n{[(])}\n(\n",
        "output": "YES\r\nNO\r\nNO\r\n",
        "explanation": "{[()]} hợp lệ -> YES. {[(])} đóng sai thứ tự -> NO. ( chưa đóng -> NO."
      },
      {
        "input": "2\n()[]{}\n([{}])\n",
        "output": "YES\r\nYES\r\n",
        "explanation": "Cả 2 chuỗi đều lồng và ghép đúng loại -> YES."
      }
    ],
    "hints": [
      "Dùng `std::stack<char> st`. Gặp ngoặc mở `(`, `[`, `{` thì push vào stack.",
      "Gặp ngoặc đóng: nếu stack rỗng hoặc đỉnh stack không khớp loại ngoặc tương ứng thì không hợp lệ.",
      "Cuối chuỗi, nếu stack rỗng thì chuỗi hợp lệ."
    ],
    "solution": "#include <iostream>\n#include <string>\n#include <stack>\nusing namespace std;\n\nbool isValid(const string& s) {\n    stack<char> st;\n    for (char c : s) {\n        if (c == '(' || c == '[' || c == '{') {\n            st.push(c);\n        } else if (c == ')' || c == ']' || c == '}') {\n            if (st.empty()) return false;\n            char top = st.top();\n            st.pop();\n            if (c == ')' && top != '(') return false;\n            if (c == ']' && top != '[') return false;\n            if (c == '}' && top != '{') return false;\n        }\n    }\n    return st.empty();\n}\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int t;\n    if (!(cin >> t)) return 0;\n\n    while (t--) {\n        string s;\n        cin >> s;\n        cout << (isValid(s) ? \"YES\" : \"NO\") << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <string>\n#include <stack>\nusing namespace std;\n\nbool isValid(const string& s) {\n    stack<char> st;\n    for (char c : s) {\n        if (c == '(' || c == '[' || c == '{') {\n            st.push(c);\n        } else if (c == ')' || c == ']' || c == '}') {\n            if (st.empty()) return false;\n            char top = st.top();\n            st.pop();\n            if (c == ')' && top != '(') return false;\n            if (c == ']' && top != '[') return false;\n            if (c == '}' && top != '{') return false;\n        }\n    }\n    return st.empty();\n}\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int t;\n    if (!(cin >> t)) return 0;\n\n    while (t--) {\n        string s;\n        cin >> s;\n        cout << (isValid(s) ? \"YES\" : \"NO\") << \"\\n\";\n    }\n    return 0;\n}\n",
    "hasSolution": true,
    "solutionVisible": false,
    "sampleCode": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n",
    "pdfUrl": "",
    "pdfFileName": "",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "3\n{[()]}\n{[(])}\n(\n",
        "expectedOutput": "YES\r\nNO\r\nNO\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "2\n()[]{}\n([{}])\n",
        "expectedOutput": "YES\r\nYES\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "2\n)\n]\n",
        "expectedOutput": "NO\r\nNO\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "3\n(())\n((()))\n((())\n",
        "expectedOutput": "YES\r\nYES\r\nNO\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "3\n{[]}()\n{[(])}\n{[]}{}()\n",
        "expectedOutput": "YES\r\nNO\r\nYES\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "2\n({[]})\n({[}])\n",
        "expectedOutput": "YES\r\nNO\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "3\n(\n)\n()\n",
        "expectedOutput": "NO\r\nNO\r\nYES\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "2\n{{[[(())]]}}\n{{[[((]]}}\n",
        "expectedOutput": "YES\r\nNO\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "3\n[]\n[[]]\n[[[]]\n",
        "expectedOutput": "YES\r\nYES\r\nNO\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "2\n{[()]}{[()]}\n{[()]}{[()]}(\n",
        "expectedOutput": "YES\r\nNO\r\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-rmngebasic",
    "code": "RM_NGE_BASIC",
    "lessonId": "L4_12",
    "stageId": "stage-4",
    "title": "Phần Tử Lớn Hơn Đầu Tiên Bên Phải (Next Greater Element)",
    "difficulty": "Trung bình",
    "difficultyLevel": 2,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "stl_stack_queue_deque",
      "array_1d"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Sử dụng ngăn xếp đơn điệu (Monotonic Stack) để tìm phần tử đầu tiên bên phải lớn hơn A[i] trong thời gian O(N).",
    "statement": "### Đề bài\nCho mảng $A$ gồm $N$ số nguyên.\nVới mỗi vị trí $i$ ($0 \\le i < N$), hãy tìm phần tử đầu tiên đứng bên phải nó ($j > i$) sao cho $A_j > A_i$.\nNếu không tồn tại phần tử nào lớn hơn bên phải, kết quả tại vị trí $i$ là `-1`.\n\nYêu cầu giải bài toán trong thời gian $O(N)$ bằng kỹ thuật **Ngăn xếp đơn điệu (Monotonic Stack)**.\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa số nguyên $N$ ($1 \\le N \\le 10^5$).\n- Dòng thứ hai chứa $N$ số nguyên $A_0, A_1, \\dots, A_{N-1}$ ($-10^9 \\le A_i \\le 10^9$).\n\n### Kết quả ra (Output)\n- In ra $N$ số nguyên trên một dòng, cách nhau bởi dấu cách, là giá trị phần tử lớn hơn đầu tiên bên phải của từng vị trí.",
    "inputDescription": "Dòng 1: N. Dòng 2: N số nguyên.",
    "outputDescription": "N số nguyên kết quả.",
    "constraints": "1 <= N <= 10^5, -10^9 <= A_i <= 10^9",
    "samples": [
      {
        "input": "4\n4 5 2 25\n",
        "output": "5 25 25 -1\r\n",
        "explanation": "Bên phải 4 là 5 (>4). Bên phải 5 là 25. Bên phải 2 là 25. Bên phải 25 không có số nào lớn hơn -> -1. Kết quả: 5 25 25 -1."
      },
      {
        "input": "4\n13 7 6 12\n",
        "output": "-1 12 12 -1\r\n",
        "explanation": "Bên phải 13 không có số nào lớn hơn (-1). Bên phải 7 là 12. Bên phải 6 là 12. Bên phải 12 không có (-1). Kết quả: -1 12 12 -1."
      }
    ],
    "hints": [
      "Duyệt từ phải qua trái ($i = N-1$ về $0$).",
      "Dùng `stack<long long> st;` lưu các giá trị bên phải. Trong khi stack không rỗng và `st.top() <= a[i]` thì `st.pop()`.",
      "Nếu stack rỗng thì ans = -1, ngược lại ans = `st.top()`. Sau đó `st.push(a[i])`."
    ],
    "solution": "#include <iostream>\n#include <vector>\n#include <stack>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    if (!(cin >> n)) return 0;\n\n    vector<long long> a(n);\n    for (int i = 0; i < n; i++) cin >> a[i];\n\n    vector<long long> ans(n);\n    stack<long long> st;\n\n    for (int i = n - 1; i >= 0; i--) {\n        while (!st.empty() && st.top() <= a[i]) {\n            st.pop();\n        }\n        ans[i] = st.empty() ? -1 : st.top();\n        st.push(a[i]);\n    }\n\n    for (int i = 0; i < n; i++) {\n        cout << ans[i] << (i == n - 1 ? \"\" : \" \");\n    }\n    cout << \"\\n\";\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <vector>\n#include <stack>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    if (!(cin >> n)) return 0;\n\n    vector<long long> a(n);\n    for (int i = 0; i < n; i++) cin >> a[i];\n\n    vector<long long> ans(n);\n    stack<long long> st;\n\n    for (int i = n - 1; i >= 0; i--) {\n        while (!st.empty() && st.top() <= a[i]) {\n            st.pop();\n        }\n        ans[i] = st.empty() ? -1 : st.top();\n        st.push(a[i]);\n    }\n\n    for (int i = 0; i < n; i++) {\n        cout << ans[i] << (i == n - 1 ? \"\" : \" \");\n    }\n    cout << \"\\n\";\n    return 0;\n}\n",
    "hasSolution": true,
    "solutionVisible": false,
    "sampleCode": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n",
    "pdfUrl": "",
    "pdfFileName": "",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "4\n4 5 2 25\n",
        "expectedOutput": "5 25 25 -1\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "4\n13 7 6 12\n",
        "expectedOutput": "-1 12 12 -1\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "1\n100\n",
        "expectedOutput": "-1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "3\n1 2 3\n",
        "expectedOutput": "2 3 -1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "3\n3 2 1\n",
        "expectedOutput": "-1 -1 -1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "5\n5 4 3 2 1\n",
        "expectedOutput": "-1 -1 -1 -1 -1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "5\n1 3 2 4 5\n",
        "expectedOutput": "3 4 4 5 -1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "6\n10 10 10 20 20 20\n",
        "expectedOutput": "20 20 20 -1 -1 -1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "5\n-5 -2 -10 0 10\n",
        "expectedOutput": "-2 0 0 10 -1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "7\n2 1 5 6 2 3 8\n",
        "expectedOutput": "5 5 6 8 3 8 -1\r\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-rmqueueroundrobin",
    "code": "RM_QUEUE_ROUND_ROBIN",
    "lessonId": "L4_13",
    "stageId": "stage-4",
    "title": "Mô Phỏng Hàng Đợi Round-Robin Bằng std::queue",
    "difficulty": "Dễ",
    "difficultyLevel": 1,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "stl_stack_queue_deque",
      "adhoc_simulation"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Mô phỏng bộ điều phối CPU thực thi N tiến trình theo thuật toán Round-Robin với lát cắt thời gian Quantum Q bằng std::queue.",
    "statement": "### Đề bài\nTrong hệ điều hành, thuật toán **Round-Robin** điều phối các tiến trình theo thứ tự FIFO trong một hàng đợi (`std::queue`):\n- Mỗi tiến trình $i$ có tên `name` và thời gian cần thực thi $T_i$.\n- CPU cấp một lát cắt thời gian là $Q$ đơn vị thời gian (Quantum) cho tiến trình ở đầu hàng đợi.\n- Nếu tiến trình hoàn thành (thời gian còn lại $\\le Q$), nó rời khỏi hàng đợi và thời điểm hoàn thành được ghi nhận.\n- Nếu tiến trình chưa hoàn thành, nó chạy hết $Q$ đơn vị thời gian và được đưa trở lại cuối hàng đợi với thời gian còn lại là $T_i - Q$.\n\nCho danh sách $N$ tiến trình và giá trị $Q$. Hãy in ra tên từng tiến trình và thời điểm hoàn thành của nó theo thứ tự kết thúc.\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa hai số nguyên $N$ và $Q$ ($1 \\le N \\le 10^5$, $1 \\le Q \\le 1000$).\n- $N$ dòng tiếp theo, mỗi dòng chứa tên tiến trình `name` (chuỗi ký tự không dấu cách) và thời gian $T_i$ ($1 \\le T_i \\le 10^5$).\n\n### Kết quả ra (Output)\n- In ra $N$ dòng, mỗi dòng gồm tên tiến trình và thời điểm hoàn thành tính từ thời điểm $0$.",
    "inputDescription": "Dòng 1: N Q. N dòng sau: name T_i.",
    "outputDescription": "N dòng: name finishTime theo thứ tự hoàn thành.",
    "constraints": "1 <= N <= 10^5, 1 <= Q, T_i <= 1000",
    "samples": [
      {
        "input": "5 100\np1 150\np2 80\np3 200\np4 350\np5 20\n",
        "output": "p2 180\r\np5 400\r\np1 450\r\np3 550\r\np4 800\r\n",
        "explanation": "p1 chạy 100 (t=100, còn 50). p2 chạy 80 (t=180, xong). p3 chạy 100 (t=280, còn 100). p4 chạy 100 (t=380, còn 250). p5 chạy 20 (t=400, xong). p1 chạy 50 (t=450, xong). p3 chạy 100 (t=550, xong). p4 chạy nốt và xong tại t=800."
      },
      {
        "input": "2 10\nA 10\nB 5\n",
        "output": "A 10\r\nB 15\r\n",
        "explanation": "A chạy 10 xong tại t=10. B chạy 5 xong tại t=15."
      }
    ],
    "hints": [
      "Dùng `queue<pair<string, int>> q;`",
      "Biến thời gian tổng `long long totalTime = 0;`",
      "Lấy `auto front = q.front(); q.pop();` chạy `runTime = min(front.second, Q)`. Cập nhật `totalTime += runTime`."
    ],
    "solution": "#include <iostream>\n#include <string>\n#include <queue>\n#include <vector>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n, qTime;\n    if (!(cin >> n >> qTime)) return 0;\n\n    queue<pair<string, int>> q;\n    for (int i = 0; i < n; i++) {\n        string name;\n        int t;\n        cin >> name >> t;\n        q.push({name, t});\n    }\n\n    long long currentTime = 0;\n    while (!q.empty()) {\n        auto p = q.front();\n        q.pop();\n\n        if (p.second <= qTime) {\n            currentTime += p.second;\n            cout << p.first << \" \" << currentTime << \"\\n\";\n        } else {\n            currentTime += qTime;\n            p.second -= qTime;\n            q.push(p);\n        }\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <string>\n#include <queue>\n#include <vector>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n, qTime;\n    if (!(cin >> n >> qTime)) return 0;\n\n    queue<pair<string, int>> q;\n    for (int i = 0; i < n; i++) {\n        string name;\n        int t;\n        cin >> name >> t;\n        q.push({name, t});\n    }\n\n    long long currentTime = 0;\n    while (!q.empty()) {\n        auto p = q.front();\n        q.pop();\n\n        if (p.second <= qTime) {\n            currentTime += p.second;\n            cout << p.first << \" \" << currentTime << \"\\n\";\n        } else {\n            currentTime += qTime;\n            p.second -= qTime;\n            q.push(p);\n        }\n    }\n    return 0;\n}\n",
    "hasSolution": true,
    "solutionVisible": false,
    "sampleCode": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n",
    "pdfUrl": "",
    "pdfFileName": "",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "5 100\np1 150\np2 80\np3 200\np4 350\np5 20\n",
        "expectedOutput": "p2 180\r\np5 400\r\np1 450\r\np3 550\r\np4 800\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "2 10\nA 10\nB 5\n",
        "expectedOutput": "A 10\r\nB 15\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "1 50\nSingle 120\n",
        "expectedOutput": "Single 120\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "3 10\nT1 15\nT2 15\nT3 15\n",
        "expectedOutput": "T1 35\r\nT2 40\r\nT3 45\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "4 5\nP1 5\nP2 10\nP3 15\nP4 20\n",
        "expectedOutput": "P1 5\r\nP2 25\r\nP3 40\r\nP4 50\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "3 100\nA 10\nB 20\nC 30\n",
        "expectedOutput": "A 10\r\nB 30\r\nC 60\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "2 20\nAlpha 55\nBeta 35\n",
        "expectedOutput": "Beta 75\r\nAlpha 90\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "4 1\nTaskA 2\nTaskB 1\nTaskC 3\nTaskD 1\n",
        "expectedOutput": "TaskB 2\r\nTaskD 4\r\nTaskA 5\r\nTaskC 7\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "3 50\nProc1 25\nProc2 50\nProc3 75\n",
        "expectedOutput": "Proc1 25\r\nProc2 75\r\nProc3 150\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "5 20\nA 10\nB 30\nC 20\nD 50\nE 40\n",
        "expectedOutput": "A 10\r\nC 50\r\nB 100\r\nE 140\r\nD 150\r\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-rmslidingwindowmindeque",
    "code": "RM_SLIDING_WINDOW_MIN_DEQUE",
    "lessonId": "L4_14",
    "stageId": "stage-4",
    "title": "Giá Trị Nhỏ Nhất Trên Cửa Sổ Trượt Với std::deque",
    "difficulty": "Trung bình",
    "difficultyLevel": 2,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "stl_stack_queue_deque",
      "array_1d"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Tìm giá trị nhỏ nhất của mỗi cửa sổ trượt độ dài K trong mảng N phần tử bằng Monotonic Deque trong O(N).",
    "statement": "### Đề bài\nCho mảng $A$ gồm $N$ số nguyên và kích thước cửa sổ trượt $K$ ($1 \\le K \\le N$).\nMột cửa sổ trượt độ dài $K$ di chuyển từ trái qua phải, bắt đầu từ đoạn $[0, K-1]$ đến $[N-K, N-1]$.\nTại mỗi vị trí, hãy tìm **giá trị nhỏ nhất** trong cửa sổ $K$ phần tử đó.\n\nYêu cầu độ phức tạp thời gian là $O(N)$ bằng kỹ thuật **Hàng đợi hai đầu đơn điệu (Monotonic Deque)**.\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa hai số nguyên $N$ và $K$ ($1 \\le K \\le N \\le 10^5$).\n- Dòng thứ hai chứa $N$ số nguyên $A_0, A_1, \\dots, A_{N-1}$ ($-10^9 \\le A_i \\le 10^9$).\n\n### Kết quả ra (Output)\n- In ra $N - K + 1$ số nguyên trên một dòng, cách nhau bởi dấu cách, là giá trị nhỏ nhất của các cửa sổ trượt tương ứng.",
    "inputDescription": "Dòng 1: N K. Dòng 2: N số nguyên.",
    "outputDescription": "N - K + 1 số nguyên nhỏ nhất của mỗi cửa sổ.",
    "constraints": "1 <= K <= N <= 10^5, -10^9 <= A_i <= 10^9",
    "samples": [
      {
        "input": "8 3\n1 3 -1 -3 5 3 6 7\n",
        "output": "-1 -3 -3 -3 3 3\r\n",
        "explanation": "Các cửa sổ: [1, 3, -1] -> -1; [3, -1, -3] -> -3; [-1, -3, 5] -> -3; [-3, 5, 3] -> -3; [5, 3, 6] -> 3; [3, 6, 7] -> 3."
      },
      {
        "input": "4 2\n10 20 15 5\n",
        "output": "10 15 5\r\n",
        "explanation": "[10, 20] -> 10; [20, 15] -> 15; [15, 5] -> 5."
      }
    ],
    "hints": [
      "Dùng `deque<int> dq;` lưu các chỉ số (index).",
      "Loại bỏ các chỉ số nằm ngoài cửa sổ hiện tại: `if (!dq.empty() && dq.front() <= i - K) dq.pop_front();`",
      "Duy trì tính đơn điệu tăng dần: `while (!dq.empty() && a[dq.back()] >= a[i]) dq.pop_back();`",
      "Đẩy `i` vào `dq.push_back(i);`. Khi $i \\ge K - 1$, giá trị nhỏ nhất nằm tại `a[dq.front()]`."
    ],
    "solution": "#include <iostream>\n#include <vector>\n#include <deque>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n, k;\n    if (!(cin >> n >> k)) return 0;\n\n    vector<long long> a(n);\n    for (int i = 0; i < n; i++) cin >> a[i];\n\n    deque<int> dq;\n    vector<long long> ans;\n\n    for (int i = 0; i < n; i++) {\n        if (!dq.empty() && dq.front() <= i - k) {\n            dq.pop_front();\n        }\n        while (!dq.empty() && a[dq.back()] >= a[i]) {\n            dq.pop_back();\n        }\n        dq.push_back(i);\n\n        if (i >= k - 1) {\n            ans.push_back(a[dq.front()]);\n        }\n    }\n\n    for (int i = 0; i < (int)ans.size(); i++) {\n        cout << ans[i] << (i == (int)ans.size() - 1 ? \"\" : \" \");\n    }\n    cout << \"\\n\";\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <vector>\n#include <deque>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n, k;\n    if (!(cin >> n >> k)) return 0;\n\n    vector<long long> a(n);\n    for (int i = 0; i < n; i++) cin >> a[i];\n\n    deque<int> dq;\n    vector<long long> ans;\n\n    for (int i = 0; i < n; i++) {\n        if (!dq.empty() && dq.front() <= i - k) {\n            dq.pop_front();\n        }\n        while (!dq.empty() && a[dq.back()] >= a[i]) {\n            dq.pop_back();\n        }\n        dq.push_back(i);\n\n        if (i >= k - 1) {\n            ans.push_back(a[dq.front()]);\n        }\n    }\n\n    for (int i = 0; i < (int)ans.size(); i++) {\n        cout << ans[i] << (i == (int)ans.size() - 1 ? \"\" : \" \");\n    }\n    cout << \"\\n\";\n    return 0;\n}\n",
    "hasSolution": true,
    "solutionVisible": false,
    "sampleCode": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n",
    "pdfUrl": "",
    "pdfFileName": "",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "8 3\n1 3 -1 -3 5 3 6 7\n",
        "expectedOutput": "-1 -3 -3 -3 3 3\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "4 2\n10 20 15 5\n",
        "expectedOutput": "10 15 5\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "5 1\n4 2 8 1 9\n",
        "expectedOutput": "4 2 8 1 9\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "5 5\n10 20 30 40 50\n",
        "expectedOutput": "10\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "6 3\n9 8 7 6 5 4\n",
        "expectedOutput": "7 6 5 4\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "6 3\n4 5 6 7 8 9\n",
        "expectedOutput": "4 5 6 7\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "5 2\n-5 -2 -10 0 5\n",
        "expectedOutput": "-5 -10 -10 0\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "7 4\n1 2 3 4 3 2 1\n",
        "expectedOutput": "1 2 2 1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "6 2\n100 100 100 100 100 100\n",
        "expectedOutput": "100 100 100 100 100\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "4 3\n-1000000000 0 1000000000 -500000000\n",
        "expectedOutput": "-1000000000 -500000000\r\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-rmminconnectropes",
    "code": "RM_MIN_CONNECT_ROPES",
    "lessonId": "L4_15",
    "stageId": "stage-4",
    "title": "Nối Dây Gỗ Chi Phí Tối Thiểu Với Min-Heap",
    "difficulty": "Trung bình",
    "difficultyLevel": 2,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "stl_pq",
      "stl_sort_cmp"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Áp dụng thuật toán tham lam kết hợp hàng đợi ưu tiên Min-Heap để nối N đoạn dây thành 1 sợi với chi phí tối thiểu.",
    "statement": "### Đề bài\nNgười thợ mộc có $N$ đoạn dây với độ dài lần lượt là $A_0, A_1, \\dots, A_{N-1}$.\nMỗi thao tác, anh chọn hai đoạn dây có độ dài $x$ và $y$ để nối lại thành một đoạn dây mới có độ dài $x + y$.\nChi phí cho mỗi lần nối đúng bằng độ dài của sợi dây mới tạo thành: $x + y$.\nSau $N - 1$ lần nối, tất cả các đoạn dây sẽ được gộp thành một sợi dây duy nhất.\n\nHãy tìm **tổng chi phí nhỏ nhất** để hoàn thành việc nối dây.\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa số nguyên $N$ ($1 \\le N \\le 10^5$).\n- Dòng thứ hai chứa $N$ số nguyên $A_0, A_1, \\dots, A_{N-1}$ ($1 \\le A_i \\le 10^9$).\n\n### Kết quả ra (Output)\n- In ra một số nguyên duy nhất là tổng chi phí nhỏ nhất. Kết quả có thể lên tới $10^{16}$, hãy dùng kiểu số `long long`.",
    "inputDescription": "Dòng 1: N. Dòng 2: N số nguyên độ dài dây.",
    "outputDescription": "Tổng chi phí nối dây nhỏ nhất.",
    "constraints": "1 <= N <= 10^5, 1 <= A_i <= 10^9",
    "samples": [
      {
        "input": "4\n4 3 2 6\n",
        "output": "29\r\n",
        "explanation": "Nối 2 và 3 -> dây 5 (phí 5). Còn {4, 5, 6}. Nối 4 và 5 -> dây 9 (phí 9). Còn {6, 9}. Nối 6 và 9 -> dây 15 (phí 15). Tổng chi phí = 5 + 9 + 15 = 29."
      },
      {
        "input": "3\n1 2 3\n",
        "output": "9\r\n",
        "explanation": "Nối 1 và 2 -> 3 (phí 3). Nối 3 và 3 -> 6 (phí 6). Tổng chi phí = 3 + 6 = 9."
      }
    ],
    "hints": [
      "Chiến lược tham lam chuẩn (Huffman coding): luôn chọn 2 sợi dây ngắn nhất hiện tại để nối.",
      "Dùng `priority_queue<long long, vector<long long>, greater<long long>> pq;` để lấy min trong $O(\\log N)$."
    ],
    "solution": "#include <iostream>\n#include <queue>\n#include <vector>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    if (!(cin >> n)) return 0;\n\n    priority_queue<long long, vector<long long>, greater<long long>> pq;\n    for (int i = 0; i < n; i++) {\n        long long x;\n        cin >> x;\n        pq.push(x);\n    }\n\n    if (n <= 1) {\n        cout << 0 << \"\\n\";\n        return 0;\n    }\n\n    long long totalCost = 0;\n    while (pq.size() > 1) {\n        long long a = pq.top(); pq.pop();\n        long long b = pq.top(); pq.pop();\n        long long sum = a + b;\n        totalCost += sum;\n        pq.push(sum);\n    }\n\n    cout << totalCost << \"\\n\";\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <queue>\n#include <vector>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    if (!(cin >> n)) return 0;\n\n    priority_queue<long long, vector<long long>, greater<long long>> pq;\n    for (int i = 0; i < n; i++) {\n        long long x;\n        cin >> x;\n        pq.push(x);\n    }\n\n    if (n <= 1) {\n        cout << 0 << \"\\n\";\n        return 0;\n    }\n\n    long long totalCost = 0;\n    while (pq.size() > 1) {\n        long long a = pq.top(); pq.pop();\n        long long b = pq.top(); pq.pop();\n        long long sum = a + b;\n        totalCost += sum;\n        pq.push(sum);\n    }\n\n    cout << totalCost << \"\\n\";\n    return 0;\n}\n",
    "hasSolution": true,
    "solutionVisible": false,
    "sampleCode": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n",
    "pdfUrl": "",
    "pdfFileName": "",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "4\n4 3 2 6\n",
        "expectedOutput": "29\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "3\n1 2 3\n",
        "expectedOutput": "9\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "1\n100\n",
        "expectedOutput": "0\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "2\n10 20\n",
        "expectedOutput": "30\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "5\n5 5 5 5 5\n",
        "expectedOutput": "60\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "5\n1 2 3 4 5\n",
        "expectedOutput": "33\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "6\n10 20 30 40 50 60\n",
        "expectedOutput": "510\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "4\n1000000000 1000000000 1000000000 1000000000\n",
        "expectedOutput": "8000000000\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "5\n8 4 6 12 2\n",
        "expectedOutput": "70\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "6\n1 1 1 1 1 1\n",
        "expectedOutput": "16\r\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-rmkthlargeststream",
    "code": "RM_KTH_LARGEST_STREAM",
    "lessonId": "L4_16",
    "stageId": "stage-4",
    "title": "Duy Trì Phần Tử Lớn Thứ K Trong Luồng Bằng Min-Heap",
    "difficulty": "Trung bình",
    "difficultyLevel": 2,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "stl_pq",
      "stl_vector_pair"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Duy trì top K phần tử lớn nhất trong một luồng số bằng Min-Heap kích thước K để trả lời phần tử lớn thứ K liên tục.",
    "statement": "### Đề bài\nCho một luồng dữ liệu gồm $N$ số nguyên lần lượt được thêm vào hệ thống và một hằng số nguyên $K$.\nSau mỗi lần thêm một số nguyên $x$, hệ thống cần xác định giá trị của **phần tử lớn thứ $K$** trong số tất cả các phần tử đã nhận được từ trước đến nay.\nNếu số lượng phần tử hiện tại nhỏ hơn $K$, in ra `-1`.\n\nYêu cầu mỗi truy vấn cập nhật trong thời gian $O(\\log K)$ bằng Min-Heap giới hạn kích thước $K$.\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa hai số nguyên $N$ và $K$ ($1 \\le K \\le N \\le 10^5$).\n- Dòng thứ hai chứa $N$ số nguyên $A_0, A_1, \\dots, A_{N-1}$ ($-10^9 \\le A_i \\le 10^9$).\n\n### Kết quả ra (Output)\n- In ra $N$ số nguyên trên một dòng, cách nhau bởi dấu cách, là phần tử lớn thứ $K$ sau mỗi bước chèn.",
    "inputDescription": "Dòng 1: N K. Dòng 2: N số nguyên trong luồng.",
    "outputDescription": "N số nguyên kết quả.",
    "constraints": "1 <= K <= N <= 10^5, -10^9 <= A_i <= 10^9",
    "samples": [
      {
        "input": "6 3\n4 5 8 2 3 9\n",
        "output": "-1 -1 4 4 4 5\r\n",
        "explanation": "Thêm 4 (<3 pt) -> -1. Thêm 5 -> -1. Thêm 8 (đủ 3: {4,5,8}) -> lớn thứ 3 là 4. Thêm 2 -> tập {4,5,8} -> 4. Thêm 3 -> 4. Thêm 9 -> tập {5,8,9} -> lớn thứ 3 là 5."
      },
      {
        "input": "3 1\n10 5 20\n",
        "output": "10 10 20\r\n",
        "explanation": "K=1 (tìm max): Thêm 10 -> 10. Thêm 5 -> 10. Thêm 20 -> 20."
      }
    ],
    "hints": [
      "Duy trì một Min-Heap `priority_queue<long long, vector<long long>, greater<long long>> pq;`",
      "Đẩy phần tử mới vào. Nếu `pq.size() > K` thì `pq.pop()`. Khi đó `pq.top()` luôn là phần tử nhỏ nhất trong $K$ phần tử lớn nhất, tức là phần tử lớn thứ $K$."
    ],
    "solution": "#include <iostream>\n#include <queue>\n#include <vector>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n, k;\n    if (!(cin >> n >> k)) return 0;\n\n    priority_queue<long long, vector<long long>, greater<long long>> pq;\n    for (int i = 0; i < n; i++) {\n        long long x;\n        cin >> x;\n        pq.push(x);\n        if ((int)pq.size() > k) {\n            pq.pop();\n        }\n\n        if ((int)pq.size() < k) {\n            cout << -1 << (i == n - 1 ? \"\" : \" \");\n        } else {\n            cout << pq.top() << (i == n - 1 ? \"\" : \" \");\n        }\n    }\n    cout << \"\\n\";\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <queue>\n#include <vector>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n, k;\n    if (!(cin >> n >> k)) return 0;\n\n    priority_queue<long long, vector<long long>, greater<long long>> pq;\n    for (int i = 0; i < n; i++) {\n        long long x;\n        cin >> x;\n        pq.push(x);\n        if ((int)pq.size() > k) {\n            pq.pop();\n        }\n\n        if ((int)pq.size() < k) {\n            cout << -1 << (i == n - 1 ? \"\" : \" \");\n        } else {\n            cout << pq.top() << (i == n - 1 ? \"\" : \" \");\n        }\n    }\n    cout << \"\\n\";\n    return 0;\n}\n",
    "hasSolution": true,
    "solutionVisible": false,
    "sampleCode": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n",
    "pdfUrl": "",
    "pdfFileName": "",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "6 3\n4 5 8 2 3 9\n",
        "expectedOutput": "-1 -1 4 4 4 5\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "3 1\n10 5 20\n",
        "expectedOutput": "10 10 20\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "4 2\n1 2 3 4\n",
        "expectedOutput": "-1 1 2 3\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "5 2\n5 4 3 2 1\n",
        "expectedOutput": "-1 4 4 4 4\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "5 3\n10 10 10 10 10\n",
        "expectedOutput": "-1 -1 10 10 10\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "6 3\n-10 -5 0 5 10 15\n",
        "expectedOutput": "-1 -1 -10 -5 0 5\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "4 4\n100 200 300 400\n",
        "expectedOutput": "-1 -1 -1 100\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "5 2\n1000000000 -1000000000 500000000 0 -500000000\n",
        "expectedOutput": "-1 -1000000000 500000000 500000000 500000000\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "6 2\n3 1 4 1 5 9\n",
        "expectedOutput": "-1 1 3 3 4 5\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "5 3\n7 2 8 3 9\n",
        "expectedOutput": "-1 -1 2 3 7\r\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-rmnextpermutationkth",
    "code": "RM_NEXT_PERMUTATION_KTH",
    "lessonId": "L4_17",
    "stageId": "stage-4",
    "title": "Sinh K Hoán Vị Kế Tiếp Với std::next_permutation",
    "difficulty": "Dễ",
    "difficultyLevel": 1,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "stl_sort_cmp",
      "bruteforce_pruning"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Sinh ra K hoán vị kế tiếp theo thứ tự từ điển của dãy số bằng std::next_permutation.",
    "statement": "### Đề bài\nCho một hoán vị gồm $N$ số nguyên từ $1$ đến $N$ và một số nguyên $K$.\nHãy sinh ra $K$ hoán vị kế tiếp nhau theo thứ tự từ điển bằng hàm `std::next_permutation` trong thư viện `<algorithm>`.\nNếu đã đạt đến hoán vị cuối cùng (dãy giảm dần), thì hoán vị kế tiếp sẽ quay trở lại hoán vị đầu tiên (dãy tăng dần `1 2 ... N`).\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa hai số nguyên $N$ và $K$ ($1 \\le N \\le 9$, $1 \\le K \\le 100$).\n- Dòng thứ hai chứa $N$ số nguyên phân biệt từ $1$ đến $N$ là hoán vị ban đầu.\n\n### Kết quả ra (Output)\n- In ra $K$ dòng, mỗi dòng chứa một hoán vị kế tiếp gồm $N$ số cách nhau bởi dấu cách.",
    "inputDescription": "Dòng 1: N K. Dòng 2: Hoán vị độ dài N.",
    "outputDescription": "K dòng chứa các hoán vị kế tiếp.",
    "constraints": "1 <= N <= 9, 1 <= K <= 100",
    "samples": [
      {
        "input": "3 2\n1 2 3\n",
        "output": "1 3 2\r\n2 1 3\r\n",
        "explanation": "Hoán vị kế tiếp của 1 2 3 là 1 3 2. Kế tiếp là 2 1 3."
      },
      {
        "input": "3 1\n3 2 1\n",
        "output": "1 2 3\r\n",
        "explanation": "3 2 1 là hoán vị cuối cùng, kế tiếp quay vòng về 1 2 3."
      }
    ],
    "hints": [
      "Gọi `if (!next_permutation(a.begin(), a.end())) sort(a.begin(), a.end());` trong vòng lặp $K$ lần."
    ],
    "solution": "#include <iostream>\n#include <vector>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n, k;\n    if (!(cin >> n >> k)) return 0;\n\n    vector<int> a(n);\n    for (int i = 0; i < n; i++) cin >> a[i];\n\n    while (k--) {\n        if (!next_permutation(a.begin(), a.end())) {\n            sort(a.begin(), a.end());\n        }\n        for (int i = 0; i < n; i++) {\n            cout << a[i] << (i == n - 1 ? \"\" : \" \");\n        }\n        cout << \"\\n\";\n    }\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <vector>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n, k;\n    if (!(cin >> n >> k)) return 0;\n\n    vector<int> a(n);\n    for (int i = 0; i < n; i++) cin >> a[i];\n\n    while (k--) {\n        if (!next_permutation(a.begin(), a.end())) {\n            sort(a.begin(), a.end());\n        }\n        for (int i = 0; i < n; i++) {\n            cout << a[i] << (i == n - 1 ? \"\" : \" \");\n        }\n        cout << \"\\n\";\n    }\n    return 0;\n}\n",
    "hasSolution": true,
    "solutionVisible": false,
    "sampleCode": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n",
    "pdfUrl": "",
    "pdfFileName": "",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "3 2\n1 2 3\n",
        "expectedOutput": "1 3 2\r\n2 1 3\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "3 1\n3 2 1\n",
        "expectedOutput": "1 2 3\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "2 1\n1 2\n",
        "expectedOutput": "2 1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "4 3\n1 2 3 4\n",
        "expectedOutput": "1 2 4 3\r\n1 3 2 4\r\n1 3 4 2\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "4 2\n4 3 2 1\n",
        "expectedOutput": "1 2 3 4\r\n1 2 4 3\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "3 5\n1 2 3\n",
        "expectedOutput": "1 3 2\r\n2 1 3\r\n2 3 1\r\n3 1 2\r\n3 2 1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "5 2\n1 5 4 3 2\n",
        "expectedOutput": "2 1 3 4 5\r\n2 1 3 5 4\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "3 3\n2 3 1\n",
        "expectedOutput": "3 1 2\r\n3 2 1\r\n1 2 3\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "4 4\n2 4 3 1\n",
        "expectedOutput": "3 1 2 4\r\n3 1 4 2\r\n3 2 1 4\r\n3 2 4 1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "5 3\n5 4 3 2 1\n",
        "expectedOutput": "1 2 3 4 5\r\n1 2 3 5 4\r\n1 2 4 3 5\r\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-rmbitsetsubsetsum",
    "code": "RM_BITSET_SUBSET_SUM",
    "lessonId": "L4_18",
    "stageId": "stage-4",
    "title": "Kiểm Tra Khả Năng Tạo Tổng Bằng std::bitset",
    "difficulty": "Trung bình",
    "difficultyLevel": 2,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "bitwise_masks",
      "sieve_spf"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Áp dụng std::bitset với phép dịch bit cực nhanh O(N * S / 64) để kiểm tra tập con có tổng bằng S và đếm số tổng có thể tạo.",
    "statement": "### Đề bài\nCho $N$ đồng xu có mệnh giá nguyên dương $A_0, A_1, \\dots, A_{N-1}$ và một số tiền mục tiêu $S$.\nBằng cách chọn một tập con bất kỳ các đồng xu, ta có thể tạo ra các tổng tiền khác nhau.\n\nSử dụng cấu trúc dữ liệu `std::bitset` với phép toán dịch bit:\n```cpp\nbs |= (bs << x);\n```\nBạn hãy:\n1. Kiểm tra xem có thể tạo ra đúng số tiền $S$ hay không (`YES` hoặc `NO`).\n2. Đếm số lượng các giá trị tổng nguyên dương phân biệt trong đoạn $[1, S]$ có thể tạo ra được.\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa hai số nguyên $N$ và $S$ ($1 \\le N \\le 1000$, $1 \\le S \\le 50000$).\n- Dòng thứ hai chứa $N$ số nguyên $A_0, A_1, \\dots, A_{N-1}$ ($1 \\le A_i \\le 50000$).\n\n### Kết quả ra (Output)\n- In ra trên một dòng: `YES` hoặc `NO`, theo sau là dấu cách và một số nguyên là số lượng tổng phân biệt $\\le S$ tạo được.",
    "inputDescription": "Dòng 1: N S. Dòng 2: N số nguyên A_i.",
    "outputDescription": "In ra: YES/NO count.",
    "constraints": "1 <= N <= 1000, 1 <= S <= 50000",
    "samples": [
      {
        "input": "3 5\n1 2 4\n",
        "output": "YES 5\r\n",
        "explanation": "Các tổng <= 5 tạo được: 1, 2, 3(1+2), 4, 5(1+4). Tạo được 5 -> YES. Số lượng tổng <= 5 là 5."
      },
      {
        "input": "3 7\n2 4 6\n",
        "output": "NO 3\r\n",
        "explanation": "Mọi tổng đều chẵn, không tạo được 7 -> NO. Các tổng <= 7 là: 2, 4, 6. Số lượng = 3."
      }
    ],
    "hints": [
      "Khai báo `bitset<50005> bs; bs[0] = 1;`",
      "Với mỗi đồng xu $x$, cập nhật `bs |= (bs << x);`"
    ],
    "solution": "#include <iostream>\n#include <vector>\n#include <bitset>\nusing namespace std;\n\nconst int MAXS = 50005;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n, s;\n    if (!(cin >> n >> s)) return 0;\n\n    bitset<MAXS> bs;\n    bs[0] = 1;\n\n    for (int i = 0; i < n; i++) {\n        int x;\n        cin >> x;\n        if (x < MAXS) {\n            bs |= (bs << x);\n        }\n    }\n\n    bool canMakeS = (s < MAXS && bs[s]);\n    int countPossible = 0;\n    for (int i = 1; i <= s && i < MAXS; i++) {\n        if (bs[i]) countPossible++;\n    }\n\n    cout << (canMakeS ? \"YES\" : \"NO\") << \" \" << countPossible << \"\\n\";\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <vector>\n#include <bitset>\nusing namespace std;\n\nconst int MAXS = 50005;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n, s;\n    if (!(cin >> n >> s)) return 0;\n\n    bitset<MAXS> bs;\n    bs[0] = 1;\n\n    for (int i = 0; i < n; i++) {\n        int x;\n        cin >> x;\n        if (x < MAXS) {\n            bs |= (bs << x);\n        }\n    }\n\n    bool canMakeS = (s < MAXS && bs[s]);\n    int countPossible = 0;\n    for (int i = 1; i <= s && i < MAXS; i++) {\n        if (bs[i]) countPossible++;\n    }\n\n    cout << (canMakeS ? \"YES\" : \"NO\") << \" \" << countPossible << \"\\n\";\n    return 0;\n}\n",
    "hasSolution": true,
    "solutionVisible": false,
    "sampleCode": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n",
    "pdfUrl": "",
    "pdfFileName": "",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "3 5\n1 2 4\n",
        "expectedOutput": "YES 5\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "3 7\n2 4 6\n",
        "expectedOutput": "NO 3\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "1 10\n10\n",
        "expectedOutput": "YES 1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "1 5\n10\n",
        "expectedOutput": "NO 0\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "4 10\n1 3 5 7\n",
        "expectedOutput": "YES 9\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "5 20\n2 3 5 7 11\n",
        "expectedOutput": "YES 17\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "4 15\n5 5 5 5\n",
        "expectedOutput": "YES 3\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "6 30\n10 10 10 10 10 10\n",
        "expectedOutput": "YES 3\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "5 100\n1 2 4 8 16\n",
        "expectedOutput": "NO 31\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "4 50\n15 25 35 45\n",
        "expectedOutput": "YES 6\r\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-rms4capstonestocks",
    "code": "RM_S4_CAPSTONE_STOCKS",
    "lessonId": "L4_19",
    "stageId": "stage-4",
    "title": "Khớp Lệnh Thị Trường Chứng Khoán (Map + Priority Queue)",
    "difficulty": "Khó",
    "difficultyLevel": 3,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "stl_pq",
      "stl_set_map"
    ],
    "role": "practice",
    "reviewStatus": "needs_admin_review",
    "description": "Mô phỏng sổ lệnh khớp lệnh liên tục trên thị trường chứng khoán bằng hai hàng đợi ưu tiên Max-Heap và Min-Heap.",
    "statement": "### Đề bài\nMột hệ thống sàn giao dịch chứng khoán nhận được $N$ lệnh đặt liên tục. Mỗi lệnh có định dạng:\n- `BUY price quantity`: Người mua muốn mua tối đa `quantity` cổ phiếu với giá không quá `price`.\n- `SELL price quantity`: Người bán muốn bán tối đa `quantity` cổ phiếu với giá không dưới `price`.\n\n**Quy tắc khớp lệnh liên tục**:\n- Lệnh **BUY** mới khớp với lệnh **SELL** cũ có giá bán nhỏ nhất thỏa mãn: $\\text{giá bán} \\le \\text{giá mua}$. Nếu bằng giá, lệnh đến trước khớp trước.\n- Lệnh **SELL** mới khớp với lệnh **BUY** cũ có giá mua lớn nhất thỏa mãn: $\\text{giá mua} \\ge \\text{giá bán}$. Nếu bằng giá, lệnh đến trước khớp trước.\n- Mỗi lượt khớp, số lượng khớp là $\\min(\\text{qty}_{buy}, \\text{qty}_{sell})$. Giá giao dịch được lấy theo **giá của lệnh đang nằm chờ trong sổ lệnh**.\n- Phần số lượng chưa khớp hết sẽ được ghi vào sổ lệnh chờ các lệnh tiếp theo.\n\nHãy tính **tổng khối lượng cổ phiếu đã khớp thành công** và **tổng giá trị tiền đã giao dịch**.\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa số nguyên $N$ ($1 \\le N \\le 10^5$).\n- $N$ dòng tiếp theo, mỗi dòng chứa một lệnh: `BUY` hoặc `SELL`, cùng hai số nguyên `price` và `quantity` ($1 \\le price \\le 10^6, 1 \\le quantity \\le 10^6$).\n\n### Kết quả ra (Output)\n- In ra hai số nguyên: Tổng số cổ phiếu khớp và Tổng tiền giao dịch, cách nhau bởi dấu cách.",
    "inputDescription": "Dòng 1: N. N dòng sau là các lệnh BUY/SELL price qty.",
    "outputDescription": "Tổng khối lượng khớp và tổng tiền.",
    "constraints": "1 <= N <= 10^5, price <= 10^6, qty <= 10^6",
    "samples": [
      {
        "input": "4\nBUY 100 10\nSELL 105 10\nSELL 95 5\nBUY 110 8\n",
        "output": "13 1340\r\n",
        "explanation": "BUY 100 (10) vào sổ. SELL 105 (10) vào sổ. SELL 95 (5) khớp với BUY 100 (5 cp giá 100 = 500k). BUY còn 5 cp giá 100. BUY 110 (8) khớp với SELL 105 (8 cp giá 105 = 840k). Tổng khớp = 5 + 8 = 13 cp. Tổng tiền = 500 + 840 = 1340."
      },
      {
        "input": "2\nSELL 50 100\nBUY 60 50\n",
        "output": "50 2500\r\n",
        "explanation": "BUY 60 khớp 50 cp với SELL 50 (giá 50). Tổng khớp = 50 cp, tổng tiền = 2500."
      }
    ],
    "hints": [
      "Dùng Max-Heap cho BUY: `{price, -time, qty}` để giá cao nhất và thời gian nhỏ nhất lên đầu.",
      "Dùng Min-Heap cho SELL: `{price, time, qty}` để giá thấp nhất và thời gian nhỏ nhất lên đầu."
    ],
    "solution": "#include <iostream>\n#include <string>\n#include <queue>\n#include <tuple>\nusing namespace std;\n\n// Buy order: price desc, time asc\nstruct BuyOrder {\n    long long price;\n    int time;\n    long long qty;\n    bool operator<(const BuyOrder& other) const {\n        if (price != other.price) return price < other.price; // max-heap\n        return time > other.time;\n    }\n};\n\n// Sell order: price asc, time asc\nstruct SellOrder {\n    long long price;\n    int time;\n    long long qty;\n    bool operator<(const SellOrder& other) const {\n        if (price != other.price) return price > other.price; // min-heap\n        return time > other.time;\n    }\n};\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    if (!(cin >> n)) return 0;\n\n    priority_queue<BuyOrder> buyBook;\n    priority_queue<SellOrder> sellBook;\n\n    long long totalVolume = 0;\n    long long totalMoney = 0;\n\n    for (int t = 1; t <= n; t++) {\n        string type;\n        long long price, qty;\n        cin >> type >> price >> qty;\n\n        if (type == \"BUY\") {\n            while (qty > 0 && !sellBook.empty() && sellBook.top().price <= price) {\n                auto bestSell = sellBook.top();\n                sellBook.pop();\n\n                long long matchQty = min(qty, bestSell.qty);\n                totalVolume += matchQty;\n                totalMoney += matchQty * bestSell.price;\n\n                qty -= matchQty;\n                bestSell.qty -= matchQty;\n\n                if (bestSell.qty > 0) {\n                    sellBook.push(bestSell);\n                }\n            }\n            if (qty > 0) {\n                buyBook.push({price, t, qty});\n            }\n        } else { // SELL\n            while (qty > 0 && !buyBook.empty() && buyBook.top().price >= price) {\n                auto bestBuy = buyBook.top();\n                buyBook.pop();\n\n                long long matchQty = min(qty, bestBuy.qty);\n                totalVolume += matchQty;\n                totalMoney += matchQty * bestBuy.price;\n\n                qty -= matchQty;\n                bestBuy.qty -= matchQty;\n\n                if (bestBuy.qty > 0) {\n                    buyBook.push(bestBuy);\n                }\n            }\n            if (qty > 0) {\n                sellBook.push({price, t, qty});\n            }\n        }\n    }\n\n    cout << totalVolume << \" \" << totalMoney << \"\\n\";\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <string>\n#include <queue>\n#include <tuple>\nusing namespace std;\n\n// Buy order: price desc, time asc\nstruct BuyOrder {\n    long long price;\n    int time;\n    long long qty;\n    bool operator<(const BuyOrder& other) const {\n        if (price != other.price) return price < other.price; // max-heap\n        return time > other.time;\n    }\n};\n\n// Sell order: price asc, time asc\nstruct SellOrder {\n    long long price;\n    int time;\n    long long qty;\n    bool operator<(const SellOrder& other) const {\n        if (price != other.price) return price > other.price; // min-heap\n        return time > other.time;\n    }\n};\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    if (!(cin >> n)) return 0;\n\n    priority_queue<BuyOrder> buyBook;\n    priority_queue<SellOrder> sellBook;\n\n    long long totalVolume = 0;\n    long long totalMoney = 0;\n\n    for (int t = 1; t <= n; t++) {\n        string type;\n        long long price, qty;\n        cin >> type >> price >> qty;\n\n        if (type == \"BUY\") {\n            while (qty > 0 && !sellBook.empty() && sellBook.top().price <= price) {\n                auto bestSell = sellBook.top();\n                sellBook.pop();\n\n                long long matchQty = min(qty, bestSell.qty);\n                totalVolume += matchQty;\n                totalMoney += matchQty * bestSell.price;\n\n                qty -= matchQty;\n                bestSell.qty -= matchQty;\n\n                if (bestSell.qty > 0) {\n                    sellBook.push(bestSell);\n                }\n            }\n            if (qty > 0) {\n                buyBook.push({price, t, qty});\n            }\n        } else { // SELL\n            while (qty > 0 && !buyBook.empty() && buyBook.top().price >= price) {\n                auto bestBuy = buyBook.top();\n                buyBook.pop();\n\n                long long matchQty = min(qty, bestBuy.qty);\n                totalVolume += matchQty;\n                totalMoney += matchQty * bestBuy.price;\n\n                qty -= matchQty;\n                bestBuy.qty -= matchQty;\n\n                if (bestBuy.qty > 0) {\n                    buyBook.push(bestBuy);\n                }\n            }\n            if (qty > 0) {\n                sellBook.push({price, t, qty});\n            }\n        }\n    }\n\n    cout << totalVolume << \" \" << totalMoney << \"\\n\";\n    return 0;\n}\n",
    "hasSolution": true,
    "solutionVisible": false,
    "sampleCode": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n",
    "pdfUrl": "",
    "pdfFileName": "",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "4\nBUY 100 10\nSELL 105 10\nSELL 95 5\nBUY 110 8\n",
        "expectedOutput": "13 1340\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "2\nSELL 50 100\nBUY 60 50\n",
        "expectedOutput": "50 2500\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "2\nBUY 50 100\nSELL 60 100\n",
        "expectedOutput": "0 0\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "4\nBUY 100 20\nBUY 100 30\nSELL 90 25\nSELL 90 25\n",
        "expectedOutput": "50 5000\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "3\nSELL 10 5\nSELL 20 5\nBUY 25 10\n",
        "expectedOutput": "10 150\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "3\nBUY 30 10\nBUY 20 10\nSELL 15 15\n",
        "expectedOutput": "15 400\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "5\nBUY 100 10\nSELL 200 10\nBUY 150 5\nSELL 120 5\nBUY 130 10\n",
        "expectedOutput": "5 750\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "2\nBUY 1000 1000\nSELL 1000 1000\n",
        "expectedOutput": "1000 1000000\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "4\nSELL 50 10\nSELL 60 10\nBUY 70 15\nBUY 40 10\n",
        "expectedOutput": "15 800\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "1\nBUY 100 50\n",
        "expectedOutput": "0 0\r\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-rms4cp1",
    "code": "RM_S4_CP1",
    "lessonId": "L4_20",
    "stageId": "stage-4",
    "title": "Checkpoint 4.1: Rời Rạc Hóa, Mảng Hiệu & Tìm Kiếm Nhị Phân",
    "difficulty": "Khó",
    "difficultyLevel": 3,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "bsearch_bounds_compress",
      "prefix_sum_1d",
      "stl_sort_cmp"
    ],
    "role": "checkpoint",
    "reviewStatus": "needs_admin_review",
    "description": "Kết hợp rời rạc hóa tọa độ, mảng hiệu, mảng cộng dồn và std::lower_bound để trả lời số khoảng bao phủ điểm trong O(log N).",
    "statement": "### Đề bài\nMột cửa hàng mở cửa và ghi nhận $N$ khách hàng ghé thăm. Khách hàng thứ $i$ có mặt trong khoảng thời gian $[L_i, R_i]$ ($L_i \\le R_i$).\nSau đó, quản lý có $Q$ thời điểm truy vấn $P_1, P_2, \\dots, P_Q$.\nTại mỗi thời điểm $P_j$, hãy đếm có bao nhiêu khách hàng đang có mặt tại cửa hàng (tức là $L_i \\le P_j \\le R_i$).\n\nVì tọa độ thời gian rất lớn (lên tới $10^9$), bạn hãy sử dụng kết hợp:\n- Sắp xếp và tìm kiếm nhị phân trên hai mảng $L$ và $R$:\n  Số khách hàng có mặt tại thời điểm $P$ chính là:\n  $$\\text{count}(L_i \\le P) - \\text{count}(R_i < P)$$\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa hai số nguyên $N$ và $Q$ ($1 \\le N, Q \\le 10^5$).\n- $N$ dòng tiếp theo, mỗi dòng chứa hai số nguyên $L_i, R_i$ ($0 \\le L_i \\le R_i \\le 10^9$).\n- Dòng cuối cùng chứa $Q$ số nguyên $P_1, P_2, \\dots, P_Q$ ($0 \\le P_j \\le 10^9$).\n\n### Kết quả ra (Output)\n- In ra $Q$ số nguyên trên một dòng, cách nhau bởi dấu cách, là số khách hàng tại mỗi thời điểm truy vấn.",
    "inputDescription": "Dòng 1: N Q. N dòng sau: L_i R_i. Dòng cuối: Q số nguyên P_j.",
    "outputDescription": "Q số nguyên kết quả.",
    "constraints": "1 <= N, Q <= 10^5, 0 <= L_i <= R_i <= 10^9",
    "samples": [
      {
        "input": "3 3\n1 5\n2 8\n7 10\n1 5 7\n",
        "output": "1 2 2\r\n",
        "explanation": "Tại P=1 có khách 1 -> 1. Tại P=5 có khách 1 và 2 -> 2. Tại P=7 có khách 2 và 3 -> 2. Kết quả: 1 2 2."
      },
      {
        "input": "2 2\n10 20\n30 40\n15 25\n",
        "output": "1 0\r\n",
        "explanation": "Tại 15 có khách 1 -> 1. Tại 25 không có ai -> 0."
      }
    ],
    "hints": [
      "Tách thành hai vector: `starts` lưu các $L_i$, `ends` lưu các $R_i$. Sắp xếp cả hai.",
      "Tại điểm $P$: `upper_bound(starts.begin(), starts.end(), P) - starts.begin()` trừ đi `lower_bound(ends.begin(), ends.end(), P) - ends.begin()`."
    ],
    "solution": "#include <iostream>\n#include <vector>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n, q;\n    if (!(cin >> n >> q)) return 0;\n\n    vector<long long> starts(n), ends(n);\n    for (int i = 0; i < n; i++) {\n        cin >> starts[i] >> ends[i];\n    }\n\n    sort(starts.begin(), starts.end());\n    sort(ends.begin(), ends.end());\n\n    for (int j = 0; j < q; j++) {\n        long long p;\n        cin >> p;\n        auto started = upper_bound(starts.begin(), starts.end(), p) - starts.begin();\n        auto ended = lower_bound(ends.begin(), ends.end(), p) - ends.begin();\n        long long active = started - ended;\n        cout << active << (j == q - 1 ? \"\" : \" \");\n    }\n    cout << \"\\n\";\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <vector>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n, q;\n    if (!(cin >> n >> q)) return 0;\n\n    vector<long long> starts(n), ends(n);\n    for (int i = 0; i < n; i++) {\n        cin >> starts[i] >> ends[i];\n    }\n\n    sort(starts.begin(), starts.end());\n    sort(ends.begin(), ends.end());\n\n    for (int j = 0; j < q; j++) {\n        long long p;\n        cin >> p;\n        auto started = upper_bound(starts.begin(), starts.end(), p) - starts.begin();\n        auto ended = lower_bound(ends.begin(), ends.end(), p) - ends.begin();\n        long long active = started - ended;\n        cout << active << (j == q - 1 ? \"\" : \" \");\n    }\n    cout << \"\\n\";\n    return 0;\n}\n",
    "hasSolution": true,
    "solutionVisible": false,
    "sampleCode": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n",
    "pdfUrl": "",
    "pdfFileName": "",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "3 3\n1 5\n2 8\n7 10\n1 5 7\n",
        "expectedOutput": "1 2 2\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "2 2\n10 20\n30 40\n15 25\n",
        "expectedOutput": "1 0\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "1 2\n5 10\n4 7\n",
        "expectedOutput": "0 1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "4 3\n1 10\n2 9\n3 8\n4 7\n5 0 11\n",
        "expectedOutput": "4 0 0\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "3 3\n1 3\n3 5\n5 7\n3 4 5\n",
        "expectedOutput": "2 1 2\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "2 3\n0 100\n50 150\n0 75 200\n",
        "expectedOutput": "1 2 0\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "5 2\n10 20\n10 20\n10 20\n10 20\n10 20\n15 25\n",
        "expectedOutput": "5 0\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "3 2\n100000000 500000000\n200000000 800000000\n0 1000000000\n300000000 900000000\n",
        "expectedOutput": "3 1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "4 2\n1 2\n3 4\n5 6\n7 8\n2 5\n",
        "expectedOutput": "1 1\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "1 1\n0 0\n0\n",
        "expectedOutput": "1\r\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-rms4cp2",
    "code": "RM_S4_CP2",
    "lessonId": "L4_20",
    "stageId": "stage-4",
    "title": "Checkpoint 4.2: Hình Chữ Nhật Lớn Nhất Trong Biểu Đồ Cột",
    "difficulty": "Khó",
    "difficultyLevel": 3,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "stl_stack_queue_deque",
      "array_1d"
    ],
    "role": "checkpoint",
    "reviewStatus": "needs_admin_review",
    "description": "Tìm diện tích hình chữ nhật lớn nhất có thể nằm trọn vẹn trong biểu đồ gồm N cột liên tiếp bằng Monotonic Stack trong O(N).",
    "statement": "### Đề bài\nCho một biểu đồ cột gồm $N$ cột liền kề nhau, mỗi cột có bề rộng bằng $1$ đơn vị. Cột thứ $i$ có chiều cao là $H_i$.\nHãy tìm diện tích của hình chữ nhật lớn nhất có thể tạo thành từ các cột liền kề nhau trong biểu đồ.\n\nYêu cầu giải bài toán trong thời gian $O(N)$ bằng kỹ thuật **Ngăn xếp đơn điệu (Monotonic Stack)**.\n\n### Dữ liệu vào (Input)\n- Dòng đầu chứa số nguyên $N$ ($1 \\le N \\le 10^5$).\n- Dòng thứ hai chứa $N$ số nguyên $H_0, H_1, \\dots, H_{N-1}$ ($0 \\le H_i \\le 10^9$).\n\n### Kết quả ra (Output)\n- In ra một số nguyên duy nhất là diện tích hình chữ nhật lớn nhất tìm được.",
    "inputDescription": "Dòng 1: N. Dòng 2: N số nguyên chiều cao cột.",
    "outputDescription": "Diện tích hình chữ nhật lớn nhất.",
    "constraints": "1 <= N <= 10^5, 0 <= H_i <= 10^9",
    "samples": [
      {
        "input": "6\n2 1 5 6 2 3\n",
        "output": "10\r\n",
        "explanation": "Hình chữ nhật lớn nhất tạo bởi 2 cột có chiều cao 5 và 6: rộng = 2, cao = 5 -> diện tích = 10."
      },
      {
        "input": "2\n2 4\n",
        "output": "4\r\n",
        "explanation": "Cột 4 có diện tích 4. Hai cột cao 2 có diện tích 2*2 = 4. Diện tích lớn nhất = 4."
      }
    ],
    "hints": [
      "Với mỗi cột $i$, ta cần tìm cột đầu tiên bên trái thấp hơn nó (`left[i]`) và cột đầu tiên bên phải thấp hơn nó (`right[i]`).",
      "Khi đó hình chữ nhật có chiều cao $H_i$ sẽ mở rộng từ `left[i] + 1` đến `right[i] - 1`, chiều rộng là `right[i] - left[i] - 1`."
    ],
    "solution": "#include <iostream>\n#include <vector>\n#include <stack>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    if (!(cin >> n)) return 0;\n\n    vector<long long> h(n);\n    for (int i = 0; i < n; i++) cin >> h[i];\n\n    vector<int> left(n), right(n);\n    stack<int> st;\n\n    // Nearest smaller to the left\n    for (int i = 0; i < n; i++) {\n        while (!st.empty() && h[st.top()] >= h[i]) {\n            st.pop();\n        }\n        left[i] = st.empty() ? -1 : st.top();\n        st.push(i);\n    }\n\n    while (!st.empty()) st.pop();\n\n    // Nearest smaller to the right\n    for (int i = n - 1; i >= 0; i--) {\n        while (!st.empty() && h[st.top()] >= h[i]) {\n            st.pop();\n        }\n        right[i] = st.empty() ? n : st.top();\n        st.push(i);\n    }\n\n    long long maxArea = 0;\n    for (int i = 0; i < n; i++) {\n        long long width = right[i] - left[i] - 1;\n        long long area = h[i] * width;\n        maxArea = max(maxArea, area);\n    }\n\n    cout << maxArea << \"\\n\";\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <vector>\n#include <stack>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    if (!(cin >> n)) return 0;\n\n    vector<long long> h(n);\n    for (int i = 0; i < n; i++) cin >> h[i];\n\n    vector<int> left(n), right(n);\n    stack<int> st;\n\n    // Nearest smaller to the left\n    for (int i = 0; i < n; i++) {\n        while (!st.empty() && h[st.top()] >= h[i]) {\n            st.pop();\n        }\n        left[i] = st.empty() ? -1 : st.top();\n        st.push(i);\n    }\n\n    while (!st.empty()) st.pop();\n\n    // Nearest smaller to the right\n    for (int i = n - 1; i >= 0; i--) {\n        while (!st.empty() && h[st.top()] >= h[i]) {\n            st.pop();\n        }\n        right[i] = st.empty() ? n : st.top();\n        st.push(i);\n    }\n\n    long long maxArea = 0;\n    for (int i = 0; i < n; i++) {\n        long long width = right[i] - left[i] - 1;\n        long long area = h[i] * width;\n        maxArea = max(maxArea, area);\n    }\n\n    cout << maxArea << \"\\n\";\n    return 0;\n}\n",
    "hasSolution": true,
    "solutionVisible": false,
    "sampleCode": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n",
    "pdfUrl": "",
    "pdfFileName": "",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "6\n2 1 5 6 2 3\n",
        "expectedOutput": "10\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "2\n2 4\n",
        "expectedOutput": "4\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "1\n100\n",
        "expectedOutput": "100\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "5\n1 2 3 4 5\n",
        "expectedOutput": "9\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "5\n5 4 3 2 1\n",
        "expectedOutput": "9\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "4\n10 10 10 10\n",
        "expectedOutput": "40\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "5\n2 0 2 0 2\n",
        "expectedOutput": "2\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "6\n1 100 1 100 1 100\n",
        "expectedOutput": "100\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "7\n6 2 5 4 5 1 6\n",
        "expectedOutput": "12\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "3\n1000000000 1000000000 1000000000\n",
        "expectedOutput": "3000000000\r\n",
        "score": 10,
        "isSample": false
      }
    ]
  },
  {
    "id": "prob-rm-rms4cp3",
    "code": "RM_S4_CP3",
    "lessonId": "L4_20",
    "stageId": "stage-4",
    "title": "Checkpoint 4.3: Hàng Đợi Ưu Tiên & Thừa Số Nguyên Tố (Ugly Numbers)",
    "difficulty": "Khó",
    "difficultyLevel": 3,
    "points": 100,
    "timeLimit": 1000,
    "memoryLimit": 256,
    "category": "C++17",
    "skills": [
      "stl_pq",
      "stl_set_map",
      "sieve_spf"
    ],
    "role": "checkpoint",
    "reviewStatus": "needs_admin_review",
    "description": "Tìm số thứ N chỉ có các ước nguyên tố là 2, 3, 5 bằng Min-Heap priority_queue kết hợp std::set khử trùng lặp.",
    "statement": "### Đề bài\nMột số nguyên dương được gọi là **Số Xấu Xí (Ugly Number)** nếu các ước số nguyên tố duy nhất của nó là $2, 3$ hoặc $5$.\nTheo quy ước:\n- Số $1$ được coi là số xấu xí đầu tiên.\n- Dãy các số xấu xí đầu tiên: $1, 2, 3, 4, 5, 6, 8, 9, 10, 12, 15, 16, 18, 20, \\dots$\n\nCho số nguyên $N$. Hãy tìm số xấu xí thứ $N$.\n\n### Dữ liệu vào (Input)\n- Một dòng duy nhất chứa số nguyên $N$ ($1 \\le N \\le 2000$).\n\n### Kết quả ra (Output)\n- In ra một số nguyên duy nhất là số xấu xí thứ $N$. Kết quả có thể vượt quá $2^{31}-1$, hãy dùng kiểu `long long`.",
    "inputDescription": "Một số nguyên N (1 <= N <= 2000).",
    "outputDescription": "Số xấu xí thứ N.",
    "constraints": "1 <= N <= 2000",
    "samples": [
      {
        "input": "10\n",
        "output": "12\r\n",
        "explanation": "10 số đầu tiên: 1, 2, 3, 4, 5, 6, 8, 9, 10, 12. Số thứ 10 là 12."
      },
      {
        "input": "1\n",
        "output": "1\r\n",
        "explanation": "Số thứ 1 là 1."
      }
    ],
    "hints": [
      "Dùng `priority_queue<long long, vector<long long>, greater<long long>> pq;` và `set<long long> visited;`",
      "Bắt đầu với $1$. Mỗi bước lấy số nhỏ nhất $x$, nhân với $2, 3, 5$. Nếu chưa thăm thì push vào pq và visited."
    ],
    "solution": "#include <iostream>\n#include <queue>\n#include <set>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    if (!(cin >> n)) return 0;\n\n    priority_queue<long long, vector<long long>, greater<long long>> pq;\n    set<long long> visited;\n\n    pq.push(1);\n    visited.insert(1);\n\n    long long current = 1;\n    int primes[3] = {2, 3, 5};\n\n    for (int i = 0; i < n; i++) {\n        current = pq.top();\n        pq.pop();\n\n        for (int p : primes) {\n            long long nextVal = current * p;\n            if (visited.find(nextVal) == visited.end()) {\n                visited.insert(nextVal);\n                pq.push(nextVal);\n            }\n        }\n    }\n\n    cout << current << \"\\n\";\n    return 0;\n}\n",
    "slowOrWrongSolution": "#include <iostream>\n#include <queue>\n#include <set>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    int n;\n    if (!(cin >> n)) return 0;\n\n    priority_queue<long long, vector<long long>, greater<long long>> pq;\n    set<long long> visited;\n\n    pq.push(1);\n    visited.insert(1);\n\n    long long current = 1;\n    int primes[3] = {2, 3, 5};\n\n    for (int i = 0; i < n; i++) {\n        current = pq.top();\n        pq.pop();\n\n        for (int p : primes) {\n            long long nextVal = current * p;\n            if (visited.find(nextVal) == visited.end()) {\n                visited.insert(nextVal);\n                pq.push(nextVal);\n            }\n        }\n    }\n\n    cout << current << \"\\n\";\n    return 0;\n}\n",
    "hasSolution": true,
    "solutionVisible": false,
    "sampleCode": "#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n",
    "pdfUrl": "",
    "pdfFileName": "",
    "testCases": [
      {
        "id": "tc-1",
        "name": "Test 01",
        "input": "10\n",
        "expectedOutput": "12\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-2",
        "name": "Test 02",
        "input": "1\n",
        "expectedOutput": "1\r\n",
        "score": 10,
        "isSample": true
      },
      {
        "id": "tc-3",
        "name": "Test 03",
        "input": "2\n",
        "expectedOutput": "2\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-4",
        "name": "Test 04",
        "input": "3\n",
        "expectedOutput": "3\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-5",
        "name": "Test 05",
        "input": "4\n",
        "expectedOutput": "4\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-6",
        "name": "Test 06",
        "input": "5\n",
        "expectedOutput": "5\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-7",
        "name": "Test 07",
        "input": "6\n",
        "expectedOutput": "6\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-8",
        "name": "Test 08",
        "input": "15\n",
        "expectedOutput": "24\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-9",
        "name": "Test 09",
        "input": "100\n",
        "expectedOutput": "1536\r\n",
        "score": 10,
        "isSample": false
      },
      {
        "id": "tc-10",
        "name": "Test 10",
        "input": "500\n",
        "expectedOutput": "937500\r\n",
        "score": 10,
        "isSample": false
      }
    ]
  }
];

module.exports = {
  STAGE4_NEW_PROBLEMS_SEED
};
