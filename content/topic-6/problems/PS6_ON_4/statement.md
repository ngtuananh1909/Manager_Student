### Mô Tả Bài Toán
Cho một xâu ký tự $S$ có độ dài $N$ gồm các chữ cái tiếng Anh in thường.
Có $Q$ truy vấn. Mỗi truy vấn gồm hai số $L, R$ ($1 \le L \le R \le N$).
Yêu cầu: Hãy đếm số lượng ký tự nguyên âm (`'a'`, `'e'`, `'i'`, `'o'`, `'u'`) xuất hiện trong đoạn con $S[L..R]$.

### Dữ Liệu Vào
- Dòng 1: Hai số nguyên $N$ và $Q$ ($1 \le N, Q \le 10^5$).
- Dòng 2: Xâu $S$ gồm $N$ ký tự in thường.
- $Q$ dòng tiếp theo, mỗi dòng chứa hai số $L, R$.

### Dữ Liệu Ra
- Gồm $Q$ dòng, mỗi dòng in ra số lượng nguyên âm trong đoạn $[L, R]$.

### Ví Dụ
**Input:**
```
7 3
chaucau
1 4
3 7
1 7
```

**Output:**
```
2
3
4
```
