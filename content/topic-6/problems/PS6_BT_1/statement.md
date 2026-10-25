### Mô Tả Bài Toán
Cho một mảng số nguyên $A$ gồm $N$ phần tử: $A_1, A_2, \dots, A_N$.
Bạn có $Q$ truy vấn. Mỗi truy vấn gồm hai số nguyên $L$ và $R$ ($1 \le L \le R \le N$).
Yêu cầu: Hãy đếm xem trong đoạn con từ chỉ số $L$ đến $R$ có bao nhiêu phần tử mang giá trị chẵn.

### Dữ Liệu Vào
- Dòng 1: Hai số nguyên $N$ và $Q$ ($1 \le N, Q \le 10^5$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \dots, A_N$ ($-10^9 \le A_i \le 10^9$).
- $Q$ dòng tiếp theo, mỗi dòng chứa hai số nguyên $L$ và $R$ ($1 \le L \le R \le N$).

### Dữ Liệu Ra
- Gồm $Q$ dòng, mỗi dòng in ra số lượng số chẵn trong đoạn $[L, R]$.

### Ví Dụ
**Input:**
```
6 3
4 7 2 9 6 8
1 3
2 4
1 6
```

**Output:**
```
2
1
4
```
