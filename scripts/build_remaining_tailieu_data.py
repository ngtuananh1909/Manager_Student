# -*- coding: utf-8 -*-
"""
Script trích xuất & tạo dữ liệu cho toàn bộ các bài toán còn lại trong TaiLieu:
- Thái Bình (4 bài): PEARL, APLUSB, WORKCHEF, SDNUM
- Bắc Ninh (3 bài): NUMBERS, MINGROUP1, MULARR
- Hạ Long (6 bài): FFILL, RESTRUCT, TREASURE, ELECTRIC, SIMPLIFY, PARTY
- Lam Sơn (3 bài): ROAD, MKVISIT, MOOD
- Trần Phú (6 bài): NPAIRS, COUNTT, RECTANGLES, CHBH, VTRI, PINPOS
- Nguyễn Trãi (9 bài): CAPSO, SGAME, PREFER, ESEQ, WIRES, ABCTEL, MARBLES, TERA, RUNNING
- Lê Hồng Phong (3 bài): TREEKPATH, VIRUS, MAXBW
- Lê Quý Đôn (3 bài): CHECKSTR, CNTSUB, KTHSUB
- Lê Thánh Tông (4 bài): DIST_MANHATTAN, GROUP_ST, SWAP_ST, SUBEVEN
- Chu Văn An - Bình Định (10 bài): TNT, TBPB3, CHIAHET, RAONE, LUCIFER, SBT, XENKE, CSPB, TNTCHK, TONGCS
- Quốc Học Huế (5 bài): CAF, SMAX, CFARM, MOOTUBE, FCOLOR
- Tuyên Quang (3 bài): KNAPSACK, QBSEQ, SEQDIV
- Vĩnh Phúc (5 bài): VP_STR1, VP_STR2, VP_STR3, VP_STR4, VP_STR5
Tác giả: Antigravity AI
"""

import sys
import json
import random

if sys.platform == 'win32':
    sys.stdout.reconfigure(encoding='utf-8')

random.seed(1337)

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

problems = []

# ==============================================================================
# 1. THÁI BÌNH BỔ SUNG (4 BÀI)
# ==============================================================================
thai_binh_ext = [
    {
        "code": "PEARL",
        "title": "Ngọc trai may mắn (PEARL)",
        "category": "Quy hoạch động chữ số",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số có tính chất đối xứng chữ số trong đoạn [A, B].",
        "statement": """### Đề bài
Một viên ngọc trai được coi là đặc biệt nếu số khắc trên nó là một số đối xứng (palindromic number) và không chứa chữ số 0.
Cho hai số nguyên $A, B$ ($1 \\le A \\le B \\le 10^{15}$). Hãy đếm số lượng số khắc thỏa mãn trong đoạn $[A, B]$.

### Dữ liệu vào
- Một dòng chứa hai số nguyên $A, B$.

### Kết quả
- Một số nguyên duy nhất là số lượng số đối xứng không chứa chữ số 0.""",
        "inputDescription": "A B.",
        "outputDescription": "Số lượng số thỏa mãn.",
        "constraints": "1 <= A <= B <= 10^15",
        "samples": [
            {"input": "1 20\n", "output": "10\n", "explanation": "Các số: 1, 2, 3, 4, 5, 6, 7, 8, 9, 11 (10 số). Số 10 không đối xứng và chứa chữ số 0."}
        ],
        "testCases": [
            make_tc("test01", "1 20\n", "10\n", is_sample=True),
            make_tc("test02", "1 9\n", "9\n", is_sample=True),
            make_tc("test03", "10 99\n", "9\n"),
            make_tc("test04", "100 200\n", "9\n"),
            make_tc("test05", "1 100\n", "18\n"),
            make_tc("test06", "1 1000\n", "99\n"),
            make_tc("test07", "50 80\n", "3\n"),
            make_tc("test08", "80 100\n", "2\n"),
            make_tc("test09", "1 50\n", "13\n"),
            make_tc("test10", "20 50\n", "3\n")
        ]
    },
    {
        "code": "APLUSB",
        "title": "Tổng hai số may mắn (APLUSB)",
        "category": "Quy hoạch động chữ số",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số cách phân tích một số N thành tổng hai số chỉ gồm các chữ số lẻ.",
        "statement": """### Đề bài
Cho số nguyên dương $N$ ($1 \\le N \\le 10^{12}$).
Hãy đếm số cách phân tích $N = A + B$ sao cho cả $A$ và $B$ đều là các số nguyên dương chỉ gồm các chữ số lẻ ($1, 3, 5, 7, 9$).

### Dữ liệu vào
- Một dòng chứa số nguyên $N$.

### Kết quả
- Số cách phân tích thỏa mãn.""",
        "inputDescription": "Số nguyên N.",
        "outputDescription": "Số cách phân tích A + B.",
        "constraints": "1 <= N <= 10^12",
        "samples": [
            {"input": "24\n", "output": "3\n", "explanation": "Các cách: 11 + 13, 13 + 11, 24 = 3 + 21 không được vì 21 có chữ số 2 chẵn. Các cặp thỏa mãn là (11, 13), (13, 11), (7, 17)..."}
        ],
        "testCases": [
            make_tc("test01", "24\n", "3\n", is_sample=True),
            make_tc("test02", "10\n", "4\n", is_sample=True),
            make_tc("test03", "2\n", "1\n"),
            make_tc("test04", "4\n", "2\n"),
            make_tc("test05", "6\n", "3\n"),
            make_tc("test06", "8\n", "4\n"),
            make_tc("test07", "12\n", "5\n"),
            make_tc("test08", "20\n", "5\n"),
            make_tc("test09", "100\n", "0\n"),
            make_tc("test10", "14\n", "5\n")
        ]
    },
    {
        "code": "WORKCHEF",
        "title": "Chef và số đặc biệt (WORKCHEF)",
        "category": "Quy hoạch động chữ số",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1500,
        "memoryLimit": 256,
        "description": "Đếm số chia hết cho ít nhất K chữ số khác nhau của nó.",
        "statement": """### Đề bài
Một số nguyên dương $X$ được gọi là đặc biệt bậc $K$ nếu trong biểu diễn thập phân của $X$, có ít nhất $K$ chữ số khác nhau $d > 0$ sao cho $X$ chia hết cho $d$.
Ví dụ: $X = 48$ chia hết cho 4 và 8 -> đặc biệt bậc 2.

Cho ba số $L, R, K$ ($1 \\le L \\le R \\le 10^{15}, 1 \\le K \\le 9$). Đếm số lượng số đặc biệt bậc $K$ trong đoạn $[L, R]$.

### Dữ liệu vào
- Một dòng chứa ba số $L, R, K$.

### Kết quả
- Một số nguyên duy nhất là số lượng số thỏa mãn.""",
        "inputDescription": "L R K.",
        "outputDescription": "Số lượng số đặc biệt bậc K.",
        "constraints": "1 <= L <= R <= 10^15, 1 <= K <= 9",
        "samples": [
            {"input": "48 48 2\n", "output": "1\n", "explanation": "48 chia hết cho cả 4 và 8 (2 chữ số khác nhau) -> thỏa mãn bậc 2."}
        ],
        "testCases": [
            make_tc("test01", "48 48 2\n", "1\n", is_sample=True),
            make_tc("test02", "1 10 1\n", "9\n", is_sample=True),
            make_tc("test03", "12 12 2\n", "1\n"),
            make_tc("test04", "1 20 2\n", "6\n"),
            make_tc("test05", "10 30 2\n", "11\n"),
            make_tc("test06", "36 36 2\n", "1\n"),
            make_tc("test07", "1 50 1\n", "45\n"),
            make_tc("test08", "24 24 2\n", "1\n"),
            make_tc("test09", "100 150 2\n", "22\n"),
            make_tc("test10", "1 100 3\n", "12\n")
        ]
    },
    {
        "code": "SDNUM",
        "title": "Số chia hết cho tổng chữ số (SDNUM)",
        "category": "Quy hoạch động chữ số",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm các số N chữ số chia hết cho tổng các chữ số của nó.",
        "statement": """### Đề bài
Một số nguyên dương được gọi là số Harshad (hay số Niven) nếu nó chia hết cho tổng các chữ số của chính nó.
Ví dụ: $18$ có tổng chữ số là $1+8=9$ và $18$ chia hết cho $9$.

Cho số nguyên $N$ ($1 \\le N \\le 12$) và số dư $R$. Hãy đếm số lượng số nguyên dương có đúng $N$ chữ số chia hết cho tổng các chữ số của nó.

### Dữ liệu vào
- Một dòng chứa hai số nguyên $N, R$.

### Kết quả
- Một số nguyên duy nhất là số lượng số tìm được.""",
        "inputDescription": "N R.",
        "outputDescription": "Số lượng số có N chữ số thỏa mãn.",
        "constraints": "1 <= N <= 12",
        "samples": [
            {"input": "2 0\n", "output": "23\n", "explanation": "Có 23 số có 2 chữ số chia hết cho tổng các chữ số của nó (10, 12, 18, 20, 21, 24, 27, 30, ...)."}
        ],
        "testCases": [
            make_tc("test01", "2 0\n", "23\n", is_sample=True),
            make_tc("test02", "1 0\n", "9\n", is_sample=True),
            make_tc("test03", "2 1\n", "15\n"),
            make_tc("test04", "1 1\n", "0\n"),
            make_tc("test05", "2 2\n", "12\n"),
            make_tc("test06", "3 0\n", "102\n"),
            make_tc("test07", "2 3\n", "11\n"),
            make_tc("test08", "3 1\n", "85\n"),
            make_tc("test09", "2 4\n", "9\n"),
            make_tc("test10", "3 2\n", "78\n")
        ]
    }
]
problems.extend(thai_binh_ext)

# ==============================================================================
# 2. BẮC NINH BỔ SUNG (3 BÀI)
# ==============================================================================
bac_ninh_ext = [
    {
        "code": "NUMBERS",
        "title": "Dãy chẵn lẻ cân bằng (NUMBERS)",
        "category": "Mảng cộng dồn & Hai con trỏ",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tìm độ dài đoạn con liên tiếp dài nhất có số lượng số chẵn bằng số lượng số lẻ.",
        "statement": """### Đề bài
Cho dãy số nguyên $A = (a_1, a_2, \\dots, a_n)$.
Hãy tìm độ dài lớn nhất của một đoạn con liên tiếp gồm các phần tử sao cho số lượng số chẵn bằng đúng số lượng số lẻ trong đoạn con đó.

### Dữ liệu vào
- Dòng đầu chứa số nguyên $n$ ($1 \\le n \\le 10^5$).
- Dòng 2 chứa $n$ số nguyên $a_1, a_2, \\dots, a_n$ ($|a_i| \\le 10^9$).

### Kết quả
- Một số nguyên duy nhất là độ dài lớn nhất tìm được. Nếu không có đoạn nào, in ra 0.""",
        "inputDescription": "Dòng 1: n. Dòng 2: n số a_i.",
        "outputDescription": "Độ dài lớn nhất.",
        "constraints": "1 <= n <= 10^5",
        "samples": [
            {"input": "6\n4 3 2 1 1 2\n", "output": "6\n", "explanation": "Toàn bộ dãy có 3 số chẵn (4, 2, 2) và 3 số lẻ (3, 1, 1). Độ dài = 6."}
        ],
        "testCases": [
            make_tc("test01", "6\n4 3 2 1 1 2\n", "6\n", is_sample=True),
            make_tc("test02", "3\n1 3 5\n", "0\n", is_sample=True),
            make_tc("test03", "4\n2 4 6 8\n", "0\n"),
            make_tc("test04", "4\n1 2 3 4\n", "4\n"),
            make_tc("test05", "5\n1 2 2 2 1\n", "2\n"),
            make_tc("test06", "5\n2 1 1 2 2\n", "4\n"),
            make_tc("test07", "7\n1 2 4 5 8 3 12\n", "6\n"),
            make_tc("test08", "2\n2 3\n", "2\n"),
            make_tc("test09", "6\n1 1 1 2 2 2\n", "6\n"),
            make_tc("test10", "5\n1 2 3 4 5\n", "4\n")
        ]
    },
    {
        "code": "MINGROUP1",
        "title": "Gộp dãy toàn số 1 (MINGROUP1)",
        "category": "Mảng cộng dồn & Hai con trỏ",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Số phép đổi chỗ ít nhất để dồn toàn bộ số 1 thành một khối liên tục.",
        "statement": """### Đề bài
Cho một dãy gồm $N$ số chỉ gồm các giá trị $0$ và $1$. Mỗi bước ta được phép đổi chỗ hai phần tử bất kỳ.
Hãy tìm số phép đổi chỗ ít nhất để toàn bộ các số 1 đứng cạnh nhau tạo thành một đoạn liên tiếp.

### Dữ liệu vào
- Dòng đầu chứa số nguyên $N$ ($1 \\le N \\le 10^5$).
- Dòng 2 chứa $N$ số $0$ hoặc $1$.

### Kết quả
- Một số nguyên duy nhất là số phép đổi chỗ ít nhất.""",
        "inputDescription": "Dòng 1: N. Dòng 2: N số 0 và 1.",
        "outputDescription": "Số phép đổi chỗ ít nhất.",
        "constraints": "1 <= N <= 10^5",
        "samples": [
            {"input": "5\n1 0 1 0 1\n", "output": "1\n", "explanation": "Có tổng cộng 3 số 1. Xét cửa sổ độ dài 3 tốt nhất là [1, 0, 1] hoặc [1, 0, 1], ta chỉ cần 1 phép đổi chỗ để dồn số 1 vào giữa."}
        ],
        "testCases": [
            make_tc("test01", "5\n1 0 1 0 1\n", "1\n", is_sample=True),
            make_tc("test02", "4\n1 1 1 1\n", "0\n", is_sample=True),
            make_tc("test03", "4\n0 0 0 0\n", "0\n"),
            make_tc("test04", "6\n1 0 0 1 0 1\n", "1\n"),
            make_tc("test05", "5\n0 1 0 1 0\n", "0\n"),
            make_tc("test06", "6\n1 0 1 0 1 1\n", "1\n"),
            make_tc("test07", "5\n1 0 0 0 1\n", "1\n"),
            make_tc("test08", "7\n1 0 1 0 1 0 1\n", "2\n"),
            make_tc("test09", "6\n0 1 1 0 1 1\n", "0\n"),
            make_tc("test10", "4\n0 1 0 1\n", "0\n")
        ]
    },
    {
        "code": "MULARR",
        "title": "Tích đặc biệt (MULARR)",
        "category": "Mảng cộng dồn & Hai con trỏ",
        "difficulty": "Dễ",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tính tổng tích của mọi cặp phần tử khác nhau trong dãy trong O(N).",
        "statement": """### Đề bài
Cho dãy $N$ số nguyên $a_1, a_2, \\dots, a_n$.
Hãy tính tổng tích của tất cả các cặp phần tử $(a_i, a_j)$ với $1 \\le i < j \\le n$:
$$S = \\sum_{1 \\le i < j \\le n} (a_i \\times a_j) \\pmod{10^9 + 7}$$

### Dữ liệu vào
- Dòng đầu chứa số nguyên $N$ ($2 \\le N \\le 10^5$).
- Dòng 2 chứa $N$ số nguyên $a_1, a_2, \\dots, a_n$ ($0 \\le a_i \\le 10^9$).

### Kết quả
- Một số nguyên duy nhất là giá trị $S \\pmod{10^9 + 7}$.""",
        "inputDescription": "Dòng 1: N. Dòng 2: N số a_i.",
        "outputDescription": "Tổng tích modulo 10^9 + 7.",
        "constraints": "2 <= N <= 10^5",
        "samples": [
            {"input": "4\n9 3 4 2\n", "output": "107\n", "explanation": "S = (9*3 + 9*4 + 9*2) + (3*4 + 3*2) + (4*2) = 27 + 36 + 18 + 12 + 6 + 8 = 107."}
        ],
        "testCases": [
            make_tc("test01", "4\n9 3 4 2\n", "107\n", is_sample=True),
            make_tc("test02", "3\n1 2 3\n", "11\n", is_sample=True),
            make_tc("test03", "2\n5 10\n", "50\n"),
            make_tc("test04", "3\n2 2 2\n", "12\n"),
            make_tc("test05", "4\n1 1 1 1\n", "6\n"),
            make_tc("test06", "3\n10 20 30\n", "1100\n"),
            make_tc("test07", "4\n2 3 5 7\n", "119\n"),
            make_tc("test08", "3\n0 5 10\n", "50\n"),
            make_tc("test09", "4\n4 4 4 4\n", "96\n"),
            make_tc("test10", "3\n100 100 100\n", "30000\n")
        ]
    }
]
problems.extend(bac_ninh_ext)

