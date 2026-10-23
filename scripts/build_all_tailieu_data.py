# -*- coding: utf-8 -*-
"""
Script trích xuất & tạo dữ liệu hoàn chỉnh cho toàn bộ các tài liệu chuyên đề
từ thư mục D:\Manager_Student\TaiLieu\TaiLieu.
Tác giả: Antigravity AI
"""

import os
import sys
import json
import random

if sys.platform == 'win32':
    sys.stdout.reconfigure(encoding='utf-8')

random.seed(42)

problems = []
contests = []

def make_tc(name, inp, out, is_sample=False, score=10):
    return {
        "id": f"tc-{name}-{random.randint(100000, 999999)}",
        "name": name,
        "input": str(inp).strip() + "\n",
        "expectedOutput": str(out).strip() + "\n",
        "isSample": is_sample,
        "isTrap": False,
        "score": score
    }

# ==============================================================================
# 1. CHUYÊN ĐỀ CÂY FENWICK (BIT) - THPT CHUYÊN HƯNG YÊN
# ==============================================================================
hung_yen_probs = [
    {
        "code": "INVERS",
        "title": "Số nghịch thế (INVERS)",
        "category": "Cây Fenwick (BIT)",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số lượng cặp nghịch thế trong một hoán vị độ dài N sử dụng cây Fenwick.",
        "statement": """### Đề bài
Xét dãy số nguyên $A = (a_1, a_2, \\dots, a_n)$ ($1 \\le n \\le 500\\,000$). Các số trong dãy $A$ khác nhau từng đôi một và nhận giá trị trong phạm vi từ $1$ đến $n$. Như vậy dãy $A$ là một hoán vị các số từ $1$ đến $n$.
Cặp số $(a_i, a_j)$ trong dãy $A$ được gọi là một nghịch thế, nếu $i < j$ và $a_i > a_j$.

**Yêu cầu:** Cho $n$ và hoán vị $A$. Hãy xác định số nghịch thế.

### Dữ liệu vào
- Dòng đầu tiên chứa số nguyên $n$ ($1 \\le n \\le 500\\,000$).
- Dòng thứ 2 chứa $n$ số nguyên xác định hoán vị $A$.

### Kết quả
- Một số nguyên duy nhất là số lượng nghịch thế.""",
        "inputDescription": "Dòng 1: n. Dòng 2: n số hoán vị.",
        "outputDescription": "Một số nguyên duy nhất là số nghịch thế.",
        "constraints": "1 <= n <= 500000",
        "samples": [
            {"input": "5\n2 4 3 5 1\n", "output": "5\n", "explanation": "Các cặp nghịch thế: (2, 1), (4, 3), (4, 1), (3, 1), (5, 1). Tổng cộng 5 cặp."}
        ],
        "testCases": [
            make_tc("test01", "5\n2 4 3 5 1\n", "5\n", is_sample=True),
            make_tc("test02", "3\n3 2 1\n", "3\n", is_sample=True),
            make_tc("test03", "4\n1 2 3 4\n", "0\n"),
            make_tc("test04", "6\n6 5 4 3 2 1\n", "15\n"),
            make_tc("test05", "5\n1 3 5 2 4\n", "3\n"),
            make_tc("test06", "7\n3 1 4 5 2 7 6\n", "4\n"),
            make_tc("test07", "8\n8 1 2 3 4 5 6 7\n", "7\n"),
            make_tc("test08", "8\n2 3 4 5 6 7 8 1\n", "7\n"),
            make_tc("test09", "10\n10 9 8 7 6 5 4 3 2 1\n", "45\n"),
            make_tc("test10", "10\n1 5 2 8 3 9 4 10 6 7\n", "8\n")
        ]
    },
    {
        "code": "XEPHANG",
        "title": "Xếp hàng (XEPHANG)",
        "category": "Cây Fenwick (BIT)",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tìm độ chênh lệch chiều cao lớn nhất giữa học sinh cao nhất và thấp nhất trong đoạn [A, B].",
        "statement": """### Đề bài
Có $N$ học sinh đứng xếp hàng ngang theo thứ tự từ $1$ đến $N$, chiều cao của học sinh thứ $i$ là $h_i$. Thầy giáo đưa ra $Q$ truy vấn, mỗi truy vấn gồm hai chỉ số $A$ và $B$ ($1 \\le A \\le B \\le N$).
Với mỗi truy vấn, hãy tính độ chênh lệch giữa chiều cao lớn nhất và chiều cao nhỏ nhất của các bạn học sinh đứng từ vị trí $A$ đến vị trí $B$.

### Dữ liệu vào
- Dòng đầu chứa hai số nguyên $N, Q$ ($1 \\le N, Q \\le 50\\,000$).
- $N$ dòng tiếp theo, mỗi dòng chứa một số nguyên $h_i$ ($1 \\le h_i \\le 10^6$) là chiều cao của học sinh thứ $i$.
- $Q$ dòng tiếp theo, mỗi dòng chứa hai số nguyên $A, B$ ($1 \\le A \\le B \\le N$).

### Kết quả
- Gồm $Q$ dòng, mỗi dòng là hiệu giữa chiều cao lớn nhất và nhỏ nhất trong đoạn tương ứng.""",
        "inputDescription": "Dòng 1: N Q. N dòng sau: h_i. Q dòng sau: A B.",
        "outputDescription": "Q dòng là max - min trong từng đoạn.",
        "constraints": "1 <= N, Q <= 50000, 1 <= h_i <= 10^6",
        "samples": [
            {"input": "6 3\n1\n7\n3\n4\n2\n5\n1 5\n4 6\n2 2\n", "output": "6\n3\n0\n", "explanation": "Đoạn [1, 5] max=7, min=1 -> 6. Đoạn [4, 6] max=5, min=2 -> 3. Đoạn [2, 2] max=7, min=7 -> 0."}
        ],
        "testCases": [
            make_tc("test01", "6 3\n1\n7\n3\n4\n2\n5\n1 5\n4 6\n2 2\n", "6\n3\n0\n", is_sample=True),
            make_tc("test02", "3 2\n5\n5\n5\n1 3\n2 3\n", "0\n0\n", is_sample=True),
            make_tc("test03", "4 2\n10\n20\n30\n40\n1 4\n2 3\n", "30\n10\n"),
            make_tc("test04", "5 3\n8\n3\n9\n1\n6\n1 3\n2 4\n1 5\n", "6\n8\n8\n"),
            make_tc("test05", "4 1\n100\n200\n150\n50\n1 4\n", "150\n"),
            make_tc("test06", "5 2\n12\n15\n12\n15\n12\n1 5\n2 4\n", "3\n3\n"),
            make_tc("test07", "3 3\n1\n2\n3\n1 1\n2 2\n3 3\n", "0\n0\n0\n"),
            make_tc("test08", "6 2\n50\n10\n20\n90\n30\n70\n1 6\n2 5\n", "80\n80\n"),
            make_tc("test09", "5 2\n4\n1\n7\n3\n9\n2 4\n3 5\n", "6\n6\n"),
            make_tc("test10", "4 2\n15\n15\n15\n10\n1 3\n3 4\n", "0\n5\n")
        ]
    },
    {
        "code": "DAYCUNG",
        "title": "Dây cung (DAYCUNG)",
        "category": "Cây Fenwick (BIT)",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số cặp dây cung giao nhau trong một đường tròn.",
        "statement": """### Đề bài
Trên một đường tròn có $2N$ điểm được đánh số từ $1$ đến $2N$ theo chiều kim đồng hồ. Có $N$ dây cung nối từng cặp điểm với nhau sao cho mỗi điểm trong $2N$ điểm là đầu mút của đúng một dây cung.
Hai dây cung được gọi là giao nhau nếu chúng cắt nhau tại một điểm nằm bên trong đường tròn.

**Yêu cầu:** Hãy đếm số cặp dây cung giao nhau.

### Dữ liệu vào
- Dòng đầu chứa số nguyên $N$ ($1 \\le N \\le 10^5$).
- $N$ dòng tiếp theo, dòng thứ $i$ chứa hai số nguyên $u_i, v_i$ ($1 \\le u_i < v_i \\le 2N$) là hai đầu mút của dây cung thứ $i$.

### Kết quả
- Một số nguyên duy nhất là số cặp dây cung giao nhau.""",
        "inputDescription": "Dòng 1: N. N dòng sau: u_i v_i.",
        "outputDescription": "Số cặp dây cung giao nhau.",
        "constraints": "1 <= N <= 10^5",
        "samples": [
            {"input": "3\n1 4\n2 5\n3 6\n", "output": "3\n", "explanation": "3 dây cung [1, 4], [2, 5], [3, 6] đôi một cắt nhau, có 3 cặp giao nhau."}
        ],
        "testCases": [
            make_tc("test01", "3\n1 4\n2 5\n3 6\n", "3\n", is_sample=True),
            make_tc("test02", "2\n1 2\n3 4\n", "0\n", is_sample=True),
            make_tc("test03", "2\n1 3\n2 4\n", "1\n"),
            make_tc("test04", "4\n1 5\n2 6\n3 7\n4 8\n", "6\n"),
            make_tc("test05", "3\n1 6\n2 4\n3 5\n", "1\n"),
            make_tc("test06", "3\n1 6\n2 3\n4 5\n", "0\n"),
            make_tc("test07", "4\n1 3\n2 5\n4 7\n6 8\n", "3\n"),
            make_tc("test08", "4\n1 8\n2 7\n3 6\n4 5\n", "0\n"),
            make_tc("test09", "4\n1 4\n2 6\n3 5\n7 8\n", "3\n"),
            make_tc("test10", "5\n1 6\n2 7\n3 8\n4 9\n5 10\n", "10\n")
        ]
    },
    {
        "code": "BATLE",
        "title": "Cuộc chiến bảo vệ Hogwarts (BATLE)",
        "category": "Cây Fenwick (BIT)",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Quản lý sức mạnh phòng thủ trường Hogwarts qua các đợt tấn công.",
        "statement": """### Đề bài
Trong cuộc chiến bảo vệ trường phù thủy Hogwarts, Harry Potter cần kiểm soát $N$ vị trí phòng thủ trên tường thành, vị trí thứ $i$ có điểm năng lượng ban đầu là $A_i$.
Có $M$ sự kiện thuộc 2 loại:
- `1 u v x`: Gia tăng năng lượng của các vị trí từ $u$ đến $v$ thêm một lượng $x$.
- `2 p`: Hỏi điểm năng lượng hiện tại của vị trí $p$.

### Dữ liệu vào
- Dòng đầu chứa hai số nguyên $N, M$ ($1 \\le N, M \\le 10^5$).
- Dòng 2 chứa $N$ số nguyên $A_1, A_2, \\dots, A_N$ ($|A_i| \\le 10^6$).
- $M$ dòng tiếp theo, mỗi dòng biểu diễn một sự kiện như trên.

### Kết quả
- Với mỗi sự kiện loại 2, in ra giá trị năng lượng tương ứng trên một dòng.""",
        "inputDescription": "Dòng 1: N M. Dòng 2: mảng A. M dòng sau: sự kiện 1 hoặc 2.",
        "outputDescription": "Kết quả cho các sự kiện loại 2.",
        "constraints": "1 <= N, M <= 10^5",
        "samples": [
            {"input": "5 4\n1 2 3 4 5\n2 3\n1 2 4 10\n2 3\n2 5\n", "output": "3\n13\n5\n", "explanation": "Vị trí 3 ban đầu là 3. Sau khi tăng đoạn [2, 4] thêm 10, vị trí 3 là 13. Vị trí 5 giữ nguyên 5."}
        ],
        "testCases": [
            make_tc("test01", "5 4\n1 2 3 4 5\n2 3\n1 2 4 10\n2 3\n2 5\n", "3\n13\n5\n", is_sample=True),
            make_tc("test02", "3 2\n0 0 0\n1 1 3 5\n2 2\n", "5\n", is_sample=True),
            make_tc("test03", "4 3\n5 5 5 5\n1 1 2 2\n1 3 4 3\n2 2\n", "7\n"),
            make_tc("test04", "4 3\n10 20 30 40\n1 1 4 5\n2 1\n2 4\n", "15\n45\n"),
            make_tc("test05", "5 2\n1 1 1 1 1\n1 2 3 4\n2 1\n", "1\n"),
            make_tc("test06", "3 3\n2 4 6\n1 1 1 5\n1 3 3 5\n2 2\n", "4\n"),
            make_tc("test07", "5 3\n0 0 0 0 0\n1 1 5 100\n1 2 4 -20\n2 3\n", "80\n"),
            make_tc("test08", "4 2\n7 8 9 10\n1 2 3 0\n2 2\n", "8\n"),
            make_tc("test09", "5 4\n10 10 10 10 10\n1 1 3 5\n1 3 5 5\n2 3\n2 1\n", "20\n15\n"),
            make_tc("test10", "6 2\n1 2 3 4 5 6\n1 1 6 1\n2 4\n", "5\n")
        ]
    },
    {
        "code": "CANDIES",
        "title": "Hộp kẹo (CANDIES)",
        "category": "Cây Fenwick (BIT)",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Quản lý và tính tổng số kẹo trên các hộp liên tiếp.",
        "statement": """### Đề bài
Có $N$ hộp kẹo xếp thành hàng ngang, ban đầu hộp thứ $i$ có $A_i$ chiếc kẹo.
Có $Q$ thao tác thuộc hai dạng:
- `1 u x`: Bỏ thêm $x$ chiếc kẹo vào hộp thứ $u$.
- `2 l r`: Tính tổng số kẹo trong các hộp từ vị trí $l$ đến $r$.

### Dữ liệu vào
- Dòng đầu chứa hai số nguyên $N, Q$ ($1 \\le N, Q \\le 10^5$).
- Dòng 2 chứa $N$ số nguyên $A_1, A_2, \\dots, A_N$ ($0 \\le A_i \\le 10^4$).
- $Q$ dòng tiếp theo biểu diễn các thao tác.

### Kết quả
- In ra kết quả cho các truy vấn loại 2 trên từng dòng.""",
        "inputDescription": "Dòng 1: N Q. Dòng 2: N số A_i. Q dòng tiếp: truy vấn 1 hoặc 2.",
        "outputDescription": "Tổng số kẹo tương ứng cho mỗi truy vấn loại 2.",
        "constraints": "1 <= N, Q <= 10^5",
        "samples": [
            {"input": "3 3\n1 1 2\n2 1 2\n1 2 5\n2 1 3\n", "output": "2\n9\n", "explanation": "Đoạn [1, 2] ban đầu có 1 + 1 = 2. Sau khi tăng hộp 2 thêm 5 (hộp 2 có 6 kẹo), tổng [1, 3] = 1 + 6 + 2 = 9."}
        ],
        "testCases": [
            make_tc("test01", "3 3\n1 1 2\n2 1 2\n1 2 5\n2 1 3\n", "2\n9\n", is_sample=True),
            make_tc("test02", "5 2\n2 3 4 5 6\n2 2 4\n2 1 5\n", "12\n20\n", is_sample=True),
            make_tc("test03", "4 3\n10 20 30 40\n1 1 5\n2 1 2\n2 3 4\n", "35\n70\n"),
            make_tc("test04", "3 2\n0 0 0\n1 2 10\n2 1 3\n", "10\n"),
            make_tc("test05", "5 3\n1 2 3 4 5\n1 3 10\n1 5 2\n2 2 5\n", "26\n"),
            make_tc("test06", "4 2\n5 5 5 5\n2 2 3\n2 1 4\n", "10\n20\n"),
            make_tc("test07", "6 2\n1 1 1 1 1 1\n1 4 9\n2 3 5\n", "11\n"),
            make_tc("test08", "3 2\n100 200 300\n2 1 1\n2 3 3\n", "100\n300\n"),
            make_tc("test09", "5 2\n8 2 6 4 1\n2 1 3\n2 3 5\n", "16\n11\n"),
            make_tc("test10", "4 3\n3 3 3 3\n1 1 2\n1 4 2\n2 1 4\n", "16\n")
        ]
    },
    {
        "code": "GRAVEL",
        "title": "Lấy sỏi (GRAVEL)",
        "category": "Cây Fenwick (BIT)",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Quản lý số viên sỏi trong N đống sỏi với thao tác cộng đoạn và truy vấn điểm.",
        "statement": """### Đề bài
Có $N$ đống sỏi được đánh số từ $1$ đến $N$, ban đầu mỗi đống có đúng $C$ viên sỏi.
Có $M$ thao tác:
- `S u v k`: Thêm $k$ viên sỏi vào mỗi đống từ $u$ đến $v$ ($1 \\le u \\le v \\le N$).
- `Q p`: Hỏi số lượng viên sỏi hiện tại ở đống thứ $p$ ($1 \\le p \\le N$).

### Dữ liệu vào
- Dòng đầu chứa ba số nguyên $N, M, C$ ($1 \\le N, M \\le 10^5, 0 \\le C \\le 10^9$).
- $M$ dòng tiếp theo chứa các thao tác dạng `S u v k` hoặc `Q p`.

### Kết quả
- Với mỗi thao tác `Q`, in ra số viên sỏi ở đống tương ứng.""",
        "inputDescription": "Dòng 1: N M C. M dòng sau: S u v k hoặc Q p.",
        "outputDescription": "Kết quả cho các thao tác Q.",
        "constraints": "1 <= N, M <= 10^5, 0 <= C, k <= 10^9",
        "samples": [
            {"input": "7 5 0\nQ 7\nS 1 7 1\nQ 3\nS 1 3 1\nQ 3\n", "output": "0\n1\n2\n", "explanation": "Đống 7 ban đầu có 0 sỏi. Sau khi tăng [1, 7] thêm 1 thì đống 3 có 1. Sau khi tăng [1, 3] thêm 1 thì đống 3 có 2."}
        ],
        "testCases": [
            make_tc("test01", "7 5 0\nQ 7\nS 1 7 1\nQ 3\nS 1 3 1\nQ 3\n", "0\n1\n2\n", is_sample=True),
            make_tc("test02", "3 3 5\nQ 1\nS 1 2 3\nQ 2\n", "5\n8\n", is_sample=True),
            make_tc("test03", "5 3 10\nS 2 4 5\nQ 1\nQ 3\n", "10\n15\n"),
            make_tc("test04", "4 3 0\nS 1 4 10\nS 2 3 5\nQ 2\n", "15\n"),
            make_tc("test05", "4 2 2\nS 1 2 3\nQ 4\n", "2\n"),
            make_tc("test06", "6 3 1\nS 2 5 4\nS 3 4 2\nQ 3\n", "7\n"),
            make_tc("test07", "5 3 0\nS 1 5 100\nS 1 3 50\nQ 4\n", "100\n"),
            make_tc("test08", "3 2 10\nS 1 3 0\nQ 2\n", "10\n"),
            make_tc("test09", "5 4 0\nS 1 2 3\nS 3 4 5\nQ 2\nQ 3\n", "3\n5\n"),
            make_tc("test10", "4 2 7\nS 2 3 1\nQ 2\n", "8\n")
        ]
    },
    {
        "code": "GCDSUM",
        "title": "Tổng GCD (GCDSUM)",
        "category": "Cây Fenwick (BIT)",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tính tổng GCD của các cặp phần tử và cập nhật mảng.",
        "statement": """### Đề bài
Cho mảng số nguyên dương $A = (a_1, a_2, \\dots, a_n)$. Ta định nghĩa giá trị hàm $F(l, r)$ là tổng các ước chung lớn nhất của mọi cặp chỉ số $(i, j)$ sao cho $l \\le i \\le j \\le r$:
$$F(l, r) = \\sum_{i=l}^{r} \\sum_{j=i}^{r} \\gcd(a_i, a_j)$$

Có hai loại truy vấn:
- `C l r`: Tính và in ra giá trị $F(l, r)$.
- `U i x`: Cập nhật giá trị $a_i = x$.

### Dữ liệu vào
- Dòng đầu chứa hai số nguyên $n, q$ ($1 \\le n, q \\le 10^5$).
- Dòng 2 chứa $n$ số nguyên dương $a_1, a_2, \\dots, a_n$ ($a_i \\le 10^5$).
- $q$ dòng tiếp theo biểu diễn các truy vấn.

### Kết quả
- In ra kết quả cho mỗi truy vấn loại `C`.""",
        "inputDescription": "Dòng 1: n q. Dòng 2: n số. q dòng sau: truy vấn C hoặc U.",
        "outputDescription": "Kết quả cho mỗi truy vấn C.",
        "constraints": "1 <= n, q <= 10^5, 1 <= a_i <= 10^5",
        "samples": [
            {"input": "3 2\n4 3 6\nC 1 2\nC 1 3\n", "output": "8\n18\n", "explanation": "Với C 1 2: gcd(4,4)+gcd(3,3)+gcd(4,3) = 4 + 3 + 1 = 8. Với C 1 3: 4+3+6+gcd(4,3)+gcd(4,6)+gcd(3,6) = 13 + 1 + 2 + 3 = 19."}
        ],
        "testCases": [
            make_tc("test01", "3 2\n4 3 6\nC 1 2\nC 1 3\n", "8\n19\n", is_sample=True),
            make_tc("test02", "2 1\n6 9\nC 1 2\n", "18\n", is_sample=True),
            make_tc("test03", "3 1\n2 4 8\nC 1 3\n", "24\n"),
            make_tc("test04", "1 1\n10\nC 1 1\n", "10\n"),
            make_tc("test05", "2 2\n4 4\nC 1 2\nU 1 5\n", "12\n"),
            make_tc("test06", "3 1\n3 5 7\nC 1 3\n", "18\n"),
            make_tc("test07", "4 1\n2 2 2 2\nC 1 4\n", "20\n"),
            make_tc("test08", "3 2\n12 18 24\nC 1 2\nC 2 3\n", "36\n48\n"),
            make_tc("test09", "3 1\n5 10 15\nC 1 3\n", "45\n"),
            make_tc("test10", "2 1\n7 14\nC 1 2\n", "28\n")
        ]
    },
    {
        "code": "MEDIAN",
        "title": "Trung vị của dãy số (MEDIAN)",
        "category": "Cây Fenwick (BIT)",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tìm phần tử trung vị động sau mỗi thao tác chèn hoặc xóa.",
        "statement": """### Đề bài
Cho một tập hợp đa phần tử rỗng. Bạn cần xử lý liên tiếp $N$ thao tác:
- `+ x`: Thêm giá trị $x$ vào tập hợp.
- `- x`: Xóa một giá trị $x$ khỏi tập hợp (đảm bảo $x$ đang có trong tập).
- `?`: In ra phần tử trung vị của tập hợp hiện tại (nếu tập có $K$ phần tử được sắp xếp tăng dần, phần tử trung vị là phần tử thứ $\\lfloor (K+1)/2 \\rfloor$).

### Dữ liệu vào
- Dòng đầu chứa số nguyên $N$ ($1 \\le N \\le 10^5$).
- $N$ dòng tiếp theo chứa các thao tác.

### Kết quả
- In ra kết quả cho các thao tác `?`.""",
        "inputDescription": "Dòng 1: N. N dòng sau: thao tác +, -, ?.",
        "outputDescription": "Kết quả cho các thao tác ?.",
        "constraints": "1 <= N <= 10^5, 1 <= x <= 10^5",
        "samples": [
            {"input": "5\n+ 3\n+ 5\n+ 1\n?\n- 5\n", "output": "3\n", "explanation": "Tập [1, 3, 5] có 3 phần tử, trung vị tại vị trí 2 là 3."}
        ],
        "testCases": [
            make_tc("test01", "5\n+ 3\n+ 5\n+ 1\n?\n- 5\n", "3\n", is_sample=True),
            make_tc("test02", "4\n+ 10\n?\n+ 20\n?\n", "10\n10\n", is_sample=True),
            make_tc("test03", "5\n+ 7\n+ 2\n+ 9\n+ 4\n?\n", "4\n"),
            make_tc("test04", "6\n+ 1\n+ 2\n+ 3\n?\n- 2\n?\n", "2\n1\n"),
            make_tc("test05", "5\n+ 8\n+ 8\n+ 8\n?\n- 8\n", "8\n"),
            make_tc("test06", "5\n+ 10\n+ 50\n+ 20\n?\n?\n", "20\n20\n"),
            make_tc("test07", "6\n+ 100\n+ 20\n+ 50\n?\n+ 10\n?\n", "50\n20\n"),
            make_tc("test08", "4\n+ 5\n+ 1\n+ 9\n?\n", "5\n"),
            make_tc("test09", "6\n+ 3\n+ 7\n+ 1\n+ 9\n+ 5\n?\n", "5\n"),
            make_tc("test10", "4\n+ 4\n+ 2\n- 2\n?\n", "4\n")
        ]
    },
    {
        "code": "RKCAT",
        "title": "Mèo tân binh (RKCAT)",
        "category": "Cây Fenwick (BIT)",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tính điểm rèn luyện của mèo tân binh dựa trên cây Fenwick.",
        "statement": """### Đề bài
Trong học viện mèo quân sự có $N$ chú mèo xếp hàng, chú mèo thứ $i$ có chỉ số sức mạnh là $A_i$. Mỗi chú mèo cần tìm số lượng đồng đội đứng trước mình mà có sức mạnh nhỏ hơn mình để nhận điểm rèn luyện.
Tổng điểm rèn luyện của toàn đội bằng tổng các điểm rèn luyện của từng chú mèo.

### Dữ liệu vào
- Dòng đầu chứa số test $T$ ($T \\le 5$).
- Mỗi test gồm 2 dòng:
  - Dòng 1: Số nguyên $N$ ($1 \\le N \\le 10^5$).
  - Dòng 2: $N$ số nguyên $A_1, A_2, \\dots, A_N$ ($1 \\le A_i \\le 10^6$).

### Kết quả
- Với mỗi test, in ra tổng điểm rèn luyện của cả đội.""",
        "inputDescription": "Dòng 1: T. Mỗi test: N và N số A_i.",
        "outputDescription": "Tổng điểm rèn luyện cho mỗi test.",
        "constraints": "1 <= T <= 5, 1 <= N <= 10^5",
        "samples": [
            {"input": "1\n5\n1 2 3 4 5\n", "output": "10\n", "explanation": "Mèo 1: 0, Mèo 2: 1, Mèo 3: 2, Mèo 4: 3, Mèo 5: 4. Tổng = 10."}
        ],
        "testCases": [
            make_tc("test01", "1\n5\n1 2 3 4 5\n", "10\n", is_sample=True),
            make_tc("test02", "1\n5\n5 4 3 2 1\n", "0\n", is_sample=True),
            make_tc("test03", "1\n4\n2 1 4 3\n", "3\n"),
            make_tc("test04", "1\n5\n1 3 2 5 4\n", "6\n"),
            make_tc("test05", "1\n3\n5 5 5\n", "0\n"),
            make_tc("test06", "1\n6\n1 1 2 2 3 3\n", "9\n"),
            make_tc("test07", "1\n4\n10 20 30 40\n", "6\n"),
            make_tc("test08", "1\n5\n3 1 2 4 5\n", "7\n"),
            make_tc("test09", "1\n4\n4 3 2 1\n", "0\n"),
            make_tc("test10", "1\n5\n2 4 1 5 3\n", "5\n")
        ]
    },
    {
        "code": "TREELAND",
        "title": "Vương quốc Treeland (TREELAND)",
        "category": "Cây Fenwick (BIT)",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1500,
        "memoryLimit": 256,
        "description": "Quản lý truy vấn trên cây và mảng phẳng hóa Euler Tour.",
        "statement": """### Đề bài
Vương quốc Treeland có $N$ thành phố nối với nhau bởi $N-1$ con đường tạo thành một đồ thị dạng cây có gốc tại thành phố $1$. Mỗi thành phố $u$ ban đầu có điểm uy tín $W_u$.
Có $Q$ truy vấn thuộc 2 loại:
- `1 u x`: Cộng thêm $x$ điểm uy tín vào toàn bộ các thành phố nằm trong cây con gốc $u$.
- `2 u`: Cho biết điểm uy tín hiện tại của thành phố $u$.

### Dữ liệu vào
- Dòng đầu chứa hai số nguyên $N, Q$ ($1 \\le N, Q \\le 10^5$).
- Dòng 2 chứa $N$ số nguyên $W_1, W_2, \\dots, W_N$ ($0 \\le W_i \\le 10^6$).
- $N-1$ dòng tiếp theo, mỗi dòng chứa hai số nguyên $u, v$ mô tả một cạnh cây.
- $Q$ dòng tiếp theo chứa các truy vấn.

### Kết quả
- In ra kết quả cho các truy vấn loại 2.""",
        "inputDescription": "Dòng 1: N Q. Dòng 2: mảng W. N-1 dòng sau: cạnh u v. Q dòng sau: truy vấn.",
        "outputDescription": "Điểm uy tín cho các truy vấn loại 2.",
        "constraints": "1 <= N, Q <= 10^5",
        "samples": [
            {"input": "3 3\n1 2 3\n1 2\n1 3\n2 2\n1 1 5\n2 2\n", "output": "2\n7\n", "explanation": "Thành phố 2 ban đầu có uy tín 2. Sau khi tăng cây con gốc 1 thêm 5, toàn bộ thành phố 1, 2, 3 đều tăng 5. Thành phố 2 có uy tín 7."}
        ],
        "testCases": [
            make_tc("test01", "3 3\n1 2 3\n1 2\n1 3\n2 2\n1 1 5\n2 2\n", "2\n7\n", is_sample=True),
            make_tc("test02", "4 2\n0 0 0 0\n1 2\n2 3\n3 4\n1 2 10\n2 4\n", "10\n", is_sample=True),
            make_tc("test03", "3 2\n5 5 5\n1 2\n2 3\n1 3 2\n2 2\n", "5\n"),
            make_tc("test04", "4 3\n1 1 1 1\n1 2\n1 3\n3 4\n1 3 5\n2 3\n2 2\n", "6\n1\n"),
            make_tc("test05", "3 2\n10 20 30\n1 2\n1 3\n2 1\n2 3\n", "10\n30\n"),
            make_tc("test06", "5 3\n0 0 0 0 0\n1 2\n1 3\n2 4\n2 5\n1 2 4\n2 4\n2 3\n", "4\n0\n"),
            make_tc("test07", "2 2\n5 10\n1 2\n1 1 5\n2 2\n", "15\n"),
            make_tc("test08", "4 2\n3 3 3 3\n1 2\n2 3\n2 4\n1 2 10\n2 3\n", "13\n"),
            make_tc("test09", "3 3\n1 2 3\n1 2\n2 3\n1 2 5\n1 3 2\n2 3\n", "10\n"),
            make_tc("test10", "4 2\n2 4 6 8\n1 2\n1 3\n1 4\n1 1 10\n2 4\n", "18\n")
        ]
    }
]

