### Mô Tả Bài Toán
Cho một mảng nhị phân $A$ gồm $N$ phần tử, mỗi phần tử chỉ nhận giá trị $0$ hoặc $1$.
Yêu cầu: Hãy tìm độ dài lớn nhất của một đoạn con liên tiếp chứa số lượng số $0$ đúng bằng số lượng số $1$. Nếu không có đoạn nào, in ra $0$.

### Dữ Liệu Vào
- Dòng 1: Một số nguyên $N$ ($1 \le N \le 2 \cdot 10^5$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \dots, A_N$ ($A_i \in \{0, 1\}$).

### Dữ Liệu Ra
- In ra một số nguyên duy nhất là độ dài lớn nhất tìm được.

### Ví Dụ
**Input:**
```
6
0 1 0 0 1 1
```

**Output:**
```
6
```

### Giải Thích Ví Dụ
Toàn bộ đoạn con từ 1 đến 6 có ba số 0 và ba số 1, vậy độ dài lớn nhất là 6.