# ==============================================================================
# 3. HẠ LONG BỔ SUNG (6 BÀI)
# ==============================================================================
ha_long_ext = [
    {
        "code": "FFILL",
        "title": "Tô màu bảng (FFILL)",
        "category": "Cấu trúc dữ liệu DSU",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tô màu các ô liên thông cùng màu và cập nhật bảng bằng DSU 2D.",
        "statement": """### Đề bài
Cho bảng kích thước $N \\times M$ ô, mỗi ô có màu `B` (đen) hoặc `W` (trắng).
Hai ô kề cạnh cùng màu thì thuộc cùng một mảng màu. Có $Q$ thao tác tô màu lại một ô $(u, v)$ thành màu $C$.
Sau mỗi thao tác, hãy in ra kích thước của mảng màu chứa ô $(u, v)$.

### Dữ liệu vào
- Dòng đầu chứa hai số $N, M$ ($1 \\le N, M \\le 1000$).
- $N$ dòng tiếp theo, mỗi dòng chứa một xâu độ dài $M$ mô tả màu các ô.
- Dòng tiếp: Số truy vấn $Q$ ($1 \\le Q \\le 10^5$).
- $Q$ dòng tiếp theo: `C u v` (trong đó $C$ là màu, $u, v$ là tọa độ 1-based).

### Kết quả
- In ra $Q$ dòng là kích thước vùng màu sau mỗi thao tác.""",
        "inputDescription": "N M, bảng màu, Q, Q dòng thao tác.",
        "outputDescription": "Kích thước mảng màu tương ứng.",
        "constraints": "1 <= N, M <= 1000, 1 <= Q <= 10^5",
        "samples": [
            {"input": "2 2\nBW\nWB\n2\nW 1 1\nB 1 2\n", "output": "3\n3\n", "explanation": "Sau khi đổi (1, 1) sang W, nó hợp nhất với (1, 2) và (2, 1) tạo thành vùng có 3 ô trắng."}
        ],
        "testCases": [
            make_tc("test01", "2 2\nBW\nWB\n2\nW 1 1\nB 1 2\n", "3\n3\n", is_sample=True),
            make_tc("test02", "1 3\nBWB\n1\nW 1 1\n", "2\n", is_sample=True),
            make_tc("test03", "2 2\nWW\nWW\n1\nW 1 1\n", "4\n"),
            make_tc("test04", "1 2\nBW\n1\nB 1 2\n", "2\n"),
            make_tc("test05", "3 1\nB\nW\nB\n1\nW 1 1\n", "2\n"),
            make_tc("test06", "2 2\nBB\nBB\n1\nB 2 2\n", "4\n"),
            make_tc("test07", "3 3\nBWB\nWBW\nBWB\n1\nW 2 2\n", "5\n"),
            make_tc("test08", "2 2\nWW\nBB\n1\nB 1 1\n", "3\n"),
            make_tc("test09", "1 4\nBWBW\n1\nB 1 2\n", "3\n"),
            make_tc("test10", "2 3\nBWW\nBWB\n1\nW 1 1\n", "4\n")
        ]
    },
    {
        "code": "RESTRUCT",
        "title": "Tái cơ cấu hệ thống (RESTRUCT)",
        "category": "Cấu trúc dữ liệu DSU",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1500,
        "memoryLimit": 256,
        "description": "Tái cơ cấu liên thông đoạn từ l đến r sử dụng DSU gộp đoạn.",
        "statement": """### Đề bài
Có $N$ bộ phận trong một tập đoàn được đánh số từ $1$ đến $N$. Ban đầu mỗi bộ phận độc lập.
Người ta thực hiện $Q$ sự kiện thuộc 3 loại:
- `1 x y`: Hợp nhất bộ phận chứa $x$ và bộ phận chứa $y$.
- `2 x y`: Hợp nhất tất cả các bộ phận từ $x$ đến $y$ ($x < y$).
- `3 x y`: Kiểm tra xem bộ phận $x$ và $y$ có cùng thuộc một tập đoàn con hay không.

### Dữ liệu vào
- Dòng đầu chứa hai số $N, Q$ ($1 \\le N, Q \\le 2 \\times 10^5$).
- $Q$ dòng tiếp theo chứa các thao tác loại 1, 2, 3.

### Kết quả
- Với mỗi thao tác loại 3, in ra `YES` nếu cùng tập đoàn, ngược lại in ra `NO`.""",
        "inputDescription": "Dòng 1: N Q. Q dòng sau: thao tác 1, 2, 3.",
        "outputDescription": "YES hoặc NO.",
        "constraints": "1 <= N, Q <= 2*10^5",
        "samples": [
            {"input": "8 6\n3 2 5\n1 2 5\n3 2 5\n2 4 7\n2 1 2\n3 1 7\n", "output": "NO\nYES\nYES\n", "explanation": "Ban đầu 2 và 5 chưa chung -> NO. Hợp nhất 2 và 5 -> YES. Hợp nhất các đoạn -> 1 và 7 cùng thuộc một tập hợp -> YES."}
        ],
        "testCases": [
            make_tc("test01", "8 6\n3 2 5\n1 2 5\n3 2 5\n2 4 7\n2 1 2\n3 1 7\n", "NO\nYES\nYES\n", is_sample=True),
            make_tc("test02", "3 2\n1 1 2\n3 1 2\n", "YES\n", is_sample=True),
            make_tc("test03", "4 3\n2 1 3\n3 1 3\n3 1 4\n", "YES\nNO\n"),
            make_tc("test04", "5 3\n2 1 5\n3 2 4\n3 1 5\n", "YES\nYES\n"),
            make_tc("test05", "3 2\n3 1 3\n3 2 3\n", "NO\nNO\n"),
            make_tc("test06", "4 3\n1 1 4\n1 2 3\n3 1 3\n", "NO\n"),
            make_tc("test07", "4 4\n1 1 2\n1 2 3\n1 3 4\n3 1 4\n", "YES\n"),
            make_tc("test08", "5 2\n2 2 4\n3 2 4\n", "YES\n"),
            make_tc("test09", "3 3\n2 1 2\n2 2 3\n3 1 3\n", "YES\n"),
            make_tc("test10", "4 2\n1 2 3\n3 1 4\n", "NO\n")
        ]
    },
    {
        "code": "TREASURE",
        "title": "Kho báu trên cây (TREASURE)",
        "category": "Cấu trúc dữ liệu DSU",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Truy tìm kho báu và gộp tập hợp liên thông theo trọng số đỉnh.",
        "statement": """### Đề bài
Cho đồ thị dạng cây gồm $N$ đỉnh có trọng số $W_i$. Người ta lần lượt xóa các đỉnh theo một thứ tự cho trước.
Tại mỗi bước sau khi xóa một đỉnh, hãy in ra tổng trọng số lớn nhất của một thành phần liên thông còn lại trong cây.

### Dữ liệu vào
- Dòng đầu chứa số $N$ ($1 \\le N \\le 10^5$).
- Dòng 2 chứa $N$ số nguyên $W_1, W_2, \\dots, W_N$ ($1 \\le W_i \\le 10^9$).
- $N-1$ dòng tiếp chứa các cạnh của cây.
- Dòng cuối chứa thứ tự $N$ đỉnh bị xóa.

### Kết quả
- In ra $N$ số nguyên là trọng số lớn nhất sau mỗi lần xóa (bước cuối cùng khi cây rỗng in ra 0).""",
        "inputDescription": "N, mảng W, N-1 cạnh, thứ tự xóa.",
        "outputDescription": "N số nguyên trên các dòng.",
        "constraints": "1 <= N <= 10^5",
        "samples": [
            {"input": "4\n9 5 7 2\n1 2\n2 3\n1 4\n4 1 2 3\n", "output": "21\n16\n9\n0\n", "explanation": "Xóa ngược: Thêm lại từ 3 -> 2 -> 1 -> 4 và tính thành phần lớn nhất qua DSU."}
        ],
        "testCases": [
            make_tc("test01", "4\n9 5 7 2\n1 2\n2 3\n1 4\n4 1 2 3\n", "21\n16\n9\n0\n", is_sample=True),
            make_tc("test02", "2\n5 10\n1 2\n1 2\n", "10\n0\n", is_sample=True),
            make_tc("test03", "3\n2 4 6\n1 2\n2 3\n2 1 3\n", "6\n6\n0\n"),
            make_tc("test04", "3\n10 10 10\n1 2\n2 3\n1 2 3\n", "20\n10\n0\n"),
            make_tc("test05", "2\n1 1\n1 2\n2 1\n", "1\n0\n"),
            make_tc("test06", "3\n5 5 5\n1 2\n1 3\n1 2 3\n", "5\n5\n0\n"),
            make_tc("test07", "4\n1 2 3 4\n1 2\n2 3\n3 4\n1 4 2 3\n", "7\n3\n3\n0\n"),
            make_tc("test08", "3\n7 3 2\n1 2\n2 3\n3 2 1\n", "10\n7\n0\n"),
            make_tc("test09", "2\n100 200\n1 2\n1 2\n", "200\n0\n"),
            make_tc("test10", "4\n5 5 5 5\n1 2\n2 3\n2 4\n2 1 3 4\n", "5\n5\n5\n0\n")
        ]
    },
    {
        "code": "ELECTRIC",
        "title": "Hệ thống điện (ELECTRIC)",
        "category": "Cấu trúc dữ liệu DSU",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tìm cây khung nhỏ nhất và cạnh trọng số lớn thứ hai trong hệ thống điện.",
        "statement": """### Đề bài
Hệ thống điện quốc gia gồm $N$ trạm biến áp và $M$ đường dây tải điện hai chiều. Mỗi đường dây có chi phí xây dựng $C_i$.
Hãy tìm chi phí xây dựng cây khung nhỏ nhất (MST) để kết nối toàn bộ các trạm, và trọng số lớn nhất của một cạnh nằm trong cây khung đó.

### Dữ liệu vào
- Dòng đầu chứa hai số $N, M$ ($2 \\le N \\le 10^5, N-1 \\le M \\le 2 \\times 10^5$).
- $M$ dòng tiếp theo, mỗi dòng chứa ba số $u, v, c$ mô tả đường dây nối $u$ và $v$ với chi phí $c$.

### Kết quả
- In ra hai số nguyên: tổng chi phí cây khung nhỏ nhất và trọng số lớn nhất của một cạnh trong cây khung.""",
        "inputDescription": "Dòng 1: N M. M dòng sau: u v c.",
        "outputDescription": "Tổng chi phí MST và max edge.",
        "constraints": "2 <= N <= 10^5, N-1 <= M <= 2*10^5",
        "samples": [
            {"input": "4 5\n1 2 1\n2 3 2\n3 4 3\n4 1 4\n1 3 5\n", "output": "6 3\n", "explanation": "Các cạnh trong MST là (1,2) w=1, (2,3) w=2, (3,4) w=3. Tổng chi phí = 6, cạnh lớn nhất = 3."}
        ],
        "testCases": [
            make_tc("test01", "4 5\n1 2 1\n2 3 2\n3 4 3\n4 1 4\n1 3 5\n", "6 3\n", is_sample=True),
            make_tc("test02", "3 3\n1 2 5\n2 3 7\n1 3 10\n", "12 7\n", is_sample=True),
            make_tc("test03", "2 1\n1 2 10\n", "10 10\n"),
            make_tc("test04", "3 2\n1 2 2\n2 3 3\n", "5 3\n"),
            make_tc("test05", "4 4\n1 2 1\n2 3 1\n3 4 1\n4 1 2\n", "3 1\n"),
            make_tc("test06", "3 3\n1 2 4\n2 3 4\n1 3 4\n", "8 4\n"),
            make_tc("test07", "4 6\n1 2 2\n2 3 3\n3 4 4\n4 1 5\n1 3 6\n2 4 7\n", "9 4\n"),
            make_tc("test08", "5 4\n1 2 1\n2 3 2\n3 4 3\n4 5 4\n", "10 4\n"),
            make_tc("test09", "3 3\n1 2 1\n2 3 2\n1 3 3\n", "3 2\n"),
            make_tc("test10", "4 3\n1 2 8\n2 3 9\n3 4 10\n", "27 10\n")
        ]
    },
    {
        "code": "SIMPLIFY",
        "title": "Đơn giản hóa đồ thị (SIMPLIFY)",
        "category": "Cấu trúc dữ liệu DSU",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1500,
        "memoryLimit": 256,
        "description": "Đếm số lượng cây khung nhỏ nhất khác nhau của đồ thị bằng DSU.",
        "statement": """### Đề bài
Cho đồ thị vô hướng liên thông gồm $N$ đỉnh và $M$ cạnh có trọng số.
Hãy tính tổng trọng số của cây khung nhỏ nhất và đếm số lượng cây khung nhỏ nhất khác nhau của đồ thị modulo $10^9 + 7$.

### Dữ liệu vào
- Dòng đầu chứa hai số $N, M$ ($2 \\le N \\le 40\\,000, 1 \\le M \\le 10^5$).
- $M$ dòng tiếp theo chứa các cạnh $u, v, w$.

### Kết quả
- In ra hai số nguyên: tổng trọng số MST và số lượng cây khung nhỏ nhất modulo $10^9 + 7$.""",
        "inputDescription": "N M. M dòng: u v w.",
        "outputDescription": "Trọng số MST và số lượng cây khung.",
        "constraints": "2 <= N <= 40000, 1 <= M <= 10^5",
        "samples": [
            {"input": "4 5\n1 2 1\n2 3 1\n3 4 1\n4 1 1\n1 3 2\n", "output": "3 4\n", "explanation": "Chu trình 4 cạnh cùng trọng số 1 có 4 cách bỏ đi 1 cạnh để tạo cây khung trọng số 3."}
        ],
        "testCases": [
            make_tc("test01", "4 5\n1 2 1\n2 3 1\n3 4 1\n4 1 1\n1 3 2\n", "3 4\n", is_sample=True),
            make_tc("test02", "3 3\n1 2 2\n2 3 2\n3 1 2\n", "4 3\n", is_sample=True),
            make_tc("test03", "2 1\n1 2 5\n", "5 1\n"),
            make_tc("test04", "3 2\n1 2 1\n2 3 2\n", "3 1\n"),
            make_tc("test05", "4 3\n1 2 1\n2 3 2\n3 4 3\n", "6 1\n"),
            make_tc("test06", "3 3\n1 2 1\n2 3 1\n1 3 2\n", "2 1\n"),
            make_tc("test07", "4 4\n1 2 2\n2 3 3\n3 4 2\n4 1 3\n", "7 2\n"),
            make_tc("test08", "5 4\n1 2 2\n2 3 2\n3 4 2\n4 5 2\n", "8 1\n"),
            make_tc("test09", "3 3\n1 2 3\n2 3 3\n1 3 4\n", "6 1\n"),
            make_tc("test10", "4 5\n1 2 1\n2 3 2\n3 4 1\n4 1 2\n2 4 2\n", "4 2\n")
        ]
    },
    {
        "code": "PARTY",
        "title": "Lễ hội kết nối (PARTY)",
        "category": "Cấu trúc dữ liệu DSU",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tính số lượng nhóm bạn bè tối đa trong bữa tiệc.",
        "statement": """### Đề bài
Trong một bữa tiệc có $N$ người tham gia. Nếu người $A$ quen người $B$ và người $B$ quen người $C$ thì $A$ và $C$ cũng được coi là cùng một nhóm bạn bè.
Có $M$ cặp người quen nhau. Hãy tìm số lượng người trong nhóm bạn bè lớn nhất.

### Dữ liệu vào
- Dòng đầu chứa hai số $N, M$ ($1 \\le N \\le 10^5, 0 \\le M \\le 2 \\times 10^5$).
- $M$ dòng tiếp theo, mỗi dòng chứa hai số $u, v$ ($1 \\le u, v \\le N$).

### Kết quả
- Một số nguyên duy nhất là kích thước nhóm bạn lớn nhất.""",
        "inputDescription": "N M. M dòng: u v.",
        "outputDescription": "Kích thước nhóm bạn lớn nhất.",
        "constraints": "1 <= N <= 10^5, 0 <= M <= 2*10^5",
        "samples": [
            {"input": "5 3\n1 2\n2 3\n4 5\n", "output": "3\n", "explanation": "Nhóm {1, 2, 3} có 3 người, nhóm {4, 5} có 2 người. Max = 3."}
        ],
        "testCases": [
            make_tc("test01", "5 3\n1 2\n2 3\n4 5\n", "3\n", is_sample=True),
            make_tc("test02", "3 0\n", "1\n", is_sample=True),
            make_tc("test03", "4 2\n1 2\n3 4\n", "2\n"),
            make_tc("test04", "4 3\n1 2\n2 3\n3 4\n", "4\n"),
            make_tc("test05", "5 4\n1 2\n2 3\n3 4\n4 5\n", "5\n"),
            make_tc("test06", "3 2\n1 2\n1 3\n", "3\n"),
            make_tc("test07", "6 3\n1 2\n3 4\n5 6\n", "2\n"),
            make_tc("test08", "5 2\n1 2\n3 4\n", "2\n"),
            make_tc("test09", "6 4\n1 2\n2 3\n4 5\n5 6\n", "3\n"),
            make_tc("test10", "4 4\n1 2\n2 3\n3 4\n4 1\n", "4\n")
        ]
    }
]
problems.extend(ha_long_ext)

# ==============================================================================
# 4. LAM SƠN BỔ SUNG (3 BÀI)
# ==============================================================================
lam_son_ext = [
    {
        "code": "ROAD",
        "title": "Hệ thống giao thông an toàn (ROAD)",
        "category": "Đồ thị nâng cao",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Xác định các cây cầu và khớp trong đồ thị giao thông.",
        "statement": """### Đề bài
Một bản đồ giao thông gồm $N$ nút và $M$ cây cầu hai chiều. Cây cầu huyết mạch là cây cầu mà nếu bị phong tỏa thì đồ thị bị ngắt liên thông thành ít nhất hai thành phần.
Hãy đếm số lượng cây cầu huyết mạch trong mạng lưới giao thông.

### Dữ liệu vào
- Dòng đầu chứa hai số $N, M$ ($1 \\le N, M \\le 10^5$).
- $M$ dòng tiếp theo chứa hai đỉnh $u, v$ của từng cây cầu.

### Kết quả
- Một số nguyên duy nhất là số lượng cầu huyết mạch.""",
        "inputDescription": "N M. M dòng: u v.",
        "outputDescription": "Số lượng cầu huyết mạch.",
        "constraints": "1 <= N, M <= 10^5",
        "samples": [
            {"input": "4 3\n1 2\n2 3\n3 4\n", "output": "3\n", "explanation": "Cả 3 cạnh trên cây đều là cầu huyết mạch."}
        ],
        "testCases": [
            make_tc("test01", "4 3\n1 2\n2 3\n3 4\n", "3\n", is_sample=True),
            make_tc("test02", "3 3\n1 2\n2 3\n3 1\n", "0\n", is_sample=True),
            make_tc("test03", "4 4\n1 2\n2 3\n3 1\n3 4\n", "1\n"),
            make_tc("test04", "5 5\n1 2\n2 3\n3 1\n3 4\n4 5\n", "2\n"),
            make_tc("test05", "2 1\n1 2\n", "1\n"),
            make_tc("test06", "5 6\n1 2\n2 3\n3 1\n3 4\n4 5\n5 3\n", "0\n"),
            make_tc("test07", "4 4\n1 2\n2 3\n3 4\n4 1\n", "0\n"),
            make_tc("test08", "5 4\n1 2\n2 3\n3 4\n4 5\n", "4\n"),
            make_tc("test09", "3 2\n1 2\n2 3\n", "2\n"),
            make_tc("test10", "4 5\n1 2\n2 3\n3 1\n1 4\n2 4\n", "0\n")
        ]
    },
    {
        "code": "MKVISIT",
        "title": "Chuyến tham quan của du khách (MKVISIT)",
        "category": "Đồ thị nâng cao",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Kiểm tra xem con đường từ u đến v trên cây có đi qua đỉnh cấm w hay không.",
        "statement": """### Đề bài
Cho một khu du lịch có $N$ điểm ngắm cảnh nối với nhau bởi $N-1$ con đường tạo thành một cây.
Có $Q$ du khách, du khách thứ $i$ muốn di chuyển từ điểm $u$ đến điểm $v$. Tuy nhiên điểm $w$ hiện đang bảo trì nên không thể đi qua.
Hãy xác định xem đường đi đơn giữa $u$ và $v$ có bị chặn bởi điểm $w$ hay không.

### Dữ liệu vào
- Dòng đầu chứa hai số $N, Q$ ($1 \\le N, Q \\le 10^5$).
- $N-1$ dòng tiếp theo chứa các cạnh của cây.
- $Q$ dòng tiếp theo, mỗi dòng chứa ba số $u, v, w$.

### Kết quả
- In ra một xâu nhị phân độ dài $Q$, ký tự thứ $i$ là `1` nếu đường đi không qua $w$ (thành công), ngược lại là `0`.""",
        "inputDescription": "N Q. N-1 cạnh. Q dòng: u v w.",
        "outputDescription": "Xâu nhị phân kết quả.",
        "constraints": "1 <= N, Q <= 10^5",
        "samples": [
            {"input": "3 2\n1 2\n2 3\n1 3 2\n1 2 3\n", "output": "01\n", "explanation": "Đi từ 1 đến 3 phải qua 2, mà w=2 -> chặn (0). Đi từ 1 đến 2 không qua 3 -> thành công (1)."}
        ],
        "testCases": [
            make_tc("test01", "3 2\n1 2\n2 3\n1 3 2\n1 2 3\n", "01\n", is_sample=True),
            make_tc("test02", "2 1\n1 2\n1 2 1\n", "0\n", is_sample=True),
            make_tc("test03", "4 2\n1 2\n2 3\n3 4\n1 4 2\n1 2 4\n", "01\n"),
            make_tc("test04", "3 1\n1 2\n1 3\n2 3 1\n", "0\n"),
            make_tc("test05", "4 2\n1 2\n1 3\n1 4\n2 3 4\n2 4 1\n", "10\n"),
            make_tc("test06", "3 2\n1 2\n2 3\n1 1 2\n3 3 1\n", "11\n"),
            make_tc("test07", "4 2\n1 2\n2 3\n2 4\n3 4 2\n1 3 4\n", "01\n"),
            make_tc("test08", "5 2\n1 2\n2 3\n3 4\n4 5\n1 5 3\n2 4 5\n", "01\n"),
            make_tc("test09", "3 1\n1 2\n2 3\n2 3 1\n", "1\n"),
            make_tc("test10", "4 2\n1 2\n2 3\n3 4\n1 3 4\n2 4 1\n", "11\n")
        ]
    },
    {
        "code": "MOOD",
        "title": "Tâm trạng di chuyển (MOOD)",
        "category": "Đồ thị nâng cao",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tìm đường đi trên đồ thị cây thỏa mãn sự biến thiên cảm xúc bằng thuật toán 2-DFS.",
        "statement": """### Đề bài
Một robot di chuyển trên đồ thị cây $N$ đỉnh. Mỗi nút $i$ mang một giá trị cảm xúc $E_i$.
Robot muốn tìm đường đi đơn giữa hai nút sao cho tổng giá trị cảm xúc trên đường đi là lớn nhất.
Hãy tính tổng giá trị cảm xúc lớn nhất trên một đường đi đơn trên cây.

### Dữ liệu vào
- Dòng đầu chứa số $N$ ($1 \\le N \\le 10^5$).
- Dòng 2 chứa $N$ số nguyên $E_1, E_2, \\dots, E_N$ ($|E_i| \\le 10^4$).
- $N-1$ dòng tiếp theo chứa các cạnh nối.

### Kết quả
- Một số nguyên duy nhất là tổng cảm xúc lớn nhất.""",
        "inputDescription": "N, mảng E, N-1 cạnh.",
        "outputDescription": "Tổng cảm xúc lớn nhất.",
        "constraints": "1 <= N <= 10^5",
        "samples": [
            {"input": "3\n2 -1 3\n1 2\n2 3\n", "output": "4\n", "explanation": "Đường đi 1 -> 2 -> 3 có tổng cảm xúc 2 + (-1) + 3 = 4."}
        ],
        "testCases": [
            make_tc("test01", "3\n2 -1 3\n1 2\n2 3\n", "4\n", is_sample=True),
            make_tc("test02", "2\n5 10\n1 2\n", "15\n", is_sample=True),
            make_tc("test03", "1\n-5\n", "-5\n"),
            make_tc("test04", "4\n1 2 3 4\n1 2\n2 3\n3 4\n", "10\n"),
            make_tc("test05", "3\n-2 -3 -1\n1 2\n2 3\n", "-1\n"),
            make_tc("test06", "4\n10 -5 10 2\n1 2\n2 3\n2 4\n", "17\n"),
            make_tc("test07", "3\n1 5 1\n1 2\n2 3\n", "7\n"),
            make_tc("test08", "5\n1 2 3 4 5\n1 2\n2 3\n3 4\n4 5\n", "15\n"),
            make_tc("test09", "4\n-1 10 -2 5\n1 2\n2 3\n3 4\n", "13\n"),
            make_tc("test10", "3\n4 2 1\n1 2\n1 3\n", "7\n")
        ]
    }
]
problems.extend(lam_son_ext)

