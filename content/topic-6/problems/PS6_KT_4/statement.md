### Mô Tả Bài Toán
Cho một mảng số nguyên $A$ gồm $N$ phần tử: $A_1, A_2, \dots, A_N$ và một số nguyên dương $K$.
Yêu cầu: Hãy đếm số lượng đoạn con liên tiếp $[L, R]$ ($1 \le L \le R \le N$) sao cho tổng các phần tử trong đoạn chia hết cho $K$:
$$\left(\sum_{i=L}^{R} A_i\right) \pmod K = 0$$

### Dữ Liệu Vào
- Dòng 1: Hai số nguyên $N$ và $K$ ($1 \le N \le 10^5, 2 \le K \le 10^4$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \dots, A_N$ ($-10^9 \le A_i \le 10^9$).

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
