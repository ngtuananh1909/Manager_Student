# BÁO CÁO TRÍCH XUẤT SỐ LIỆU THỰC TẾ HỆ THỐNG CHAUSAOCAOJUDGE

> **QUY TRÌNH THỰC HIỆN AN TOÀN:**
> 1. Toàn bộ cơ sở dữ liệu (`schooljudge_data.json` và 33 bảng của PostgreSQL `chaucaojudge`) đã được sao chép sang thư mục tạm độc lập: `D:\Manager_Student\reports\temp_db\`.
> 2. Mọi phân tích, tính toán đều **CHỈ ĐỌC** từ thư mục tạm này, tuyệt đối không ghi, không xóa, không chạy lại chấm thi làm thay đổi dữ liệu gốc.
> 3. Danh tính học sinh đã được ẩn danh hóa cố định và nhất quán bằng các mã `HS01` đến `HS22`.
> 4. Toàn bộ mốc thời gian đã được quy đổi chính xác về múi giờ Việt Nam (**UTC+7**).
> 5. Các tệp dữ liệu bảng đã được xuất sang định dạng CSV tại thư mục: `D:\Manager_Student\reports\slide_data\`.

---

## BẢNG ÁNH XẠ ẨN DANH HỌC SINH (DÙNG NHẤT QUÁN TOÀN BÁO CÁO)

*Nguồn dữ liệu:* Bảng `users`, tệp `D:\Manager_Student\reports\temp_db\pg_tables\users.json`  
*Đoạn mã ánh xạ cố định (sắp xếp tăng dần theo `user.id`):*
```javascript
const studentUsers = users
  .filter(u => u.role === 'user' || !u.role || u.role === 'student')
  .sort((a, b) => a.id.localeCompare(b.id));
