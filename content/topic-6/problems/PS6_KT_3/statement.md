### Mô Tả Bài Toán
Cho một mảng số nguyên $A$ gồm $N$ phần tử: $A_1, A_2, \dots, A_N$.
Một chỉ số $i$ ($1 \le i \le N$) được gọi là **chỉ số cân bằng** nếu tổng các phần tử đứng trước nó bằng tổng các phần tử đứng sau nó:
$$\sum_{j=1}^{i-1} A_j = \sum_{j=i+1}^{N} A_j$$
*(Quy ước: Nếu $i = 1$ thì tổng bên trái bằng $0$; nếu $i = N$ thì tổng bên phải bằng $0$).*

Yêu cầu: Hãy tìm chỉ số cân bằng nhỏ nhất. Nếu không tồn tại chỉ số nào thỏa mãn, in ra `-1`.

### Dữ Liệu Vào
- Dòng 1: Một số nguyên $N$ ($1 \le N \le 2 \cdot 10^5$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \dots, A_N$ ($-10^9 \le A_i \le 10^9$).

### Dữ Liệu Ra
- In ra chỉ số cân bằng $i$ nhỏ nhất tìm được, hoặc `-1` nếu không có.

### Ví Dụ
**Input:**
```
7
-7 1 5 2 -4 3 0
```

**Output:**
```
4
```

### Giải Thích Ví Dụ
Tại vị trí $i = 4$:
- Tổng bên trái: $A[1] + A[2] + A[3] = (-7) + 1 + 5 = -1$.
- Tổng bên phải: $A[5] + A[6] + A[7] = (-4) + 3 + 0 = -1$.
Hai tổng bằng nhau nên $4$ là chỉ số cân bằng.