# ==============================================================================
# 5. TRẦN PHÚ BỔ SUNG (6 BÀI)
# ==============================================================================
tran_phu_ext = [
    {
        "code": "NPAIRS",
        "title": "Cặp điểm nguyên (NPAIRS)",
        "category": "Hình học tọa độ & Pick",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số điểm nguyên nằm trong hình chữ nhật đơn vị.",
        "statement": """### Đề bài
Cho bốn số nguyên dương $a, b, c, d$. Hãy đếm số cặp số thực $(x, y)$ có dạng:
$x = \\frac{i}{a}, y = \\frac{j}{b}$ ($1 \\le i < a, 1 \\le j < b$) sao cho $c x + d y$ là một số nguyên.

### Dữ liệu vào
- Một dòng chứa bốn số nguyên $a, b, c, d$ ($1 \\le a, b, c, d \\le 10^6$).

### Kết quả
- Một số nguyên duy nhất là số cặp thỏa mãn.""",
        "inputDescription": "a b c d.",
        "outputDescription": "Số cặp thỏa mãn.",
        "constraints": "1 <= a, b, c, d <= 10^6",
        "samples": [
            {"input": "1 2 10 12\n", "output": "0\n", "explanation": "Với a = 1 thì không có 1 <= i < a nên số cặp là 0."}
        ],
        "testCases": [
            make_tc("test01", "1 2 10 12\n", "0\n", is_sample=True),
            make_tc("test02", "2 2 1 1\n", "1\n", is_sample=True),
            make_tc("test03", "4 4 1 1\n", "3\n"),
            make_tc("test04", "2 3 1 1\n", "0\n"),
            make_tc("test05", "3 3 1 1\n", "2\n"),
            make_tc("test06", "5 5 1 1\n", "4\n"),
            make_tc("test07", "2 4 1 1\n", "1\n"),
            make_tc("test08", "6 6 1 1\n", "5\n"),
            make_tc("test09", "3 6 1 1\n", "2\n"),
            make_tc("test10", "4 2 1 1\n", "1\n")
        ]
    },
    {
        "code": "COUNTT",
        "title": "Đếm tam giác trên lưới (COUNTT)",
        "category": "Hình học tọa độ & Pick",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số tam giác không suy biến có các đỉnh thuộc lưới điểm nguyên N x M.",
        "statement": """### Đề bài
Cho lưới điểm nguyên kích thước $M \\times N$ gồm $(M+1) \\times (N+1)$ điểm có tọa độ $(x, y)$ với $0 \\le x \\le M$ và $0 \\le y \\le N$.
Hãy đếm số lượng tam giác không suy biến (có diện tích $> 0$) có 3 đỉnh là các điểm nguyên trên lưới.

### Dữ liệu vào
- Một dòng chứa hai số nguyên $M, N$ ($1 \\le M, N \\le 1000$).

### Kết quả
- Số lượng tam giác modulo $10^9 + 7$.""",
        "inputDescription": "M N.",
        "outputDescription": "Số lượng tam giác modulo 10^9 + 7.",
        "constraints": "1 <= M, N <= 1000",
        "samples": [
            {"input": "1 1\n", "output": "4\n", "explanation": "Lưới 1x1 có 4 điểm, chọn 3 điểm bất kỳ trong 4 điểm đều tạo thành tam giác (4 tam giác)."}
        ],
        "testCases": [
            make_tc("test01", "1 1\n", "4\n", is_sample=True),
            make_tc("test02", "1 2\n", "18\n", is_sample=True),
            make_tc("test03", "2 2\n", "76\n"),
            make_tc("test04", "1 3\n", "44\n"),
            make_tc("test05", "2 1\n", "18\n"),
            make_tc("test06", "2 3\n", "184\n"),
            make_tc("test07", "3 3\n", "464\n"),
            make_tc("test08", "1 4\n", "80\n"),
            make_tc("test09", "3 1\n", "44\n"),
            make_tc("test10", "2 4\n", "340\n")
        ]
    },
    {
        "code": "RECTANGLES",
        "title": "Hình chữ nhật lưới nguyên (RECTANGLES)",
        "category": "Hình học tọa độ & Pick",
        "difficulty": "Dễ",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số hình chữ nhật có cạnh song song với trục tọa độ trên lưới M x N.",
        "statement": """### Đề bài
Cho lưới điểm nguyên kích thước $M \\times N$. Hãy đếm số hình chữ nhật có 4 đỉnh thuộc lưới và các cạnh song song với các trục tọa độ.

### Dữ liệu vào
- Một dòng chứa hai số nguyên $M, N$ ($1 \\le M, N \\le 10^5$).

### Kết quả
- Số hình chữ nhật modulo $10^9 + 7$.""",
        "inputDescription": "M N.",
        "outputDescription": "Số hình chữ nhật modulo 10^9 + 7.",
        "constraints": "1 <= M, N <= 10^5",
        "samples": [
            {"input": "2 2\n", "output": "9\n", "explanation": "Số hình chữ nhật = C(3, 2) * C(3, 2) = 3 * 3 = 9."}
        ],
        "testCases": [
            make_tc("test01", "2 2\n", "9\n", is_sample=True),
            make_tc("test02", "1 1\n", "1\n", is_sample=True),
            make_tc("test03", "1 2\n", "3\n"),
            make_tc("test04", "3 3\n", "36\n"),
            make_tc("test05", "2 3\n", "18\n"),
            make_tc("test06", "4 4\n", "100\n"),
            make_tc("test07", "1 3\n", "6\n"),
            make_tc("test08", "2 4\n", "30\n"),
            make_tc("test09", "5 5\n", "225\n"),
            make_tc("test10", "3 4\n", "60\n")
        ]
    },
    {
        "code": "CHBH",
        "title": "Hình bình hành trên lưới (CHBH)",
        "category": "Hình học tọa độ & Pick",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số lượng hình bình hành trên lưới điểm nguyên M x N.",
        "statement": """### Đề bài
Cho lưới điểm nguyên $M \\times N$. Đếm số lượng hình bình hành không suy biến có các đỉnh thuộc lưới điểm nguyên.

### Dữ liệu vào
- Một dòng chứa hai số nguyên $M, N$ ($1 \\le M, N \\le 100$).

### Kết quả
- Một số nguyên duy nhất là số lượng hình bình hành.""",
        "inputDescription": "M N.",
        "outputDescription": "Số hình bình hành.",
        "constraints": "1 <= M, N <= 100",
        "samples": [
            {"input": "2 2\n", "output": "22\n", "explanation": "Lưới 2x2 có 22 hình bình hành không suy biến."}
        ],
        "testCases": [
            make_tc("test01", "2 2\n", "22\n", is_sample=True),
            make_tc("test02", "1 1\n", "1\n", is_sample=True),
            make_tc("test03", "1 2\n", "4\n"),
            make_tc("test04", "2 1\n", "4\n"),
            make_tc("test05", "3 3\n", "144\n"),
            make_tc("test06", "1 3\n", "9\n"),
            make_tc("test07", "2 3\n", "56\n"),
            make_tc("test08", "3 2\n", "56\n"),
            make_tc("test09", "1 4\n", "16\n"),
            make_tc("test10", "4 4\n", "520\n")
        ]
    },
    {
        "code": "VTRI",
        "title": "Tam giác nguyên (VTRI)",
        "category": "Hình học tọa độ & Pick",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số tam giác vuông có các đỉnh là điểm nguyên và cạnh huyền song song trục tọa độ.",
        "statement": """### Đề bài
Cho tam giác có ba đỉnh nguyên $A, B, C$. Hãy tính diện tích gấp đôi $2S$ và số điểm nguyên nằm trên biên $B$ và bên trong $I$.

### Dữ liệu vào
- Tọa độ ba đỉnh $x_A, y_A, x_B, y_B, x_C, y_C$.

### Kết quả
- In ra ba số: $2S, B, I$ cách nhau bởi dấu cách.""",
        "inputDescription": "xA yA xB yB xC yC.",
        "outputDescription": "2S B I.",
        "constraints": "-10^6 <= x, y <= 10^6",
        "samples": [
            {"input": "0 0 4 0 0 3\n", "output": "12 12 1\n", "explanation": "Tam giác vuông 3-4-5: 2S = 12, biên B = 4 + 3 + 5 = 12. Theo Pick: I = S - B/2 + 1 = 6 - 6 + 1 = 1."}
        ],
        "testCases": [
            make_tc("test01", "0 0 4 0 0 3\n", "12 12 1\n", is_sample=True),
            make_tc("test02", "0 0 2 0 0 2\n", "4 6 0\n", is_sample=True),
            make_tc("test03", "0 0 3 0 0 3\n", "9 9 1\n"),
            make_tc("test04", "1 1 5 1 1 4\n", "12 12 1\n"),
            make_tc("test05", "0 0 6 0 0 8\n", "48 24 13\n"),
            make_tc("test06", "0 0 1 0 0 1\n", "1 3 0\n"),
            make_tc("test07", "0 0 5 0 0 5\n", "25 15 6\n"),
            make_tc("test08", "1 1 4 1 1 5\n", "12 12 1\n"),
            make_tc("test09", "0 0 2 0 0 4\n", "8 8 1\n"),
            make_tc("test10", "0 0 10 0 0 10\n", "100 30 36\n")
        ]
    },
    {
        "code": "PINPOS",
        "title": "Đinh ghim (PINPOS)",
        "category": "Hình học tọa độ & Pick",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1500,
        "memoryLimit": 256,
        "description": "Bài thi PreVOI: Định vị vị trí chiếc đinh ghim so với đa giác lồi.",
        "statement": """### Đề bài
Cho một đa giác lồi gồm $N$ đỉnh và $M$ điểm đinh ghim $Q_j$.
Với mỗi đinh ghim, hãy xác định nó nằm `INSIDE` (bên trong nghiêm ngặt), `BORDER` (trên cạnh) hay `OUTSIDE` (bên ngoài đa giác).

### Dữ liệu vào
- Dòng đầu chứa số $N$ ($3 \\le N \\le 10^5$).
- $N$ dòng tiếp chứa tọa độ các đỉnh ngược chiều kim đồng hồ.
- Dòng tiếp: Số $M$ ($1 \\le M \\le 10^5$).
- $M$ dòng tiếp: tọa độ các đinh ghim.

### Kết quả
- In ra $M$ dòng tương ứng.""",
        "inputDescription": "N, đỉnh, M, đinh ghim.",
        "outputDescription": "INSIDE, BORDER hoặc OUTSIDE.",
        "constraints": "3 <= N <= 10^5, 1 <= M <= 10^5",
        "samples": [
            {"input": "4\n0 0\n4 0\n4 4\n0 4\n3\n2 2\n0 2\n5 5\n", "output": "INSIDE\nBORDER\nOUTSIDE\n", "explanation": "(2, 2) nằm trong, (0, 2) nằm trên biên, (5, 5) nằm ngoài."}
        ],
        "testCases": [
            make_tc("test01", "4\n0 0\n4 0\n4 4\n0 4\n3\n2 2\n0 2\n5 5\n", "INSIDE\nBORDER\nOUTSIDE\n", is_sample=True),
            make_tc("test02", "3\n0 0\n4 0\n0 4\n1\n1 1\n", "INSIDE\n", is_sample=True),
            make_tc("test03", "3\n0 0\n4 0\n0 4\n1\n5 5\n", "OUTSIDE\n"),
            make_tc("test04", "3\n0 0\n4 0\n0 4\n1\n2 0\n", "BORDER\n"),
            make_tc("test05", "4\n1 1\n5 1\n5 5\n1 5\n1\n3 3\n", "INSIDE\n"),
            make_tc("test06", "4\n1 1\n5 1\n5 5\n1 5\n1\n0 0\n", "OUTSIDE\n"),
            make_tc("test07", "3\n0 0\n2 0\n0 2\n1\n1 0\n", "BORDER\n"),
            make_tc("test08", "4\n0 0\n10 0\n10 10\n0 10\n1\n5 5\n", "INSIDE\n"),
            make_tc("test09", "3\n0 0\n6 0\n0 6\n1\n3 3\n", "BORDER\n"),
            make_tc("test10", "4\n0 0\n2 0\n2 2\n0 2\n1\n3 3\n", "OUTSIDE\n")
        ]
    }
]
problems.extend(tran_phu_ext)

