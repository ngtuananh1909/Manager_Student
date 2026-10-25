### Mô Tả Bài Toán
Cho một dãy số nguyên $A$ gồm $N$ phần tử: $A_1, A_2, \dots, A_N$.
Bạn cần trả lời $Q$ câu hỏi. Mỗi câu hỏi gồm hai số nguyên $L$ và $R$ ($1 \le L \le R \le N$), yêu cầu tính tổng các phần tử từ chỉ số $L$ đến chỉ số $R$:
$$S = \sum_{i=L}^{R} A_i = A_L + A_{L+1} + \dots + A_R$$

### Dữ Liệu Vào
- Dòng đầu tiên chứa hai số nguyên $N$ và $Q$ ($1 \le N, Q \le 10^5$).
- Dòng thứ hai chứa $N$ số nguyên $A_1, A_2, \dots, A_N$ ($-10^9 \le A_i \le 10^9$).
- $Q$ dòng tiếp theo, mỗi dòng chứa hai số nguyên $L$ và $R$ ($1 \le L \le R \le N$).

### Dữ Liệu Ra
- Gồm $Q$ dòng, mỗi dòng in ra một số nguyên duy nhất là kết quả của câu hỏi tương ứng.

### Ví Dụ
**Input:**
```
5 3
3 1 4 1 5
1 3
2 4
1 5
```

**Output:**
```
8
6
14
```

### Giải Thích Ví Dụ
- Câu hỏi 1: $A[1] + A[2] + A[3] = 3 + 1 + 4 = 8$.
- Câu hỏi 2: $A[2] + A[3] + A[4] = 1 + 4 + 1 = 6$.
- Câu hỏi 3: Tổng toàn mảng $= 3 + 1 + 4 + 1 + 5 = 14$.

### Ràng Buộc
- Subtask 1 (30% số điểm): $N, Q \le 1000$.
- Subtask 2 (70% số điểm): $N, Q \le 10^5$, tổng các phần tử có thể vượt quá $2 \cdot 10^9$ (bắt buộc dùng kiểu dữ liệu 64-bit `long long`).