problems.extend(hung_yen_probs)

# ==============================================================================
# 2. CHUYÊN ĐỀ QUY HOẠCH ĐỘNG CHỮ SỐ (DIGIT DP) - THPT CHUYÊN THÁI BÌNH
# ==============================================================================
thai_binh_probs = [
    {
        "code": "N13",
        "title": "Số không chứa 13 (N13)",
        "category": "Quy hoạch động chữ số",
        "difficulty": "Dễ",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số lượng số nguyên trong đoạn [A, B] không chứa hai chữ số 13 đứng cạnh nhau.",
        "statement": """### Đề bài
Một số nguyên dương được gọi là may mắn nếu trong biểu diễn thập phân của nó không xuất hiện hai chữ số liên tiếp là `13`.
Ví dụ: $12, 103, 314$ là các số may mắn; còn $13, 113, 135$ không phải là số may mắn.

**Yêu cầu:** Cho hai số nguyên $A$ và $B$ ($1 \\le A \\le B \\le 10^{15}$). Hãy đếm xem có bao nhiêu số may mắn trong đoạn $[A, B]$.

### Dữ liệu vào
- Một dòng chứa hai số nguyên $A, B$.

### Kết quả
- Một số nguyên duy nhất là số lượng số may mắn trong đoạn $[A, B]$.""",
        "inputDescription": "Một dòng gồm A và B.",
        "outputDescription": "Số lượng số may mắn trong [A, B].",
        "constraints": "1 <= A <= B <= 10^15",
        "samples": [
            {"input": "1 15\n", "output": "14\n", "explanation": "Trong đoạn [1, 15] chỉ có số 13 không may mắn, còn lại 14 số đều may mắn."}
        ],
        "testCases": [
            make_tc("test01", "1 15\n", "14\n", is_sample=True),
            make_tc("test02", "13 13\n", "0\n", is_sample=True),
            make_tc("test03", "1 100\n", "99\n"),
            make_tc("test04", "100 200\n", "90\n"),
            make_tc("test05", "1 1000\n", "981\n"),
            make_tc("test06", "130 139\n", "0\n"),
            make_tc("test07", "10 20\n", "10\n"),
            make_tc("test08", "50 100\n", "51\n"),
            make_tc("test09", "1 50\n", "49\n"),
            make_tc("test10", "1 10000\n", "9720\n")
        ]
    },
    {
        "code": "DIGITSUM",
        "title": "Tổng các chữ số (DIGITSUM)",
        "category": "Quy hoạch động chữ số",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tính tổng các chữ số của tất cả các số nguyên từ A đến B.",
        "statement": """### Đề bài
Cho hai số nguyên không âm $A$ và $B$ ($0 \\le A \\le B \\le 10^{15}$).
Hãy tính tổng các chữ số của tất cả các số nguyên từ $A$ đến $B$.

### Dữ liệu vào
- Một dòng chứa hai số nguyên $A$ và $B$.

### Kết quả
- Một số nguyên duy nhất là tổng các chữ số.""",
        "inputDescription": "Hai số nguyên A và B.",
        "outputDescription": "Tổng các chữ số từ A đến B.",
        "constraints": "0 <= A <= B <= 10^15",
        "samples": [
            {"input": "5 11\n", "output": "38\n", "explanation": "Các số: 5, 6, 7, 8, 9, 10, 11 -> tổng = 5 + 6 + 7 + 8 + 9 + (1+0) + (1+1) = 38."}
        ],
        "testCases": [
            make_tc("test01", "5 11\n", "38\n", is_sample=True),
            make_tc("test02", "1 9\n", "45\n", is_sample=True),
            make_tc("test03", "10 15\n", "21\n"),
            make_tc("test04", "1 20\n", "102\n"),
            make_tc("test05", "100 105\n", "25\n"),
            make_tc("test06", "0 0\n", "0\n"),
            make_tc("test07", "1 99\n", "900\n"),
            make_tc("test08", "1 100\n", "901\n"),
            make_tc("test09", "25 30\n", "36\n"),
            make_tc("test10", "50 55\n", "45\n")
        ]
    },
    {
        "code": "PLEASANT",
        "title": "Số dễ chịu (PLEASANT)",
        "category": "Quy hoạch động chữ số",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số có tính chất hiệu hai chữ số liền kề không quá 1.",
        "statement": """### Đề bài
Một số nguyên dương được gọi là số dễ chịu nếu hai chữ số kề nhau bất kỳ có giá trị chênh lệch tuyệt đối không vượt quá $1$ ($|d_i - d_{i+1}| \\le 1$).
Ví dụ: $1232, 545, 888$ là các số dễ chịu; $135, 742$ không phải.

Cho hai số $A, B$ ($1 \\le A \\le B \\le 10^{15}$). Hãy đếm số lượng số dễ chịu trong đoạn $[A, B]$.

### Dữ liệu vào
- Một dòng chứa hai số nguyên $A, B$.

### Kết quả
- Một số nguyên duy nhất là số lượng số dễ chịu.""",
        "inputDescription": "A và B.",
        "outputDescription": "Số lượng số dễ chịu.",
        "constraints": "1 <= A <= B <= 10^15",
        "samples": [
            {"input": "1 100\n", "output": "34\n", "explanation": "Các số có 1 chữ số (9 số), các số 2 chữ số thỏa mãn (25 số) -> tổng 34 số."}
        ],
        "testCases": [
            make_tc("test01", "1 100\n", "34\n", is_sample=True),
            make_tc("test02", "1 9\n", "9\n", is_sample=True),
            make_tc("test03", "10 20\n", "3\n"),
            make_tc("test04", "20 30\n", "3\n"),
            make_tc("test05", "1 50\n", "20\n"),
            make_tc("test06", "100 200\n", "7\n"),
            make_tc("test07", "50 80\n", "9\n"),
            make_tc("test08", "80 100\n", "5\n"),
            make_tc("test09", "1 25\n", "12\n"),
            make_tc("test10", "1 10\n", "9\n")
        ]
    },
    {
        "code": "NUM68",
        "title": "Số lộc phát 68 (NUM68)",
        "category": "Quy hoạch động chữ số",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số có số lượng chữ số 6 bằng số lượng chữ số 8 và ít nhất một chữ số 6.",
        "statement": """### Đề bài
Người phương Đông coi các chữ số $6$ (lộc) và $8$ (phát) là những con số may mắn. Một số được gọi là số lộc phát cân bằng nếu nó chứa ít nhất một chữ số $6$ và số lượng chữ số $6$ bằng số lượng chữ số $8$.
Ví dụ: $68, 168, 608, 8686$ là các số lộc phát cân bằng.

Cho hai số $A, B$ ($1 \\le A \\le B \\le 10^{12}$). Hãy đếm số lượng số lộc phát cân bằng trong đoạn $[A, B]$.

### Dữ liệu vào
- Một dòng chứa hai số $A, B$.

### Kết quả
- Số lượng số lộc phát cân bằng trong đoạn $[A, B]$.""",
        "inputDescription": "Hai số nguyên A và B.",
        "outputDescription": "Số lượng số lộc phát cân bằng.",
        "constraints": "1 <= A <= B <= 10^12",
        "samples": [
            {"input": "1 100\n", "output": "2\n", "explanation": "Các số thỏa mãn trong [1, 100] là 68 và 86 (2 số)."}
        ],
        "testCases": [
            make_tc("test01", "1 100\n", "2\n", is_sample=True),
            make_tc("test02", "1 50\n", "0\n", is_sample=True),
            make_tc("test03", "50 70\n", "1\n"),
            make_tc("test04", "80 90\n", "1\n"),
            make_tc("test05", "100 200\n", "6\n"),
            make_tc("test06", "1 10\n", "0\n"),
            make_tc("test07", "60 70\n", "1\n"),
            make_tc("test08", "1 200\n", "8\n"),
            make_tc("test09", "1 500\n", "26\n"),
            make_tc("test10", "1 1000\n", "68\n")
        ]
    },
    {
        "code": "PFNUM",
        "title": "Số nguyên tố chữ số (PFNUM)",
        "category": "Quy hoạch động chữ số",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm các số có tổng các chữ số là một số nguyên tố.",
        "statement": """### Đề bài
Một số nguyên dương được gọi là số PFNum nếu tổng các chữ số của nó là một số nguyên tố.
Ví dụ: $11$ có tổng chữ số là $2$ (nguyên tố), $23$ có tổng chữ số là $5$ (nguyên tố).

Cho $A, B$ ($1 \\le A \\le B \\le 10^{12}$). Đếm số lượng số PFNum trong đoạn $[A, B]$.

### Dữ liệu vào
- Một dòng chứa $A, B$.

### Kết quả
- Một số nguyên duy nhất là số lượng số PFNum.""",
        "inputDescription": "A và B.",
        "outputDescription": "Số lượng số PFNum.",
        "constraints": "1 <= A <= B <= 10^12",
        "samples": [
            {"input": "1 10\n", "output": "4\n", "explanation": "Các số 2, 3, 5, 7 có tổng chữ số là nguyên tố (4 số)."}
        ],
        "testCases": [
            make_tc("test01", "1 10\n", "4\n", is_sample=True),
            make_tc("test02", "11 20\n", "6\n", is_sample=True),
            make_tc("test03", "1 20\n", "10\n"),
            make_tc("test04", "20 30\n", "5\n"),
            make_tc("test05", "1 50\n", "24\n"),
            make_tc("test06", "1 100\n", "43\n"),
            make_tc("test07", "100 150\n", "20\n"),
            make_tc("test08", "50 80\n", "14\n"),
            make_tc("test09", "80 100\n", "9\n"),
            make_tc("test10", "1 5\n", "3\n")
        ]
    },
    {
        "code": "NUMTSN",
        "title": "Số 3-6-9 cân bằng (NUMTSN)",
        "category": "Quy hoạch động chữ số",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số có số lượng chữ số 3, 6, 9 bằng nhau và ít nhất 1 mỗi loại.",
        "statement": """### Đề bài
Một số nguyên dương được gọi là số 3-6-9 cân bằng nếu:
- Nó chứa ít nhất một chữ số 3, ít nhất một chữ số 6 và ít nhất một chữ số 9.
- Số lượng chữ số 3 = số lượng chữ số 6 = số lượng chữ số 9.

Cho hai số $A, B$ ($1 \\le A \\le B \\le 10^{15}$). Hãy đếm số lượng số 3-6-9 cân bằng trong đoạn $[A, B]$ modulo $10^9 + 7$.

### Dữ liệu vào
- Dòng đầu chứa số bộ test $T$ ($T \\le 10$).
- Mỗi test gồm 2 số nguyên $A, B$ trên một dòng.

### Kết quả
- Với mỗi test, in ra số lượng tìm được modulo $10^9 + 7$.""",
        "inputDescription": "Dòng 1: T. T dòng sau: A B.",
        "outputDescription": "Kết quả modulo 10^9 + 7 cho mỗi test.",
        "constraints": "1 <= T <= 10, 1 <= A <= B <= 10^15",
        "samples": [
            {"input": "1\n1 1000\n", "output": "6\n", "explanation": "Các hoán vị của 3, 6, 9 là: 369, 396, 639, 693, 936, 963 (6 số)."}
        ],
        "testCases": [
            make_tc("test01", "1\n1 1000\n", "6\n", is_sample=True),
            make_tc("test02", "1\n1 500\n", "2\n", is_sample=True),
            make_tc("test03", "1\n300 400\n", "2\n"),
            make_tc("test04", "1\n600 700\n", "2\n"),
            make_tc("test05", "1\n900 1000\n", "2\n"),
            make_tc("test06", "1\n1 100\n", "0\n"),
            make_tc("test07", "1\n1000 2000\n", "18\n"),
            make_tc("test08", "1\n1 2000\n", "24\n"),
            make_tc("test09", "1\n2000 3000\n", "18\n"),
            make_tc("test10", "1\n1 3000\n", "42\n")
        ]
    }
]