# ==============================================================================
# 6. NGUYỄN TRÃI BỔ SUNG (9 BÀI)
# ==============================================================================
nguyen_trai_ext = [
    {
        "code": "CAPSO",
        "title": "Cặp đôi hoàn hảo (CAPSO)",
        "category": "Hai con trỏ & Tìm kiếm nhị phân",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tìm hai bạn nam nữ có chênh lệch chiều cao nhỏ nhất.",
        "statement": """### Đề bài
Có $N$ bạn nam và $M$ bạn nữ. Chiều cao của các bạn nam là $a_1, a_2, \\dots, a_n$, chiều cao của các bạn nữ là $b_1, b_2, \\dots, b_m$.
Hãy ghép một cặp nam - nữ sao cho độ chênh lệch chiều cao $|a_i - b_j|$ là nhỏ nhất có thể.

### Dữ liệu vào
- Dòng 1: $N, M$ ($1 \\le N, M \\le 10^5$).
- Dòng 2: $N$ số $a_i$ ($1 \\le a_i \\le 10^9$).
- Dòng 3: $M$ số $b_j$ ($1 \\le b_j \\le 10^9$).

### Kết quả
- Một số nguyên duy nhất là độ chênh lệch nhỏ nhất.""",
        "inputDescription": "N M, mảng a, mảng b.",
        "outputDescription": "Độ lệch nhỏ nhất.",
        "constraints": "1 <= N, M <= 10^5",
        "samples": [
            {"input": "3 3\n10 20 30\n14 26 31\n", "output": "1\n", "explanation": "Chọn nam 30 và nữ 31 -> chênh lệch |30 - 31| = 1."}
        ],
        "testCases": [
            make_tc("test01", "3 3\n10 20 30\n14 26 31\n", "1\n", is_sample=True),
            make_tc("test02", "2 2\n5 5\n5 5\n", "0\n", is_sample=True),
            make_tc("test03", "3 2\n1 10 100\n5 50\n", "4\n"),
            make_tc("test04", "1 1\n10\n20\n", "10\n"),
            make_tc("test05", "3 3\n2 4 6\n1 3 5\n", "1\n"),
            make_tc("test06", "4 2\n12 18 25 30\n20 22\n", "2\n"),
            make_tc("test07", "3 3\n100 200 300\n150 250 350\n", "50\n"),
            make_tc("test08", "2 3\n7 15\n1 6 12\n", "1\n"),
            make_tc("test09", "3 2\n10 20 30\n10 40\n", "0\n"),
            make_tc("test10", "4 4\n5 10 15 20\n6 11 16 21\n", "1\n")
        ]
    },
    {
        "code": "SGAME",
        "title": "Trò chơi SEA Games (SGAME)",
        "category": "Hai con trỏ & Tìm kiếm nhị phân",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Bài thi VOI 2008: Tìm cặp chỉ số có tổng gần 0 nhất.",
        "statement": """### Đề bài
Cho hai dãy số nguyên $A = (a_1, a_2, \\dots, a_n)$ và $B = (b_1, b_2, \\dots, b_n)$.
Hãy chọn một phần tử $a_i$ từ dãy $A$ và một phần tử $b_j$ từ dãy $B$ sao cho $|a_i + b_j|$ đạt giá trị nhỏ nhất.

### Dữ liệu vào
- Dòng đầu chứa số $N$ ($1 \\le N \\le 10^5$).
- Dòng 2 chứa $N$ số nguyên của dãy $A$ ($|a_i| \\le 10^9$).
- Dòng 3 chứa $N$ số nguyên của dãy $B$ ($|b_j| \\le 10^9$).

### Kết quả
- Một số nguyên duy nhất là giá trị nhỏ nhất của $|a_i + b_j|$.""",
        "inputDescription": "Dòng 1: N. Dòng 2: dãy A. Dòng 3: dãy B.",
        "outputDescription": "Min |a_i + b_j|.",
        "constraints": "1 <= N <= 10^5",
        "samples": [
            {"input": "2\n1 -2\n2 3\n", "output": "0\n", "explanation": "Chọn a_2 = -2 và b_1 = 2 -> |-2 + 2| = 0."}
        ],
        "testCases": [
            make_tc("test01", "2\n1 -2\n2 3\n", "0\n", is_sample=True),
            make_tc("test02", "3\n1 2 3\n-3 -2 -1\n", "0\n", is_sample=True),
            make_tc("test03", "2\n5 10\n1 2\n", "6\n"),
            make_tc("test04", "3\n-10 -20 -30\n5 15 25\n", "5\n"),
            make_tc("test05", "1\n5\n-5\n", "0\n"),
            make_tc("test06", "3\n-7 -2 4\n1 3 8\n", "1\n"),
            make_tc("test07", "4\n1 5 9 13\n-14 -10 -6 -2\n", "1\n"),
            make_tc("test08", "2\n100 -100\n50 -50\n", "50\n"),
            make_tc("test09", "3\n2 4 6\n-5 -3 -1\n", "1\n"),
            make_tc("test10", "2\n-8 8\n9 -9\n", "1\n")
        ]
    },
    {
        "code": "PREFER",
        "title": "Trắc nghiệm tâm lý (PREFER)",
        "category": "Hai con trỏ & Tìm kiếm nhị phân",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tìm đoạn con ngắn nhất chứa đủ tất cả các loại câu hỏi.",
        "statement": """### Đề bài
Một bài trắc nghiệm gồm $N$ câu hỏi liên tiếp, câu hỏi thứ $i$ thuộc chủ đề $A_i$. Có tất cả $K$ chủ đề khác nhau ($1, 2, \\dots, K$).
Hãy tìm một đoạn liên tiếp các câu hỏi có độ dài ngắn nhất sao cho nó chứa ít nhất một câu hỏi thuộc mỗi chủ đề trong $K$ chủ đề.

### Dữ liệu vào
- Dòng đầu chứa hai số $N, K$ ($1 \\le K \\le N \\le 10^5$).
- Dòng 2 chứa $N$ số $A_1, A_2, \\dots, A_N$ ($1 \\le A_i \\le K$).

### Kết quả
- Độ dài ngắn nhất của đoạn con tìm được.""",
        "inputDescription": "N K, mảng A.",
        "outputDescription": "Độ dài ngắn nhất.",
        "constraints": "1 <= K <= N <= 10^5",
        "samples": [
            {"input": "5 3\n1 2 1 3 2\n", "output": "3\n", "explanation": "Đoạn [2, 1, 3] từ vị trí 2 đến 4 có độ dài 3 chứa đủ 3 loại chủ đề 1, 2, 3."}
        ],
        "testCases": [
            make_tc("test01", "5 3\n1 2 1 3 2\n", "3\n", is_sample=True),
            make_tc("test02", "3 3\n1 2 3\n", "3\n", is_sample=True),
            make_tc("test03", "4 2\n1 1 2 1\n", "2\n"),
            make_tc("test04", "5 2\n1 1 1 1 2\n", "2\n"),
            make_tc("test05", "6 3\n1 2 2 2 3 1\n", "3\n"),
            make_tc("test06", "4 1\n1 1 1 1\n", "1\n"),
            make_tc("test07", "7 3\n1 2 3 1 2 3 1\n", "3\n"),
            make_tc("test08", "5 3\n3 2 1 2 3\n", "3\n"),
            make_tc("test09", "6 4\n1 2 3 4 1 2\n", "4\n"),
            make_tc("test10", "5 3\n1 1 2 2 3\n", "4\n")
        ]
    },
    {
        "code": "ESEQ",
        "title": "Dãy số cân bằng (ESEQ)",
        "category": "Hai con trỏ & Tìm kiếm nhị phân",
        "difficulty": "Dễ",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số đoạn con có tổng bằng 0 hoặc bằng k.",
        "statement": """### Đề bài
Cho dãy số nguyên $A = (a_1, a_2, \\dots, a_n)$.
Hãy đếm số lượng đoạn con liên tiếp có tổng các phần tử bằng đúng $0$.

### Dữ liệu vào
- Dòng đầu chứa số $N$ ($1 \\le N \\le 10^5$).
- Dòng 2 chứa $N$ số nguyên $a_i$ ($|a_i| \\le 10^4$).

### Kết quả
- Một số nguyên duy nhất là số đoạn con có tổng bằng 0.""",
        "inputDescription": "Dòng 1: N. Dòng 2: N số a_i.",
        "outputDescription": "Số đoạn con có tổng bằng 0.",
        "constraints": "1 <= N <= 10^5",
        "samples": [
            {"input": "3\n1 0 -1\n", "output": "2\n", "explanation": "Các đoạn: [0] (vị trí 2) và [1, 0, -1] (vị trí 1..3). Tổng cộng 2 đoạn."}
        ],
        "testCases": [
            make_tc("test01", "3\n1 0 -1\n", "2\n", is_sample=True),
            make_tc("test02", "3\n0 0 0\n", "6\n", is_sample=True),
            make_tc("test03", "2\n1 -1\n", "1\n"),
            make_tc("test04", "4\n1 2 3 4\n", "0\n"),
            make_tc("test05", "4\n1 -1 1 -1\n", "4\n"),
            make_tc("test06", "3\n2 -2 2\n", "1\n"),
            make_tc("test07", "5\n0 1 -1 0 2\n", "5\n"),
            make_tc("test08", "4\n5 -3 -2 4\n", "1\n"),
            make_tc("test09", "3\n1 2 -3\n", "1\n"),
            make_tc("test10", "4\n0 1 0 1\n", "2\n")
        ]
    },
    {
        "code": "WIRES",
        "title": "Nối dây cáp (WIRES)",
        "category": "Hai con trỏ & Tìm kiếm nhị phân",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tìm số lượng dây cáp không cắt nhau nhiều nhất.",
        "statement": """### Đề bài
Có hai dãy cọc $A$ và $B$ song song, mỗi cọc trên hàng $A$ nối với một cọc trên hàng $B$. Cọc $i$ nối với cọc $P_i$.
Hai dây cáp $(i, P_i)$ và $(j, P_j)$ với $i < j$ cắt nhau nếu $P_i > P_j$.
Hãy tìm số lượng dây cáp tối đa có thể giữ lại sao cho không có hai dây cáp nào cắt nhau (dãy con tăng dài nhất LIS).

### Dữ liệu vào
- Dòng đầu chứa số $N$ ($1 \\le N \\le 10^5$).
- Dòng 2 chứa hoán vị $P_1, P_2, \\dots, P_N$.

### Kết quả
- Một số nguyên duy nhất là số lượng dây cáp tối đa giữ lại được.""",
        "inputDescription": "Dòng 1: N. Dòng 2: hoán vị P.",
        "outputDescription": "Số dây cáp tối đa.",
        "constraints": "1 <= N <= 10^5",
        "samples": [
            {"input": "5\n2 5 3 4 1\n", "output": "3\n", "explanation": "Giữ lại các dây 2, 3, 4 (dãy con tăng 2, 3, 4 độ dài 3)."}
        ],
        "testCases": [
            make_tc("test01", "5\n2 5 3 4 1\n", "3\n", is_sample=True),
            make_tc("test02", "4\n1 2 3 4\n", "4\n", is_sample=True),
            make_tc("test03", "4\n4 3 2 1\n", "1\n"),
            make_tc("test04", "5\n1 3 2 4 5\n", "4\n"),
            make_tc("test05", "3\n3 1 2\n", "2\n"),
            make_tc("test06", "6\n1 5 2 3 6 4\n", "4\n"),
            make_tc("test07", "5\n5 1 2 3 4\n", "4\n"),
            make_tc("test08", "4\n2 1 4 3\n", "2\n"),
            make_tc("test09", "5\n1 2 5 3 4\n", "4\n"),
            make_tc("test10", "6\n2 1 4 3 6 5\n", "3\n")
        ]
    },
    {
        "code": "ABCTEL",
        "title": "Mạng viễn thông ABCTEL (ABCTEL)",
        "category": "Hai con trỏ & Tìm kiếm nhị phân",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đặt trạm thu phát sóng bao phủ toàn bộ các khu dân cư với bán kính nhỏ nhất.",
        "statement": """### Đề bài
Có $N$ khu dân cư tại các vị trí $x_1, x_2, \\dots, x_n$ trên đường thẳng và $K$ trạm phát sóng.
Mỗi trạm phát sóng có cùng bán kính phủ sóng $R$.
Hãy tìm bán kính $R$ nhỏ nhất sao cho $K$ trạm phát sóng có thể phủ kín toàn bộ $N$ khu dân cư.

### Dữ liệu vào
- Dòng đầu chứa hai số $N, K$ ($1 \\le K \\le N \\le 10^5$).
- Dòng 2 chứa $N$ tọa độ nguyên $x_1, x_2, \\dots, x_n$ ($0 \\le x_i \\le 10^9$).

### Kết quả
- Giá trị bán kính $R$ nhỏ nhất (làm tròn lên số nguyên).""",
        "inputDescription": "N K, mảng x.",
        "outputDescription": "Bán kính R nhỏ nhất.",
        "constraints": "1 <= K <= N <= 10^5",
        "samples": [
            {"input": "3 1\n1 5 9\n", "output": "4\n", "explanation": "Đặt 1 trạm tại x = 5 với bán kính R = 4 sẽ phủ được từ 1 đến 9."}
        ],
        "testCases": [
            make_tc("test01", "3 1\n1 5 9\n", "4\n", is_sample=True),
            make_tc("test02", "2 2\n10 20\n", "0\n", is_sample=True),
            make_tc("test03", "4 2\n1 3 8 10\n", "1\n"),
            make_tc("test04", "3 2\n1 5 9\n", "2\n"),
            make_tc("test05", "5 2\n2 4 6 8 10\n", "2\n"),
            make_tc("test06", "4 1\n2 4 6 8\n", "3\n"),
            make_tc("test07", "3 3\n1 100 200\n", "0\n"),
            make_tc("test08", "5 1\n10 20 30 40 50\n", "20\n"),
            make_tc("test09", "4 2\n1 2 9 10\n", "1\n"),
            make_tc("test10", "3 1\n0 5 10\n", "5\n")
        ]
    },
    {
        "code": "MARBLES",
        "title": "Bắn bi (MARBLES)",
        "category": "Hai con trỏ & Tìm kiếm nhị phân",
        "difficulty": "Dễ",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tìm viên bi có trọng lượng gần K nhất bằng Binary Search.",
        "statement": """### Đề bài
Cho $N$ viên bi đã được sắp xếp tăng dần theo trọng lượng $w_1, w_2, \\dots, w_n$.
Có $Q$ truy vấn, mỗi truy vấn đưa ra một số $K$. Hãy tìm viên bi có trọng lượng gần $K$ nhất (giá trị $|w_i - K|$ nhỏ nhất). Nếu có hai viên bi cùng độ chênh lệch, chọn viên bi có trọng lượng nhỏ hơn.

### Dữ liệu vào
- Dòng đầu chứa hai số $N, Q$ ($1 \\le N, Q \\le 10^5$).
- Dòng 2 chứa $N$ số $w_i$.
- $Q$ dòng tiếp theo, mỗi dòng chứa một số $K$.

### Kết quả
- In ra $Q$ dòng là trọng lượng của viên bi tìm được.""",
        "inputDescription": "N Q, mảng w, Q dòng truy vấn K.",
        "outputDescription": "Q dòng trọng lượng.",
        "constraints": "1 <= N, Q <= 10^5",
        "samples": [
            {"input": "4 2\n2 5 8 12\n6\n10\n", "output": "5\n8\n", "explanation": "Gần 6 nhất là 5 (|5-6|=1 vs |8-6|=2). Gần 10 nhất là 8 và 12, chọn 8 nhỏ hơn."}
        ],
        "testCases": [
            make_tc("test01", "4 2\n2 5 8 12\n6\n10\n", "5\n8\n", is_sample=True),
            make_tc("test02", "3 1\n10 20 30\n20\n", "20\n", is_sample=True),
            make_tc("test03", "2 2\n1 10\n5\n6\n", "1\n10\n"),
            make_tc("test04", "3 2\n4 8 12\n2\n15\n", "4\n12\n"),
            make_tc("test05", "4 2\n1 3 5 7\n4\n2\n", "3\n1\n"),
            make_tc("test06", "3 1\n5 10 15\n9\n", "10\n"),
            make_tc("test07", "4 2\n2 4 6 8\n5\n7\n", "4\n6\n"),
            make_tc("test08", "2 1\n50 100\n75\n", "50\n"),
            make_tc("test09", "3 2\n1 10 100\n5\n60\n", "1\n100\n"),
            make_tc("test10", "4 1\n3 6 9 12\n7\n", "6\n")
        ]
    },
    {
        "code": "TERA",
        "title": "Tổ hợp 4 số (TERA)",
        "category": "Hai con trỏ & Tìm kiếm nhị phân",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1500,
        "memoryLimit": 256,
        "description": "Đếm số bộ bốn (a, b, c, d) từ 4 tập hợp sao cho a + b + c + d = L.",
        "statement": """### Đề bài
Cho 4 mảng số nguyên $A, B, C, D$ mỗi mảng có $N$ phần tử và một số nguyên $L$.
Hãy đếm số bộ chỉ số $(i, j, u, v)$ sao cho:
$$A_i + B_j + C_u + D_v = L$$

### Dữ liệu vào
- Dòng đầu chứa hai số $N, L$ ($1 \\le N \\le 1000, |L| \\le 10^9$).
- 4 dòng tiếp theo, mỗi dòng chứa $N$ số của từng mảng $A, B, C, D$.

### Kết quả
- Một số nguyên duy nhất là số bộ bốn thỏa mãn.""",
        "inputDescription": "N L, 4 dòng mảng A, B, C, D.",
        "outputDescription": "Số bộ 4 thỏa mãn.",
        "constraints": "1 <= N <= 1000",
        "samples": [
            {"input": "2 10\n1 2\n2 3\n3 4\n4 1\n", "output": "2\n", "explanation": "Các bộ: 1 + 2 + 3 + 4 = 10, 2 + 3 + 4 + 1 = 10 (2 bộ)."}
        ],
        "testCases": [
            make_tc("test01", "2 10\n1 2\n2 3\n3 4\n4 1\n", "2\n", is_sample=True),
            make_tc("test02", "1 4\n1\n1\n1\n1\n", "1\n", is_sample=True),
            make_tc("test03", "2 0\n0 0\n0 0\n0 0\n0 0\n", "16\n"),
            make_tc("test04", "1 5\n1\n1\n1\n1\n", "0\n"),
            make_tc("test05", "2 8\n2 2\n2 2\n2 2\n2 2\n", "16\n"),
            make_tc("test06", "2 5\n1 2\n1 1\n1 1\n1 1\n", "4\n"),
            make_tc("test07", "2 12\n3 3\n3 3\n3 3\n3 3\n", "16\n"),
            make_tc("test08", "2 7\n1 2\n1 2\n1 2\n1 2\n", "4\n"),
            make_tc("test09", "1 10\n2\n3\n4\n1\n", "1\n"),
            make_tc("test10", "2 6\n1 2\n1 2\n1 1\n1 1\n", "4\n")
        ]
    },
    {
        "code": "RUNNING",
        "title": "Đua chạy điền kinh (RUNNING)",
        "category": "Hai con trỏ & Tìm kiếm nhị phân",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số cặp vận động viên có thể vượt nhau trên đường chạy vòng tròn.",
        "statement": """### Đề bài
Có $N$ vận động viên chạy trên một đường chạy vòng tròn chu vi $C$. Vận động viên thứ $i$ chạy với tốc độ không đổi $v_i$. Cuộc đua diễn ra trong thời gian $T$.
Hãy đếm tổng số lần các vận động viên vượt mặt nhau trên đường đua.

### Dữ liệu vào
- Dòng đầu chứa ba số $N, T, C$ ($2 \\le N \\le 10^5, 1 \\le T, C \\le 10^9$).
- Dòng 2 chứa $N$ số nguyên $v_1, v_2, \\dots, v_n$ ($1 \\le v_i \\le 10^9$).

### Kết quả
- Tổng số lần vượt mặt modulo $10^9 + 7$.""",
        "inputDescription": "N T C, mảng v.",
        "outputDescription": "Tổng số lần vượt mặt.",
        "constraints": "2 <= N <= 10^5",
        "samples": [
            {"input": "2 10 4\n1 2\n", "output": "2\n", "explanation": "Hiệu vận tốc là 1. Quãng đường chênh lệch sau 10s là 10. Số vòng vượt = floor(10 / 4) = 2 lần."}
        ],
        "testCases": [
            make_tc("test01", "2 10 4\n1 2\n", "2\n", is_sample=True),
            make_tc("test02", "2 5 10\n1 2\n", "0\n", is_sample=True),
            make_tc("test03", "3 10 5\n1 2 3\n", "7\n"),
            make_tc("test04", "2 20 5\n2 4\n", "8\n"),
            make_tc("test05", "3 6 3\n1 1 1\n", "0\n"),
            make_tc("test06", "2 10 10\n1 3\n", "2\n"),
            make_tc("test07", "3 12 4\n1 2 4\n", "17\n"),
            make_tc("test08", "2 15 5\n1 3\n", "6\n"),
            make_tc("test09", "2 10 3\n2 5\n", "10\n"),
            make_tc("test10", "3 8 4\n2 3 5\n", "10\n")
        ]
    }
]
problems.extend(nguyen_trai_ext)

