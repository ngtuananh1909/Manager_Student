### Mô Tả Bài Toán
Ban đầu bạn có một mảng $A$ gồm $N$ số nguyên đều bằng $0$: $A_1 = A_2 = \dots = A_N = 0$.
Có $Q$ thao tác cập nhật. Mỗi thao tác cho ba số $L, R, V$ ($1 \le L \le R \le N, -10^9 \le V \le 10^9$), yêu cầu cộng thêm giá trị $V$ vào tất cả các phần tử từ chỉ số $L$ đến $R$:
$$A_i \leftarrow A_i + V \quad (\forall i \in [L, R])$$

Yêu cầu: Hãy in ra các phần tử của mảng $A$ sau khi đã thực hiện xong toàn bộ $Q$ thao tác.

### Dữ Liệu Vào
- Dòng 1: Hai số nguyên $N$ và $Q$ ($1 \le N, Q \le 10^5$).
- $Q$ dòng tiếp theo, mỗi dòng chứa ba số nguyên $L, R, V$.

### Dữ Liệu Ra
- In ra một dòng duy nhất chứa $N$ số nguyên cách nhau bởi dấu cách, đại diện cho mảng $A$ sau $Q$ thao tác.

### Ví Dụ
**Input:**
```
5 3
1 3 2
2 4 3
3 5 -1
```

**Output:**
```
2 5 4 2 -1
```