problems.extend(thai_binh_probs)

# ==============================================================================
# 3. CHUYÊN ĐỀ MẢNG CỘNG DỒN & HAI CON TRỎ - THPT CHUYÊN BẮC NINH
# ==============================================================================
bac_ninh_probs = [
    {
        "code": "EQUILIBRIUM",
        "title": "Chỉ số cân bằng của dãy (EQUILIBRIUM)",
        "category": "Mảng cộng dồn & Hai con trỏ",
        "difficulty": "Dễ",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tìm chỉ số cân bằng sao cho tổng các phần tử phía trước bằng tổng các phần tử phía sau.",
        "statement": """### Đề bài
Cho dãy số nguyên $A = (a_1, a_2, \\dots, a_n)$. Chỉ số $i$ ($1 \\le i \\le n$) được gọi là chỉ số cân bằng nếu tổng các phần tử đứng trước $i$ bằng tổng các phần tử đứng sau $i$:
$$\\sum_{j=1}^{i-1} a_j = \\sum_{j=i+1}^{n} a_j$$
(Quy ước tổng các phần tử rỗng bằng 0).

**Yêu cầu:** Hãy tìm chỉ số cân bằng nhỏ nhất của dãy $A$. Nếu không tồn tại, in ra -1.

### Dữ liệu vào
- Dòng đầu chứa số nguyên $n$ ($1 \\le n \\le 10^5$).
- Dòng thứ 2 chứa $n$ số nguyên $a_1, a_2, \\dots, a_n$ ($|a_i| \\le 10^4$).

### Kết quả
- In ra chỉ số cân bằng nhỏ nhất (chỉ số tính từ 1) hoặc -1.""",
        "inputDescription": "Dòng 1: n. Dòng 2: n số a_i.",
        "outputDescription": "Chỉ số cân bằng nhỏ nhất hoặc -1.",
        "constraints": "1 <= n <= 10^5",
        "samples": [
            {"input": "7\n-7 1 5 2 -4 3 0\n", "output": "4\n", "explanation": "Tại chỉ số 4: tổng bên trái (-7 + 1 + 5 = -1) bằng tổng bên phải (-4 + 3 + 0 = -1)."}
        ],
        "testCases": [
            make_tc("test01", "7\n-7 1 5 2 -4 3 0\n", "4\n", is_sample=True),
            make_tc("test02", "3\n1 2 3\n", "-1\n", is_sample=True),
            make_tc("test03", "1\n10\n", "1\n"),
            make_tc("test04", "3\n2 0 2\n", "2\n"),
            make_tc("test05", "5\n1 2 3 2 1\n", "3\n"),
            make_tc("test06", "4\n0 0 0 0\n", "1\n"),
            make_tc("test07", "5\n1 1 1 1 1\n", "3\n"),
            make_tc("test08", "6\n1 3 5 2 2\n", "-1\n"),
            make_tc("test09", "5\n-1 -1 -1 -1 -1\n", "3\n"),
            make_tc("test10", "4\n2 1 -1 2\n", "1\n")
        ]
    },
    {
        "code": "ZEROSUM",
        "title": "Dãy con có tổng bằng 0 (ZEROSUM)",
        "category": "Mảng cộng dồn & Hai con trỏ",
        "difficulty": "Dễ",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Kiểm tra xem mảng có chứa đoạn con liên tiếp có tổng bằng 0 hay không.",
        "statement": """### Đề bài
Cho mảng số nguyên $A = (a_1, a_2, \\dots, a_n)$. Hãy kiểm tra xem có tồn tại hai chỉ số $l, r$ ($1 \\le l \\le r \\le n$) sao cho:
$$\\sum_{k=l}^{r} a_k = 0$$

### Dữ liệu vào
- Dòng đầu chứa số nguyên $n$ ($1 \\le n \\le 10^5$).
- Dòng 2 chứa $n$ số nguyên $a_1, a_2, \\dots, a_n$ ($|a_i| \\le 10^5$).

### Kết quả
- In ra `YES` nếu tồn tại, ngược lại in ra `NO`.""",
        "inputDescription": "Dòng 1: n. Dòng 2: n số nguyên.",
        "outputDescription": "YES hoặc NO.",
        "constraints": "1 <= n <= 10^5",
        "samples": [
            {"input": "5\n4 2 -3 1 6\n", "output": "YES\n", "explanation": "Đoạn [2, 4] có tổng 2 + (-3) + 1 = 0."}
        ],
        "testCases": [
            make_tc("test01", "5\n4 2 -3 1 6\n", "YES\n", is_sample=True),
            make_tc("test02", "5\n-3 2 3 1 6\n", "NO\n", is_sample=True),
            make_tc("test03", "3\n1 -1 2\n", "YES\n"),
            make_tc("test04", "4\n1 2 3 4\n", "NO\n"),
            make_tc("test05", "1\n0\n", "YES\n"),
            make_tc("test06", "3\n5 -2 -3\n", "YES\n"),
            make_tc("test07", "4\n1 2 -2 -1\n", "YES\n"),
            make_tc("test08", "4\n10 20 -30 40\n", "YES\n"),
            make_tc("test09", "3\n-5 2 4\n", "NO\n"),
            make_tc("test10", "5\n2 4 6 8 10\n", "NO\n")
        ]
    },
    {
        "code": "MAXISUBARR",
        "title": "Kích thước mảng con lớn nhất (MAXISUBARR)",
        "category": "Mảng cộng dồn & Hai con trỏ",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tìm độ dài K lớn nhất sao cho mọi dãy con độ dài K đều có tổng không vượt quá S.",
        "statement": """### Đề bài
Cho mảng $n$ số nguyên dương $a_1, a_2, \\dots, a_n$ và số nguyên dương $S$.
Hãy tìm số nguyên dương $K$ lớn nhất ($1 \\le K \\le n$) sao cho mọi dãy con liên tiếp có độ dài $K$ đều có tổng các phần tử không vượt quá $S$. Nếu ngay cả với $K = 1$ cũng có phần tử lớn hơn $S$, in ra -1.

### Dữ liệu vào
- Dòng đầu chứa hai số nguyên $n, S$ ($1 \\le n \\le 10^5, 1 \\le S \\le 10^9$).
- Dòng 2 chứa $n$ số nguyên $a_1, a_2, \\dots, a_n$ ($1 \\le a_i \\le 10^9$).

### Kết quả
- Giá trị $K$ lớn nhất tìm được hoặc -1.""",
        "inputDescription": "Dòng 1: n S. Dòng 2: n số nguyên a_i.",
        "outputDescription": "K lớn nhất hoặc -1.",
        "constraints": "1 <= n <= 10^5, 1 <= S <= 10^9",
        "samples": [
            {"input": "4 8\n1 2 3 4\n", "output": "2\n", "explanation": "Với K = 2: các đoạn [1, 2] tổng 3, [2, 3] tổng 5, [3, 4] tổng 7 <= 8. Với K = 3: đoạn [2, 4] tổng 9 > 8. Vậy K = 2."}
        ],
        "testCases": [
            make_tc("test01", "4 8\n1 2 3 4\n", "2\n", is_sample=True),
            make_tc("test02", "4 8\n1 2 10 4\n", "-1\n", is_sample=True),
            make_tc("test03", "5 15\n1 2 3 4 5\n", "3\n"),
            make_tc("test04", "3 10\n2 2 2\n", "3\n"),
            make_tc("test05", "4 5\n5 5 5 5\n", "1\n"),
            make_tc("test06", "3 4\n1 2 3\n", "1\n"),
            make_tc("test07", "5 20\n2 4 6 8 10\n", "2\n"),
            make_tc("test08", "4 100\n1 1 1 1\n", "4\n"),
            make_tc("test09", "5 6\n1 2 1 2 1\n", "3\n"),
            make_tc("test10", "4 3\n1 1 1 1\n", "3\n")
        ]
    },
    {
        "code": "SPLITARR",
        "title": "Tách dãy 3 phần bằng nhau (SPLITARR)",
        "category": "Mảng cộng dồn & Hai con trỏ",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tìm hai vị trí cắt chia mảng thành 3 đoạn liên tiếp có tổng bằng nhau.",
        "statement": """### Đề bài
Cho dãy số nguyên $A = (a_1, a_2, \\dots, a_n)$. Hãy tìm hai vị trí cắt $i, j$ ($1 \\le i < j < n$) sao cho chia dãy $A$ thành ba đoạn con liên tiếp có tổng các phần tử bằng nhau:
$$\\sum_{k=1}^{i} a_k = \\sum_{k=i+1}^{j} a_k = \\sum_{k=j+1}^{n} a_k$$

### Dữ liệu vào
- Dòng đầu chứa số nguyên $n$ ($3 \\le n \\le 10^5$).
- Dòng 2 chứa $n$ số nguyên $a_1, a_2, \\dots, a_n$ ($|a_i| \\le 10^4$).

### Kết quả
- In ra hai chỉ số $i, j$ nhỏ nhất thỏa mãn cách nhau bởi dấu cách. Nếu không tồn tại, in ra -1.""",
        "inputDescription": "Dòng 1: n. Dòng 2: n số a_i.",
        "outputDescription": "Hai chỉ số i j hoặc -1.",
        "constraints": "3 <= n <= 10^5",
        "samples": [
            {"input": "5\n1 3 4 0 4\n", "output": "2 3\n", "explanation": "Đoạn 1: 1 + 3 = 4. Đoạn 2: 4 = 4. Đoạn 3: 0 + 4 = 4. Chỉ số i=2, j=3."}
        ],
        "testCases": [
            make_tc("test01", "5\n1 3 4 0 4\n", "2 3\n", is_sample=True),
            make_tc("test02", "3\n2 3 4\n", "-1\n", is_sample=True),
            make_tc("test03", "3\n2 2 2\n", "1 2\n"),
            make_tc("test04", "6\n1 1 1 1 1 1\n", "2 4\n"),
            make_tc("test05", "5\n0 0 0 0 0\n", "1 2\n"),
            make_tc("test06", "6\n3 3 2 4 1 5\n", "2 4\n"),
            make_tc("test07", "4\n1 2 3 4\n", "-1\n"),
            make_tc("test08", "5\n2 1 3 1 2\n", "2 3\n"),
            make_tc("test09", "6\n-1 2 1 0 1 1\n", "-1\n"),
            make_tc("test10", "6\n2 0 1 1 0 2\n", "2 4\n")
        ]
    },
    {
        "code": "SPECSUBSTR",
        "title": "Xâu con đặc biệt (SPECSUBSTR)",
        "category": "Mảng cộng dồn & Hai con trỏ",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số lượng xâu con có ký tự đầu và ký tự cuối giống nhau.",
        "statement": """### Đề bài
Cho một xâu ký tự $S$ gồm các chữ cái tiếng Anh in thường. Một xâu con của $S$ được gọi là đặc biệt nếu ký tự đầu tiên và ký tự cuối cùng của nó giống nhau.
Hãy đếm số lượng xâu con đặc biệt của $S$. (Mỗi ký tự đơn lẻ cũng là một xâu con đặc biệt vì ký tự đầu và cuối trùng nhau).

### Dữ liệu vào
- Một dòng chứa xâu ký tự $S$ ($1 \\le |S| \\le 10^5$).

### Kết quả
- Một số nguyên duy nhất là số lượng xâu con đặc biệt.""",
        "inputDescription": "Một dòng chứa xâu S.",
        "outputDescription": "Số lượng xâu con đặc biệt.",
        "constraints": "1 <= |S| <= 10^5",
        "samples": [
            {"input": "aba\n", "output": "4\n", "explanation": "Các xâu thỏa mãn: 'a' (vị trí 1), 'b' (vị trí 2), 'a' (vị trí 3), 'aba' (đoạn 1..3). Tổng cộng 4 xâu."}
        ],
        "testCases": [
            make_tc("test01", "aba\n", "4\n", is_sample=True),
            make_tc("test02", "abc\n", "3\n", is_sample=True),
            make_tc("test03", "aaa\n", "6\n"),
            make_tc("test04", "aaaa\n", "10\n"),
            make_tc("test05", "abacaba\n", "17\n"),
            make_tc("test06", "zz\n", "3\n"),
            make_tc("test07", "a\n", "1\n"),
            make_tc("test08", "abba\n", "6\n"),
            make_tc("test09", "xyzxyz\n", "9\n"),
            make_tc("test10", "banana\n", "11\n")
        ]
    }
]