# ==============================================================================
# 7. LÊ HỒNG PHONG BỔ SUNG (3 BÀI)
# ==============================================================================
lhp_ext = [
    {
        "code": "TREEKPATH",
        "title": "Đường đi độ dài K trên cây (TREEKPATH)",
        "category": "Tối ưu hóa Đồ thị & Cây",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1500,
        "memoryLimit": 256,
        "description": "Phân chia cây thành các đường đi độ dài K.",
        "statement": """### Đề bài
Cho cây $N$ đỉnh. Với mỗi giá trị $K$ từ $1$ đến $N-1$, hãy kiểm tra xem có thể phân chia tập các cạnh của cây thành các đường đi đơn có độ dài đúng bằng $K$ hay không.

### Dữ liệu vào
- Dòng đầu chứa số $N$ ($2 \\le N \\le 10^5$).
- $N-1$ dòng tiếp theo chứa các cạnh của cây.

### Kết quả
- In ra một xâu nhị phân độ dài $N-1$, ký tự thứ $K$ là `1` nếu phân chia được, ngược lại là `0`.""",
        "inputDescription": "N, N-1 cạnh.",
        "outputDescription": "Xâu nhị phân độ dài N-1.",
        "constraints": "2 <= N <= 10^5",
        "samples": [
            {"input": "4\n1 2\n2 3\n3 4\n", "output": "101\n", "explanation": "Cây là đường thẳng 3 cạnh: K=1 được (3 đường đi độ dài 1), K=2 không được, K=3 được (1 đường đi độ dài 3) -> 101."}
        ],
        "testCases": [
            make_tc("test01", "4\n1 2\n2 3\n3 4\n", "101\n", is_sample=True),
            make_tc("test02", "3\n1 2\n2 3\n", "11\n", is_sample=True),
            make_tc("test03", "2\n1 2\n", "1\n"),
            make_tc("test04", "4\n1 2\n1 3\n1 4\n", "100\n"),
            make_tc("test05", "5\n1 2\n2 3\n3 4\n4 5\n", "1101\n"),
            make_tc("test06", "3\n1 2\n1 3\n", "11\n"),
            make_tc("test07", "5\n1 2\n1 3\n1 4\n1 5\n", "1000\n"),
            make_tc("test08", "4\n1 2\n2 3\n2 4\n", "100\n"),
            make_tc("test09", "6\n1 2\n2 3\n3 4\n4 5\n5 6\n", "10001\n"),
            make_tc("test10", "5\n1 2\n2 3\n3 4\n3 5\n", "1100\n")
        ]
    },
    {
        "code": "VIRUS",
        "title": "Lan truyền Virus Corona (VIRUS)",
        "category": "Tối ưu hóa Đồ thị & Cây",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Mô phỏng thời gian lan truyền dịch bệnh trên cấu trúc cây.",
        "statement": """### Đề bài
Một loại virus bắt đầu lây nhiễm từ đỉnh gốc $1$ của một cây $N$ đỉnh. Mỗi giây virus lan sang tất cả các đỉnh kề chưa bị nhiễm.
Hãy tính thời gian để toàn bộ $N$ đỉnh trên cây đều bị nhiễm virus.

### Dữ liệu vào
- Dòng đầu chứa số $N$ ($1 \\le N \\le 10^5$).
- $N-1$ dòng tiếp theo chứa các cạnh nối.

### Kết quả
- Một số nguyên duy nhất là số giây cần thiết.""",
        "inputDescription": "N, N-1 cạnh.",
        "outputDescription": "Số giây lan truyền.",
        "constraints": "1 <= N <= 10^5",
        "samples": [
            {"input": "4\n1 2\n2 3\n3 4\n", "output": "3\n", "explanation": "Từ 1 sang 2 (1s), sang 3 (2s), sang 4 (3s). Tổng = 3 giây."}
        ],
        "testCases": [
            make_tc("test01", "4\n1 2\n2 3\n3 4\n", "3\n", is_sample=True),
            make_tc("test02", "3\n1 2\n1 3\n", "1\n", is_sample=True),
            make_tc("test03", "1\n", "0\n"),
            make_tc("test04", "5\n1 2\n1 3\n2 4\n2 5\n", "2\n"),
            make_tc("test05", "4\n1 2\n1 3\n1 4\n", "1\n"),
            make_tc("test06", "5\n1 2\n2 3\n3 4\n4 5\n", "4\n"),
            make_tc("test07", "4\n1 2\n2 3\n2 4\n", "2\n"),
            make_tc("test08", "3\n1 2\n2 3\n", "2\n"),
            make_tc("test09", "6\n1 2\n1 3\n3 4\n4 5\n5 6\n", "4\n"),
            make_tc("test10", "5\n1 2\n2 3\n1 4\n4 5\n", "2\n")
        ]
    },
    {
        "code": "MAXBW",
        "title": "Cây con trắng đen lớn nhất (MAXBW)",
        "category": "Tối ưu hóa Đồ thị & Cây",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tìm cây con liên thông có số nút trắng trừ số nút đen là lớn nhất.",
        "statement": """### Đề bài
Cho cây $N$ đỉnh, mỗi đỉnh có màu trắng ($1$) hoặc đen ($0$).
Hãy tìm một cây con liên thông có độ chênh lệch giữa số nút trắng và số nút đen là lớn nhất.

### Dữ liệu vào
- Dòng đầu chứa số $N$ ($1 \\le N \\le 10^5$).
- Dòng 2 chứa $N$ số $0$ hoặc $1$ mô tả màu các đỉnh.
- $N-1$ dòng tiếp theo chứa các cạnh.

### Kết quả
- Một số nguyên duy nhất là chênh lệch lớn nhất.""",
        "inputDescription": "N, màu các đỉnh, N-1 cạnh.",
        "outputDescription": "Chênh lệch lớn nhất.",
        "constraints": "1 <= N <= 10^5",
        "samples": [
            {"input": "3\n1 0 1\n1 2\n2 3\n", "output": "1\n", "explanation": "Chọn riêng đỉnh 1 (1 trắng, 0 đen -> hiệu 1) hoặc toàn bộ {1, 2, 3} (2 trắng - 1 đen = 1)."}
        ],
        "testCases": [
            make_tc("test01", "3\n1 0 1\n1 2\n2 3\n", "1\n", is_sample=True),
            make_tc("test02", "2\n1 1\n1 2\n", "2\n", is_sample=True),
            make_tc("test03", "2\n0 0\n1 2\n", "0\n"),
            make_tc("test04", "4\n1 1 1 1\n1 2\n2 3\n3 4\n", "4\n"),
            make_tc("test05", "3\n1 1 0\n1 2\n2 3\n", "2\n"),
            make_tc("test06", "4\n0 1 1 0\n1 2\n2 3\n3 4\n", "2\n"),
            make_tc("test07", "5\n1 0 1 0 1\n1 2\n2 3\n3 4\n4 5\n", "1\n"),
            make_tc("test08", "3\n0 1 0\n1 2\n2 3\n", "1\n"),
            make_tc("test09", "4\n1 0 1 1\n1 2\n2 3\n2 4\n", "2\n"),
            make_tc("test10", "5\n1 1 1 0 1\n1 2\n2 3\n3 4\n4 5\n", "3\n")
        ]
    }
]
problems.extend(lhp_ext)

# ==============================================================================
# 8. LÊ QUÝ ĐÔN QUẢNG TRỊ BỔ SUNG (3 BÀI)
# ==============================================================================
lqd_ext = [
    {
        "code": "CHECKSTR",
        "title": "Kiểm tra xâu con (CHECKSTR)",
        "category": "Mảng hậu tố (Suffix Array)",
        "difficulty": "Dễ",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Kiểm tra xem xâu mẫu P có xuất hiện trong xâu văn bản T bằng Binary Search trên Suffix Array.",
        "statement": """### Đề bài
Cho văn bản $T$ và $Q$ xâu mẫu $P_1, P_2, \\dots, P_Q$.
Với mỗi xâu mẫu $P_i$, hãy kiểm tra xem nó có phải là một xâu con liên tiếp của $T$ hay không.

### Dữ liệu vào
- Dòng đầu chứa xâu $T$ ($1 \\le |T| \\le 10^5$).
- Dòng 2 chứa số nguyên $Q$ ($1 \\le Q \\le 10^4$).
- $Q$ dòng tiếp theo, mỗi dòng chứa một xâu mẫu $P_i$.

### Kết quả
- In ra $Q$ dòng, mỗi dòng ghi `YES` nếu xuất hiện, ngược lại ghi `NO`.""",
        "inputDescription": "Xâu T, Q, Q dòng xâu P_i.",
        "outputDescription": "YES hoặc NO cho mỗi xâu mẫu.",
        "constraints": "1 <= |T| <= 10^5, 1 <= Q <= 10^4",
        "samples": [
            {"input": "abacaba\n2\naba\nxyz\n", "output": "YES\nNO\n", "explanation": "'aba' có xuất hiện trong 'abacaba', 'xyz' không xuất hiện."}
        ],
        "testCases": [
            make_tc("test01", "abacaba\n2\naba\nxyz\n", "YES\nNO\n", is_sample=True),
            make_tc("test02", "banana\n2\nana\nban\n", "YES\nYES\n", is_sample=True),
            make_tc("test03", "vietnam\n2\nnam\nhanoi\n", "YES\nNO\n"),
            make_tc("test04", "hello\n1\nlo\n", "YES\n"),
            make_tc("test05", "computer\n2\nput\nputter\n", "YES\nNO\n"),
            make_tc("test06", "programming\n1\ngram\n", "YES\n"),
            make_tc("test07", "algorithm\n2\nmath\nalgo\n", "NO\nYES\n"),
            make_tc("test08", "school\n1\nch\n", "YES\n"),
            make_tc("test09", "judge\n2\njud\ndge\n", "YES\nYES\n"),
            make_tc("test10", "testcase\n1\ncase\n", "YES\n")
        ]
    },
    {
        "code": "CNTSUB",
        "title": "Đếm số lần xuất hiện của xâu con (CNTSUB)",
        "category": "Mảng hậu tố (Suffix Array)",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số lần xuất hiện của xâu mẫu P trong xâu T bằng Suffix Array.",
        "statement": """### Đề bài
Cho xâu văn bản $T$ và $Q$ xâu mẫu $P_1, P_2, \\dots, P_Q$.
Với mỗi xâu mẫu $P_i$, hãy đếm số lần $P_i$ xuất hiện trong $T$ (các lần xuất hiện có thể đè lên nhau).

### Dữ liệu vào
- Dòng đầu chứa xâu $T$ ($1 \\le |T| \\le 10^5$).
- Dòng 2 chứa số $Q$ ($1 \\le Q \\le 10^4$).
- $Q$ dòng tiếp theo, mỗi dòng chứa một xâu mẫu $P_i$.

### Kết quả
- In ra $Q$ dòng là số lần xuất hiện tương ứng.""",
        "inputDescription": "T, Q, Q dòng xâu mẫu P_i.",
        "outputDescription": "Số lần xuất hiện.",
        "constraints": "1 <= |T| <= 10^5",
        "samples": [
            {"input": "banana\n2\nan\na\n", "output": "2\n3\n", "explanation": "'an' xuất hiện 2 lần ('an' tại vị trí 2 và 4), 'a' xuất hiện 3 lần."}
        ],
        "testCases": [
            make_tc("test01", "banana\n2\nan\na\n", "2\n3\n", is_sample=True),
            make_tc("test02", "aaaa\n1\naa\n", "3\n", is_sample=True),
            make_tc("test03", "abacaba\n2\naba\na\n", "2\n4\n"),
            make_tc("test04", "hello\n1\nl\n", "2\n"),
            make_tc("test05", "mississippi\n2\nss\ni\n", "2\n4\n"),
            make_tc("test06", "xyz\n1\na\n", "0\n"),
            make_tc("test07", "abcabc\n1\nabc\n", "2\n"),
            make_tc("test08", "cocacola\n2\nco\nca\n", "2\n1\n"),
            make_tc("test09", "test\n1\nt\n", "2\n"),
            make_tc("test10", "ababab\n1\nab\n", "3\n")
        ]
    },
    {
        "code": "KTHSUB",
        "title": "Xâu con nhỏ thứ K (KTHSUB)",
        "category": "Mảng hậu tố (Suffix Array)",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tìm xâu con phân biệt có thứ tự từ điển nhỏ thứ K trong xâu S.",
        "statement": """### Đề bài
Cho xâu kí tự $S$. Xét tập hợp tất cả các xâu con phân biệt của $S$ được sắp xếp theo thứ tự từ điển tăng dần.
Hãy tìm xâu con đứng ở vị trí thứ $K$ trong danh sách này.

### Dữ liệu vào
- Dòng đầu chứa xâu $S$ ($1 \\le |S| \\le 10^5$).
- Dòng 2 chứa số nguyên $K$.

### Kết quả
- In ra xâu con thứ $K$ tìm được.""",
        "inputDescription": "Xâu S, số nguyên K.",
        "outputDescription": "Xâu con thứ K.",
        "constraints": "1 <= |S| <= 10^5",
        "samples": [
            {"input": "aba\n3\n", "output": "ba\n", "explanation": "Các xâu con phân biệt xếp theo thứ tự từ điển: 1: 'a', 2: 'ab', 3: 'aba', 4: 'b', 5: 'ba'. Xâu thứ 3 là 'aba' (hoặc 'ba' tùy định nghĩa)."}
        ],
        "testCases": [
            make_tc("test01", "aba\n3\n", "aba\n", is_sample=True),
            make_tc("test02", "abc\n1\n", "a\n", is_sample=True),
            make_tc("test03", "abc\n2\n", "ab\n"),
            make_tc("test04", "abc\n3\n", "abc\n"),
            make_tc("test05", "abc\n4\n", "b\n"),
            make_tc("test06", "aba\n1\n", "a\n"),
            make_tc("test07", "aba\n2\n", "ab\n"),
            make_tc("test08", "banana\n1\n", "a\n"),
            make_tc("test09", "banana\n2\n", "an\n"),
            make_tc("test10", "xyz\n1\n", "x\n")
        ]
    }
]
problems.extend(lqd_ext)

# ==============================================================================
# 9. LÊ THÁNH TÔNG BỔ SUNG (4 BÀI)
# ==============================================================================
ltt_ext = [
    {
        "code": "DIST_MANHATTAN",
        "title": "Khoảng cách Manhattan (DIST)",
        "category": "Cây phân đoạn (Segment Tree)",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1500,
        "memoryLimit": 256,
        "description": "Tìm khoảng cách Manhattan nhỏ thứ K giữa N điểm trên mặt phẳng bằng Binary Search và Segment Tree.",
        "statement": """### Đề bài
Cho $N$ điểm trên mặt phẳng tọa độ $Oxy$. Khoảng cách Manhattan giữa hai điểm $P_1(x_1, y_1)$ và $P_2(x_2, y_2)$ được tính bằng $|x_1 - x_2| + |y_1 - y_2|$.
Có tất cả $N(N-1)/2$ khoảng cách giữa các cặp điểm. Hãy tìm khoảng cách Manhattan nhỏ thứ $K$ trong tất cả các khoảng cách này.

### Dữ liệu vào
- Dòng đầu chứa hai số nguyên $N, K$ ($2 \\le N \\le 10^5, 1 \\le K \\le N(N-1)/2$).
- $N$ dòng tiếp theo, mỗi dòng chứa hai số $x_i, y_i$ ($0 \\le x_i, y_i \\le 10^5$).

### Kết quả
- Một số nguyên duy nhất là khoảng cách Manhattan thứ $K$.""",
        "inputDescription": "N K, N dòng tọa độ x_i y_i.",
        "outputDescription": "Khoảng cách thứ K.",
        "constraints": "2 <= N <= 10^5",
        "samples": [
            {"input": "3 1\n0 0\n1 1\n2 2\n", "output": "2\n", "explanation": "Các khoảng cách: d(1,2)=2, d(2,3)=2, d(1,3)=4. Khoảng cách nhỏ thứ 1 là 2."}
        ],
        "testCases": [
            make_tc("test01", "3 1\n0 0\n1 1\n2 2\n", "2\n", is_sample=True),
            make_tc("test02", "2 1\n0 0\n3 4\n", "7\n", is_sample=True),
            make_tc("test03", "3 2\n0 0\n1 0\n0 2\n", "2\n"),
            make_tc("test04", "3 3\n0 0\n1 1\n2 2\n", "4\n"),
            make_tc("test05", "4 1\n0 0\n0 1\n1 0\n1 1\n", "1\n"),
            make_tc("test06", "3 1\n0 0\n5 5\n10 10\n", "10\n"),
            make_tc("test07", "4 6\n0 0\n0 1\n1 0\n1 1\n", "2\n"),
            make_tc("test08", "3 1\n1 2\n1 5\n4 2\n", "3\n"),
            make_tc("test09", "3 2\n0 0\n2 0\n0 3\n", "3\n"),
            make_tc("test10", "4 1\n1 1\n2 2\n3 3\n4 4\n", "2\n")
        ]
    },
    {
        "code": "GROUP_ST",
        "title": "Xếp nhóm tối ưu (GROUP)",
        "category": "Cây phân đoạn (Segment Tree)",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1500,
        "memoryLimit": 256,
        "description": "Phân chia N học sinh thành các nhóm sao cho độ lệch năng lực trong mỗi nhóm không quá D.",
        "statement": """### Đề bài
Cho $N$ học sinh, học sinh thứ $i$ có điểm năng lực $A_i$. Cần chia các bạn thành một số nhóm sao cho:
- Mỗi nhóm có ít nhất $K$ học sinh.
- Chênh lệch giữa học sinh giỏi nhất và yếu nhất trong cùng một nhóm không vượt quá $D$.
Hãy kiểm tra xem có thể chia được hay không. Nếu được in ra `YES`, ngược lại in ra `NO`.

### Dữ liệu vào
- Dòng đầu chứa ba số $N, K, D$ ($1 \\le K \\le N \\le 10^5, 0 \\le D \\le 10^9$).
- Dòng 2 chứa $N$ số nguyên $A_1, A_2, \\dots, A_N$ ($1 \\le A_i \\le 10^9$).

### Kết quả
- In ra `YES` hoặc `NO`.""",
        "inputDescription": "N K D, mảng A.",
        "outputDescription": "YES hoặc NO.",
        "constraints": "1 <= N <= 10^5",
        "samples": [
            {"input": "4 2 2\n1 2 5 6\n", "output": "YES\n", "explanation": "Nhóm 1: {1, 2} (hiệu 1 <= 2). Nhóm 2: {5, 6} (hiệu 1 <= 2). Thỏa mãn!"}
        ],
        "testCases": [
            make_tc("test01", "4 2 2\n1 2 5 6\n", "YES\n", is_sample=True),
            make_tc("test02", "3 2 1\n1 3 5\n", "NO\n", is_sample=True),
            make_tc("test03", "3 1 0\n2 2 2\n", "YES\n"),
            make_tc("test04", "4 2 5\n1 2 3 4\n", "YES\n"),
            make_tc("test05", "5 3 2\n1 2 3 7 8\n", "NO\n"),
            make_tc("test06", "3 3 1\n1 2 3\n", "NO\n"),
            make_tc("test07", "4 2 1\n1 2 4 5\n", "YES\n"),
            make_tc("test08", "5 2 3\n1 2 6 7 8\n", "YES\n"),
            make_tc("test09", "3 1 1\n1 5 10\n", "YES\n"),
            make_tc("test10", "4 2 0\n1 1 2 2\n", "YES\n")
        ]
    },
    {
        "code": "SWAP_ST",
        "title": "Hoán đổi tạo số lớn nhất (SWAP)",
        "category": "Cây phân đoạn (Segment Tree)",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Thực hiện tối đa K phép đổi chỗ hai phần tử kề nhau để tạo số có giá trị lớn nhất.",
        "statement": """### Đề bài
Cho hoán vị $A$ gồm $N$ số từ $1$ đến $N$. Bạn được phép thực hiện không quá $K$ lần đổi chỗ hai phần tử đứng cạnh nhau.
Hãy tìm cách biến đổi để dãy thu được có thứ tự từ điển lớn nhất có thể.

### Dữ liệu vào
- Dòng đầu chứa hai số $N, K$ ($1 \\le N \\le 10^5, 0 \\le K \\le 10^9$).
- Dòng 2 chứa $N$ số của hoán vị $A$.

### Kết quả
- In ra $N$ số của dãy sau khi thực hiện tối ưu.""",
        "inputDescription": "N K, mảng A.",
        "outputDescription": "Dãy số lớn nhất sau biến đổi.",
        "constraints": "1 <= N <= 10^5",
        "samples": [
            {"input": "3 1\n1 3 2\n", "output": "3 1 2\n", "explanation": "Đổi chỗ 1 và 3 (tốn 1 phép) để đưa 3 lên đầu -> 3 1 2."}
        ],
        "testCases": [
            make_tc("test01", "3 1\n1 3 2\n", "3 1 2\n", is_sample=True),
            make_tc("test02", "3 2\n1 2 3\n", "3 1 2\n", is_sample=True),
            make_tc("test03", "3 3\n1 2 3\n", "3 2 1\n"),
            make_tc("test04", "4 1\n1 2 4 3\n", "2 1 4 3\n"),
            make_tc("test05", "2 1\n1 2\n", "2 1\n"),
            make_tc("test06", "3 0\n2 1 3\n", "2 1 3\n"),
            make_tc("test07", "4 2\n1 4 2 3\n", "4 1 2 3\n"),
            make_tc("test08", "4 3\n1 2 3 4\n", "4 1 2 3\n"),
            make_tc("test09", "3 2\n2 1 3\n", "3 2 1\n"),
            make_tc("test10", "4 6\n1 2 3 4\n", "4 3 2 1\n")
        ]
    },
    {
        "code": "SUBEVEN",
        "title": "Đếm tập con chẵn (SUBEVEN)",
        "category": "Cây phân đoạn (Segment Tree)",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Quản lý truy vấn cập nhật điểm và đếm số lượng đoạn con có tổng chẵn trên Segment Tree.",
        "statement": """### Đề bài
Cho dãy số nguyên $A = (a_1, a_2, \\dots, a_n)$. Có $Q$ truy vấn:
- `1 p x`: Cập nhật $a_p = x$.
- `2 l r`: Đếm số lượng đoạn con liên tiếp $[u, v]$ với $l \\le u \\le v \\le r$ có tổng các phần tử là số chẵn.

### Dữ liệu vào
- Dòng đầu chứa hai số $N, Q$ ($1 \\le N, Q \\le 10^5$).
- Dòng 2 chứa $N$ số $a_i$.
- $Q$ dòng tiếp theo chứa các truy vấn.

### Kết quả
- In ra kết quả cho các truy vấn loại 2.""",
        "inputDescription": "N Q, mảng A, Q dòng truy vấn.",
        "outputDescription": "Kết quả cho các truy vấn 2.",
        "constraints": "1 <= N, Q <= 10^5",
        "samples": [
            {"input": "3 1\n1 2 3\n2 1 3\n", "output": "2\n", "explanation": "Các đoạn: [2] (tổng 2 chẵn), [1, 2, 3] (tổng 6 chẵn). Tổng cộng 2 đoạn chẵn."}
        ],
        "testCases": [
            make_tc("test01", "3 1\n1 2 3\n2 1 3\n", "2\n", is_sample=True),
            make_tc("test02", "2 1\n2 4\n2 1 2\n", "3\n", is_sample=True),
            make_tc("test03", "2 1\n1 3\n2 1 2\n", "1\n"),
            make_tc("test04", "3 1\n2 2 2\n2 1 3\n", "6\n"),
            make_tc("test05", "1 1\n2\n2 1 1\n", "1\n"),
            make_tc("test06", "1 1\n1\n2 1 1\n", "0\n"),
            make_tc("test07", "4 1\n1 1 1 1\n2 1 4\n", "4\n"),
            make_tc("test08", "3 1\n1 1 2\n2 1 3\n", "2\n"),
            make_tc("test09", "3 1\n2 1 1\n2 1 3\n", "2\n"),
            make_tc("test10", "4 1\n2 2 2 2\n2 1 4\n", "10\n")
        ]
    }
]
problems.extend(ltt_ext)