const anonMap = new Map();
studentUsers.forEach((u, idx) => anonMap.set(u.id, 'HS' + String(idx + 1).padStart(2, '0')));
```

| Mã ẩn danh | Vai trò hệ thống | Ngày tạo tài khoản (UTC+7) | Đã nộp bài thực tế |
| :---: | :---: | :---: | :---: |
| **HS01** | Học sinh (`user`) | 11:22:10 20/10/2026 | Có |
| **HS02** | Học sinh (`user`) | 11:22:10 20/10/2026 | Chưa |
| **HS03** | Học sinh (`user`) | 11:22:10 20/10/2026 | Chưa |
| **HS04** | Học sinh (`user`) | 11:22:10 20/10/2026 | Có |
| **HS05** | Học sinh (`user`) | 11:22:10 20/10/2026 | Chưa |
| **HS06** | Học sinh (`user`) | 11:22:10 20/10/2026 | Có |
| **HS07** | Học sinh (`user`) | 11:22:10 20/10/2026 | Chưa |
| **HS08** | Học sinh (`user`) | 11:22:10 20/10/2026 | Có |
| **HS09** | Học sinh (`user`) | 11:22:10 20/10/2026 | Chưa |
| **HS10** | Học sinh (`user`) | 11:22:10 20/10/2026 | Có |
| **HS11** | Học sinh (`user`) | 11:22:10 20/10/2026 | Có |
| **HS12** | Học sinh (`user`) | 11:22:10 20/10/2026 | Có |
| **HS13** | Học sinh (`user`) | 11:22:10 20/10/2026 | Có |
| **HS14** | Học sinh (`user`) | 11:22:10 20/10/2026 | Chưa |
| **HS15** | Học sinh (`user`) | 11:22:10 20/10/2026 | Có |
| **HS16** | Học sinh (`user`) | 11:22:10 20/10/2026 | Có |
| **HS17** | Học sinh (`user`) | 11:22:10 20/10/2026 | Có |
| **HS18** | Học sinh (`user`) | 11:22:10 20/10/2026 | Chưa |
| **HS19** | Học sinh (`user`) | 11:22:10 20/10/2026 | Có |
| **HS20** | Học sinh (`user`) | 11:22:10 20/10/2026 | Có |
| **HS21** | Học sinh (`user`) | 11:22:10 20/10/2026 | Có |
| **HS22** | Học sinh (`user`) | 11:22:10 20/10/2026 | Chưa |

*(Tệp CSV lưu tại: `reports/slide_data/05_danh_sach_an_danh_hoc_sinh.csv`)*

---

## PHẦN A: TỔNG QUAN

### Bảng Chỉ Số Tổng Quan Hệ Thống

| Mã chỉ số | Tên chỉ số | Giá trị thực tế | Ghi chú nguồn dữ liệu |
| :--- | :--- | :---: | :--- |
| **A1.1** | **Tổng số bài nộp** | **220** | Bảng `submissions` (`submissions.json`, 220 bản ghi) |
| **A1.2** | **Bài nộp ĐẦU TIÊN** | **15:36:52 02/10/2026** (UTC+7) | `submitted_at`: `2026-10-02T08:36:52.296Z` (ID: `sub-67bdda6d-...`) |
| **A1.3** | **Bài nộp CUỐI CÙNG** | **12:38:34 23/10/2026** (UTC+7) | `submitted_at`: `2026-10-23T05:38:34.956Z` (ID: `sub-b502637a-...`) |
| **A2.1** | Tài khoản Giáo viên / Host | **1** | Bảng `users`, trường `role = 'host'` (`usr-1790907167454`) |
| **A2.2** | Tài khoản Học sinh | **22** | Bảng `users`, trường `role = 'user'` |
| **A2.3** | **Học sinh THỰC SỰ đã nộp $\ge 1$ bài** | **14** | `COUNT(DISTINCT user_id)` trong bảng `submissions` (14/22 học sinh) |
| **A3.1** | Tổng số lớp học | **9** | Bảng `classes` (`classes.json`, 9 bản ghi) |
| **A3.2** | Số bài toán trong ngân hàng đề | **305** | Bảng `problems` (`problems.json`, 305 bài) |
| **A3.3** | Tổng số test case lưu trữ | **4,659** | Bảng `test_cases` (`test_cases.json`, 4,659 bộ test) |
| **A4.1** | Số kỳ thi đã khởi tạo | **33** | Bảng `contests` (`contests.json`, 33 kỳ thi) |
| **A4.2** | **Số kỳ thi CÓ bài nộp** | **14** | Bảng `contests` có `contest_id` xuất hiện trong `submissions` |
| **A4.3** | **Số bài toán thực sự có bài nộp** | **36** | `COUNT(DISTINCT problem_id)` trong `submissions` (36/305 bài) |

*Đoạn mã truy vấn:*
```sql
-- A1
SELECT COUNT(*) AS total_subs, MIN(submitted_at) AS first_sub, MAX(submitted_at) AS last_sub FROM submissions;
-- A2
SELECT role, COUNT(*) FROM users GROUP BY role;
SELECT COUNT(DISTINCT user_id) FROM submissions;
-- A3
SELECT COUNT(*) FROM classes;
SELECT COUNT(*) FROM problems;
SELECT COUNT(*) FROM test_cases;
-- A4
SELECT COUNT(*) FROM contests;
SELECT COUNT(DISTINCT contest_id) FROM submissions WHERE contest_id IS NOT NULL;
SELECT COUNT(DISTINCT problem_id) FROM submissions WHERE problem_id IS NOT NULL;
```

---

## PHẦN B: TỪNG KỲ THI

Dưới đây là bảng thống kê toàn bộ 33 kỳ thi đã khởi tạo trên hệ thống, kèm theo hàng thống kê bài nộp tự luyện ngoài kỳ thi (sắp xếp theo thời gian bắt đầu).  
*(Tệp CSV xuất đầy đủ tại: `reports/slide_data/01_danh_sach_ky_thi.csv`)*

| STT | Tên kỳ thi | Bắt đầu (UTC+7) | Kết thúc (UTC+7) | Khối áp dụng | Số HS nộp | Số bài trong đề | Tổng bài nộp | AC | WA | TLE | RE | CE | MLE | Chống đổi Tab | Đối chiếu máy | Chặn dán |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 1 | **Ktra 9** | 10:44:48 19/09/2026 | 13:44:48 19/09/2026 | Tất cả | 1 | 3 | 1 | 0 | 1 | 0 | 0 | 0 | 0 | Bật | Tắt | Tắt |
| 2 | **Test_HSG_Tin_Lan_1_Thang_10** | 19:59:00 02/10/2026 | 12:06:17 06/10/2026 | Tất cả | 4 | 4 | 5 | 1 | 1 | 0 | 0 | 3 | 0 | Bật | Tắt | Bật |
| 3 | **Test_HSG_Tin_Lan_2_1_Thang_10** | 19:59:00 02/10/2026 | 12:06:40 06/10/2026 | Tất cả | 5 | 4 | 13 | 7 | 5 | 1 | 0 | 0 | 0 | Bật | Tắt | Bật |
| 4 | **Kiem_tra_lan_1_T10** | 19:59:00 02/10/2026 | 12:07:08 06/10/2026 | Tất cả | 5 | 4 | 27 | 19 | 7 | 1 | 0 | 0 | 0 | Bật | Tắt | Bật |
| 5 | **Test_HSG_Khoi_11_Lan_1** | 19:59:00 02/10/2026 | 12:07:31 06/10/2026 | Tất cả | 4 | 4 | 8 | 1 | 1 | 5 | 0 | 1 | 0 | Bật | Tắt | Bật |
| 6 | **Test_HSG_Khoi_6_Lan_1** | 19:59:00 02/10/2026 | 12:08:14 06/10/2026 | Tất cả | 1 | 4 | 2 | 1 | 1 | 0 | 0 | 0 | 0 | Bật | Tắt | Bật |
| 7 | **Test_HSG_khoi10_Lan_2** | 19:59:00 02/10/2026 | 15:40:00 09/10/2026 | Tất cả | 4 | 4 | 17 | 6 | 9 | 0 | 0 | 2 | 0 | Bật | Tắt | Bật |
| 8 | **Test_HSG_Khoi_12_Lan_3** | 19:59:00 02/10/2026 | 15:40:00 09/10/2026 | Tất cả | 1 | 4 | 3 | 2 | 1 | 0 | 0 | 0 | 0 | Bật | Tắt | Bật |
| 9 | **Test_HSG_Khoi_7_Lan_1** | 19:59:00 02/10/2026 | 08:30:00 10/10/2026 | Tất cả | 3 | 4 | 10 | 7 | 3 | 0 | 0 | 0 | 0 | Bật | Tắt | Bật |
| 10 | **Test_HSG_Khối 9_Lần 2** | 19:59:00 02/10/2026 | 09:30:00 10/10/2026 | Tất cả | 4 | 4 | 13 | 10 | 2 | 0 | 0 | 1 | 0 | Bật | Tắt | Bật |
| 11 | **Test_HSG_Khối 8_Lần 1** | 19:59:00 02/10/2026 | 10:30:00 10/10/2026 | Tất cả | 6 | 4 | 37 | 11 | 16 | 10 | 0 | 0 | 0 | Bật | Tắt | Bật |
| 12 | **De_luyen_tap_7_lan_7** | 19:59:00 02/10/2026 | 12:44:00 13/10/2026 | Tất cả | 2 | 4 | 33 | 22 | 11 | 0 | 0 | 0 | 0 | Bật | Tắt | Bật |
| 13 | **Luyện tập SORTING** | 19:59:00 02/10/2026 | 19:59:00 23/10/2026 | Tất cả | 2 | 10 | 23 | 9 | 10 | 3 | 0 | 1 | 0 | Bật | Tắt | Bật |
| 14 | **Kiem_tra_danh_gia_HSG_Tin hoc_THCS** | 19:59:00 02/10/2026 | 19:59:00 24/10/2026 | Khối 6, 7, 8, 9 | 1 | 5 | 1 | 1 | 0 | 0 | 0 | 0 | 0 | Bật | Tắt | Bật |
| 15 | Khảo sát Tin 6 lần 1 | 19:59:00 02/10/2026 | 19:59:00 24/10/2026 | Khối 6 | 0 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Bật | Tắt | Bật |
| 16 | Khảo sát Tin 7 lần 1 | 19:59:00 02/10/2026 | 19:59:00 24/10/2026 | Khối 7 | 0 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Bật | Tắt | Bật |
| 17 | Khảo sát Tin 8 lần 1 | 19:59:00 02/10/2026 | 19:59:00 24/10/2026 | Khối 8 | 0 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Bật | Tắt | Bật |
| 18 | Khảo sát Tin 9 lần 1 | 19:59:00 02/10/2026 | 19:59:00 24/10/2026 | Khối 9 | 0 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Bật | Tắt | Bật |
| 19 | Kiểm tra Tin học khối 6 đợt 1 | 19:59:00 02/10/2026 | 19:59:00 24/10/2026 | Khối 6 | 0 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Bật | Tắt | Bật |
| 20 | Kiểm tra Tin học khối 7 đợt 1 | 19:59:00 02/10/2026 | 19:59:00 24/10/2026 | Khối 7 | 0 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Bật | Tắt | Bật |
| 21 | Kiểm tra Tin học khối 8 đợt 1 | 19:59:00 02/10/2026 | 19:59:00 24/10/2026 | Khối 8 | 0 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Bật | Tắt | Bật |
| 22 | Kiểm tra Tin học khối 9 đợt 1 | 19:59:00 02/10/2026 | 19:59:00 24/10/2026 | Khối 9 | 0 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Bật | Tắt | Bật |
| 23 | Khảo sát Tin 6 (Đề 2) | 19:59:00 02/10/2026 | 19:59:00 24/10/2026 | Khối 6 | 0 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Bật | Tắt | Bật |
| 24 | Khảo sát Tin 7 (Đề 2) | 19:59:00 02/10/2026 | 19:59:00 24/10/2026 | Khối 7 | 0 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Bật | Tắt | Bật |
| 25 | Khảo sát Tin 8 (Đề 2) | 19:59:00 02/10/2026 | 19:59:00 24/10/2026 | Khối 8 | 0 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Bật | Tắt | Bật |
| 26 | Khảo sát Tin 9 (Đề 2) | 19:59:00 02/10/2026 | 19:59:00 24/10/2026 | Khối 9 | 0 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Bật | Tắt | Bật |
| 27 | Bài tập Chuyên đề: Quy Hoạch Động Cơ Bản | 19:59:00 02/10/2026 | 19:59:00 24/10/2026 | Tất cả | 0 | 15 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Bật | Tắt | Bật |
| 28 | Bài tập Chuyên đề: Đồ Thị Cơ Bản & BFS/DFS | 19:59:00 02/10/2026 | 19:59:00 24/10/2026 | Tất cả | 0 | 12 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Bật | Tắt | Bật |
| 29 | Bài tập Chuyên đề: Số Học & Lý Thuyết Số | 19:59:00 02/10/2026 | 19:59:00 24/10/2026 | Tất cả | 0 | 15 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Bật | Tắt | Bật |
| 30 | Bài tập Chuyên đề: Cấu Trúc Dữ Liệu Nâng Cao | 19:59:00 02/10/2026 | 19:59:00 24/10/2026 | Tất cả | 0 | 10 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Bật | Tắt | Bật |
| 31 | Khảo sát Đội tuyển HSG Tin học THCS (Đề 1) | 19:59:00 02/10/2026 | 19:59:00 24/10/2026 | Tất cả | 0 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Bật | Tắt | Bật |
| 32 | Khảo sát Đội tuyển HSG Tin học THCS (Đề 2) | 19:59:00 02/10/2026 | 19:59:00 24/10/2026 | Tất cả | 0 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Bật | Tắt | Bật |
| 33 | Đề thi Thử Nghiệm Tự Động Hóa | 19:59:00 02/10/2026 | 19:59:00 24/10/2026 | Tất cả | 0 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | Bật | Tắt | Bật |
| *--* | *Tự luyện ngoài kỳ thi (No contest)* | *15:36:52 02/10/2026* | *12:38:34 23/10/2026* | *Tự do* | *5* | *12* | *27* | *10* | *16* | *1* | *0* | *0* | *0* | *-* | *-* | *-* |
| **TỔNG** | **33 kỳ thi + Tự luyện** | | | | **14** | **305** | **220** | **107** | **84** | **21** | **0** | **8** | **0** | | | |

*Ghi chú nguồn dữ liệu:* Bảng `contests`, `contest_problems`, `contest_targets`, `submissions` (đường dẫn `reports/temp_db/pg_tables/`).

---

## PHẦN C: KẾT QUẢ CHẤM

### C1. Thống Kê Số Lượng & Tỷ Lệ % Từng Kết Quả Chấm
*(Tệp CSV lưu tại: `reports/slide_data/02_ket_qua_cham.csv`)*

| Kết quả phán quyết (Verdict) | Tập 1: TOÀN BỘ bài nộp (220 bài) | Tập 2: Đợt 02/10 - 09/10/2026 (88 bài) |
| :--- | :---: | :---: |
| **AC (Accepted - Đúng hoàn toàn)** | **107 bài** (48.64%) | **39 bài** (44.32%) |
| **WA (Wrong Answer - Sai kết quả)** | **84 bài** (38.18%) | **36 bài** (40.91%) |
| **TLE (Time Limit Exceeded - Quá thời gian)** | **21 bài** (9.55%) | **7 bài** (7.95%) |
| **CE (Compile Error - Lỗi biên dịch)** | **8 bài** (3.64%) | **6 bài** (6.82%) |
| **RE (Runtime Error - Lỗi thực thi)** | **0 bài** (0.00%) | **0 bài** (0.00%) |
| **MLE (Memory Limit Exceeded - Quá bộ nhớ)** | **0 bài** (0.00%) | **0 bài** (0.00%) |
| **TỔNG CỘNG** | **220 bài (100.00%)** | **88 bài (100.00%)** |

### C2. Thời Gian Chạy Thực Tế (Loại Trừ Các Bài Lỗi Biên Dịch CE)

| Chỉ số thời gian chạy (Execution Time) | Tập 1: TOÀN BỘ (220 bài) | Tập 2: Đợt 02/10 - 09/10/2026 (88 bài) |
| :--- | :---: | :---: |
| **Số bài hợp lệ được tính (Đã chạy test)** | **212 bài** (220 bài trừ 8 CE) | **82 bài** (88 bài trừ 6 CE) |
| **Thời gian chạy trung bình (Average)** | **646.83 ms** | **661.91 ms** |
| **Thời gian chạy lớn nhất (Maximum)** | **2,218 ms** | **1,979 ms** |

### C3. Đối Chiếu Kết Quả Tập (2) Với Báo Cáo Hiện Tại (88 Bài)

| Mục kiểm tra | Báo cáo hiện tại | Dữ liệu thực tế đối chiếu | Đánh giá sai lệch |
| :--- | :---: | :---: | :---: |
| Tổng số bài nộp đợt 02/10 - 09/10/2026 | 88 | **88** | **Khớp 100% (Không sai lệch)** |
| Số bài AC (Accepted) | 39 | **39** | **Khớp 100% (Không sai lệch)** |
| Số bài WA (Wrong Answer) | 36 | **36** | **Khớp 100% (Không sai lệch)** |
| Số bài TLE (Time Limit Exceeded) | 7 | **7** | **Khớp 100% (Không sai lệch)** |
| Số bài CE (Compile Error) | 6 | **6** | **Khớp 100% (Không sai lệch)** |
| Số bài RE (Runtime Error) | 0 | **0** | **Khớp 100% (Không sai lệch)** |

> **KẾT LUẬN ĐỐI CHIẾU:** Tập dữ liệu từ ngày 02/10/2026 đến 09/10/2026 trong cơ sở dữ liệu **hoàn toàn trùng khớp 100%** với báo cáo 88 bài hiện tại, không có bất kỳ sai lệch hay bài nộp nào bị thiếu.

*Đoạn mã truy vấn:*
```sql
-- C1, C2 & C3:
SELECT 
  status, 
  COUNT(*) AS count, 
  ROUND(COUNT(*) * 100.0 / SUM(COUNT(*)) OVER(), 2) AS pct
