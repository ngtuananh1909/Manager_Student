### Mô Tả Bài Toán
Cho một mảng số nguyên $A$ gồm $N$ phần tử: $A_1, A_2, \dots, A_N$ và một số nguyên dương $K$ ($1 \le K \le N$).
Yêu cầu: Hãy tìm tổng lớn nhất của một đoạn con gồm đúng $K$ phần tử liên tiếp:
$$S = \max_{1 \le i \le N - K + 1} \sum_{j=i}^{i+K-1} A_j$$

*Lưu ý:* Các phần tử có thể mang giá trị âm, do đó tổng lớn nhất có thể là số âm.

### Dữ Liệu Vào
- Dòng 1: Hai số nguyên $N$ và $K$ ($1 \le K \le N \le 10^5$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \dots, A_N$ ($-10^9 \le A_i \le 10^9$).

### Dữ Liệu Ra
- In ra một số nguyên duy nhất là tổng lớn nhất tìm được.

### Ví Dụ
**Input:**
```
7 3
2 -1 5 4 -3 6 1
```

**Output:**
```
8
```

### Giải Thích Ví Dụ
Các đoạn con có độ dài 3 là:
- $[2, -1, 5] \to$ tổng $= 6$
- $[-1, 5, 4] \to$ tổng $= 8$ (Lớn nhất)
- $[5, 4, -3] \to$ tổng $= 6$
- $[4, -3, 6] \to$ tổng $= 7$
- $[-3, 6, 1] \to$ tổng $= 4$
Kết quả lớn nhất là 8.
