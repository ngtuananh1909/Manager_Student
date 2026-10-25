### Mô Tả Bài Toán
Cho một dãy số nguyên $A$ gồm $N$ phần tử: $A_1, A_2, \dots, A_N$.
Hãy xây dựng và in ra mảng tiền tố $P$ của dãy số này, trong đó:
$$P_i = \sum_{j=1}^{i} A_j = A_1 + A_2 + \dots + A_i \quad (1 \le i \le N)$$

### Dữ Liệu Vào
- Dòng 1: Một số nguyên $N$ ($1 \le N \le 10^5$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \dots, A_N$ ($-10^9 \le A_i \le 10^9$).

### Dữ Liệu Ra
- In ra $N$ số nguyên $P_1, P_2, \dots, P_N$ cách nhau bởi dấu cách trên một dòng.

### Ví Dụ
**Input:**
```
5
2 4 1 7 3
```

**Output:**
```
2 6 7 14 17
```
