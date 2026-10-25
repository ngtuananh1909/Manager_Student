### Mô Tả Bài Toán
Cho một ma trận số nguyên $A$ kích thước $N \times M$. Các hàng đánh số từ $1$ đến $N$, các cột đánh số từ $1$ đến $M$.
Có $Q$ truy vấn. Mỗi truy vấn gồm bốn số nguyên $x_1, y_1, x_2, y_2$ ($1 \le x_1 \le x_2 \le N, 1 \le y_1 \le y_2 \le M$), đại diện cho một hình chữ nhật con có góc trên-trái tại $(x_1, y_1)$ và góc dưới-phải tại $(x_2, y_2)$.
Yêu cầu: Hãy tính tổng tất cả các phần tử trong hình chữ nhật con đó:
$$S = \sum_{i=x_1}^{x_2} \sum_{j=y_1}^{y_2} A_{i, j}$$

### Dữ Liệu Vào
- Dòng 1: Ba số nguyên $N, M, Q$ ($1 \le N, M \le 1000, 1 \le N \times M \le 10^5, 1 \le Q \le 10^5$).
- $N$ dòng tiếp theo, mỗi dòng chứa $M$ số nguyên $A_{i, j}$ ($-10^9 \le A_{i, j} \le 10^9$).
- $Q$ dòng tiếp theo, mỗi dòng chứa bốn số nguyên $x_1, y_1, x_2, y_2$.

### Dữ Liệu Ra
- Gồm $Q$ dòng, mỗi dòng in ra kết quả của truy vấn tương ứng.

### Ví Dụ
**Input:**
```
3 3 2
1 2 3
4 5 6
7 8 9
1 1 2 2
2 2 3 3
```

**Output:**
```
12
28
```