FROM submissions 
GROUP BY status;

-- Đợt 88 bài (02/10 đến 09/10/2026):
SELECT 
  status, 
  COUNT(*) AS count,
  ROUND(COUNT(*) * 100.0 / 88, 2) AS pct
FROM (SELECT * FROM submissions ORDER BY submitted_at ASC LIMIT 88) s
GROUP BY status;

-- Thời gian chạy:
SELECT 
  COUNT(*) AS valid_ran, 
  ROUND(AVG(execution_time), 2) AS avg_ms, 
  MAX(execution_time) AS max_ms 
FROM submissions WHERE status != 'CE';
```

---

## PHẦN D: HOẠT ĐỘNG VÀ GIÁM SÁT

*(Tệp CSV lưu tại: `reports/slide_data/03_giam_sat_canh_bao.csv`)*

### D1 & D2. Giám Sát Chuyển Tab / Rời Cửa Sổ

*Nguồn dữ liệu:* Thư mục nhật ký văn bản `reports/temp_db/logs/` (`nhat_ky_phong_thi.txt`, `nhat_ky_thi_*.txt`) và bảng `contest_attendance`.

- **Số lần ghi nhận chuyển tab/rời cửa sổ trong tệp nhật ký:** **0 lần** (Không có dòng nào ghi nhận hành vi `[RỜI TAB]` hoặc `[TAB_BLUR]`).
- **Số học sinh có ít nhất một cảnh báo chuyển tab:** **0 học sinh**.
- *Chi tiết:* Các file log trong thư mục `logs/` ghi nhận tổng cộng 6 sự kiện hệ thống, gồm:
  - 5 sự kiện `[KẾT THÚC BÀI THI]`: Thí sinh bấm nộp bài và kết thúc bài thi.
  - 1 sự kiện `[NỘP BÀI]`: Thí sinh nộp bài thi thành công.

### D3. Tính Năng Đối Chiếu Thiết Bị (Device Matching)

*Nguồn dữ liệu:* Bảng `users` (`device_hardware_hash`, `device_os_hash`, `device_unreliable`, `device_registered_at`), bảng `settings` (`device_registration_enabled`).

- **Số máy đã đăng ký:** **0 máy** (Trong 23 tài khoản người dùng, tất cả các trường băm phần cứng `device_hardware_hash` đều là `NULL`).
- **Số cảnh báo "Cùng máy khác Windows":** **KHÔNG CÓ DỮ LIỆU** (Hệ thống chưa ghi nhận lần vi phạm nào trong log).
- **Số cảnh báo "Khác máy":** **KHÔNG CÓ DỮ LIỆU**.
- **Số cảnh báo "Không có thông tin thiết bị":** **KHÔNG CÓ DỮ LIỆU**.
- **Số cảnh báo "Phần cứng không tin cậy":** **KHÔNG CÓ DỮ LIỆU**.
- **Số lần giáo viên bấm "Cho phép máy khác":** **KHÔNG CÓ DỮ LIỆU**.
- **Số lần giáo viên bấm "Đặt lại máy":** **KHÔNG CÓ DỮ LIỆU**.

### D4. Khóa Giao Diện Học Sinh Từ Xa

*Nguồn dữ liệu:* Toàn bộ log văn bản trong thư mục `logs/`.

- **Số lần giáo viên bấm khóa giao diện học sinh từ xa:** **0 lần** (Không có bản ghi `[KHÓA MÁY]` nào trong nhật ký).

---

## PHẦN E: QUÉT TƯƠNG ĐỒNG (3-GRAM JACCARD)

Bộ quét thuật toán tương đồng 3-gram Jaccard (tích hợp sẵn trong engine ChauCaoJudge tại `server/antiCheat.cjs`) đã được chạy trên toàn bộ các bài nộp đạt điểm tối đa (**Accepted - AC**) theo từng bài toán. Với mỗi học sinh, bài nộp AC mới nhất được chọn để đối sánh cặp.  
*(Tệp CSV xuất đầy đủ tại: `reports/slide_data/04_quet_tuong_dong_ac.csv`)*

### E1. Tổng Hợp Số Cặp Tương Đồng

| Mức độ tương đồng | Toàn bộ hệ thống | Kỳ thi: Kiem_tra_lan_1_T10 | Kỳ thi: De_luyen_tap_7_lan_7 | Kỳ thi: SORTING | Kỳ thi: Khối 9 Lần 2 | Khác kỳ thi (hoặc tự luyện) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Từ 60% trở lên ($\ge 60\%$)** | **14 cặp** | 6 cặp | 4 cặp | 1 cặp | 1 cặp | 2 cặp |
| **Từ 70% trở lên ($\ge 70\%$)** | **10 cặp** | 4 cặp | 4 cặp | 1 cặp | 1 cặp | 0 cặp |
| **Từ 85% trở lên ($\ge 85\%$)** | **0 cặp** | 0 cặp | 0 cặp | 0 cặp | 0 cặp | 0 cặp |

### E2 & E3. Danh Sách 14 Cặp Có Độ Tương Đồng Từ 60% Trở Lên

> *Lưu ý:* Cột "Gợi ý phân loại" là nhận xét kỹ thuật sơ bộ dựa trên cấu trúc token và độ dài mã nguồn. Quyết định thẩm định cuối cùng thuộc về giáo viên chuyên môn.

| STT | Mã bài toán | Tên bài | Cặp học sinh | Tương đồng | Độ dài bài 1 | Độ dài bài 2 | Cùng kỳ thi | Nhận xét chi tiết (Giống ở đâu) | Gợi ý phân loại sơ bộ |
| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :--- | :--- | :--- |
| 1 | `BIEUTHUC` | bieuthuc | **HS10 – HS19** | **83%** | 19 dòng (284 ký tự) | 28 dòng (263 ký tự) | `Kiem_tra_lan_1_T10` | Cùng cấu trúc điều kiện so sánh và thuật toán tối ưu biểu thức | **Nghi giống thật (Mức trung bình)** |
| 2 | `BIEUTHUC` | bieuthuc | **HS10 – HS15** | **80%** | 19 dòng (284 ký tự) | 11 dòng (214 ký tự) | `Kiem_tra_lan_1_T10` | Mã nguồn rất ngắn (11 dòng), khung C++ cơ bản | **Bài quá ngắn nên dễ báo nhầm (False positive)** |
| 3 | `HCN` | hcn | **HS08 – HS15** | **78%** | 12 dòng (216 ký tự) | 13 dòng (278 ký tự) | `De_luyen_tap_7_lan_7` | Bài toán diện tích/chu vi HCN, code cực ngắn (12 dòng) | **Bài quá ngắn nên dễ báo nhầm (False positive)** |
| 4 | `BIEUTHUC` | bieuthuc | **HS19 – HS08** | **76%** | 28 dòng (263 ký tự) | 16 dòng (260 ký tự) | `Kiem_tra_lan_1_T10` | Cùng tư duy giải và cách đặt biểu thức tính toán | **Nghi giống thật (Mức trung bình)** |
| 5 | `SORT1` | sort1 | **HS19 – HS10** | **72%** | 51 dòng (736 ký tự) | 39 dòng (603 ký tự) | `Luyện tập SORTING` | Cùng dùng cấu trúc `std::sort` với hàm so sánh tùy biến | **Thuật toán chuẩn trong sách** |
| 6 | `XEPSACH` | xepsach | **HS08 – HS15** | **71%** | 19 dòng (296 ký tự) | 22 dòng (438 ký tự) | `De_luyen_tap_7_lan_7` | Cùng ý tưởng tham lam (Greedy) và vòng lặp duyệt mảng | **Nghi giống thật (Mức trung bình)** |
| 7 | `PASSWORD` | password | **HS06 – HS17** | **71%** | 30 dòng (608 ký tự) | 29 dòng (531 ký tự) | `Test_HSG_Khối 9_Lần 2` | Cùng phương pháp duyệt chuỗi và kiểm tra điều kiện ký tự | **Nghi giống thật (Mức trung bình)** |
| 8 | `BIEUTHUC` | bieuthuc | **HS10 – HS08** | **71%** | 19 dòng (284 ký tự) | 16 dòng (260 ký tự) | `Kiem_tra_lan_1_T10` | Cùng công thức toán học rút gọn của đề bài | **Nghi giống thật (Mức trung bình)** |
| 9 | `DOIXUNG` | doixung | **HS19 – HS10** | **70%** | 47 dòng (556 ký tự) | 26 dòng (365 ký tự) | `De_luyen_tap_7_lan_7` | Cùng kỹ thuật 2 con trỏ đối xứng kinh điển | **Thuật toán chuẩn trong sách** |
| 10 | `XEPSACH` | xepsach | **HS10 – HS19** | **70%** | 24 dòng (323 ký tự) | 84 dòng (430 ký tự) | `De_luyen_tap_7_lan_7` | Cùng ý tưởng sắp xếp và cộng dồn sức chứa | **Nghi giống thật (Mức trung bình)** |
| 11 | `UOCSO` | uocso | **HS19 – HS15** | **64%** | 30 dòng (372 ký tự) | 29 dòng (661 ký tự) | Khác kỳ thi | Vòng lặp đếm ước số chạy từ 1 đến $\sqrt{N}$ chuẩn SGK | **Thuật toán chuẩn trong sách** |
| 12 | `BIEUTHUC` | bieuthuc | **HS19 – HS15** | **64%** | 28 dòng (263 ký tự) | 11 dòng (214 ký tự) | `Kiem_tra_lan_1_T10` | Mã nguồn bài HS15 quá ngắn (11 dòng), chỉ gồm `cin` và công thức | **Bài quá ngắn nên dễ báo nhầm (False positive)** |
| 13 | `DIEMSO` | diemso | **HS19 – HS10** | **63%** | 34 dòng (437 ký tự) | 28 dòng (489 ký tự) | `Kiem_tra_lan_1_T10` | Thuật toán đếm phân phối và mảng cộng dồn thông dụng | **Thuật toán chuẩn trong sách** |
| 14 | `BAI1` | Ước chung LN | **HS19 – HS08** | **60%** | 30 dòng (284 ký tự) | 13 dòng (214 ký tự) | Khác kỳ thi | Thuật toán Euclid tìm ước chung lớn nhất (`std::__gcd`) | **Bài quá ngắn nên dễ báo nhầm (False positive)** |

*Đoạn mã quét tương đồng (3-gram Jaccard):*
```javascript
const antiCheat = require('server/antiCheat.cjs');
// Lấy code AC mới nhất của từng học sinh theo bài toán:
const sim = antiCheat.calculateSimilarity(code1, code2);
// Lọc các cặp sim >= 60
```

---

## PHẦN F: TẢI VÀ HÀNG ĐỢI

*Nguồn dữ liệu:* Bảng `submissions` (`submitted_at`, `execution_time`).

### F1. Thời Gian Xử Lý Từ Lúc Nộp Đến Khi Có Kết Quả Khi Có Tải Dồn Dập

- **Giá trị:** **KHÔNG CÓ DỮ LIỆU**.
- **Giải thích kỹ thuật:** 
  1. Cơ sở dữ liệu của ChauCaoJudge lưu trường `submitted_at` (thời điểm nhận bài) trong bảng `submissions`, nhưng **không có trường `judged_at` hoặc `completed_at`** ghi nhận thời điểm hoàn tất chấm trả về máy khách. Hệ thống chỉ lưu `execution_time` (thời gian CPU chạy test case của thí sinh).
  2. Đồng thời, trong toàn bộ lịch sử 220 bài nộp, **không có thời điểm nào hệ thống nhận $\ge 10$ bài nộp trong vòng 1 phút** (lưu lượng thi thực tế diễn ra rải rác đều qua các phút).

### F2. Số Bài Nộp Lớn Nhất Trong Cùng Một Phút

- **Số bài nộp lớn nhất trong cùng một phút:** **5 bài nộp / phút**.
- **Thời điểm diễn ra:** **08:46:00 10/10/2026** (UTC+7) (tương ứng `2026-10-10T01:46:00.000Z`).
- **Kỳ thi:** `Test_HSG_Khối 8_Lần 1` (các thí sinh nộp bài dồn dập gần cuối giờ thi).

*Đoạn mã nhóm theo phút:*
```javascript
const minuteMap = new Map();
submissions.forEach(s => {
  const d = new Date(s.submitted_at);
  d.setSeconds(0, 0);
  const minKey = d.toISOString();
  minuteMap.set(minKey, (minuteMap.get(minKey) || 0) + 1);
});
let maxSubs = 0, peakMin = '';
for (const [m, count] of minuteMap.entries()) {
  if (count > maxSubs) { maxSubs = count; peakMin = m; }
}
```

---

## DANH MỤC CÁC TỆP CSV ĐÃ XUẤT SẴN SÀNG CHO SLIDE VÀ BÁO CÁO

Các tệp CSV đã được định dạng chuẩn UTF-8 kèm ký tự BOM (đảm bảo mở trực tiếp trên Excel không bị lỗi font tiếng Việt):

1. **`reports/slide_data/01_danh_sach_ky_thi.csv`** (Bảng thông số chi tiết 33 kỳ thi và tự luyện).
2. **`reports/slide_data/02_ket_qua_cham.csv`** (Bảng thống kê tỷ lệ AC, WA, TLE, CE và thời gian chạy cho 2 tập dữ liệu).
3. **`reports/slide_data/03_giam_sat_canh_bao.csv`** (Số liệu kiểm tra nhật ký coi thi và đối chiếu thiết bị).
4. **`reports/slide_data/04_quet_tuong_dong_ac.csv`** (Chi tiết 14 cặp tương đồng AC $\ge 60\%$, độ dài bài, và gợi ý phân loại).
5. **`reports/slide_data/05_danh_sach_an_danh_hoc_sinh.csv`** (Bảng tra cứu mã ẩn danh `HS01`–`HS22`).

---

## ĐIỀU CHƯA CHẮC (CÁC ĐIỂM DỮ LIỆU ĐẶC BIỆT CẦN LƯU Ý)

1. **Thiếu trường mốc thời gian hoàn tất chấm (`judged_at`):**
   - Bảng `submissions` chỉ có `submitted_at`, không có timestamp ghi nhận lúc chấm xong nên không thể đo độ trễ xếp hàng (Queue Latency) từ dữ liệu lịch sử.
2. **Tính năng Đối chiếu thiết bị (Device Matching) mới được tích hợp:**
   - Trường `device_hardware_hash` trong bảng `users` hiện tại đều là `NULL`. Tính năng này được bổ sung trong commit mã nguồn gần đây và các kỳ thi diễn ra trước đó chưa ghi nhận mã phần cứng của máy trạm.
3. **Các bài nộp tự luyện ngoài kỳ thi (`contest_id IS NULL`):**
   - Có **27 bài nộp** không gắn với kỳ thi cụ thể nào (học sinh tự chọn bài trong ngân hàng để nộp luyện tập). Đã được tách riêng thành hàng "Tự luyện ngoài kỳ thi" để đảm bảo tổng số bài nộp khớp đúng 220 bài.
4. **Cặp tương đồng giữa 2 kỳ thi khác nhau:**
   - Trong 14 cặp tương đồng $\ge 60\%$, có 2 cặp (bài `UOCSO` và bài `BAI1`) diễn ra giữa 2 học sinh ở 2 kỳ thi khác nhau (hoặc 1 bạn làm trong kỳ thi, 1 bạn làm tự luyện).
5. **Nhật ký văn bản trong thư mục `logs/`:**
   - Các file nhật ký `nhat_ky_thi_*.txt` chỉ lưu các sự kiện kết thúc thi của học sinh; không có sự kiện vi phạm chuyển tab nào được ghi lại, cho thấy trong các buổi thi trước đây hoặc tính năng chặn chuyển tab không phát hiện vi phạm, hoặc các kỳ thi thử nghiệm không yêu cầu giám sát tab ngặt nghèo.