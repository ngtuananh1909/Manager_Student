### Mô Tả Bài Toán
Cho một mảng $A$ gồm $N$ số nguyên dương: $A_1, A_2, \dots, A_N$ ($A_i \ge 1$).
Yêu cầu: Hãy tìm một vị trí chia $k$ ($1 \le k < N$) nhỏ nhất sao cho tổng nửa đầu $[1..k]$ bằng đúng tổng nửa sau $[k+1..N]$:
$$\sum_{i=1}^{k} A_i = \sum_{i=k+1}^{N} A_i$$

Nếu tìm được, hãy in ra chỉ số $k$. Nếu không thể chia, in ra `-1`.

### Dữ Liệu Vào
- Dòng 1: Một số nguyên $N$ ($2 \le N \le 10^5$).
- Dòng 2: $N$ số nguyên dương $A_1, A_2, \dots, A_N$ ($1 \le A_i \le 10^9$).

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