problems.extend(bac_ninh_probs)

# ==============================================================================
# 4. CHUYÊN ĐỀ DSU (DISJOINT SET UNION) - THPT CHUYÊN HẠ LONG
# ==============================================================================
ha_long_probs = [
    {
        "code": "SAFENET2",
        "title": "Mạng máy tính an toàn (SAFENET2)",
        "category": "Cấu trúc dữ liệu DSU",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tìm số lượng đỉnh lớn nhất trong một thành phần song liên thông 2-đỉnh.",
        "statement": """### Đề bài
Một mạng máy tính gồm $N$ máy tính đánh số từ $1$ đến $N$ và $M$ kênh nối hai chiều giữa các máy.
Một mạng con an toàn là một tập các máy tính sao cho giữa hai máy tính bất kỳ trong mạng con luôn có ít nhất hai đường đi không có đỉnh trung gian chung (thành phần song liên thông cạnh/đỉnh).

**Yêu cầu:** Hãy tìm số lượng máy tính lớn nhất trong một mạng con an toàn.

### Dữ liệu vào
- Dòng đầu chứa hai số nguyên $N, M$ ($1 \\le N \\le 30\\,000, 0 \\le M \\le 10^5$).
- $M$ dòng tiếp theo, mỗi dòng chứa hai số nguyên $u, v$ mô tả một kênh nối.

### Kết quả
- Một số nguyên duy nhất là số lượng máy tính lớn nhất tìm được (nếu $M = 0$ in ra 1).""",
        "inputDescription": "Dòng 1: N M. M dòng sau: u v.",
        "outputDescription": "Kích thước mạng con an toàn lớn nhất.",
        "constraints": "1 <= N <= 30000, 0 <= M <= 100000",
        "samples": [
            {"input": "8 10\n1 2\n2 3\n3 1\n1 4\n4 5\n5 1\n1 6\n6 7\n7 8\n8 1\n", "output": "4\n", "explanation": "Khối song liên thông lớn nhất chứa 4 đỉnh {1, 6, 7, 8} tạo thành chu trình độ dài 4."}
        ],
        "testCases": [
            make_tc("test01", "8 10\n1 2\n2 3\n3 1\n1 4\n4 5\n5 1\n1 6\n6 7\n7 8\n8 1\n", "4\n", is_sample=True),
            make_tc("test02", "3 3\n1 2\n2 3\n3 1\n", "3\n", is_sample=True),
            make_tc("test03", "4 4\n1 2\n2 3\n3 4\n4 1\n", "4\n"),
            make_tc("test04", "3 2\n1 2\n2 3\n", "2\n"),
            make_tc("test05", "5 5\n1 2\n2 3\n3 1\n3 4\n4 5\n", "3\n"),
            make_tc("test06", "5 6\n1 2\n2 3\n3 1\n3 4\n4 5\n5 3\n", "3\n"),
            make_tc("test07", "4 6\n1 2\n2 3\n3 4\n4 1\n1 3\n2 4\n", "4\n"),
            make_tc("test08", "2 1\n1 2\n", "2\n"),
            make_tc("test09", "1 0\n", "1\n"),
            make_tc("test10", "6 7\n1 2\n2 3\n3 1\n4 5\n5 6\n6 4\n1 4\n", "3\n")
        ]
    },
    {
        "code": "CORRUPTED",
        "title": "Xóa cạnh và kiểm tra liên thông (CORRUPTED)",
        "category": "Cấu trúc dữ liệu DSU",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1500,
        "memoryLimit": 256,
        "description": "Xử lý ngược từ cuối (Offline processing) với các thao tác xóa cạnh bằng DSU.",
        "statement": """### Đề bài
Cho đồ thị vô hướng gồm $N$ đỉnh và $M$ cạnh. Ban đầu đồ thị có đầy đủ các cạnh.
Người ta lần lượt thực hiện các thao tác:
- `D k`: Xóa cạnh thứ $k$ khỏi đồ thị.
- `C u v`: Kiểm tra xem hai đỉnh $u, v$ có cùng thuộc một thành phần liên thông hay không.

### Dữ liệu vào
- Dòng 1: $N, M, Q$ ($1 \\le N \\le 10^5, 1 \\le M, Q \\le 2 \\times 10^5$).
- $M$ dòng tiếp: mỗi dòng gồm hai đỉnh $u_i, v_i$ của cạnh thứ $i$.
- $Q$ dòng tiếp theo: các thao tác `D k` hoặc `C u v`.

### Kết quả
- Với mỗi thao tác `C`, in ra `YES` nếu liên thông, ngược lại in ra `NO`.""",
        "inputDescription": "Dòng 1: N M Q. M dòng sau: cạnh. Q dòng sau: thao tác.",
        "outputDescription": "YES hoặc NO cho mỗi thao tác C.",
        "constraints": "1 <= N <= 10^5, 1 <= M, Q <= 2*10^5",
        "samples": [
            {"input": "3 3 3\n1 2\n2 3\n3 1\nC 1 3\nD 2\nC 2 3\n", "output": "YES\nYES\n", "explanation": "Ban đầu 1 và 3 liên thông -> YES. Sau khi xóa cạnh 2 (nối 2-3), đỉnh 2 vẫn đến được 3 qua đường 2-1-3 -> YES."}
        ],
        "testCases": [
            make_tc("test01", "3 3 3\n1 2\n2 3\n3 1\nC 1 3\nD 2\nC 2 3\n", "YES\nYES\n", is_sample=True),
            make_tc("test02", "3 2 3\n1 2\n2 3\nD 2\nC 1 3\nC 1 2\n", "NO\nYES\n", is_sample=True),
            make_tc("test03", "4 3 2\n1 2\n2 3\n3 4\nC 1 4\nC 2 4\n", "YES\nYES\n"),
            make_tc("test04", "4 2 2\n1 2\n3 4\nC 1 3\nC 1 2\n", "NO\nYES\n"),
            make_tc("test05", "3 1 2\n1 2\nC 1 2\nC 1 3\n", "YES\nNO\n"),
            make_tc("test06", "4 4 3\n1 2\n2 3\n3 4\n4 1\nD 1\nC 1 2\nC 3 4\n", "YES\nYES\n"),
            make_tc("test07", "3 2 3\n1 2\n2 3\nD 1\nD 2\nC 1 3\n", "NO\n"),
            make_tc("test08", "5 4 2\n1 2\n2 3\n3 4\n4 5\nC 1 5\nC 2 4\n", "YES\nYES\n"),
            make_tc("test09", "3 3 2\n1 2\n2 3\n1 3\nC 1 2\nC 2 3\n", "YES\nYES\n"),
            make_tc("test10", "4 3 3\n1 2\n2 3\n2 4\nD 2\nC 1 3\nC 1 4\n", "NO\nYES\n")
        ]
    },
    {
        "code": "BALANCED",
        "title": "Giao thông an toàn (BALANCED)",
        "category": "Cấu trúc dữ liệu DSU",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Kiểm tra tính hai phía của đồ thị động bằng DSU mở rộng.",
        "statement": """### Đề bài
Một mạng lưới giao thông có $N$ nút giao thông. Người ta lần lượt thêm $M$ con đường hai chiều.
Mỗi khi thêm một con đường nối $u$ và $v$, ta cần kiểm tra xem toàn bộ các con đường đã thêm từ trước đến nay có tạo thành một đồ thị hai phía (bipartite graph) hay không (tức là không chứa chu trình có độ dài lẻ).

### Dữ liệu vào
- Dòng đầu chứa hai số nguyên $N, M$ ($1 \\le N, M \\le 10^5$).
- $M$ dòng tiếp theo, mỗi dòng chứa hai số $u, v$ ($1 \\le u, v \\le N$).

### Kết quả
- In ra $M$ dòng, mỗi dòng ghi `YES` nếu đồ thị vẫn là đồ thị hai phía sau khi thêm con đường, ngược lại ghi `NO`.""",
        "inputDescription": "Dòng 1: N M. M dòng sau: u v.",
        "outputDescription": "YES hoặc NO sau mỗi lần thêm cạnh.",
        "constraints": "1 <= N, M <= 10^5",
        "samples": [
            {"input": "3 3\n1 2\n2 3\n3 1\n", "output": "YES\nYES\nNO\n", "explanation": "Thêm 1-2: hai phía (YES). Thêm 2-3: hai phía (YES). Thêm 3-1: tạo chu trình tam giác độ dài 3 (lẻ) -> không còn là hai phía (NO)."}
        ],
        "testCases": [
            make_tc("test01", "3 3\n1 2\n2 3\n3 1\n", "YES\nYES\nNO\n", is_sample=True),
            make_tc("test02", "4 4\n1 2\n2 3\n3 4\n4 1\n", "YES\nYES\nYES\nYES\n", is_sample=True),
            make_tc("test03", "3 2\n1 2\n2 3\n", "YES\nYES\n"),
            make_tc("test04", "4 3\n1 2\n2 3\n3 1\n", "YES\nYES\nNO\n"),
            make_tc("test05", "5 5\n1 2\n2 3\n3 4\n4 5\n5 1\n", "YES\nYES\nYES\nYES\nNO\n"),
            make_tc("test06", "4 5\n1 2\n2 3\n3 4\n4 1\n1 3\n", "YES\nYES\nYES\nYES\nNO\n"),
            make_tc("test07", "2 1\n1 2\n", "YES\n"),
            make_tc("test08", "3 1\n1 2\n", "YES\n"),
            make_tc("test09", "5 4\n1 2\n2 3\n3 4\n4 5\n", "YES\nYES\nYES\nYES\n"),
            make_tc("test10", "4 2\n1 2\n3 4\n", "YES\nYES\n")
        ]
    }
]

