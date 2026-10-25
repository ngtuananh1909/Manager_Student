# Lý Thuyết Cốt Lõi: Mảng Cộng Dồn (Prefix Sum) & Truy Vấn Đoạn

> **Thời gian đọc ước tính:** 5 – 7 phút.
> **Mục tiêu:** Nắm vững cách chuyển đổi thao tác tính tổng đoạn từ độ phức tạp $O(N)$ về $O(1)$.

---

## 1. Ý Tưởng Cốt Lõi: "Tính Trước Một Lần, Dùng Lại Vô Hạn Lần"

Trong lập trình thi đấu, bài toán cơ bản nhất thường gặp là:
> Cho mảng số $A$ gồm $N$ phần tử. Cần trả lời $Q$ câu hỏi, mỗi câu hỏi yêu cầu tính tổng các phần tử trong đoạn từ vị trí $L$ đến $R$ ($1 \le L \le R \le N$).

- **Cách tiếp cận ngây thơ (Brute Force):** Mỗi khi có câu hỏi $(L, R)$, ta dùng một vòng lặp `for` chạy từ $L$ đến $R$ để cộng dồn.
  - Thời gian mỗi câu hỏi: $O(N)$.
  - Với $Q$ câu hỏi: Tổng thời gian là $O(N \cdot Q)$.
  - Khi $N = 10^5, Q = 10^5$, số phép tính lên tới $10^{10} \to$ **Bị vượt quá thời gian (Time Limit Exceeded - TLE)** chắc chắn!

- **Ý tưởng Mảng Cộng Dồn (Prefix Sum):**
  Thay vì lặp đi lặp lại việc cộng, ta tạo một mảng phụ $P$ (thường đặt tên là `pref` hoặc `prefix`), trong đó $P[i]$ lưu tổng của tất cả các phần tử từ vị trí đầu tiên đến vị trí thứ $i$:
  $$P[0] = 0$$
  $$P[i] = P[i - 1] + A[i] \quad (1 \le i \le N)$$

Khi đó, tổng các phần tử từ $L$ đến $R$ chính là:
$$\sum_{i=L}^{R} A[i] = P[R] - P[L - 1]$$

Nhờ công thức này, mỗi câu hỏi được trả lời trong đúng **1 phép trừ duy nhất: $O(1)$**!

---

## 2. Ví Dụ Cụ Thể Với Số Liệu

Xét mảng $A$ gồm $N = 6$ phần tử (đánh số chỉ số từ 1):

| Chỉ số $i$ | **0** | **1** | **2** | **3** | **4** | **5** | **6** |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Mảng $A[i]$** | — | $4$ | $2$ | $7$ | $1$ | $5$ | $3$ |
| **Mảng Tiền Tố $P[i]$** | $0$ | $4$ | $6$ | $13$ | $14$ | $19$ | $22$ |

*Giải thích cách tính mảng $P$:*
- $P[0] = 0$
- $P[1] = P[0] + A[1] = 0 + 4 = 4$
- $P[2] = P[1] + A[2] = 4 + 2 = 6$
- $P[3] = P[2] + A[3] = 6 + 7 = 13$
- $P[4] = P[3] + A[4] = 13 + 1 = 14$
- $P[5] = P[4] + A[5] = 14 + 5 = 19$
- $P[6] = P[5] + A[6] = 19 + 3 = 22$

### Truy vấn ví dụ:
1. **Tính tổng đoạn $[2, 5]$ ($L = 2, R = 5$):**
   - Các phần tử cần tính: $A[2] + A[3] + A[4] + A[5] = 2 + 7 + 1 + 5 = 15$.
   - Áp dụng công thức Prefix Sum:
     $$P[5] - P[2 - 1] = P[5] - P[1] = 19 - 4 = 15$$
   - Kết quả khớp hoàn toàn, không cần bất kỳ vòng lặp nào!

2. **Tính tổng đoạn $[1, 4]$ ($L = 1, R = 4$):**
   - Áp dụng công thức:
     $$P[4] - P[1 - 1] = P[4] - P[0] = 14 - 0 = 14$$
   - Nhờ có phần tử lính canh $P[0] = 0$, đoạn bắt đầu từ vị trí 1 vẫn được tính bằng cùng một công thức chuẩn, không cần lệnh `if (L == 1)` đặc biệt.

---

## 3. Khung Code Mẫu Chuẩn C++

```cpp
#include <iostream>
#include <vector>

using namespace std;

int main() {
    // Tối ưu hóa tốc độ nhập xuất (bắt buộc cho Competitive Programming)
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, q;
    if (!(cin >> n >> q)) return 0;

    vector<long long> a(n + 1);
    vector<long long> pref(n + 1, 0);

    for (int i = 1; i <= n; i++) {
        cin >> a[i];
        pref[i] = pref[i - 1] + a[i]; // Tiền xử lý O(N)
    }

    while (q--) {
        int l, r;
        cin >> l >> r;
        long long ans = pref[r] - pref[l - 1]; // Trả lời mỗi truy vấn O(1)
        cout << ans << "\n";
    }

    return 0;
}
```

---

## 4. Ba Lỗi Kinh Điển Khiến Học Sinh Bị WA & TLE

### ⚠️ Lỗi 1: Sai biên (Off-by-one Error)
- **Sai lầm thường gặp:** Viết `pref[R] - pref[L]`.
- **Hậu quả:** Bị trừ mất phần tử $A[L]$! Tổng nhận được thực chất chỉ là từ $A[L + 1]$ đến $A[R]$.
- **Khắc phục:** Luôn nhớ công thức là `pref[R] - pref[L - 1]`.

### ⚠️ Lỗi 2: Tràn số nguyên 32-bit (Integer Overflow)
- **Sai lầm thường gặp:** Khai báo `vector<int> pref`.
- **Hậu quả:** Trong các bài toán, $A[i]$ có thể lên đến $10^9$ và $N = 10^5$. Tổng mảng có thể lên đến $10^{14}$, vượt xa giới hạn của kiểu `int` ($2 \cdot 10^9$). Giá trị mảng sẽ bị tràn thành số âm ngẫu nhiên $\to$ **Wrong Answer (WA)** ở các test lớn.
- **Khắc phục:** Luôn dùng kiểu `long long` cho mảng tiền tố và biến lưu kết quả.

### ⚠️ Lỗi 3: Quên đánh số từ 1 (1-based Indexing)
- **Sai lầm thường gặp:** Đề bài đánh số từ 1 ($1 \le L \le R \le N$), nhưng lập trình viên dùng mảng từ 0 đến $N - 1$. Khi truy vấn có $L = 1$, phép tính `pref[L - 1]` trở thành `pref[-1]` $\to$ **Runtime Error (RE)** hoặc lấy giá trị rác trong bộ nhớ.
- **Khắc phục:** Luôn cấp phát kích thước mảng là `N + 1` và khởi tạo sẵn phần tử `pref[0] = 0`.
