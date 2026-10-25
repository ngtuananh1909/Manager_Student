### Mô Tả Bài Toán
Một chuỗi siêu thị cần tính tổng doanh thu trong các khoảng ngày khác nhau. Có $N$ ngày kinh doanh với doanh thu ngày thứ $i$ là $A_i$.
Người quản lý đưa ra $Q$ yêu cầu tính tổng doanh thu từ ngày thứ $L$ đến ngày thứ $R$.

Một lập trình viên mới vào nghề đã viết sẵn đoạn code C++ (hiển thị trong tab Code Lỗi). Tuy nhiên khi nộp lên hệ thống chấm tự động, code này bị:
1. **Wrong Answer** ở hầu hết các testcase.
2. **Integer Overflow (Tràn số)** thành các số âm kỳ quặc ở các test lớn.

**Yêu cầu:** Hãy phân tích các lỗi sai trong đoạn code, sửa lại thành chương trình C++ hoàn chỉnh và nộp bài để đạt điểm tối đa!

### Dữ Liệu Vào
- Dòng 1: Hai số nguyên $N$ và $Q$ ($1 \le N, Q \le 10^5$).
- Dòng 2: $N$ số nguyên $A_1, A_2, \dots, A_N$ ($0 \le A_i \le 10^9$).
- $Q$ dòng tiếp theo, mỗi dòng chứa hai số nguyên $L$ và $R$ ($1 \le L \le R \le N$).

### Dữ Liệu Ra
- Gồm $Q$ dòng, mỗi dòng in ra tổng doanh thu từ ngày $L$ đến ngày $R$.

### Ví Dụ
**Input:**
```
4 2
1000000000 1000000000 1000000000 1000000000
1 4
2 3
```

**Output:**
```
4000000000
2000000000
```