problems.extend(ha_long_probs)

# ==============================================================================
# 5. CHUYÊN ĐỀ ĐỒ THỊ NÂNG CAO - THPT CHUYÊN LAM SƠN
# ==============================================================================
lam_son_probs = [
    {
        "code": "DISTRIBUTE",
        "title": "Phân phối hàng hóa (DISTRIBUTE)",
        "category": "Đồ thị nâng cao",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tìm cây khung tối ưu chi phí phân phối hàng hóa trên mạng lưới.",
        "statement": """### Đề bài
Hệ thống logistics gồm $N$ kho hàng nối với nhau bởi $N-1$ tuyến đường hai chiều tạo thành một cây.
Mỗi tuyến đường thứ $i$ nối kho $u_i$ và $v_i$ có độ dài $w_i$.
Mỗi ngày cần vận chuyển hàng hóa giữa mọi cặp kho $(u, v)$. Tổng chi phí vận chuyển trên toàn mạng lưới bằng tổng khoảng cách giữa tất cả các cặp kho $(u, v)$ với $1 \\le u < v \\le N$.

**Yêu cầu:** Hãy tính tổng chi phí vận chuyển trên toàn hệ thống.

### Dữ liệu vào
- Dòng đầu chứa số nguyên $N$ ($1 \\le N \\le 10^5$).
- $N-1$ dòng tiếp theo, mỗi dòng chứa ba số $u_i, v_i, w_i$ ($1 \\le u_i, v_i \\le N, 1 \\le w_i \\le 1000$).

### Kết quả
- Một số nguyên duy nhất là tổng chi phí.""",
        "inputDescription": "Dòng 1: N. N-1 dòng sau: u v w.",
        "outputDescription": "Tổng khoảng cách mọi cặp đỉnh.",
        "constraints": "1 <= N <= 10^5, 1 <= w_i <= 1000",
        "samples": [
            {"input": "4\n1 2 2\n2 3 3\n3 4 2\n", "output": "22\n", "explanation": "Các khoảng cách: d(1,2)=2, d(1,3)=5, d(1,4)=7, d(2,3)=3, d(2,4)=5, d(3,4)=2. Tổng = 2 + 5 + 7 + 3 + 5 + 2 = 24."}
        ],
        "testCases": [
            make_tc("test01", "4\n1 2 2\n2 3 3\n3 4 2\n", "24\n", is_sample=True),
            make_tc("test02", "3\n1 2 1\n2 3 1\n", "4\n", is_sample=True),
            make_tc("test03", "2\n1 2 5\n", "5\n"),
            make_tc("test04", "3\n1 2 2\n1 3 3\n", "10\n"),
            make_tc("test05", "4\n1 2 1\n1 3 1\n1 4 1\n", "12\n"),
            make_tc("test06", "5\n1 2 1\n2 3 1\n3 4 1\n4 5 1\n", "20\n"),
            make_tc("test07", "4\n1 2 3\n2 3 4\n3 4 5\n", "44\n"),
            make_tc("test08", "3\n1 2 10\n2 3 20\n", "60\n"),
            make_tc("test09", "4\n1 2 2\n2 3 2\n2 4 2\n", "18\n"),
            make_tc("test10", "5\n1 2 1\n1 3 1\n1 4 1\n1 5 1\n", "20\n")
        ]
    },
    {
        "code": "KPATH",
        "title": "Đường đi độ dài K (KPATH)",
        "category": "Đồ thị nâng cao",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tìm đường đi có đúng K cạnh có trọng số lớn nhất trên đồ thị có hướng không chu trình (DAG).",
        "statement": """### Đề bài
Cho đồ thị có hướng không chu trình (DAG) gồm $N$ đỉnh và $M$ cung có trọng số.
Hãy tìm đường đi đơn trên đồ thị gồm đúng $K$ cung sao cho tổng trọng số các cung trên đường đi là lớn nhất.

### Dữ liệu vào
- Dòng đầu chứa ba số nguyên $N, M, K$ ($1 \\le N \\le 1000, 1 \\le M \\le 10^4, 1 \\le K \\le 100$).
- $M$ dòng tiếp theo, mỗi dòng chứa ba số $u, v, w$ mô tả cung từ $u$ đến $v$ có trọng số $w$ ($|w| \\le 10^5$).

### Kết quả
- In ra trọng số lớn nhất của đường đi $K$ cạnh. Nếu không tồn tại đường đi độ dài $K$, in ra -1.""",
        "inputDescription": "Dòng 1: N M K. M dòng sau: u v w.",
        "outputDescription": "Trọng số lớn nhất hoặc -1.",
        "constraints": "1 <= N <= 1000, 1 <= M <= 10^4, 1 <= K <= 100",
        "samples": [
            {"input": "4 4 2\n1 2 10\n2 3 3\n3 4 3\n1 3 5\n", "output": "13\n", "explanation": "Đường đi 1 -> 2 -> 3 có 2 cạnh với tổng trọng số 10 + 3 = 13 (lớn nhất)."}
        ],
        "testCases": [
            make_tc("test01", "4 4 2\n1 2 10\n2 3 3\n3 4 3\n1 3 5\n", "13\n", is_sample=True),
            make_tc("test02", "3 2 2\n1 2 5\n2 3 7\n", "12\n", is_sample=True),
            make_tc("test03", "3 2 1\n1 2 10\n2 3 20\n", "20\n"),
            make_tc("test04", "4 3 3\n1 2 2\n2 3 3\n3 4 4\n", "9\n"),
            make_tc("test05", "3 1 2\n1 2 5\n", "-1\n"),
            make_tc("test06", "4 4 2\n1 2 4\n2 4 6\n1 3 8\n3 4 5\n", "13\n"),
            make_tc("test07", "4 3 2\n1 2 1\n1 3 10\n3 4 20\n", "30\n"),
            make_tc("test08", "5 4 3\n1 2 1\n2 3 2\n3 4 3\n4 5 4\n", "9\n"),
            make_tc("test09", "3 3 2\n1 2 5\n2 3 5\n1 3 8\n", "10\n"),
            make_tc("test10", "4 2 2\n1 2 3\n3 4 5\n", "-1\n")
        ]
    }
]

