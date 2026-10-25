### Mô Tả Bài Toán
Cho một mảng số nguyên $A$ gồm $N$ phần tử: $A_1, A_2, \dots, A_N$.
Yêu cầu: Hãy kiểm tra xem trong mảng có tồn tại ít nhất một đoạn con liên tiếp khác rỗng $[L, R]$ ($1 \le L \le R \le N$) sao cho tổng các phần tử trong đoạn đúng bằng $0$ hay không:
$$\sum_{i=L}^{R} A_i = 0$$

In ra `YES` nếu có, ngược lại in ra `NO`.

### Dữ Liệu Vào
- Dòng 1: Một số nguyên $N$ ($1 \le N \le 10^5$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \dots, A_N$ ($-10^9 \le A_i \le 10^9$).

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
