### Mô Tả Bài Toán
Cho một mảng nhị phân $A$ gồm $N$ phần tử ($A_i \in \{0, 1\}$).
Có $Q$ truy vấn. Mỗi truy vấn gồm hai số $L$ và $R$ ($1 \le L \le R \le N$).
Yêu cầu: Hãy kiểm tra xem trong đoạn con từ chỉ số $L$ đến $R$, tất cả các phần tử có đều bằng $1$ hay không?
In ra `YES` nếu đúng, ngược lại in ra `NO`.

### Dữ Liệu Vào
- Dòng 1: Hai số nguyên $N$ và $Q$ ($1 \le N, Q \le 10^5$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \dots, A_N$ ($A_i \in \{0, 1\}$).
- $Q$ dòng tiếp theo, mỗi dòng chứa hai số $L, R$.

### Dữ Liệu Ra
- Gồm $Q$ dòng, mỗi dòng in ra `YES` hoặc `NO`.

### Ví Dụ
**Input:**
```
6 3
1 1 1 0 1 1
1 3
2 4
5 6
```

**Output:**
```
YES
NO
YES
```