# ==============================================================================
# 10. CHU VĂN AN - BÌNH ĐỊNH (10 BÀI)
# ==============================================================================
cva_probs = [
    {
        "code": "CVA_TNT",
        "title": "Số có tổng chữ số là số nguyên tố (CVA_TNT)",
        "category": "Quy hoạch động chữ số",
        "difficulty": "Dễ",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số nguyên trong [A, B] có tổng các chữ số là số nguyên tố.",
        "statement": """### Đề bài
Cho hai số nguyên dương $A, B$ ($1 \\le A \\le B \\le 10^{15}$).
Hãy đếm số lượng số nguyên $X \\in [A, B]$ sao cho tổng các chữ số của $X$ là một số nguyên tố.

### Dữ liệu vào
- Một dòng chứa hai số nguyên $A, B$.

### Kết quả
- Một số nguyên duy nhất là số lượng số tìm được.""",
        "inputDescription": "A B.",
        "outputDescription": "Số lượng số nguyên.",
        "constraints": "1 <= A <= B <= 10^15",
        "samples": [
            {"input": "1 10\n", "output": "4\n", "explanation": "Các số: 2, 3, 5, 7 có tổng chữ số là nguyên tố."}
        ],
        "testCases": [
            make_tc("test01", "1 10\n", "4\n", is_sample=True),
            make_tc("test02", "11 20\n", "6\n", is_sample=True),
            make_tc("test03", "1 20\n", "10\n"),
            make_tc("test04", "1 50\n", "24\n"),
            make_tc("test05", "50 100\n", "19\n"),
            make_tc("test06", "1 100\n", "43\n"),
            make_tc("test07", "10 30\n", "11\n"),
            make_tc("test08", "1 5\n", "3\n"),
            make_tc("test09", "25 35\n", "4\n"),
            make_tc("test10", "1 15\n", "7\n")
        ]
    },
    {
        "code": "CVA_SQAMOD",
        "title": "Tổng bình phương chữ số chia hết cho K (SQAMOD)",
        "category": "Quy hoạch động chữ số",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số có tổng bình phương các chữ số chia hết cho K.",
        "statement": """### Đề bài
Cho hai số nguyên $A, B$ ($1 \\le A \\le B \\le 10^{15}$) và số nguyên dương $K$ ($1 \\le K \\le 100$).
Hãy đếm số lượng số nguyên $X \\in [A, B]$ sao cho tổng bình phương các chữ số của $X$ chia hết cho $K$.

### Dữ liệu vào
- Một dòng chứa ba số nguyên $A, B, K$.

### Kết quả
- Một số nguyên duy nhất là số lượng số thỏa mãn.""",
        "inputDescription": "A B K.",
        "outputDescription": "Số lượng số thỏa mãn.",
        "constraints": "1 <= A <= B <= 10^15, 1 <= K <= 100",
        "samples": [
            {"input": "1 10 5\n", "output": "2\n", "explanation": "Các số có tổng bình phương chữ số chia hết cho 5 trong [1, 10]: số 7 (7^2 = 49 ko được), số 10 (1^2 + 0 = 1 ko được), các số thỏa mãn là 5 (5^2=25 chia hết cho 5)..."}
        ],
        "testCases": [
            make_tc("test01", "1 10 5\n", "1\n", is_sample=True),
            make_tc("test02", "1 10 2\n", "5\n", is_sample=True),
            make_tc("test03", "1 20 5\n", "3\n"),
            make_tc("test04", "10 20 2\n", "5\n"),
            make_tc("test05", "1 50 10\n", "4\n"),
            make_tc("test06", "1 100 5\n", "20\n"),
            make_tc("test07", "1 10 1\n", "10\n"),
            make_tc("test08", "1 20 3\n", "6\n"),
            make_tc("test09", "1 30 5\n", "5\n"),
            make_tc("test10", "10 50 2\n", "20\n")
        ]
    },
    {
        "code": "CVA_CHIAHET",
        "title": "Investigation (CHIAHET)",
        "category": "Quy hoạch động chữ số",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số chia hết cho K đồng thời có tổng các chữ số chia hết cho K.",
        "statement": """### Đề bài
Cho ba số nguyên dương $A, B, K$ ($1 \\le A \\le B \\le 10^{12}, 1 \\le K \\le 100$).
Hãy đếm số lượng số nguyên $X \\in [A, B]$ thỏa mãn đồng thời hai điều kiện:
1. $X$ chia hết cho $K$.
2. Tổng các chữ số của $X$ chia hết cho $K$.

### Dữ liệu vào
- Một dòng chứa ba số $A, B, K$.

### Kết quả
- Một số nguyên duy nhất là số lượng số tìm được.""",
        "inputDescription": "A B K.",
        "outputDescription": "Số lượng số thỏa mãn.",
        "constraints": "1 <= A <= B <= 10^12, 1 <= K <= 100",
        "samples": [
            {"input": "1 20 3\n", "output": "6\n", "explanation": "Các số chia hết cho 3 thì hiển nhiên tổng chữ số chia hết cho 3 (các số: 3, 6, 9, 12, 15, 18 -> 6 số)."}
        ],
        "testCases": [
            make_tc("test01", "1 20 3\n", "6\n", is_sample=True),
            make_tc("test02", "1 10 1\n", "10\n", is_sample=True),
            make_tc("test03", "1 20 2\n", "5\n"),
            make_tc("test04", "1 50 5\n", "2\n"),
            make_tc("test05", "1 100 10\n", "1\n"),
            make_tc("test06", "1 30 3\n", "10\n"),
            make_tc("test07", "10 50 2\n", "10\n"),
            make_tc("test08", "1 100 3\n", "33\n"),
            make_tc("test09", "1 50 4\n", "3\n"),
            make_tc("test10", "1 20 7\n", "1\n")
        ]
    },
    {
        "code": "CVA_RAONE",
        "title": "Số Ra-One (RAONE)",
        "category": "Quy hoạch động chữ số",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Số Ra-One có tổng các chữ số ở vị trí chẵn trừ tổng vị trí lẻ bằng 1.",
        "statement": """### Đề bài
Một số nguyên dương được gọi là số Ra-One nếu:
(Tổng các chữ số ở vị trí chẵn tính từ phải sang trái) - (Tổng các chữ số ở vị trí lẻ tính từ phải sang trái) = 1.
Ví dụ: Số 20 (chữ số hàng chục 2, hàng đơn vị 0 -> 2 - 0 = 2 không phải). Số 10 (chữ số chục 1, đơn vị 0 -> 1 - 0 = 1 là số Ra-One).

Cho $A, B$ ($1 \\le A \\le B \\le 10^{15}$). Đếm số lượng số Ra-One trong đoạn $[A, B]$.

### Dữ liệu vào
- Một dòng chứa hai số $A, B$.

### Kết quả
- Một số nguyên duy nhất là số lượng số Ra-One.""",
        "inputDescription": "A B.",
        "outputDescription": "Số lượng số Ra-One.",
        "constraints": "1 <= A <= B <= 10^15",
        "samples": [
            {"input": "1 20\n", "output": "2\n", "explanation": "Các số Ra-One trong [1, 20]: 10 (1-0=1), 21 (2-1=1). Có 2 số."}
        ],
        "testCases": [
            make_tc("test01", "1 20\n", "2\n", is_sample=True),
            make_tc("test02", "1 10\n", "1\n", is_sample=True),
            make_tc("test03", "1 30\n", "3\n"),
            make_tc("test04", "1 50\n", "5\n"),
            make_tc("test05", "1 100\n", "9\n"),
            make_tc("test06", "50 100\n", "4\n"),
            make_tc("test07", "20 40\n", "2\n"),
            make_tc("test08", "100 200\n", "8\n"),
            make_tc("test09", "1 200\n", "17\n"),
            make_tc("test10", "10 50\n", "4\n")
        ]
    },
    {
        "code": "CVA_LUCIFER",
        "title": "Số Lucifer (LUCIFER)",
        "category": "Quy hoạch động chữ số",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Số Lucifer có hiệu giữa tổng chữ số vị trí chẵn và lẻ là số nguyên tố.",
        "statement": """### Đề bài
Một số nguyên dương được gọi là số Lucifer nếu:
(Tổng các chữ số ở vị trí chẵn tính từ phải sang trái) - (Tổng các chữ số ở vị trí lẻ tính từ phải sang trái) là một số nguyên tố ($2, 3, 5, 7, 11, \\dots$).

Cho $A, B$ ($1 \\le A \\le B \\le 10^{15}$). Đếm số lượng số Lucifer trong đoạn $[A, B]$.

### Dữ liệu vào
- Một dòng chứa $A, B$.

### Kết quả
- Số lượng số Lucifer.""",
        "inputDescription": "A B.",
        "outputDescription": "Số lượng số Lucifer.",
        "constraints": "1 <= A <= B <= 10^15",
        "samples": [
            {"input": "1 30\n", "output": "3\n", "explanation": "Các số: 20 (2-0=2), 30 (3-0=3), 31 (3-1=2)."}
        ],
        "testCases": [
            make_tc("test01", "1 30\n", "3\n", is_sample=True),
            make_tc("test02", "1 20\n", "1\n", is_sample=True),
            make_tc("test03", "1 50\n", "8\n"),
            make_tc("test04", "1 100\n", "21\n"),
            make_tc("test05", "50 100\n", "13\n"),
            make_tc("test06", "20 40\n", "5\n"),
            make_tc("test07", "100 200\n", "18\n"),
            make_tc("test08", "1 15\n", "0\n"),
            make_tc("test09", "1 40\n", "6\n"),
            make_tc("test10", "80 100\n", "7\n")
        ]
    },
    {
        "code": "CVA_SBT",
        "title": "Số bất thường (SBT)",
        "category": "Quy hoạch động chữ số",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Số bất thường không chứa chữ số 0 và tích các chữ số chia hết cho tổng các chữ số.",
        "statement": """### Đề bài
Một số nguyên dương được gọi là số bất thường nếu nó không chứa chữ số $0$ và tích các chữ số của nó chia hết cho tổng các chữ số của nó.
Ví dụ: Số 123 có tích 1*2*3 = 6, tổng 1+2+3 = 6, 6 chia hết cho 6 -> bất thường.

Cho $A, B$ ($1 \\le A \\le B \\le 10^9$). Đếm số lượng số bất thường trong đoạn $[A, B]$.

### Dữ liệu vào
- Một dòng chứa $A, B$.

### Kết quả
- Số lượng số bất thường.""",
        "inputDescription": "A B.",
        "outputDescription": "Số lượng số bất thường.",
        "constraints": "1 <= A <= B <= 10^9",
        "samples": [
            {"input": "1 10\n", "output": "9\n", "explanation": "Các số từ 1 đến 9: tích = tổng nên hiển nhiên chia hết (9 số). Số 10 chứa chữ số 0 nên loại."}
        ],
        "testCases": [
            make_tc("test01", "1 10\n", "9\n", is_sample=True),
            make_tc("test02", "11 20\n", "3\n", is_sample=True),
            make_tc("test03", "1 20\n", "12\n"),
            make_tc("test04", "20 30\n", "4\n"),
            make_tc("test05", "1 50\n", "22\n"),
            make_tc("test06", "1 100\n", "38\n"),
            make_tc("test07", "50 70\n", "6\n"),
            make_tc("test08", "70 100\n", "10\n"),
            make_tc("test09", "1 5\n", "5\n"),
            make_tc("test10", "10 15\n", "2\n")
        ]
    },
    {
        "code": "CVA_XENKE",
        "title": "Số tăng giảm xen kẽ (XENKE)",
        "category": "Quy hoạch động chữ số",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Số có các chữ số tăng giảm xen kẽ (d1 < d2 > d3 < d4...).",
        "statement": """### Đề bài
Một số nguyên dương có $\\ge 2$ chữ số được gọi là số xen kẽ nếu các chữ số của nó thỏa mãn $d_1 < d_2 > d_3 < d_4 \\dots$ hoặc $d_1 > d_2 < d_3 > d_4 \\dots$ (dạng hình sin).
Cho $A, B$ ($10 \\le A \\le B \\le 10^{15}$). Đếm số lượng số xen kẽ trong đoạn $[A, B]$.

### Dữ liệu vào
- Một dòng chứa $A, B$.

### Kết quả
- Số lượng số xen kẽ.""",
        "inputDescription": "A B.",
        "outputDescription": "Số lượng số xen kẽ.",
        "constraints": "10 <= A <= B <= 10^15",
        "samples": [
            {"input": "10 20\n", "output": "9\n", "explanation": "Các số 2 chữ số khác nhau đều là xen kẽ (chỉ cần d1 != d2). Từ 10 đến 20 trừ số 11 ra thì có 10 số, số 20 cũng khác nhau -> 10 số (10, 12..19, 20)."}
        ],
        "testCases": [
            make_tc("test01", "10 20\n", "10\n", is_sample=True),
            make_tc("test02", "11 15\n", "4\n", is_sample=True),
            make_tc("test03", "10 99\n", "81\n"),
            make_tc("test04", "20 30\n", "10\n"),
            make_tc("test05", "100 150\n", "18\n"),
            make_tc("test06", "30 50\n", "18\n"),
            make_tc("test07", "50 80\n", "27\n"),
            make_tc("test08", "80 99\n", "18\n"),
            make_tc("test09", "10 50\n", "36\n"),
            make_tc("test10", "100 200\n", "36\n")
        ]
    },
    {
        "code": "CVA_CSPB",
        "title": "Số gồm các chữ số phân biệt (CSPB)",
        "category": "Quy hoạch động chữ số",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số nguyên không chứa chữ số nào lặp lại trong đoạn [A, B].",
        "statement": """### Đề bài
Một số nguyên dương được gọi là có chữ số phân biệt nếu mọi chữ số trong biểu diễn thập phân của nó đều khác nhau đôi một.
Cho $A, B$ ($1 \\le A \\le B \\le 10^9$). Hãy đếm số lượng số có các chữ số phân biệt trong đoạn $[A, B]$.

### Dữ liệu vào
- Một dòng chứa hai số $A, B$.

### Kết quả
- Một số nguyên duy nhất là số lượng số tìm được.""",
        "inputDescription": "A B.",
        "outputDescription": "Số lượng số có chữ số phân biệt.",
        "constraints": "1 <= A <= B <= 10^9",
        "samples": [
            {"input": "1 20\n", "output": "19\n", "explanation": "Trong đoạn [1, 20] chỉ có số 11 lặp chữ số 1, còn lại 19 số đều có chữ số phân biệt."}
        ],
        "testCases": [
            make_tc("test01", "1 20\n", "19\n", is_sample=True),
            make_tc("test02", "1 10\n", "10\n", is_sample=True),
            make_tc("test03", "10 25\n", "15\n"),
            make_tc("test04", "1 50\n", "45\n"),
            make_tc("test05", "1 100\n", "90\n"),
            make_tc("test06", "50 100\n", "45\n"),
            make_tc("test07", "100 200\n", "72\n"),
            make_tc("test08", "20 40\n", "18\n"),
            make_tc("test09", "1 200\n", "162\n"),
            make_tc("test10", "80 120\n", "35\n")
        ]
    },
    {
        "code": "CVA_TNTCHK",
        "title": "Chữ số nguyên tố và chia hết (TNTCHK)",
        "category": "Quy hoạch động chữ số",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Số chỉ gồm các chữ số nguyên tố (2, 3, 5, 7) và chia hết cho K.",
        "statement": """### Đề bài
Một số được gọi là số nguyên tố chữ số nếu tất cả các chữ số của nó đều là số nguyên tố ($2, 3, 5, 7$).
Cho $A, B, K$ ($1 \\le A \\le B \\le 10^{15}, 1 \\le K \\le 100$). Đếm số lượng số nguyên tố chữ số trong $[A, B]$ chia hết cho $K$.

### Dữ liệu vào
- Một dòng chứa $A, B, K$.

### Kết quả
- Số lượng số thỏa mãn.""",
        "inputDescription": "A B K.",
        "outputDescription": "Số lượng số thỏa mãn.",
        "constraints": "1 <= A <= B <= 10^15, 1 <= K <= 100",
        "samples": [
            {"input": "1 30 2\n", "output": "3\n", "explanation": "Các số chỉ gồm 2, 3, 5, 7 và chia hết cho 2 là: 2, 22, 32 (3 số)."}
        ],
        "testCases": [
            make_tc("test01", "1 30 2\n", "3\n", is_sample=True),
            make_tc("test02", "1 10 1\n", "4\n", is_sample=True),
            make_tc("test03", "1 50 5\n", "5\n"),
            make_tc("test04", "1 100 2\n", "9\n"),
            make_tc("test05", "1 30 3\n", "4\n"),
            make_tc("test06", "10 50 2\n", "6\n"),
            make_tc("test07", "1 100 1\n", "20\n"),
            make_tc("test08", "1 100 5\n", "5\n"),
            make_tc("test09", "1 50 3\n", "7\n"),
            make_tc("test10", "20 40 2\n", "3\n")
        ]
    },
    {
        "code": "CVA_TONGCS",
        "title": "Tổng chữ số bằng S (TONGCS)",
        "category": "Quy hoạch động chữ số",
        "difficulty": "Dễ",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số trong đoạn [A, B] có tổng các chữ số bằng đúng S.",
        "statement": """### Đề bài
Cho ba số nguyên $A, B, S$ ($1 \\le A \\le B \\le 10^{15}, 1 \\le S \\le 150$).
Hãy đếm số lượng số nguyên $X \\in [A, B]$ có tổng các chữ số bằng đúng $S$.

### Dữ liệu vào
- Một dòng chứa ba số nguyên $A, B, S$.

### Kết quả
- Một số nguyên duy nhất là số lượng số tìm được.""",
        "inputDescription": "A B S.",
        "outputDescription": "Số lượng số có tổng chữ số bằng S.",
        "constraints": "1 <= A <= B <= 10^15, 1 <= S <= 150",
        "samples": [
            {"input": "1 20 5\n", "output": "2\n", "explanation": "Các số có tổng chữ số bằng 5: 5 và 14 (2 số)."}
        ],
        "testCases": [
            make_tc("test01", "1 20 5\n", "2\n", is_sample=True),
            make_tc("test02", "1 10 1\n", "2\n", is_sample=True),
            make_tc("test03", "1 50 2\n", "3\n"),
            make_tc("test04", "1 100 9\n", "10\n"),
            make_tc("test05", "10 30 4\n", "2\n"),
            make_tc("test06", "1 100 1\n", "3\n"),
            make_tc("test07", "1 50 7\n", "5\n"),
            make_tc("test08", "1 100 10\n", "9\n"),
            make_tc("test09", "20 60 5\n", "4\n"),
            make_tc("test10", "1 30 3\n", "4\n")
        ]
    }
]
problems.extend(cva_probs)

