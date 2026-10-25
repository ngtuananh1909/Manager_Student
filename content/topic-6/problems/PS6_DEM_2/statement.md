### Mô Tả Bài Toán
Cho một dãy số nguyên $A$ gồm $N$ phần tử: $A_1, A_2, \dots, A_N$.
Có $Q$ truy vấn. Mỗi truy vấn gồm hai số $L, R$ ($1 \le L \le R \le N$).
Yêu cầu: Hãy đếm số lượng số dương ($A_i > 0$) trong đoạn con từ chỉ số $L$ đến $R$.

### Dữ Liệu Vào
- Dòng 1: Hai số nguyên $N$ và $Q$ ($1 \le N, Q \le 10^5$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \dots, A_N$ ($-10^9 \le A_i \le 10^9$).
- $Q$ dòng tiếp theo, mỗi dòng chứa hai số $L, R$.

### Dữ Liệu Ra
- Gồm $Q$ dòng, mỗi dòng in ra số lượng số dương trong đoạn $[L, R]$.

### Ví Dụ
**Input:**
```
5 2
-3 2 0 5 -1
1 4
3 5
```

**Output:**
```
2
1
```
