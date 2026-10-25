### Mô Tả Bài Toán
Cho một mảng số nguyên $A$ gồm $N$ phần tử: $A_1, A_2, \dots, A_N$.
Bạn có $Q$ truy vấn. Mỗi truy vấn gồm hai số nguyên $L$ và $R$ ($1 \le L \le R \le N$).
Yêu cầu: Hãy tính tổng có trọng số tăng dần trong đoạn $[L, R]$:
$$W = \sum_{i=L}^{R} (i - L + 1) \cdot A_i = 1 \cdot A_L + 2 \cdot A_{L+1} + \dots + (R - L + 1) \cdot A_R$$

### Dữ Liệu Vào
- Dòng 1: Hai số nguyên $N$ và $Q$ ($1 \le N, Q \le 10^5$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \dots, A_N$ ($-10^6 \le A_i \le 10^6$).
- $Q$ dòng tiếp theo, mỗi dòng chứa hai số nguyên $L$ và $R$ ($1 \le L \le R \le N$).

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
- Truy vấn 1: $[1, 3] \to 1 \cdot 3 + 2 \cdot 2 + 3 \cdot 4 = 3 + 4 + 12 = 19$.
- Truy vấn 2: $[2, 4] \to 1 \cdot 2 + 2 \cdot 4 + 3 \cdot 1 = 2 + 8 + 3 = 13$.