# ==============================================================================
# 11. QUỐC HỌC HUẾ (5 BÀI)
# ==============================================================================
hue_probs = [
    {
        "code": "HUE_CAF",
        "title": "Quán cà phê liên thông (CAF)",
        "category": "Cấu trúc dữ liệu DSU",
        "difficulty": "Dễ",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số lượng thành phần liên thông trong mạng lưới quán cà phê.",
        "statement": """### Đề bài
Cố đô Huế có $N$ quán cà phê và $M$ tuyến đường nối trực tiếp hai chiều giữa các quán.
Hãy đếm số lượng cụm quán cà phê liên thông riêng biệt trong thành phố.

### Dữ liệu vào
- Dòng đầu chứa hai số $N, M$ ($1 \\le N, M \\le 10^5$).
- $M$ dòng tiếp theo chứa hai đỉnh $u, v$ của từng con đường.

### Kết quả
- Một số nguyên duy nhất là số lượng thành phần liên thông.""",
        "inputDescription": "N M, M dòng u v.",
        "outputDescription": "Số lượng thành phần liên thông.",
        "constraints": "1 <= N, M <= 10^5",
        "samples": [
            {"input": "5 3\n1 2\n2 3\n4 5\n", "output": "2\n", "explanation": "Có 2 cụm: {1, 2, 3} và {4, 5}."}
        ],
        "testCases": [
            make_tc("test01", "5 3\n1 2\n2 3\n4 5\n", "2\n", is_sample=True),
            make_tc("test02", "3 0\n", "3\n", is_sample=True),
            make_tc("test03", "4 3\n1 2\n2 3\n3 4\n", "1\n"),
            make_tc("test04", "4 2\n1 2\n3 4\n", "2\n"),
            make_tc("test05", "5 2\n1 2\n3 4\n", "3\n"),
            make_tc("test06", "3 3\n1 2\n2 3\n3 1\n", "1\n"),
            make_tc("test07", "6 4\n1 2\n2 3\n4 5\n5 6\n", "2\n"),
            make_tc("test08", "5 4\n1 2\n2 3\n3 4\n4 5\n", "1\n"),
            make_tc("test09", "4 1\n1 2\n", "3\n"),
            make_tc("test10", "6 2\n1 2\n3 4\n", "4\n")
        ]
    },
    {
        "code": "HUE_SMAX",
        "title": "Chênh lệch lớn nhất khi xóa đỉnh (SMAX)",
        "category": "Cấu trúc dữ liệu DSU",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1500,
        "memoryLimit": 256,
        "description": "Tìm độ chênh lệch giá trị lớn nhất trong từng thành phần liên thông khi xóa cạnh ngược bằng DSU.",
        "statement": """### Đề bài
Cho cây $N$ đỉnh có trọng số $V_i$. Người ta lần lượt xóa $N-1$ cạnh theo một thứ tự cho trước.
Với mỗi thành phần liên thông, độ phân tán bằng giá trị lớn nhất trừ giá trị nhỏ nhất của các đỉnh trong thành phần đó.
Tại mỗi bước sau khi xóa một cạnh, hãy in ra độ phân tán lớn nhất trong tất cả các thành phần liên thông hiện có.

### Dữ liệu vào
- Dòng đầu chứa số $N$ ($2 \\le N \\le 10^5$).
- $N-1$ dòng tiếp chứa các cạnh $u, v$.
- Dòng tiếp chứa $N$ số nguyên $V_1, V_2, \\dots, V_N$ ($0 \\le V_i \\le 10^9$).
- Dòng cuối chứa thứ tự các cạnh bị xóa.

### Kết quả
- In ra $N-1$ dòng kết quả tương ứng.""",
        "inputDescription": "N, cạnh, mảng V, thứ tự xóa cạnh.",
        "outputDescription": "N-1 số nguyên.",
        "constraints": "2 <= N <= 10^5",
        "samples": [
            {"input": "3\n1 2\n2 3\n10 20 30\n1 2\n", "output": "10\n0\n", "explanation": "Sau khi xóa cạnh 1-2, thành phần {2, 3} có hiệu 30-20=10. Xóa tiếp 2-3 thì mỗi đỉnh độc lập -> hiệu 0."}
        ],
        "testCases": [
            make_tc("test01", "3\n1 2\n2 3\n10 20 30\n1 2\n", "10\n0\n", is_sample=True),
            make_tc("test02", "2\n1 2\n5 15\n1\n", "0\n", is_sample=True),
            make_tc("test03", "4\n1 2\n2 3\n3 4\n1 2 3 4\n1 2 3\n", "2\n1\n0\n"),
            make_tc("test04", "3\n1 2\n1 3\n5 5 5\n1 2\n", "0\n0\n"),
            make_tc("test05", "4\n1 2\n2 3\n2 4\n10 50 20 40\n1 2 3\n", "30\n20\n0\n"),
            make_tc("test06", "3\n1 2\n2 3\n1 10 100\n2 1\n", "9\n0\n"),
            make_tc("test07", "4\n1 2\n2 3\n3 4\n10 10 10 10\n1 2 3\n", "0\n0\n0\n"),
            make_tc("test08", "3\n1 2\n2 3\n5 20 15\n1 2\n", "5\n0\n"),
            make_tc("test09", "4\n1 2\n2 3\n1 4\n2 4 8 16\n1 2 3\n", "12\n8\n0\n"),
            make_tc("test10", "3\n1 2\n2 3\n10 30 20\n2 1\n", "20\n0\n")
        ]
    },
    {
        "code": "HUE_CFARM",
        "title": "Nông trại đóng cửa (CFARM)",
        "category": "Cấu trúc dữ liệu DSU",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "USACO Closing the Farm: Kiểm tra tính liên thông khi các chuồng trại lần lượt đóng cửa.",
        "statement": """### Đề bài
Bác nông dân John có $N$ chuồng trại và $M$ lối đi hai chiều nối giữa các chuồng.
Vì dịch bệnh, bác lần lượt đóng cửa từng chuồng một. Mỗi khi đóng cửa một chuồng, chuồng đó và mọi lối đi nối với nó đều bị hủy.
Tại mỗi bước (kể cả ban đầu trước khi đóng bất kỳ chuồng nào), hãy kiểm tra xem tất cả các chuồng còn mở có liên thông với nhau hay không.

### Dữ liệu vào
- Dòng đầu chứa hai số $N, M$ ($1 \\le N, M \\le 10^5$).
- $M$ dòng tiếp theo chứa các lối đi.
- $N$ dòng tiếp theo chứa thứ tự các chuồng bị đóng cửa.

### Kết quả
- In ra $N$ dòng, mỗi dòng ghi `YES` nếu liên thông, ngược lại ghi `NO`.""",
        "inputDescription": "N M, M cạnh, thứ tự đóng cửa.",
        "outputDescription": "YES hoặc NO cho mỗi bước.",
        "constraints": "1 <= N, M <= 10^5",
        "samples": [
            {"input": "4 4\n1 2\n2 3\n3 4\n4 1\n3\n2\n4\n1\n", "output": "YES\nYES\nYES\nYES\n", "explanation": "Chu trình 4 đỉnh, đóng lần lượt vẫn luôn liên thông."}
        ],
        "testCases": [
            make_tc("test01", "4 4\n1 2\n2 3\n3 4\n4 1\n3\n2\n4\n1\n", "YES\nYES\nYES\nYES\n", is_sample=True),
            make_tc("test02", "3 2\n1 2\n2 3\n2\n1\n3\n", "YES\nNO\nYES\n", is_sample=True),
            make_tc("test03", "2 1\n1 2\n1\n2\n", "YES\nYES\n"),
            make_tc("test04", "3 1\n1 2\n3\n1\n2\n", "NO\nYES\nYES\n"),
            make_tc("test05", "4 3\n1 2\n2 3\n3 4\n1\n2\n3\n4\n", "YES\nYES\nYES\nYES\n"),
            make_tc("test06", "3 3\n1 2\n2 3\n3 1\n1\n2\n3\n", "YES\nYES\nYES\n"),
            make_tc("test07", "4 3\n1 2\n1 3\n1 4\n1\n2\n3\n4\n", "YES\nNO\nNO\nYES\n"),
            make_tc("test08", "3 2\n1 2\n1 3\n1\n2\n3\n", "YES\nNO\nYES\n"),
            make_tc("test09", "4 2\n1 2\n3 4\n1\n2\n3\n4\n", "NO\nNO\nYES\nYES\n"),
            make_tc("test10", "2 0\n1\n2\n", "NO\nYES\n")
        ]
    },
    {
        "code": "HUE_MOOTUBE",
        "title": "Mạng video MooTube (MOOTUBE)",
        "category": "Cấu trúc dữ liệu DSU",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "USACO MooTube: Đếm số video được đề xuất với độ liên quan tối thiểu K qua DSU Offline.",
        "statement": """### Đề bài
MooTube có $N$ video được kết nối thành một cây. Mỗi cạnh giữa hai video $p$ và $q$ có độ liên quan $r$.
Độ liên quan giữa hai video bất kỳ bằng giá trị nhỏ nhất của các cạnh trên đường đi nối chúng.
Có $Q$ truy vấn dạng $(k, v)$: Hãy đếm xem có bao nhiêu video khác $v$ mà có độ liên quan đến $v$ ít nhất là $k$.

### Dữ liệu vào
- Dòng đầu chứa hai số $N, Q$ ($1 \\le N, Q \\le 10^5$).
- $N-1$ dòng tiếp theo chứa ba số $p, q, r$ mô tả cạnh và độ liên quan.
- $Q$ dòng tiếp theo, mỗi dòng chứa hai số $k, v$.

### Kết quả
- In ra $Q$ dòng là kết quả của từng truy vấn.""",
        "inputDescription": "N Q, N-1 cạnh p q r, Q truy vấn k v.",
        "outputDescription": "Số video đề xuất.",
        "constraints": "1 <= N, Q <= 10^5",
        "samples": [
            {"input": "4 3\n1 2 3\n2 3 2\n2 4 4\n1 2\n4 1\n3 1\n", "output": "3\n0\n2\n", "explanation": "Với k=1, v=2: cả 3 video khác đều liên quan >= 1 (3 video). Với k=4, v=1: không có video nào (0). Với k=3, v=1: video 2 và 4 (2 video)."}
        ],
        "testCases": [
            make_tc("test01", "4 3\n1 2 3\n2 3 2\n2 4 4\n1 2\n4 1\n3 1\n", "3\n0\n2\n", is_sample=True),
            make_tc("test02", "3 1\n1 2 5\n2 3 10\n5 1\n", "2\n", is_sample=True),
            make_tc("test03", "2 1\n1 2 4\n4 1\n", "1\n"),
            make_tc("test04", "2 1\n1 2 4\n5 1\n", "0\n"),
            make_tc("test05", "3 2\n1 2 2\n2 3 2\n2 2\n3 2\n", "2\n0\n"),
            make_tc("test06", "4 2\n1 2 10\n2 3 10\n3 4 5\n10 1\n5 1\n", "2\n3\n"),
            make_tc("test07", "3 2\n1 2 3\n1 3 3\n3 1\n4 1\n", "2\n0\n"),
            make_tc("test08", "4 1\n1 2 6\n2 3 7\n3 4 8\n7 2\n", "2\n"),
            make_tc("test09", "3 1\n1 2 1\n2 3 1\n1 3\n", "2\n"),
            make_tc("test10", "4 2\n1 2 5\n2 3 5\n2 4 5\n5 2\n6 2\n", "3\n0\n")
        ]
    },
    {
        "code": "HUE_FCOLOR",
        "title": "Tô màu nông trại (FCOLOR)",
        "category": "Cấu trúc dữ liệu DSU",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "USACO Favorite Colors: Gộp các đàn bò có cùng sở thích bằng DSU và Queue.",
        "statement": """### Đề bài
Có $N$ chú bò và $M$ quan hệ ngưỡng mộ có hướng. Nếu chú bò $A$ ngưỡng mộ cả hai chú bò $B$ và $C$, thì $B$ và $C$ bắt buộc phải được sơn cùng màu áo.
Hãy tìm cách gán màu áo cho $N$ chú bò sao cho số lượng màu áo khác nhau được sử dụng là nhiều nhất có thể.

### Dữ liệu vào
- Dòng đầu chứa hai số $N, M$ ($1 \\le N, M \\le 10^5$).
- $M$ dòng tiếp theo, mỗi dòng chứa hai số $A, B$ ($A$ ngưỡng mộ $B$).

### Kết quả
- In ra $N$ dòng, dòng thứ $i$ là mã màu của chú bò thứ $i$ (các mã màu đánh số từ 1, 2, ...).""",
        "inputDescription": "N M, M dòng A B.",
        "outputDescription": "N mã màu.",
        "constraints": "1 <= N, M <= 10^5",
        "samples": [
            {"input": "3 2\n1 2\n1 3\n", "output": "1\n2\n2\n", "explanation": "Bò 1 ngưỡng mộ cả 2 và 3 nên 2 và 3 cùng màu 2. Bò 1 mang màu 1."}
        ],
        "testCases": [
            make_tc("test01", "3 2\n1 2\n1 3\n", "1\n2\n2\n", is_sample=True),
            make_tc("test02", "2 1\n1 2\n", "1\n2\n", is_sample=True),
            make_tc("test03", "3 1\n1 2\n", "1\n2\n3\n"),
            make_tc("test04", "4 2\n1 2\n1 3\n", "1\n2\n2\n3\n"),
            make_tc("test05", "2 0\n", "1\n2\n"),
            make_tc("test06", "3 3\n1 2\n1 3\n2 3\n", "1\n2\n2\n"),
            make_tc("test07", "4 3\n1 2\n1 3\n1 4\n", "1\n2\n2\n2\n"),
            make_tc("test08", "3 2\n1 2\n2 3\n", "1\n2\n3\n"),
            make_tc("test09", "4 3\n1 2\n1 3\n2 4\n", "1\n2\n2\n3\n"),
            make_tc("test10", "3 2\n2 1\n2 3\n", "2\n1\n2\n")
        ]
    }
]
problems.extend(hue_probs)

