### Mô Tả Bài Toán
Cho một mảng số nguyên $A$ gồm $N$ phần tử: $A_1, A_2, \dots, A_N$ và một số nguyên $K$.
Hãy đếm số lượng đoạn con liên tiếp $[L, R]$ ($1 \le L \le R \le N$) sao cho tổng các phần tử trong đoạn đúng bằng $K$:
$$\sum_{i=L}^{R} A_i = K$$

*Lưu ý:* Các phần tử trong mảng có thể mang giá trị âm, dương hoặc bằng $0$.

### Dữ Liệu Vào
- Dòng 1: Hai số nguyên $N$ và $K$ ($1 \le N \le 10^5, -10^{14} \le K \le 10^{14}$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \dots, A_N$ ($-10^9 \le A_i \le 10^9$).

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
