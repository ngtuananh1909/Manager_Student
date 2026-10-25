#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Tự động khởi tạo cấu trúc thư mục, code C++, generator và sinh 12 testcases cho 19 bài tập.
Chạy trực tiếp solution.cpp (biên dịch bằng g++ -O2) để sinh output chính xác 100%.
"""

import os
import sys
import json
import random
import subprocess
import shutil

if sys.stdout.encoding.lower() != 'utf-8':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:
        pass

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'content', 'topic-6'))
PROBLEMS_DIR = os.path.join(BASE_DIR, 'problems')
BIN_DIR = os.path.join(BASE_DIR, 'bin')
os.makedirs(PROBLEMS_DIR, exist_ok=True)
os.makedirs(BIN_DIR, exist_ok=True)

with open(os.path.join(BASE_DIR, 'problems_spec.json'), 'r', encoding='utf-8') as f:
    PROBLEMS_DEF = json.load(f)

def generate_test_input(gen_type, test_idx):
    random.seed(42 + test_idx * 1000 + hash(gen_type) % 9999)

    # -------------------------------------------------------------
    # 1. RANGE SUM (PS6_GOC_1, PS6_TL_1)
    # -------------------------------------------------------------
    if gen_type in ("range_sum", "range_sum_pos"):
        pos_only = (gen_type == "range_sum_pos")
        if test_idx == 1:
            n, q = 5, 3
            a = [3, 1, 4, 1, 5]
            queries = [(1, 3), (2, 4), (1, 5)]
        elif test_idx == 2:
            n, q = 1, 3
            a = [100 if pos_only else -42]
            queries = [(1, 1), (1, 1), (1, 1)]
        elif test_idx == 3:
            n, q = 10, 5
            a = [random.randint(1 if pos_only else -100, 100) for _ in range(n)]
            queries = [sorted((random.randint(1, n), random.randint(1, n))) for _ in range(q)]
        elif test_idx <= 5:
            n, q = 50, 50
            a = [random.randint(1 if pos_only else -1000, 1000) for _ in range(n)]
            queries = [sorted((random.randint(1, n), random.randint(1, n))) for _ in range(q)]
        elif test_idx == 6: # edge: all equal
            n, q = 100, 100
            val = 77777777
            a = [val] * n
            queries = [(1, n), (50, 50), (1, 1), (n, n), (10, 90)]
            q = len(queries)
        elif test_idx == 7: # edge: zeroes
            n, q = 100, 20
            a = [0] * n
            queries = [sorted((random.randint(1, n), random.randint(1, n))) for _ in range(q)]
        elif test_idx == 8: # edge: alternating max
            n, q = 200, 50
            a = [10**9 if i % 2 == 0 else (0 if pos_only else -10**9) for i in range(n)]
            queries = [sorted((random.randint(1, n), random.randint(1, n))) for _ in range(q)]
        elif test_idx == 9: # large test 10^5 to test long long and kill O(N*Q)
            n, q = 100000, 100000
            a = [random.randint(1 if pos_only else -10**9, 10**9) for _ in range(n)]
            queries = [(1, n) for _ in range(q)] # Max interval to maximize operations
        elif test_idx == 10: # overflow test: all 10^9
            n, q = 100000, 100000
            a = [10**9] * n
            queries = [(1, n), (n//2, n), (1, 1000)] + [sorted((random.randint(1, n), random.randint(1, n))) for _ in range(q - 3)]
        elif test_idx == 11:
            n, q = 100000, 100000
            a = [random.randint(1 if pos_only else -500000, 500000) for _ in range(n)]
            queries = [sorted((random.randint(1, n), random.randint(1, n))) for _ in range(q)]
        else:
            n, q = 100000, 100000
            a = [10**9 if pos_only else -10**9] * n
            queries = [sorted((random.randint(1, n), random.randint(1, n))) for _ in range(q)]

        lines = [f"{n} {q}", " ".join(map(str, a))]
        for l, r in queries:
            lines.append(f"{l} {r}")
        return "\n".join(lines) + "\n"

    # -------------------------------------------------------------
    # 2. CHAR COUNT (PS6_GOC_2)
    # -------------------------------------------------------------
    elif gen_type == "char_count":
        chars = [chr(ord('a') + i) for i in range(26)]
        if test_idx == 1:
            n, q = 8, 3
            s = "abacabaa"
            queries = [('a', 1, 7), ('b', 2, 4), ('c', 4, 8)]
        elif test_idx == 2:
            n, q = 1, 2
            s = "z"
            queries = [('z', 1, 1), ('a', 1, 1)]
        elif test_idx <= 5:
            n, q = 50, 50
            s = "".join(random.choice(chars[:5]) for _ in range(n))
            queries = []
            for _ in range(q):
                ch = random.choice(chars[:5])
                l, r = sorted((random.randint(1, n), random.randint(1, n)))
                queries.append((ch, l, r))
        elif test_idx == 6: # edge: all same char
            n, q = 100, 50
            s = "k" * n
            queries = [('k', 1, n), ('k', 10, 20), ('a', 1, n)]
            q = len(queries)
        elif test_idx == 7: # edge: full alphabet
            n = 26 * 4
            s = "".join(chars) * 4
            q = 30
            queries = [(random.choice(chars), *sorted((random.randint(1, n), random.randint(1, n)))) for _ in range(q)]
        elif test_idx == 8:
            n, q = 200, 100
            s = "".join(random.choice(chars) for _ in range(n))
            queries = [(random.choice(chars), 1, n) for _ in range(q)]
        else: # large test: N=150000, Q=150000 covering full length [1, N] to force 2.25*10^10 operations -> TLE
            n, q = 150000, 150000
            s = "".join(random.choice(chars) for _ in range(n))
            queries = [(random.choice(chars), 1, n) for _ in range(q)]

        lines = [f"{n} {q}", s]
        for ch, l, r in queries:
            lines.append(f"{ch} {l} {r}")
        return "\n".join(lines) + "\n"

    # -------------------------------------------------------------
    # 3. SUBARRAY SUM EQUALS K (PS6_GOC_3)
    # -------------------------------------------------------------
    elif gen_type == "sum_k":
        if test_idx == 1:
            n, k = 5, 3
            a = [1, 2, 3, -2, 5]
        elif test_idx == 2:
            n, k = 1, 5
            a = [5]
        elif test_idx == 3:
            n, k = 1, 0
            a = [-5]
        elif test_idx <= 5:
            n = 50
            k = random.randint(-10, 10)
            a = [random.randint(-5, 5) for _ in range(n)]
        elif test_idx == 6: # all zeroes
            n, k = 100, 0
            a = [0] * n
        elif test_idx == 7: # all ones
            n, k = 100, 10
            a = [1] * n
        elif test_idx == 8:
            n, k = 500, 0
            a = [1 if i % 2 == 0 else -1 for i in range(n)]
        elif test_idx == 9: # large test 10^5
            n = 100000
            k = 10**9
            a = [10**4] * n
        elif test_idx == 10:
            n = 100000
            k = 0
            a = [random.choice([-1, 0, 1]) for _ in range(n)]
        elif test_idx == 11:
            n = 100000
            k = 42
            a = [random.randint(-100, 100) for _ in range(n)]
        else:
            n = 100000
            k = -10**14
            a = [-10**9] * n

        return f"{n} {k}\n" + " ".join(map(str, a)) + "\n"

    # -------------------------------------------------------------
    # 4. RANGE EVEN COUNT (PS6_BT_1)
    # -------------------------------------------------------------
    elif gen_type == "range_even":
        if test_idx == 1:
            n, q = 6, 3
            a = [4, 7, 2, 9, 6, 8]
            queries = [(1, 3), (2, 4), (1, 6)]
        elif test_idx == 2:
            n, q = 1, 2
            a = [2]
            queries = [(1, 1), (1, 1)]
        elif test_idx == 3:
            n, q = 1, 2
            a = [3]
            queries = [(1, 1), (1, 1)]
        elif test_idx <= 5:
            n, q = 50, 50
            a = [random.randint(-100, 100) for _ in range(n)]
            queries = [sorted((random.randint(1, n), random.randint(1, n))) for _ in range(q)]
        elif test_idx == 6: # all even
            n, q = 100, 50
            a = [2 * random.randint(-100, 100) for _ in range(n)]
            queries = [sorted((random.randint(1, n), random.randint(1, n))) for _ in range(q)]
        elif test_idx == 7: # all odd
            n, q = 100, 50
            a = [2 * random.randint(-100, 100) + 1 for _ in range(n)]
            queries = [sorted((random.randint(1, n), random.randint(1, n))) for _ in range(q)]
        elif test_idx == 8: # zeroes
            n, q = 100, 50
            a = [0] * n
            queries = [sorted((random.randint(1, n), random.randint(1, n))) for _ in range(q)]
        else: # large
            n, q = 100000, 100000
            a = [random.randint(-10**9, 10**9) for _ in range(n)]
            queries = [(1, n) for _ in range(q)]

        lines = [f"{n} {q}", " ".join(map(str, a))]
        for l, r in queries:
            lines.append(f"{l} {r}")
        return "\n".join(lines) + "\n"

    # -------------------------------------------------------------
    # 5. MAX SUM SUBARRAY LENGTH K (PS6_BT_2)
    # -------------------------------------------------------------
    elif gen_type == "max_k":
        if test_idx == 1:
            n, k = 7, 3
            a = [2, -1, 5, 4, -3, 6, 1]
        elif test_idx == 2:
            n, k = 1, 1
            a = [-42]
        elif test_idx == 3:
            n, k = 5, 5
            a = [1, 2, 3, 4, 5]
        elif test_idx <= 5:
            n = 50
            k = random.randint(1, n)
            a = [random.randint(-100, 100) for _ in range(n)]
        elif test_idx == 6: # all negative
            n, k = 100, 10
            a = [-random.randint(1, 100) for _ in range(n)]
        elif test_idx == 7: # all equal
            n, k = 100, 25
            a = [5] * n
        elif test_idx == 8: # large k
            n = 500
            k = 250
            a = [random.randint(-10**4, 10**4) for _ in range(n)]
        elif test_idx == 9: # large test with k = n // 2 forcing O(N*K) = 5.6*10^9 operations
            n = 150000
            k = 75000
            a = [random.randint(-1000, 1000) for _ in range(n)]
        elif test_idx == 10:
            n = 100000
            k = 100000
            a = [random.randint(-10**9, 10**9) for _ in range(n)]
        elif test_idx == 11:
            n = 100000
            k = 1
            a = [random.randint(-10**9, 10**9) for _ in range(n)]
        else:
            n = 100000
            k = 77777
            a = [10**9] * n

        return f"{n} {k}\n" + " ".join(map(str, a)) + "\n"

    # -------------------------------------------------------------
    # 6. PREFIX 2D (PS6_KT_1)
    # -------------------------------------------------------------
    elif gen_type == "prefix_2d":
        if test_idx == 1:
            n, m, q = 3, 3, 2
            grid = [[1, 2, 3], [4, 5, 6], [7, 8, 9]]
            queries = [(1, 1, 2, 2), (2, 2, 3, 3)]
        elif test_idx == 2:
            n, m, q = 1, 1, 2
            grid = [[42]]
            queries = [(1, 1, 1, 1), (1, 1, 1, 1)]
        elif test_idx <= 5:
            n, m, q = 10, 10, 20
            grid = [[random.randint(-100, 100) for _ in range(m)] for _ in range(n)]
            queries = []
            for _ in range(q):
                x1, x2 = sorted((random.randint(1, n), random.randint(1, n)))
                y1, y2 = sorted((random.randint(1, m), random.randint(1, m)))
                queries.append((x1, y1, x2, y2))
        elif test_idx == 6: # edge 1xM
            n, m, q = 1, 100, 50
            grid = [[random.randint(-100, 100) for _ in range(m)]]
            queries = []
            for _ in range(q):
                y1, y2 = sorted((random.randint(1, m), random.randint(1, m)))
                queries.append((1, y1, 1, y2))
        elif test_idx == 7: # edge Nx1
            n, m, q = 100, 1, 50
            grid = [[random.randint(-100, 100)] for _ in range(n)]
            queries = []
            for _ in range(q):
                x1, x2 = sorted((random.randint(1, n), random.randint(1, n)))
                queries.append((x1, 1, x2, 1))
        elif test_idx == 8: # all zeroes
            n, m, q = 50, 50, 50
            grid = [[0 for _ in range(m)] for _ in range(n)]
            queries = [(1, 1, n, m) for _ in range(q)]
        else: # large: N*M = 10^5, Q = 10^5
            n, m = 300, 300
            q = 100000
            grid = [[random.randint(-1000, 1000) for _ in range(m)] for _ in range(n)]
            queries = [(1, 1, n, m) for _ in range(q)]

        lines = [f"{n} {m} {q}"]
        for row in grid:
            lines.append(" ".join(map(str, row)))
        for x1, y1, x2, y2 in queries:
            lines.append(f"{x1} {y1} {x2} {y2}")
        return "\n".join(lines) + "\n"

    # -------------------------------------------------------------
    # 7. DIFFERENCE ARRAY (PS6_KT_2)
    # -------------------------------------------------------------
    elif gen_type == "diff_array":
        if test_idx == 1:
            n, q = 5, 3
            queries = [(1, 3, 2), (2, 4, 3), (3, 5, -1)]
        elif test_idx == 2:
            n, q = 1, 3
            queries = [(1, 1, 5), (1, 1, -2), (1, 1, 10)]
        elif test_idx <= 5:
            n, q = 50, 50
            queries = []
            for _ in range(q):
                l, r = sorted((random.randint(1, n), random.randint(1, n)))
                v = random.randint(-100, 100)
                queries.append((l, r, v))
        elif test_idx == 6: # entire array update
            n, q = 100, 50
            queries = [(1, n, random.randint(-1000, 1000)) for _ in range(q)]
        elif test_idx == 7: # single elements
            n, q = 100, 50
            queries = [(i, i, random.randint(1, 10)) for i in range(1, 51)]
        elif test_idx == 8: # large values
            n, q = 200, 50
            queries = [(1, n, 10**9) if i % 2 == 0 else (1, n, -10**9) for i in range(q)]
        else: # large 10^5: full range updates to force 10^10 additions -> TLE
            n, q = 100000, 100000
            queries = [(1, n, random.randint(-10**9, 10**9)) for _ in range(q)]

        lines = [f"{n} {q}"]
        for l, r, v in queries:
            lines.append(f"{l} {r} {v}")
        return "\n".join(lines) + "\n"

    # -------------------------------------------------------------
    # 8. EQUILIBRIUM PIVOT (PS6_KT_3)
    # -------------------------------------------------------------
    elif gen_type == "equilibrium":
        if test_idx == 1:
            n = 7
            a = [-7, 1, 5, 2, -4, 3, 0]
        elif test_idx == 2:
            n = 1
            a = [42]
        elif test_idx == 3:
            n = 2
            a = [1, 2] # no pivot -> -1
        elif test_idx <= 5:
            n = 50
            a = [random.randint(-10, 10) for _ in range(n)]
        elif test_idx == 6: # all zeroes -> pivot at 1
            n = 100
            a = [0] * n
        elif test_idx == 7: # symmetric around center
            half = [random.randint(1, 100) for _ in range(50)]
            a = half + [999] + half[::-1]
            n = len(a)
        elif test_idx == 8: # pivot at n (right sum = 0)
            a = [1, -1, 2, -2, 5]
            n = len(a)
        elif test_idx == 9: # large 2*10^5 with pivot in middle
            half = [random.randint(-1000, 1000) for _ in range(100000)]
            a = half + [0] + half[::-1]
            n = len(a)
        elif test_idx == 10: # large no pivot
            n = 200000
            a = [1] * n
        elif test_idx == 11:
            n = 200000
            a = [random.randint(-10**9, 10**9) for _ in range(n)]
        else:
            n = 200000
            a = [0] * n

        return f"{n}\n" + " ".join(map(str, a)) + "\n"

    # -------------------------------------------------------------
    # 9. SUBARRAY DIVISIBLE BY K (PS6_KT_4)
    # -------------------------------------------------------------
    elif gen_type == "divisible_k":
        if test_idx == 1:
            n, k = 6, 5
            a = [4, 5, 0, -2, -3, 1]
        elif test_idx == 2:
            n, k = 1, 5
            a = [5]
        elif test_idx == 3:
            n, k = 1, 5
            a = [3]
        elif test_idx <= 5:
            n = 50
            k = random.randint(2, 20)
            a = [random.randint(-50, 50) for _ in range(n)]
        elif test_idx == 6: # all multiples of K
            k = 7
            n = 100
            a = [k * random.randint(-10, 10) for _ in range(n)]
        elif test_idx == 7: # zeroes
            n, k = 100, 13
            a = [0] * n
        elif test_idx == 8:
            n, k = 200, 2
            a = [1] * n
        elif test_idx == 9: # large 10^5
            n = 100000
            k = 1000
            a = [random.randint(-10**9, 10**9) for _ in range(n)]
        elif test_idx == 10:
            n = 100000
            k = 2
            a = [random.randint(1, 100) for _ in range(n)]
        elif test_idx == 11:
            n = 100000
            k = 10000
            a = [random.randint(-10000, 10000) for _ in range(n)]
        else:
            n = 100000
            k = 5
            a = [5] * n

        return f"{n} {k}\n" + " ".join(map(str, a)) + "\n"

    # -------------------------------------------------------------
    # 10. BINARY BALANCED (PS6_KT_5)
    # -------------------------------------------------------------
    elif gen_type == "binary_balanced":
        if test_idx == 1:
            n = 6
            a = [0, 1, 0, 0, 1, 1]
        elif test_idx == 2:
            n = 1
            a = [0]
        elif test_idx == 3:
            n = 2
            a = [0, 1]
        elif test_idx <= 5:
            n = 50
            a = [random.choice([0, 1]) for _ in range(n)]
        elif test_idx == 6: # all 0s
            n = 100
            a = [0] * n
        elif test_idx == 7: # all 1s
            n = 100
            a = [1] * n
        elif test_idx == 8: # alternating
            n = 100
            a = [0 if i % 2 == 0 else 1 for i in range(n)]
        else: # large 2*10^5
            n = 200000
            a = [random.choice([0, 1]) for _ in range(n)]

        return f"{n}\n" + " ".join(map(str, a)) + "\n"

    # -------------------------------------------------------------
    # 11. WEIGHTED RANGE SUM (PS6_KT_6)
    # -------------------------------------------------------------
    elif gen_type == "weighted_range":
        if test_idx == 1:
            n, q = 4, 2
            a = [3, 2, 4, 1]
            queries = [(1, 3), (2, 4)]
        elif test_idx == 2:
            n, q = 1, 2
            a = [42]
            queries = [(1, 1), (1, 1)]
        elif test_idx <= 5:
            n, q = 50, 50
            a = [random.randint(-100, 100) for _ in range(n)]
            queries = [sorted((random.randint(1, n), random.randint(1, n))) for _ in range(q)]
        elif test_idx == 6: # all 1
            n, q = 100, 50
            a = [1] * n
            queries = [sorted((random.randint(1, n), random.randint(1, n))) for _ in range(q)]
        elif test_idx == 7: # negative
            n, q = 100, 50
            a = [-random.randint(1, 100) for _ in range(n)]
            queries = [(1, n) for _ in range(q)]
        elif test_idx == 8: # single range length 1
            n, q = 100, 50
            a = [random.randint(1, 100) for _ in range(n)]
            queries = [(i, i) for i in range(1, 51)]
        else: # large 10^5
            n, q = 100000, 100000
            a = [random.randint(-10**6, 10**6) for _ in range(n)]
            queries = [(1, n) for _ in range(q)]

        lines = [f"{n} {q}", " ".join(map(str, a))]
        for l, r in queries:
            lines.append(f"{l} {r}")
        return "\n".join(lines) + "\n"

    # -------------------------------------------------------------
    # 12. PREFIX CONSTRUCT (PS6_DEM_1)
    # -------------------------------------------------------------
    elif gen_type == "prefix_construct":
        if test_idx == 1:
            n = 5
            a = [2, 4, 1, 7, 3]
        elif test_idx == 2:
            n = 1
            a = [100]
        elif test_idx <= 5:
            n = 50
            a = [random.randint(-100, 100) for _ in range(n)]
        elif test_idx == 6:
            n = 100
            a = [0] * n
        elif test_idx == 7:
            n = 100
            a = [10**9] * n
        elif test_idx == 8:
            n = 200
            a = [-10**9] * n
        else:
            n = 100000
            a = [random.randint(-10**9, 10**9) for _ in range(n)]

        return f"{n}\n" + " ".join(map(str, a)) + "\n"

    # -------------------------------------------------------------
    # 13. RANGE POSITIVE COUNT (PS6_DEM_2)
    # -------------------------------------------------------------
    elif gen_type == "range_positive":
        if test_idx == 1:
            n, q = 5, 2
            a = [-3, 2, 0, 5, -1]
            queries = [(1, 4), (3, 5)]
        elif test_idx == 2:
            n, q = 1, 2
            a = [5]
            queries = [(1, 1), (1, 1)]
        elif test_idx == 3:
            n, q = 1, 2
            a = [-5]
            queries = [(1, 1), (1, 1)]
        elif test_idx <= 5:
            n, q = 50, 50
            a = [random.randint(-50, 50) for _ in range(n)]
            queries = [sorted((random.randint(1, n), random.randint(1, n))) for _ in range(q)]
        elif test_idx == 6: # all positive
            n, q = 100, 50
            a = [random.randint(1, 100) for _ in range(n)]
            queries = [sorted((random.randint(1, n), random.randint(1, n))) for _ in range(q)]
        elif test_idx == 7: # all non-positive
            n, q = 100, 50
            a = [-random.randint(0, 100) for _ in range(n)]
            queries = [sorted((random.randint(1, n), random.randint(1, n))) for _ in range(q)]
        elif test_idx == 8: # zeroes
            n, q = 100, 50
            a = [0] * n
            queries = [sorted((random.randint(1, n), random.randint(1, n))) for _ in range(q)]
        else: # large
            n, q = 100000, 100000
            a = [random.randint(-10**9, 10**9) for _ in range(n)]
            queries = [(1, n) for _ in range(q)]

        lines = [f"{n} {q}", " ".join(map(str, a))]
        for l, r in queries:
            lines.append(f"{l} {r}")
        return "\n".join(lines) + "\n"

    # -------------------------------------------------------------
    # 14. PREFIX TO R (PS6_DEM_3)
    # -------------------------------------------------------------
    elif gen_type == "prefix_to_r":
        if test_idx == 1:
            n, q = 4, 3
            a = [5, -2, 8, 3]
            queries = [1, 3, 4]
        elif test_idx == 2:
            n, q = 1, 2
            a = [42]
            queries = [1, 1]
        elif test_idx <= 5:
            n, q = 50, 50
            a = [random.randint(-100, 100) for _ in range(n)]
            queries = [random.randint(1, n) for _ in range(q)]
        elif test_idx == 6:
            n, q = 100, 50
            a = [10**9] * n
            queries = [n for _ in range(q)]
        elif test_idx == 7:
            n, q = 100, 50
            a = [0] * n
            queries = [random.randint(1, n) for _ in range(q)]
        elif test_idx == 8:
            n, q = 200, 50
            a = [-10**9] * n
            queries = [random.randint(1, n) for _ in range(q)]
        else:
            n, q = 100000, 100000
            a = [random.randint(-10**9, 10**9) for _ in range(n)]
            queries = [n for _ in range(q)]

        lines = [f"{n} {q}", " ".join(map(str, a))]
        for r in queries:
            lines.append(str(r))
        return "\n".join(lines) + "\n"

    # -------------------------------------------------------------
    # 15. ALL ONES CHECK (PS6_ON_1)
    # -------------------------------------------------------------
    elif gen_type == "all_ones":
        if test_idx == 1:
            n, q = 6, 3
            a = [1, 1, 1, 0, 1, 1]
            queries = [(1, 3), (2, 4), (5, 6)]
        elif test_idx == 2:
            n, q = 1, 2
            a = [1]
            queries = [(1, 1), (1, 1)]
        elif test_idx == 3:
            n, q = 1, 2
            a = [0]
            queries = [(1, 1), (1, 1)]
        elif test_idx <= 5:
            n, q = 50, 50
            a = [random.choice([0, 1]) for _ in range(n)]
            queries = [sorted((random.randint(1, n), random.randint(1, n))) for _ in range(q)]
        elif test_idx == 6: # all 1s
            n, q = 100, 50
            a = [1] * n
            queries = [sorted((random.randint(1, n), random.randint(1, n))) for _ in range(q)]
        elif test_idx == 7: # all 0s
            n, q = 100, 50
            a = [0] * n
            queries = [sorted((random.randint(1, n), random.randint(1, n))) for _ in range(q)]
        elif test_idx == 8: # alternating
            n, q = 100, 50
            a = [1 if i % 2 == 0 else 0 for i in range(n)]
            queries = [sorted((random.randint(1, n), random.randint(1, n))) for _ in range(q)]
        else: # large
            n, q = 100000, 100000
            a = [1] * n
            queries = [(1, n) for _ in range(q)]

        lines = [f"{n} {q}", " ".join(map(str, a))]
        for l, r in queries:
            lines.append(f"{l} {r}")
        return "\n".join(lines) + "\n"

    # -------------------------------------------------------------
    # 16. ZERO SUM SUBARRAY (PS6_ON_2)
    # -------------------------------------------------------------
    elif gen_type == "zero_sum":
        if test_idx == 1:
            n = 5
            a = [4, 2, -3, 1, 6]
        elif test_idx == 2:
            n = 1
            a = [0]
        elif test_idx == 3:
            n = 1
            a = [5]
        elif test_idx <= 5:
            n = 50
            a = [random.randint(-10, 10) for _ in range(n)]
        elif test_idx == 6: # no zero sum
            n = 100
            a = [random.randint(1, 100) for _ in range(n)]
        elif test_idx == 7: # all zeroes
            n = 100
            a = [0] * n
        elif test_idx == 8: # zero sum at ends
            n = 100
            a = [5] + [10] * 98 + [-5 - 980]
        elif test_idx == 9: # large test without zero sum: forces brute to check all 5*10^9 pairs -> TLE
            n = 100000
            a = [1] * n
        elif test_idx == 10: # large test with zero sum
            n = 100000
            a = [random.randint(1, 100) for _ in range(n)]
            a[50000] = 0 # single element 0
        elif test_idx == 11:
            n = 100000
            a = [random.randint(-1000, 1000) for _ in range(n)]
        else:
            n = 100000
            a = [10**9 if i % 2 == 0 else -10**9 for i in range(n)]

        return f"{n}\n" + " ".join(map(str, a)) + "\n"

    # -------------------------------------------------------------
    # 17. SPLIT POINT (PS6_ON_3)
    # -------------------------------------------------------------
    elif gen_type == "split_point":
        if test_idx == 1:
            n = 5
            a = [1, 3, 2, 4, 2]
        elif test_idx == 2:
            n = 2
            a = [5, 5]
        elif test_idx == 3:
            n = 2
            a = [1, 2] # odd sum -> -1
        elif test_idx <= 5:
            n = 50
            # construct a valid split point
            h1 = [random.randint(1, 10) for _ in range(25)]
            s1 = sum(h1)
            h2 = [random.randint(1, 10) for _ in range(24)]
            diff = s1 - sum(h2)
            if diff > 0:
                h2.append(diff)
            else:
                h2 = [s1]
            a = h1 + h2
            n = len(a)
        elif test_idx == 6: # all 1s even N
            n = 100
            a = [1] * n
        elif test_idx == 7: # all 1s odd N -> -1
            n = 99
            a = [1] * n
        elif test_idx == 8: # large values
            n = 100
            a = [10**9] * 50 + [10**9] * 50
        elif test_idx == 9: # large test odd total -> no split point, forces brute to check all 10^10 pairs -> TLE
            n = 99999
            a = [1] * n
        elif test_idx == 10: # large test even split
            n = 100000
            a = [1] * n
        elif test_idx == 11:
            half = [random.randint(1, 1000) for _ in range(50000)]
            a = half + half
            n = len(a)
        else:
            n = 100000
            a = [random.randint(1, 10**9) for _ in range(n)]
            if sum(a) % 2 != 0:
                a[0] += 1 # make even

        return f"{n}\n" + " ".join(map(str, a)) + "\n"

    # -------------------------------------------------------------
    # 18. RANGE VOWEL COUNT (PS6_ON_4)
    # -------------------------------------------------------------
    elif gen_type == "range_vowel":
        vowels = ['a', 'e', 'i', 'o', 'u']
        all_chars = [chr(ord('a') + i) for i in range(26)]
        if test_idx == 1:
            n, q = 7, 3
            s = "chaucau"
            queries = [(1, 4), (3, 7), (1, 7)]
        elif test_idx == 2:
            n, q = 1, 2
            s = "a"
            queries = [(1, 1), (1, 1)]
        elif test_idx == 3:
            n, q = 1, 2
            s = "b"
            queries = [(1, 1), (1, 1)]
        elif test_idx <= 5:
            n, q = 50, 50
            s = "".join(random.choice(all_chars) for _ in range(n))
            queries = [sorted((random.randint(1, n), random.randint(1, n))) for _ in range(q)]
        elif test_idx == 6: # all vowels
            n, q = 100, 50
            s = "".join(random.choice(vowels) for _ in range(n))
            queries = [sorted((random.randint(1, n), random.randint(1, n))) for _ in range(q)]
        elif test_idx == 7: # no vowels
            consonants = [c for c in all_chars if c not in vowels]
            n, q = 100, 50
            s = "".join(random.choice(consonants) for _ in range(n))
            queries = [sorted((random.randint(1, n), random.randint(1, n))) for _ in range(q)]
        elif test_idx == 8:
            n, q = 200, 100
            s = "".join(random.choice(all_chars) for _ in range(n))
            queries = [(1, n) for _ in range(q)]
        else: # large: N=150000, Q=150000 covering full length to force 2.25*10^10 operations -> TLE
            n, q = 150000, 150000
            s = "".join(random.choice(all_chars) for _ in range(n))
            queries = [(1, n) for _ in range(q)]

        lines = [f"{n} {q}", s]
        for l, r in queries:
            lines.append(f"{l} {r}")
        return "\n".join(lines) + "\n"

    else:
        raise ValueError(f"Unknown gen_type: {gen_type}")

def main():
    print(f"🚀 Bắt đầu khởi tạo và biên dịch 19 bài tập...")

    for prob in PROBLEMS_DEF:
        code = prob["code"]
        pdir = os.path.join(PROBLEMS_DIR, code)
        os.makedirs(pdir, exist_ok=True)
        tdir = os.path.join(pdir, "tests")
        os.makedirs(os.path.join(tdir, "input"), exist_ok=True)
        os.makedirs(os.path.join(tdir, "output"), exist_ok=True)

        # 1. Ghi statement.md
        with open(os.path.join(pdir, "statement.md"), "w", encoding="utf-8") as f:
            f.write(prob["statement"].strip() + "\n")

        # 2. Ghi metadata problem.json
        meta = {
            "code": prob["code"],
            "title": prob["title"],
            "topic_id": "topic-6",
            "loai_bai": prob["loai_bai"],
            "bai_goc_id": prob["bai_goc_id"],
            "code_loi": prob.get("code_loi"),
            "difficulty": prob["difficulty"],
            "points": prob["points"],
            "time_limit": prob["time_limit"],
            "memory_limit": prob["memory_limit"],
            "thoi_gian_toi_thieu_giay": prob["thoi_gian_toi_thieu_giay"],
            "gioi_han_phut": prob.get("gioi_han_phut"),
            "hints": prob["hints"]
        }
        with open(os.path.join(pdir, "problem.json"), "w", encoding="utf-8") as f:
            json.dump(meta, f, ensure_ascii=False, indent=2)

        # 3. Ghi solution.cpp và brute.cpp
        sol_path = os.path.join(pdir, "solution.cpp")
        with open(sol_path, "w", encoding="utf-8") as f:
            f.write(prob["solution_cpp"])

        brute_path = os.path.join(pdir, "brute.cpp")
        with open(brute_path, "w", encoding="utf-8") as f:
            f.write(prob["brute_cpp"])

        # 4. Biên dịch solution.cpp thành binary thực thi
        sol_exe = os.path.join(BIN_DIR, f"{code}_sol.exe")
        compile_cmd = ["g++", "-O3", sol_path, "-o", sol_exe]
        res = subprocess.run(compile_cmd, capture_output=True, text=True)
        if res.returncode != 0:
            print(f"❌ Lỗi biên dịch solution {code}: {res.stderr}")
            sys.exit(1)

        # 5. Sinh 12 testcases và chạy solution để tạo output
        for test_idx in range(1, 13):
            test_str = str(test_idx).zfill(2)
            in_file = os.path.join(tdir, "input", f"input{test_str}.txt")
            out_file = os.path.join(tdir, "output", f"output{test_str}.txt")

            test_input = generate_test_input(prob["gen_type"], test_idx)
            with open(in_file, "w", encoding="utf-8") as f:
                f.write(test_input)

            # Chạy solution sinh output
            run_res = subprocess.run([sol_exe], input=test_input, capture_output=True, text=True)
            if run_res.returncode != 0:
                print(f"❌ Lỗi khi chạy solution {code} trên test {test_str}: {run_res.stderr}")
                sys.exit(1)

            with open(out_file, "w", encoding="utf-8") as f:
                f.write(run_res.stdout)

        print(f"✅ Đã tạo & biên dịch thành công bài [{code}] ({prob['title']}) với 12 testcases.")

    print("\n🎉 HOÀN TẤT TẠO TOÀN BỘ 19 BÀI TẬP VÀ 228 TESTCASES CHUẨN!")

if __name__ == "__main__":
    main()
