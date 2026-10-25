### Mô Tả Bài Toán
Cho một dãy số nguyên $A$ gồm $N$ phần tử: $A_1, A_2, \dots, A_N$.
Bạn có $Q$ truy vấn. Mỗi truy vấn chỉ gồm một số nguyên $R$ ($1 \le R \le N$), yêu cầu tính tổng tất cả các phần tử từ vị trí đầu tiên đến vị trí thứ $R$:
$$S = \sum_{i=1}^{R} A_i = A_1 + A_2 + \dots + A_R$$

### Dữ Liệu Vào
- Dòng 1: Hai số nguyên $N$ và $Q$ ($1 \le N, Q \le 10^5$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \dots, A_N$ ($-10^9 \le A_i \le 10^9$).
- $Q$ dòng tiếp theo, mỗi dòng chứa một số nguyên $R$.

### Dữ Liệu Ra
- Gồm $Q$ dòng, mỗi dòng in ra kết quả của truy vấn tương ứng.

### Ví Dụ
**Input:**
```
4 3
5 -2 8 3
1
3
4
```

**Output:**
```
5
11
14
```