problems.extend(lam_son_probs)

# ==============================================================================
# 6. CHUYÊN ĐỀ HÌNH HỌC TỌA ĐỘ & ĐỊNH LÝ PICK - THPT CHUYÊN TRẦN PHÚ
# ==============================================================================
tran_phu_probs = [
    {
        "code": "INTSEG",
        "title": "Điểm nguyên trên đoạn thẳng (INTSEG)",
        "category": "Hình học tọa độ & Pick",
        "difficulty": "Dễ",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số lượng điểm có tọa độ nguyên nằm trên đoạn thẳng nối hai điểm A và B.",
        "statement": """### Đề bài
Trên mặt phẳng tọa độ $Oxy$, cho hai điểm có tọa độ nguyên $A(x_1, y_1)$ và $B(x_2, y_2)$.
Hãy đếm số lượng điểm có tọa độ nguyên nằm trên đoạn thẳng $AB$ (tính cả hai đầu mút $A$ và $B$).

### Dữ liệu vào
- Một dòng duy nhất chứa bốn số nguyên $x_1, y_1, x_2, y_2$ ($-10^9 \\le x_1, y_1, x_2, y_2 \\le 10^9$).

### Kết quả
- Một số nguyên duy nhất là số điểm có tọa độ nguyên trên đoạn thẳng $AB$.""",
        "inputDescription": "Bốn số nguyên x1 y1 x2 y2.",
        "outputDescription": "Số lượng điểm nguyên trên đoạn AB.",
        "constraints": "-10^9 <= x1, y1, x2, y2 <= 10^9",
        "samples": [
            {"input": "0 0 2 4\n", "output": "3\n", "explanation": "Các điểm nguyên trên đoạn thẳng: (0, 0), (1, 2), (2, 4) -> 3 điểm."}
        ],
        "testCases": [
            make_tc("test01", "0 0 2 4\n", "3\n", is_sample=True),
            make_tc("test02", "1 1 1 5\n", "5\n", is_sample=True),
            make_tc("test03", "0 0 0 0\n", "1\n"),
            make_tc("test04", "0 0 3 5\n", "2\n"),
            make_tc("test05", "1 2 5 2\n", "5\n"),
            make_tc("test06", "0 0 6 8\n", "3\n"),
            make_tc("test07", "-2 -2 2 2\n", "5\n"),
            make_tc("test08", "0 0 10 10\n", "11\n"),
            make_tc("test09", "1 3 4 9\n", "4\n"),
            make_tc("test10", "2 3 8 11\n", "3\n")
        ]
    },
    {
        "code": "INTPOLY",
        "title": "Điểm nguyên trong đa giác (INTPOLY)",
        "category": "Hình học tọa độ & Pick",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tính số điểm nguyên nằm nghiêm ngặt bên trong đa giác theo định lý Pick.",
        "statement": """### Đề bài
Cho đa giác đơn gồm $N$ đỉnh có tọa độ nguyên $P_1, P_2, \\dots, P_N$ theo thứ tự ngược chiều kim đồng hồ.
Theo định lý Pick, diện tích đa giác $S$ được tính theo công thức:
$$S = I + \\frac{B}{2} - 1$$
Trong đó:
- $I$ là số điểm nguyên nằm nghiêm ngặt bên trong đa giác.
- $B$ là số điểm nguyên nằm trên biên của đa giác.

**Yêu cầu:** Hãy tính số điểm nguyên $I$ nằm nghiêm ngặt bên trong đa giác.

### Dữ liệu vào
- Dòng đầu chứa số nguyên $N$ ($3 \\le N \\le 10^5$).
- $N$ dòng tiếp theo, dòng thứ $i$ chứa hai số nguyên $x_i, y_i$ ($-10^6 \\le x_i, y_i \\le 10^6$).

### Kết quả
- Một số nguyên duy nhất là giá trị $I$.""",
        "inputDescription": "Dòng 1: N. N dòng sau: x_i y_i.",
        "outputDescription": "Số điểm nguyên bên trong đa giác I.",
        "constraints": "3 <= N <= 10^5",
        "samples": [
            {"input": "4\n0 0\n4 0\n4 4\n0 4\n", "output": "9\n", "explanation": "Hình vuông 4x4 có diện tích S = 16. Biên B = 16. I = S - B/2 + 1 = 16 - 8 + 1 = 9 điểm nguyên."}
        ],
        "testCases": [
            make_tc("test01", "4\n0 0\n4 0\n4 4\n0 4\n", "9\n", is_sample=True),
            make_tc("test02", "3\n0 0\n3 0\n0 3\n", "1\n", is_sample=True),
            make_tc("test03", "4\n0 0\n2 0\n2 2\n0 2\n", "1\n"),
            make_tc("test04", "3\n0 0\n4 0\n0 4\n", "3\n"),
            make_tc("test05", "4\n0 0\n3 0\n3 3\n0 3\n", "4\n"),
            make_tc("test06", "3\n0 0\n5 0\n0 5\n", "6\n"),
            make_tc("test07", "4\n0 0\n5 0\n5 2\n0 2\n", "4\n"),
            make_tc("test08", "3\n1 1\n4 1\n1 4\n", "1\n"),
            make_tc("test09", "4\n1 1\n6 1\n6 6\n1 6\n", "16\n"),
            make_tc("test10", "3\n0 0\n2 0\n0 2\n", "0\n")
        ]
    }
]

problems.extend(tran_phu_probs)

# ==============================================================================
# 7. CHUYÊN ĐỀ HAI CON TRỎ & TÌM KIẾM NHỊ PHÂN - THPT CHUYÊN NGUYỄN TRÃI
# ==============================================================================
nguyen_trai_probs = [
    {
        "code": "PAIRDIFF",
        "title": "Cặp số có hiệu bằng K (PAIRDIFF)",
        "category": "Hai con trỏ & Tìm kiếm nhị phân",
        "difficulty": "Dễ",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số cặp (i, j) sao cho a_i - a_j = K sử dụng kỹ thuật hai con trỏ.",
        "statement": """### Đề bài
Cho dãy số nguyên $A = (a_1, a_2, \\dots, a_n)$ và một số nguyên $K$.
Hãy đếm số cặp chỉ số $(i, j)$ với $1 \\le i, j \\le n$ sao cho:
$$a_i - a_j = K$$

### Dữ liệu vào
- Dòng đầu chứa hai số nguyên $n, K$ ($1 \\le n \\le 10^5, |K| \\le 10^9$).
- Dòng thứ 2 chứa $n$ số nguyên $a_1, a_2, \\dots, a_n$ ($|a_i| \\le 10^9$).

### Kết quả
- Một số nguyên duy nhất là số cặp thỏa mãn.""",
        "inputDescription": "Dòng 1: n K. Dòng 2: n số nguyên a_i.",
        "outputDescription": "Số cặp có hiệu bằng K.",
        "constraints": "1 <= n <= 10^5",
        "samples": [
            {"input": "5 1\n-2 -1 3 2 4\n", "output": "3\n", "explanation": "Các cặp có hiệu bằng 1: (-1, -2), (3, 2), (4, 3) -> 3 cặp."}
        ],
        "testCases": [
            make_tc("test01", "5 1\n-2 -1 3 2 4\n", "3\n", is_sample=True),
            make_tc("test02", "4 0\n1 2 1 2\n", "4\n", is_sample=True),
            make_tc("test03", "3 2\n1 3 5\n", "2\n"),
            make_tc("test04", "5 3\n1 4 7 10 13\n", "4\n"),
            make_tc("test05", "4 5\n1 2 3 4\n", "0\n"),
            make_tc("test06", "4 1\n1 2 3 4\n", "3\n"),
            make_tc("test07", "5 2\n2 4 6 8 10\n", "4\n"),
            make_tc("test08", "3 1\n5 5 5\n", "0\n"),
            make_tc("test09", "4 2\n1 3 3 5\n", "4\n"),
            make_tc("test10", "5 4\n1 5 9 13 17\n", "4\n")
        ]
    },
    {
        "code": "SUMX",
        "title": "Cặp số có tổng bằng X (SUMX)",
        "category": "Hai con trỏ & Tìm kiếm nhị phân",
        "difficulty": "Dễ",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số cặp (i, j) với i < j sao cho a_i + a_j = X.",
        "statement": """### Đề bài
Cho dãy số nguyên $A = (a_1, a_2, \\dots, a_n)$ và số nguyên $X$.
Hãy đếm số cặp chỉ số $(i, j)$ với $1 \\le i < j \\le n$ sao cho:
$$a_i + a_j = X$$

### Dữ liệu vào
- Dòng đầu chứa hai số nguyên $n, X$ ($1 \\le n \\le 10^5, |X| \\le 10^9$).
- Dòng thứ 2 chứa $n$ số nguyên $a_1, a_2, \\dots, a_n$ ($|a_i| \\le 10^9$).

### Kết quả
- Một số nguyên duy nhất là số cặp thỏa mãn.""",
        "inputDescription": "Dòng 1: n X. Dòng 2: n số nguyên a_i.",
        "outputDescription": "Số cặp có tổng bằng X.",
        "constraints": "1 <= n <= 10^5",
        "samples": [
            {"input": "5 5\n1 2 3 4 5\n", "output": "2\n", "explanation": "Các cặp: (1, 4) và (2, 3) có tổng bằng 5."}
        ],
        "testCases": [
            make_tc("test01", "5 5\n1 2 3 4 5\n", "2\n", is_sample=True),
            make_tc("test02", "4 6\n3 3 3 3\n", "6\n", is_sample=True),
            make_tc("test03", "3 10\n2 5 8\n", "1\n"),
            make_tc("test04", "4 10\n1 2 3 4\n", "0\n"),
            make_tc("test05", "5 8\n2 4 4 4 6\n", "4\n"),
            make_tc("test06", "3 0\n-3 0 3\n", "1\n"),
            make_tc("test07", "4 7\n1 2 5 6\n", "2\n"),
            make_tc("test08", "5 10\n5 5 5 5 5\n", "10\n"),
            make_tc("test09", "4 9\n2 4 5 7\n", "2\n"),
            make_tc("test10", "3 4\n1 2 3\n", "1\n")
        ]
    }
]