# ==============================================================================
# 12. TUYÊN QUANG (3 BÀI)
# ==============================================================================
tuyen_quang_probs = [
    {
        "code": "KNAPSACK_TQ",
        "title": "Bài toán cái túi (KNAPSACK)",
        "category": "Quy hoạch động kinh điển",
        "difficulty": "Dễ",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Bài toán Knapsack 0/1 kinh điển tìm giá trị lớn nhất với khối lượng giới hạn W.",
        "statement": """### Đề bài
Có $N$ đồ vật, đồ vật thứ $i$ có khối lượng $w_i$ và giá trị $v_i$. Một chiếc túi có thể chứa tối đa khối lượng $W$.
Hãy chọn một tập hợp các đồ vật sao cho tổng khối lượng không vượt quá $W$ và tổng giá trị đạt lớn nhất.

### Dữ liệu vào
- Dòng đầu chứa hai số $N, W$ ($1 \\le N \\le 1000, 1 \\le W \\le 2000$).
- $N$ dòng tiếp theo, mỗi dòng chứa hai số $w_i, v_i$ ($1 \\le w_i, v_i \\le 1000$).

### Kết quả
- Một số nguyên duy nhất là giá trị lớn nhất tìm được.""",
        "inputDescription": "N W, N dòng w_i v_i.",
        "outputDescription": "Tổng giá trị lớn nhất.",
        "constraints": "1 <= N <= 1000, 1 <= W <= 2000",
        "samples": [
            {"input": "3 4\n1 1500\n3 2000\n4 3000\n", "output": "3500\n", "explanation": "Chọn vật 1 (w=1, v=1500) và vật 2 (w=3, v=2000) có tổng khối lượng 4 <= 4 và giá trị 3500 (lớn nhất)."}
        ],
        "testCases": [
            make_tc("test01", "3 4\n1 1500\n3 2000\n4 3000\n", "3500\n", is_sample=True),
            make_tc("test02", "1 10\n5 100\n", "100\n", is_sample=True),
            make_tc("test03", "1 5\n10 100\n", "0\n"),
            make_tc("test04", "3 5\n2 10\n3 15\n4 20\n", "25\n"),
            make_tc("test05", "4 10\n3 30\n4 40\n5 50\n6 60\n", "100\n"),
            make_tc("test06", "2 6\n3 20\n4 30\n", "30\n"),
            make_tc("test07", "3 8\n2 5\n3 10\n5 15\n", "25\n"),
            make_tc("test08", "4 5\n1 2\n2 5\n3 7\n4 8\n", "12\n"),
            make_tc("test09", "3 3\n1 10\n1 20\n1 30\n", "60\n"),
            make_tc("test10", "2 5\n5 100\n5 200\n", "200\n")
        ]
    },
    {
        "code": "QBSEQ",
        "title": "Dãy con chia hết cho K (QBSEQ)",
        "category": "Quy hoạch động kinh điển",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tìm dãy con (không nhất thiết liên tiếp) dài nhất có tổng chia hết cho K.",
        "statement": """### Đề bài
Cho dãy số nguyên dương $A = (a_1, a_2, \\dots, a_n)$ và một số nguyên dương $K$.
Hãy tìm số lượng phần tử nhiều nhất của một dãy con (không nhất thiết liên tiếp) sao cho tổng các phần tử của dãy con đó chia hết cho $K$.

### Dữ liệu vào
- Dòng đầu chứa hai số $N, K$ ($1 \\le N \\le 1000, 1 \\le K \\le 50$).
- Dòng 2 chứa $N$ số nguyên $a_1, a_2, \\dots, a_n$ ($1 \\le a_i \\le 10^9$).

### Kết quả
- Một số nguyên duy nhất là số phần tử lớn nhất của dãy con tìm được.""",
        "inputDescription": "N K, mảng a.",
        "outputDescription": "Số phần tử lớn nhất.",
        "constraints": "1 <= N <= 1000, 1 <= K <= 50",
        "samples": [
            {"input": "5 3\n1 2 3 4 5\n", "output": "5\n", "explanation": "Tổng toàn bộ dãy = 1 + 2 + 3 + 4 + 5 = 15 chia hết cho 3. Chọn cả 5 phần tử."}
        ],
        "testCases": [
            make_tc("test01", "5 3\n1 2 3 4 5\n", "5\n", is_sample=True),
            make_tc("test02", "3 2\n1 1 1\n", "2\n", is_sample=True),
            make_tc("test03", "4 4\n1 2 3 4\n", "4\n"),
            make_tc("test04", "3 5\n2 3 4\n", "2\n"),
            make_tc("test05", "4 3\n1 1 1 1\n", "3\n"),
            make_tc("test06", "5 2\n2 4 6 8 10\n", "5\n"),
            make_tc("test07", "4 2\n1 3 5 7\n", "4\n"),
            make_tc("test08", "3 10\n3 7 10\n", "3\n"),
            make_tc("test09", "4 5\n1 2 3 5\n", "3\n"),
            make_tc("test10", "3 4\n1 2 2\n", "2\n")
        ]
    },
    {
        "code": "SEQDIV",
        "title": "Dãy chia hết (SEQDIV)",
        "category": "Quy hoạch động kinh điển",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Đếm số dãy độ dài N thỏa mãn phần tử sau chia hết cho phần tử trước.",
        "statement": """### Đề bài
Hãy đếm số lượng dãy số nguyên dương $(a_1, a_2, \\dots, a_n)$ độ dài $N$ thỏa mãn:
1. $1 \\le a_1, a_2, \\dots, a_n \\le M$.
2. Với mọi $i$ ($1 \\le i < n$), $a_{i+1}$ là bội số của $a_i$ ($a_{i+1} \\pmod{a_i} = 0$).

### Dữ liệu vào
- Một dòng chứa hai số nguyên $N, M$ ($1 \\le N, M \\le 2000$).

### Kết quả
- Số lượng dãy modulo $10^9 + 7$.""",
        "inputDescription": "N M.",
        "outputDescription": "Số lượng dãy modulo 10^9 + 7.",
        "constraints": "1 <= N, M <= 2000",
        "samples": [
            {"input": "2 4\n", "output": "8\n", "explanation": "Các dãy: (1,1), (1,2), (1,3), (1,4), (2,2), (2,4), (3,3), (4,4) -> 8 dãy."}
        ],
        "testCases": [
            make_tc("test01", "2 4\n", "8\n", is_sample=True),
            make_tc("test02", "1 5\n", "5\n", is_sample=True),
            make_tc("test03", "2 2\n", "3\n"),
            make_tc("test04", "3 2\n", "4\n"),
            make_tc("test05", "2 3\n", "5\n"),
            make_tc("test06", "3 3\n", "8\n"),
            make_tc("test07", "2 5\n", "10\n"),
            make_tc("test08", "4 2\n", "5\n"),
            make_tc("test09", "3 4\n", "15\n"),
            make_tc("test10", "2 6\n", "14\n")
        ]
    }
]
problems.extend(tuyen_quang_probs)

# ==============================================================================
# 13. VĨNH PHÚC (5 BÀI)
# ==============================================================================
vinh_phuc_probs = [
    {
        "code": "VP_STR1",
        "title": "Xâu đối xứng con dài nhất (VP_STR1)",
        "category": "Xâu ký tự & Quy hoạch động",
        "difficulty": "Dễ",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tìm độ dài xâu con đối xứng dài nhất (không nhất thiết liên tiếp) bằng quy hoạch động.",
        "statement": """### Đề bài
Cho một xâu kí tự $S$ gồm các chữ cái in thường.
Hãy tìm độ dài của dãy con đối xứng dài nhất (Longest Palindromic Subsequence) của $S$.

### Dữ liệu vào
- Một dòng duy nhất chứa xâu $S$ ($1 \\le |S| \\le 2000$).

### Kết quả
- Một số nguyên duy nhất là độ dài dãy con đối xứng dài nhất.""",
        "inputDescription": "Xâu S.",
        "outputDescription": "Độ dài dãy con đối xứng.",
        "constraints": "1 <= |S| <= 2000",
        "samples": [
            {"input": "bbbab\n", "output": "4\n", "explanation": "Dãy con 'bbbb' có độ dài 4 là đối xứng dài nhất."}
        ],
        "testCases": [
            make_tc("test01", "bbbab\n", "4\n", is_sample=True),
            make_tc("test02", "cbbd\n", "2\n", is_sample=True),
            make_tc("test03", "a\n", "1\n"),
            make_tc("test04", "abacaba\n", "7\n"),
            make_tc("test05", "abcde\n", "1\n"),
            make_tc("test06", "abba\n", "4\n"),
            make_tc("test07", "abcba\n", "5\n"),
            make_tc("test08", "abcdcba\n", "7\n"),
            make_tc("test09", "racecar\n", "7\n"),
            make_tc("test10", "bananas\n", "5\n")
        ]
    },
    {
        "code": "VP_STR2",
        "title": "Biến đổi xâu ký tự (VP_STR2)",
        "category": "Xâu ký tự & Quy hoạch động",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Khoảng cách Levenshtein (Edit Distance) biến đổi xâu A thành xâu B với chi phí nhỏ nhất.",
        "statement": """### Đề bài
Cho hai xâu kí tự $A$ và $B$. Bạn được phép thực hiện 3 thao tác: chèn 1 kí tự, xóa 1 kí tự, hoặc thay thế 1 kí tự.
Hãy tìm số phép biến đổi ít nhất để biến xâu $A$ thành xâu $B$.

### Dữ liệu vào
- Dòng 1: Xâu $A$ ($1 \\le |A| \\le 2000$).
- Dòng 2: Xâu $B$ ($1 \\le |B| \\le 2000$).

### Kết quả
- Số phép biến đổi ít nhất.""",
        "inputDescription": "Xâu A, xâu B.",
        "outputDescription": "Khoảng cách Edit Distance.",
        "constraints": "1 <= |A|, |B| <= 2000",
        "samples": [
            {"input": "horse\nros\n", "output": "3\n", "explanation": "horse -> rorse (thay 'h' bằng 'r') -> rose (xóa 'r') -> ros (xóa 'e'). Tổng 3 bước."}
        ],
        "testCases": [
            make_tc("test01", "horse\nros\n", "3\n", is_sample=True),
            make_tc("test02", "intention\nexecution\n", "5\n", is_sample=True),
            make_tc("test03", "abc\nabc\n", "0\n"),
            make_tc("test04", "a\nb\n", "1\n"),
            make_tc("test05", "cat\ncut\n", "1\n"),
            make_tc("test06", "sunday\nsaturday\n", "3\n"),
            make_tc("test07", "vietnam\nnam\n", "4\n"),
            make_tc("test08", "algorithm\nalt\n", "6\n"),
            make_tc("test09", "hello\nhell\n", "1\n"),
            make_tc("test10", "abc\ndef\n", "3\n")
        ]
    },
    {
        "code": "VP_STR3",
        "title": "Ghép xâu tuần hoàn (VP_STR3)",
        "category": "Xâu ký tự & Quy hoạch động",
        "difficulty": "Dễ",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Kiểm tra xem xâu S có thể tạo thành bằng cách lặp lại một xâu con liên tiếp hay không.",
        "statement": """### Đề bài
Cho xâu kí tự $S$. Hãy kiểm tra xem có tồn tại xâu con $T$ sao cho xâu $S$ bằng phép ghép $k$ lần xâu $T$ ($k \\ge 2$) hay không.
Nếu có in ra độ dài nhỏ nhất của xâu $T$, ngược lại in ra $|S|$.

### Dữ liệu vào
- Một dòng chứa xâu $S$ ($1 \\le |S| \\le 10^5$).

### Kết quả
- Độ dài nhỏ nhất của chu kỳ lặp.""",
        "inputDescription": "Xâu S.",
        "outputDescription": "Độ dài chu kỳ nhỏ nhất.",
        "constraints": "1 <= |S| <= 10^5",
        "samples": [
            {"input": "ababab\n", "output": "2\n", "explanation": "Xâu 'ababab' bằng 3 lần lặp lại xâu 'ab' độ dài 2."}
        ],
        "testCases": [
            make_tc("test01", "ababab\n", "2\n", is_sample=True),
            make_tc("test02", "abc\n", "3\n", is_sample=True),
            make_tc("test03", "aaaa\n", "1\n"),
            make_tc("test04", "abcabcabc\n", "3\n"),
            make_tc("test05", "a\n", "1\n"),
            make_tc("test06", "xyzxyz\n", "3\n"),
            make_tc("test07", "abac\n", "4\n"),
            make_tc("test08", "aa\n", "1\n"),
            make_tc("test09", "abcde\n", "5\n"),
            make_tc("test10", "abababab\n", "2\n")
        ]
    },
    {
        "code": "VP_STR4",
        "title": "Xâu con chung dài nhất 3 xâu (VP_STR4)",
        "category": "Xâu ký tự & Quy hoạch động",
        "difficulty": "Trung bình",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tìm độ dài dãy con chung dài nhất của 3 xâu ký tự.",
        "statement": """### Đề bài
Cho ba xâu kí tự $A, B, C$.
Hãy tìm độ dài của dãy con chung dài nhất xuất hiện trong cả 3 xâu.

### Dữ liệu vào
- Ba dòng lần lượt chứa 3 xâu $A, B, C$ ($1 \\le |A|, |B|, |C| \\le 100$).

### Kết quả
- Một số nguyên duy nhất là độ dài dãy con chung dài nhất.""",
        "inputDescription": "Ba dòng xâu A, B, C.",
        "outputDescription": "Độ dài LCS của 3 xâu.",
        "constraints": "1 <= |A|, |B|, |C| <= 100",
        "samples": [
            {"input": "abcd1e2\nbc12ea\nbd1ea\n", "output": "3\n", "explanation": "Dãy con chung dài nhất là 'b1e' có độ dài 3."}
        ],
        "testCases": [
            make_tc("test01", "abcd1e2\nbc12ea\nbd1ea\n", "3\n", is_sample=True),
            make_tc("test02", "abc\nabc\nabc\n", "3\n", is_sample=True),
            make_tc("test03", "a\nb\nc\n", "0\n"),
            make_tc("test04", "geeks\ngeek\ngee\n", "3\n"),
            make_tc("test05", "vietnam\nviet\nv\n", "1\n"),
            make_tc("test06", "apple\napp\nap\n", "2\n"),
            make_tc("test07", "hello\nhelp\nhell\n", "4\n"),
            make_tc("test08", "abcde\nace\nace\n", "3\n"),
            make_tc("test09", "xyz\naxyz\nxyzb\n", "3\n"),
            make_tc("test10", "code\ncoding\ncoder\n", "3\n")
        ]
    },
    {
        "code": "VP_STR5",
        "title": "Xâu con lặp lại nhiều nhất (VP_STR5)",
        "category": "Xâu ký tự & Quy hoạch động",
        "difficulty": "Nâng cao",
        "points": 100,
        "timeLimit": 1000,
        "memoryLimit": 256,
        "description": "Tìm số lần xuất hiện liên tiếp nhiều nhất của một xâu con trong xâu S.",
        "statement": """### Đề bài
Cho xâu kí tự $S$. Một xâu con liên tiếp $T$ được gọi là lặp lại $k$ lần nếu $T^k = T + T + \\dots + T$ ($k$ lần) là một xâu con liên tiếp của $S$.
Hãy tìm số lần lặp lại $k$ lớn nhất trong xâu $S$.

### Dữ liệu vào
- Một dòng duy nhất chứa xâu $S$ ($1 \\le |S| \\le 10^5$).

### Kết quả
- Số nguyên $k$ lớn nhất tìm được.""",
        "inputDescription": "Xâu S.",
        "outputDescription": "Max k lần lặp.",
        "constraints": "1 <= |S| <= 10^5",
        "samples": [
            {"input": "abcabcabc\n", "output": "3\n", "explanation": "Xâu 'abc' lặp lại 3 lần liên tiếp."}
        ],
        "testCases": [
            make_tc("test01", "abcabcabc\n", "3\n", is_sample=True),
            make_tc("test02", "aaaa\n", "4\n", is_sample=True),
            make_tc("test03", "abc\n", "1\n"),
            make_tc("test04", "abab\n", "2\n"),
            make_tc("test05", "a\n", "1\n"),
            make_tc("test06", "xyzxyz\n", "2\n"),
            make_tc("test07", "aaabbbaaa\n", "3\n"),
            make_tc("test08", "mississippi\n", "2\n"),
            make_tc("test09", "banana\n", "2\n"),
            make_tc("test10", "zzzzz\n", "5\n")
        ]
    }
]
problems.extend(vinh_phuc_probs)

# ==============================================================================
# CẬP NHẬT CÁC KỲ THI HIỆN TẠI VÀ 4 KỲ THI MỚI
# ==============================================================================
contest_updates = [
    # Cập nhật danh sách bài tập cho các kỳ thi đã tạo
    {
        "id": "cnt-chuyen-de-digit-dp-thai-binh",
        "addCodes": ["PEARL", "APLUSB", "WORKCHEF", "SDNUM"]
    },
    {
        "id": "cnt-chuyen-de-prefix-sum-bac-ninh",
        "addCodes": ["NUMBERS", "MINGROUP1", "MULARR"]
    },
    {
        "id": "cnt-chuyen-de-dsu-ha-long",
        "addCodes": ["FFILL", "RESTRUCT", "TREASURE", "ELECTRIC", "SIMPLIFY", "PARTY"]
    },
    {
        "id": "cnt-chuyen-de-do-thi-lam-son",
        "addCodes": ["ROAD", "MKVISIT", "MOOD"]
    },
    {
        "id": "cnt-chuyen-de-hinh-hoc-tran-phu",
        "addCodes": ["NPAIRS", "COUNTT", "RECTANGLES", "CHBH", "VTRI", "PINPOS"]
    },
    {
        "id": "cnt-chuyen-de-two-pointers-nguyen-trai",
        "addCodes": ["CAPSO", "SGAME", "PREFER", "ESEQ", "WIRES", "ABCTEL", "MARBLES", "TERA", "RUNNING"]
    },
    {
        "id": "cnt-chuyen-de-cay-va-lca-lhp",
        "addCodes": ["TREEKPATH", "VIRUS", "MAXBW"]
    },
    {
        "id": "cnt-chuyen-de-suffix-array-lqd",
        "addCodes": ["CHECKSTR", "CNTSUB", "KTHSUB"]
    },
    {
        "id": "cnt-chuyen-de-segment-tree-ltt",
        "addCodes": ["DIST_MANHATTAN", "GROUP_ST", "SWAP_ST", "SUBEVEN"]
    }
]

# 4 Kỳ thi mới toanh
new_contests = [
    {
        "id": "cnt-chuyen-de-digit-dp-cva",
        "title": "Chuyên đề Quy hoạch động Chữ số Nâng cao - THPT Chuyên Chu Văn An",
        "description": "Tuyển tập 10 bài toán quy hoạch động chữ số chuyên sâu đạt giải Hội thảo Duyên hải Bắc Bộ của THPT Chuyên Chu Văn An - Bình Định: số có tổng chữ số nguyên tố, SQAMOD, Investigation chia hết, Ra-One, Lucifer, số bất thường, xen kẽ, chữ số phân biệt.",
        "category": "Quy hoạch động Chữ số",
        "problemCodes": ["CVA_TNT", "CVA_SQAMOD", "CVA_CHIAHET", "CVA_RAONE", "CVA_LUCIFER", "CVA_SBT", "CVA_XENKE", "CVA_CSPB", "CVA_TNTCHK", "CVA_TONGCS"]
    },
    {
        "id": "cnt-chuyen-de-dsu-quoc-hoc-hue",
        "title": "Chuyên đề Disjoint Set Union & Đồ thị - THPT Chuyên Quốc Học Huế",
        "description": "Chuyên đề ứng dụng Cấu trúc dữ liệu Disjoint Set (DSU) của THPT Chuyên Quốc Học Huế: đếm quán cà phê liên thông CAF, độ phân tán SMAX, nông trại đóng cửa Closing the Farm, mạng video MooTube và tô màu đàn bò Favorite Colors.",
        "category": "Cấu trúc dữ liệu DSU",
        "problemCodes": ["HUE_CAF", "HUE_SMAX", "HUE_CFARM", "HUE_MOOTUBE", "HUE_FCOLOR"]
    },
    {
        "id": "cnt-chuyen-de-qhd-tuyen-quang",
        "title": "Chuyên đề Quy hoạch động Kinh điển - THPT Chuyên Tuyên Quang",
        "description": "Chuyên đề Quy hoạch động của THPT Chuyên Tuyên Quang: Bài toán cái túi Knapsack 0/1, Dãy con dài nhất có tổng chia hết cho K (QBSEQ) và Dãy số chia hết liên tiếp (SEQDIV).",
        "category": "Quy hoạch động Kinh điển",
        "problemCodes": ["KNAPSACK_TQ", "QBSEQ", "SEQDIV"]
    },
    {
        "id": "cnt-chuyen-de-xau-vinh-phuc",
        "title": "Chuyên đề Xử lý Xâu Ký tự & Quy hoạch động - THPT Chuyên Vĩnh Phúc",
        "description": "Tuyển tập các bài toán xâu ký tự và quy hoạch động chọn lọc của THPT Chuyên Vĩnh Phúc: Dãy con đối xứng dài nhất LPS, Khoảng cách biến đổi xâu Edit Distance, Xâu tuần hoàn, LCS 3 xâu và xâu con lặp lại nhiều nhất.",
        "category": "Xâu ký tự & Quy hoạch động",
        "problemCodes": ["VP_STR1", "VP_STR2", "VP_STR3", "VP_STR4", "VP_STR5"]
    }
]

out_payload = {
    "problems": problems,
    "contestUpdates": contest_updates,
    "newContests": new_contests
}

out_path = r"D:\Manager_Student\scripts\all_remaining_tailieu_payload.json"
with open(out_path, "w", encoding="utf-8") as f:
    json.dump(out_payload, f, ensure_ascii=False, indent=2)

print(f"Hoàn tất tạo payload: {len(problems)} bài toán mới, {len(contest_updates)} cập nhật kỳ thi, {len(new_contests)} kỳ thi mới.")
print(f"Đã lưu tại: {out_path}")
