### Mô Tả Bài Toán
Cho một xâu ký tự $S$ có độ dài $N$ chỉ gồm các chữ cái tiếng Anh in thường (`'a'` đến `'z'`). Các ký tự được đánh số từ $1$ đến $N$.
Bạn có $Q$ truy vấn. Mỗi truy vấn gồm một ký tự $C$ và hai số nguyên $L, R$ ($1 \le L \le R \le N$).
Yêu cầu: Hãy đếm số lần ký tự $C$ xuất hiện trong đoạn con từ chỉ số $L$ đến $R$ của xâu $S$.

### Dữ Liệu Vào
- Dòng 1: Hai số nguyên $N$ và $Q$ ($1 \le N, Q \le 10^5$).
- Dòng 2: Xâu $S$ gồm $N$ ký tự in thường.
- $Q$ dòng tiếp theo, mỗi dòng chứa một ký tự $C$ và hai số nguyên $L, R$ cách nhau bởi dấu cách.

### Dữ Liệu Ra
- Gồm $Q$ dòng, mỗi dòng in ra số lần xuất hiện của ký tự $C$ trong đoạn $S[L..R]$.

### Ví Dụ
**Input:**
```
8 3
abacabaa
a 1 7
b 2 4
c 4 8
```

**Output:**
```
4
1
1
```