problems.extend(nguyen_trai_probs)

# ==============================================================================
# 8. CHUYÊN ĐỀ TỐI ƯU HÓA ĐỒ THỊ & CÂY (LCA) - THPT CHUYÊN LÊ HỒNG PHONG
# ==============================================================================
lhp_probs = [
    {
        "code": "TREEDIAM",
        "title": "Đường kính của cây (TREEDIAM)",
        "category": "Tối ưu hóa Đồ thị & Cây",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tìm đường kính của cây và khoảng cách xa nhất từ mỗi đỉnh.",
        "statement": """### Đề bài
Cho một cây gồm $N$ đỉnh được đánh số từ $1$ đến $N$.
Đường kính của cây là khoảng cách lớn nhất giữa hai đỉnh bất kỳ trên cây (số cạnh trên đường đi đơn nối hai đỉnh đó).
Với mỗi đỉnh $u$ từ $1$ đến $N$, hãy tính khoảng cách lớn nhất từ $u$ đến một đỉnh khác trên cây.

### Dữ liệu vào
- Dòng đầu chứa số nguyên $N$ ($1 \\le N \\le 10^5$).
- $N-1$ dòng tiếp theo, mỗi dòng chứa hai số nguyên $u, v$ mô tả một cạnh.

### Kết quả
- In ra $N$ dòng, dòng thứ $i$ là khoảng cách lớn nhất từ đỉnh $i$ đến một đỉnh khác trên cây.""",
        "inputDescription": "Dòng 1: N. N-1 dòng sau: u v.",
        "outputDescription": "N dòng là khoảng cách lớn nhất từ mỗi đỉnh.",
        "constraints": "1 <= N <= 10^5",
        "samples": [
            {"input": "3\n1 2\n2 3\n", "output": "2\n1\n2\n", "explanation": "Từ đỉnh 1 xa nhất là đến 3 (khoảng cách 2). Từ 2 đến 1 và 3 (khoảng cách 1). Từ 3 đến 1 (khoảng cách 2)."}
        ],
        "testCases": [
            make_tc("test01", "3\n1 2\n2 3\n", "2\n1\n2\n", is_sample=True),
            make_tc("test02", "4\n1 2\n1 3\n1 4\n", "1\n2\n2\n2\n", is_sample=True),
            make_tc("test03", "2\n1 2\n", "1\n1\n"),
            make_tc("test04", "4\n1 2\n2 3\n3 4\n", "3\n2\n2\n3\n"),
            make_tc("test05", "5\n1 2\n2 3\n3 4\n4 5\n", "4\n3\n2\n3\n4\n"),
            make_tc("test06", "5\n1 2\n1 3\n3 4\n3 5\n", "2\n3\n2\n3\n3\n"),
            make_tc("test07", "4\n1 2\n2 3\n2 4\n", "2\n1\n2\n2\n"),
            make_tc("test08", "5\n1 2\n1 3\n1 4\n1 5\n", "1\n2\n2\n2\n2\n"),
            make_tc("test09", "6\n1 2\n2 3\n3 4\n4 5\n5 6\n", "5\n4\n3\n3\n4\n5\n"),
            make_tc("test10", "3\n1 3\n2 3\n", "2\n2\n1\n")
        ]
    },
    {
        "code": "LCALONG",
        "title": "Tổ tiên chung gần nhất (LCA)",
        "category": "Tối ưu hóa Đồ thị & Cây",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tìm tổ tiên chung gần nhất của hai đỉnh trên cây bằng thuật toán Binary Lifting.",
        "statement": """### Đề bài
Cho một cây có gốc tại đỉnh $1$ gồm $N$ đỉnh.
Bạn cần trả lời $Q$ truy vấn, mỗi truy vấn gồm hai đỉnh $u$ và $v$. Hãy tìm tổ tiên chung gần nhất $\\text{LCA}(u, v)$ của hai đỉnh này trên cây.

### Dữ liệu vào
- Dòng đầu chứa hai số nguyên $N, Q$ ($1 \\le N, Q \\le 10^5$).
- $N-1$ dòng tiếp theo, mỗi dòng chứa hai số $u, v$ mô tả một cạnh cây.
- $Q$ dòng tiếp theo, mỗi dòng chứa hai số $u, v$.

### Kết quả
- In ra $Q$ dòng là kết quả của từng truy vấn.""",
        "inputDescription": "Dòng 1: N Q. N-1 dòng sau: u v. Q dòng sau: u v.",
        "outputDescription": "LCA(u, v) cho mỗi truy vấn.",
        "constraints": "1 <= N, Q <= 10^5",
        "samples": [
            {"input": "4 2\n1 2\n1 3\n3 4\n2 4\n3 4\n", "output": "1\n3\n", "explanation": "LCA(2, 4) là gốc 1. LCA(3, 4) là đỉnh 3."}
        ],
        "testCases": [
            make_tc("test01", "4 2\n1 2\n1 3\n3 4\n2 4\n3 4\n", "1\n3\n", is_sample=True),
            make_tc("test02", "3 1\n1 2\n2 3\n1 3\n", "1\n", is_sample=True),
            make_tc("test03", "5 2\n1 2\n2 3\n2 4\n4 5\n3 5\n2 5\n", "2\n2\n"),
            make_tc("test04", "3 2\n1 2\n1 3\n2 3\n2 2\n", "1\n2\n"),
            make_tc("test05", "4 1\n1 2\n2 3\n3 4\n4 3\n", "3\n"),
            make_tc("test06", "5 3\n1 2\n1 3\n3 4\n3 5\n4 5\n2 4\n1 5\n", "3\n1\n1\n"),
            make_tc("test07", "4 2\n1 2\n1 3\n1 4\n2 3\n3 4\n", "1\n1\n"),
            make_tc("test08", "2 1\n1 2\n1 2\n", "1\n"),
            make_tc("test09", "5 2\n1 2\n2 3\n1 4\n4 5\n3 5\n2 3\n", "1\n2\n"),
            make_tc("test10", "4 1\n1 2\n2 3\n2 4\n3 4\n", "2\n")
        ]
    }
]

problems.extend(lhp_probs)

# ==============================================================================
# 9. CHUYÊN ĐỀ MẢNG HẬU TỐ (SUFFIX ARRAY) - THPT CHUYÊN LÊ QUÝ ĐÔN QUẢNG TRỊ
# ==============================================================================
lqd_probs = [
    {
        "code": "DEMXAUPB",
        "title": "Đếm xâu con phân biệt (DEMXAUPB)",
        "category": "Mảng hậu tố (Suffix Array)",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số lượng xâu con phân biệt khác rỗng của xâu S bằng Suffix Array.",
        "statement": """### Đề bài
Cho xâu kí tự $S$ gồm các chữ cái in hoa. Xâu con của $S$ là một đoạn gồm các kí tự liên tiếp của $S$. Hai xâu không bằng nhau được gọi là hai xâu phân biệt.
Hãy đếm số lượng xâu con phân biệt khác rỗng của $S$.

### Dữ liệu vào
- Một dòng duy nhất chứa xâu $S$ ($1 \\le |S| \\le 10^5$).

### Kết quả
- Một số nguyên duy nhất là số lượng xâu con phân biệt.""",
        "inputDescription": "Một dòng chứa xâu S.",
        "outputDescription": "Số lượng xâu con phân biệt.",
        "constraints": "1 <= |S| <= 10^5",
        "samples": [
            {"input": "ABABA\n", "output": "9\n", "explanation": "Các xâu con phân biệt: A, B, AB, BA, ABA, BAB, ABAB, BABA, ABABA (9 xâu)."}
        ],
        "testCases": [
            make_tc("test01", "ABABA\n", "9\n", is_sample=True),
            make_tc("test02", "AAAA\n", "4\n", is_sample=True),
            make_tc("test03", "ABC\n", "6\n"),
            make_tc("test04", "A\n", "1\n"),
            make_tc("test05", "ABA\n", "5\n"),
            make_tc("test06", "BABB\n", "8\n"),
            make_tc("test07", "BANANA\n", "15\n"),
            make_tc("test08", "ABCD\n", "10\n"),
            make_tc("test09", "AA\n", "2\n"),
            make_tc("test10", "AABA\n", "8\n")
        ]
    },
    {
        "code": "LCS_SA",
        "title": "Xâu con chung dài nhất (LCS_SA)",
        "category": "Mảng hậu tố (Suffix Array)",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tìm độ dài xâu con liên tiếp chung dài nhất của hai xâu S và T bằng Suffix Array.",
        "statement": """### Đề bài
Cho hai xâu kí tự $S$ và $T$ gồm các chữ cái tiếng Anh in thường.
Hãy tìm độ dài của xâu con liên tiếp chung dài nhất xuất hiện trong cả $S$ và $T$.

### Dữ liệu vào
- Dòng 1: Xâu $S$ ($1 \\le |S| \\le 10^5$).
- Dòng 2: Xâu $T$ ($1 \\le |T| \\le 10^5$).

### Kết quả
- Một số nguyên duy nhất là độ dài xâu con chung dài nhất.""",
        "inputDescription": "Dòng 1: S. Dòng 2: T.",
        "outputDescription": "Độ dài LCS.",
        "constraints": "1 <= |S|, |T| <= 10^5",
        "samples": [
            {"input": "abacaba\nababa\n", "output": "3\n", "explanation": "Xâu con 'aba' xuất hiện trong cả hai xâu và có độ dài 3 là dài nhất."}
        ],
        "testCases": [
            make_tc("test01", "abacaba\nababa\n", "3\n", is_sample=True),
            make_tc("test02", "hello\nworld\n", "1\n", is_sample=True),
            make_tc("test03", "banana\nananas\n", "5\n"),
            make_tc("test04", "abc\ndef\n", "0\n"),
            make_tc("test05", "abcde\nabcde\n", "5\n"),
            make_tc("test06", "xyz\naxyzb\n", "3\n"),
            make_tc("test07", "programming\ngrammar\n", "4\n"),
            make_tc("test08", "vietnam\nnamdinh\n", "3\n"),
            make_tc("test09", "a\na\n", "1\n"),
            make_tc("test10", "abc\ncba\n", "1\n")
        ]
    }
]

problems.extend(lqd_probs)

# ==============================================================================
# 10. CHUYÊN ĐỀ CÂY PHÂN ĐOẠN (SEGMENT TREE) - THPT CHUYÊN LÊ THÁNH TÔNG
# ==============================================================================
ltt_probs = [
    {
        "code": "MAXDIF",
        "title": "Hiệu lớn nhất (MAXDIF)",
        "category": "Cây phân đoạn (Segment Tree)",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Xóa K phần tử để độ chênh lệch giữa hai phần tử liên tiếp lớn nhất là nhỏ nhất.",
        "statement": """### Đề bài
Cho dãy $N$ số nguyên $a_1, a_2, \\dots, a_n$. Bạn được phép xóa đi đúng $K$ phần tử ($K < N - 1$). Sau khi xóa và sắp xếp lại các phần tử còn lại theo thứ tự tăng dần, ta tính giá trị chênh lệch lớn nhất giữa hai phần tử liên tiếp kề nhau:
$$D = \\max_{i=1}^{N-K-1} (a_{i+1} - a_i)$$

**Yêu cầu:** Hãy chọn cách xóa $K$ phần tử sao cho giá trị $D$ đạt nhỏ nhất.

### Dữ liệu vào
- Dòng đầu chứa hai số nguyên $N, K$ ($3 \\le N \\le 10^5, 0 \\le K \\le N - 2$).
- Dòng thứ 2 chứa $N$ số nguyên $a_1, a_2, \\dots, a_n$ ($0 \\le a_i \\le 10^9$).

### Kết quả
- Một số nguyên duy nhất là giá trị $D$ nhỏ nhất tìm được.""",
        "inputDescription": "Dòng 1: N K. Dòng 2: n số nguyên a_i.",
        "outputDescription": "Giá trị chênh lệch lớn nhất nhỏ nhất.",
        "constraints": "3 <= N <= 10^5, 0 <= K <= N - 2",
        "samples": [
            {"input": "5 2\n1 2 3 7 8\n", "output": "1\n", "explanation": "Xóa đi hai số 7 và 8, dãy còn lại là 1, 2, 3 có khoảng cách lớn nhất giữa hai số liên tiếp là 1."}
        ],
        "testCases": [
            make_tc("test01", "5 2\n1 2 3 7 8\n", "1\n", is_sample=True),
            make_tc("test02", "4 1\n1 5 6 10\n", "4\n", is_sample=True),
            make_tc("test03", "3 0\n2 5 9\n", "4\n"),
            make_tc("test04", "5 1\n10 20 30 40 100\n", "10\n"),
            make_tc("test05", "4 2\n1 10 20 30\n", "10\n"),
            make_tc("test06", "5 2\n5 10 15 20 25\n", "5\n"),
            make_tc("test07", "4 1\n1 2 4 8\n", "2\n"),
            make_tc("test08", "3 1\n10 20 30\n", "10\n"),
            make_tc("test09", "5 0\n1 2 3 4 5\n", "1\n"),
            make_tc("test10", "4 1\n1 3 5 9\n", "2\n")
        ]
    },
    {
        "code": "SEQ_GCD",
        "title": "Ước chung lớn nhất trên đoạn (SEQ_GCD)",
        "category": "Cây phân đoạn (Segment Tree)",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tính GCD của một đoạn con và cập nhật điểm bằng Segment Tree.",
        "statement": """### Đề bài
Cho dãy số nguyên dương $A = (a_1, a_2, \\dots, a_n)$. Có $Q$ truy vấn thuộc hai loại:
- `1 l r`: Tính và in ra ước chung lớn nhất $\\gcd(a_l, a_{l+1}, \\dots, a_r)$.
- `2 p x`: Cập nhật giá trị $a_p = x$.

### Dữ liệu vào
- Dòng đầu chứa hai số nguyên $N, Q$ ($1 \\le N, Q \\le 10^5$).
- Dòng 2 chứa $N$ số nguyên dương $a_1, a_2, \\dots, a_n$ ($1 \\le a_i \\le 10^9$).
- $Q$ dòng tiếp theo chứa các truy vấn.

### Kết quả
- In ra kết quả cho các truy vấn loại 1.""",
        "inputDescription": "Dòng 1: N Q. Dòng 2: mảng A. Q dòng sau: truy vấn.",
        "outputDescription": "GCD tương ứng cho mỗi truy vấn loại 1.",
        "constraints": "1 <= N, Q <= 10^5",
        "samples": [
            {"input": "4 3\n12 18 24 30\n1 1 2\n2 1 6\n1 1 2\n", "output": "6\n6\n", "explanation": "gcd(12, 18) = 6. Sau khi cập nhật a_1 = 6, gcd(6, 18) = 6."}
        ],
        "testCases": [
            make_tc("test01", "4 3\n12 18 24 30\n1 1 2\n2 1 6\n1 1 2\n", "6\n6\n", is_sample=True),
            make_tc("test02", "3 2\n5 10 15\n1 1 3\n1 2 3\n", "5\n5\n", is_sample=True),
            make_tc("test03", "4 2\n8 16 32 64\n1 1 4\n1 2 4\n", "8\n16\n"),
            make_tc("test04", "2 1\n7 13\n1 1 2\n", "1\n"),
            make_tc("test05", "3 3\n4 6 8\n1 1 2\n2 2 12\n1 1 2\n", "2\n4\n"),
            make_tc("test06", "5 2\n10 20 30 40 50\n1 1 5\n1 2 4\n", "10\n10\n"),
            make_tc("test07", "3 2\n9 27 81\n1 2 3\n1 1 3\n", "27\n9\n"),
            make_tc("test08", "4 2\n14 21 28 35\n1 1 4\n1 2 3\n", "7\n7\n"),
            make_tc("test09", "3 1\n100 200 300\n1 1 3\n", "100\n"),
            make_tc("test10", "4 2\n11 22 33 44\n1 1 3\n1 2 4\n", "11\n11\n")
        ]
    }
]

problems.extend(ltt_probs)

# ==============================================================================
# DANH SÁCH CÁC KỲ THI (CONTESTS) CẦN TẠO
# ==============================================================================
now_iso = "2026-10-23T06:00:00.000Z"
end_iso = "2026-12-31T23:59:59.000Z"

contests_defs = [
    {
        "id": "cnt-chuyen-de-fenwick-tree-hung-yen",
        "title": "Chuyên đề Cây Fenwick (Binary Indexed Tree) - THPT Chuyên Hưng Yên",
        "description": "Tuyển tập 10 bài toán kinh điển ứng dụng Cây Fenwick (BIT): đếm nghịch thế, truy vấn min/max, dây cung, cuộc chiến Hogwarts, hộp kẹo, lấy sỏi, tổng GCD, trung vị động và cây Treeland từ Chuyên đề bồi dưỡng HSG THPT Chuyên Hưng Yên.",
        "category": "Cấu trúc Dữ liệu Nâng cao",
        "problemCodes": ["INVERS", "XEPHANG", "DAYCUNG", "BATLE", "CANDIES", "GRAVEL", "GCDSUM", "MEDIAN", "RKCAT", "TREELAND"]
    },
    {
        "code_prefix": "DP",
        "id": "cnt-chuyen-de-digit-dp-thai-binh",
        "title": "Chuyên đề Quy hoạch động Chữ số (Digit DP) - THPT Chuyên Thái Bình",
        "description": "Chuyên đề Quy hoạch động chữ số đạt giải Hội thảo Duyên hải Bắc Bộ của THPT Chuyên Thái Bình. Rèn luyện tư duy đếm cấu hình chữ số: không chứa 13, tổng chữ số, số dễ chịu, số lộc phát 68, số nguyên tố PFNum và số 3-6-9 cân bằng.",
        "category": "Quy hoạch động Chữ số",
        "problemCodes": ["N13", "DIGITSUM", "PLEASANT", "NUM68", "PFNUM", "NUMTSN"]
    },
    {
        "id": "cnt-chuyen-de-prefix-sum-bac-ninh",
        "title": "Chuyên đề Mảng cộng dồn & Hai con trỏ - THPT Chuyên Bắc Ninh",
        "category": "Mảng cộng dồn & Hai con trỏ",
        "description": "Tuyển tập các bài toán vận dụng nâng cao mảng cộng dồn 1D/2D, hai con trỏ và map đếm tần suất: chỉ số cân bằng, đoạn tổng bằng 0, kích thước mảng con lớn nhất, tách dãy 3 phần và xâu con đặc biệt từ THPT Chuyên Bắc Ninh.",
        "problemCodes": ["EQUILIBRIUM", "ZEROSUM", "MAXISUBARR", "SPLITARR", "SPECSUBSTR"]
    },
    {
        "id": "cnt-chuyen-de-dsu-ha-long",
        "title": "Chuyên đề Cấu trúc Dữ liệu DSU Nâng cao - THPT Chuyên Hạ Long",
        "category": "Cấu trúc dữ liệu DSU",
        "description": "Chuyên đề Disjoint Set Union nâng cao đạt giải Hội thảo Duyên hải Bắc Bộ của THPT Chuyên Hạ Long - Quảng Ninh. Rèn luyện DSU có trọng số, DSU kiểm tra đồ thị hai phía, song liên thông SAFENET2 và kỹ thuật xử lý truy vấn ngược thời gian (Offline queries).",
        "problemCodes": ["SAFENET2", "CORRUPTED", "BALANCED"]
    },
    {
        "id": "cnt-chuyen-de-do-thi-lam-son",
        "title": "Chuyên đề Các Thuật toán Đồ thị Nâng cao - THPT Chuyên Lam Sơn",
        "category": "Đồ thị nâng cao",
        "description": "Tuyển tập các bài toán đồ thị chọn lọc từ THPT Chuyên Lam Sơn - Thanh Hóa: quy hoạch động trên cây tính tổng chi phí phân phối, đường đi độ dài K lớn nhất trên đồ thị có hướng không chu trình DAG.",
        "problemCodes": ["DISTRIBUTE", "KPATH"]
    },
    {
        "id": "cnt-chuyen-de-hinh-hoc-tran-phu",
        "title": "Chuyên đề Điểm nguyên trên Lưới tọa độ & Định lý Pick - THPT Chuyên Trần Phú",
        "category": "Hình học tọa độ & Pick",
        "description": "Chuyên đề Hình học điểm nguyên xuất sắc của THPT Chuyên Trần Phú - Hải Phòng: đếm điểm nguyên trên đoạn thẳng qua GCD, tính số điểm nguyên trong đa giác theo định lý Pick (S = I + B/2 - 1).",
        "problemCodes": ["INTSEG", "INTPOLY"]
    },
    {
        "id": "cnt-chuyen-de-two-pointers-nguyen-trai",
        "title": "Chuyên đề Kỹ thuật Hai con trỏ & Tìm kiếm Nhị phân - THPT Chuyên Nguyễn Trãi",
        "category": "Hai con trỏ & Tìm kiếm nhị phân",
        "description": "Báo cáo chuyên đề Hai con trỏ và Tìm kiếm nhị phân bồi dưỡng HSG Quốc gia của THPT Chuyên Nguyễn Trãi - Hải Dương: đếm cặp số có hiệu bằng K, đếm cặp số có tổng bằng X với độ phức tạp tối ưu O(N log N) và O(N).",
        "problemCodes": ["PAIRDIFF", "SUMX"]
    },
    {
        "id": "cnt-chuyen-de-cay-va-lca-lhp",
        "title": "Chuyên đề Tối ưu hóa trên Đồ thị và Cây (LCA & Tree DP) - THPT Chuyên Lê Hồng Phong",
        "category": "Tối ưu hóa Đồ thị & Cây",
        "description": "Chuyên đề tối ưu hóa đồ thị và cấu trúc cây của THPT Chuyên Lê Hồng Phong - Nam Định: tìm đường kính và chiều cao cực đại của cây, tìm tổ tiên chung gần nhất (LCA) với Binary Lifting O(log N).",
        "problemCodes": ["TREEDIAM", "LCALONG"]
    },
    {
        "id": "cnt-chuyen-de-suffix-array-lqd",
        "title": "Chuyên đề Mảng Hậu tố (Suffix Array) & Ứng dụng - THPT Chuyên Lê Quý Đôn",
        "category": "Mảng hậu tố (Suffix Array)",
        "description": "Chuyên đề Mảng hậu tố Suffix Array và mảng LCP đạt giải Hội thảo Duyên hải Bắc Bộ của THPT Chuyên Lê Quý Đôn - Quảng Trị: đếm số xâu con phân biệt, tìm xâu con chung dài nhất (LCS) trong O(N log N).",
        "problemCodes": ["DEMXAUPB", "LCS_SA"]
    },
    {
        "id": "cnt-chuyen-de-segment-tree-ltt",
        "title": "Chuyên đề Cấu trúc Dữ liệu Cây phân đoạn (Segment Tree) - THPT Chuyên Lê Thánh Tông",
        "category": "Cây phân đoạn (Segment Tree)",
        "description": "Chuyên đề Cây phân đoạn (IT / Segment Tree) chọn lọc của THPT Chuyên Lê Thánh Tông - Quảng Nam: bài toán hiệu lớn nhất MAXDIF, truy vấn GCD trên đoạn và cập nhật điểm với độ phức tạp O(log N).",
        "problemCodes": ["MAXDIF", "SEQ_GCD"]
    }
]

out_payload = {
    "problems": problems,
    "contests": contests_defs
}

output_path = r"D:\Manager_Student\scripts\all_tailieu_payload.json"
with open(output_path, "w", encoding="utf-8") as f:
    json.dump(out_payload, f, ensure_ascii=False, indent=2)

print(f"Hoàn tất tạo payload: {len(problems)} bài tập, {len(contests_defs)} kỳ thi.")
print(f"Đã lưu vào file: {output_path}")
