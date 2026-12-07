# KẾ HOẠCH TRIỂN KHAI: HỆ THỐNG "HỌC THẬT, KHÔNG HỌC VẸT" (ANTI-ROTE SYSTEM)
**Dự án:** ChauCaoJudge LAN / Web  
**Phạm vi ban đầu:** Phase 0 → Phase 3 (Áp dụng sâu mẫu chuẩn cho Phase 2: Prefix Sum)  
**Ngày cập nhật:** 24/10/2026  
**Trạng thái:** Đã được Giáo viên duyệt kèm 11 điều chỉnh bổ sung (Bản hoàn thiện)

---

## 1. KHẢO SÁT HỆ THỐNG HIỆN CÓ

| Thành phần | Hiện trạng trong mã nguồn | Đánh giá & Định hướng |
| :--- | :--- | :--- |
| **Cơ sở dữ liệu** | PostgreSQL 16 (chạy qua `server/database/pool.cjs`, `pgAdapter.cjs`) | Hệ thống chạy thuần Database (không dùng file JSON). Mọi thay đổi qua migration `ALTER TABLE` / `CREATE TABLE IF NOT EXISTS` để bảo toàn dữ liệu cũ. |
| **Lưu trữ bài nộp** | Bảng `submissions` và `submission_details` trong PostgreSQL | Đã có `code`, `status`, `score`, `execution_time`, `memory_used`, `submitted_at`. Cần mở rộng thêm các trường phục vụ phát hiện học vẹt và tính điểm tự lực. |
| **Roadmap hiện tại** | Lưu 20 chủ đề tại `server/roadmapData.cjs`, bảng `roadmap_stages`, `roadmap_lessons`, `roadmap_lesson_reads` | Mới dừng ở mức đọc lý thuyết và giải bài tập. Tái sử dụng danh mục 11 chủ đề Phase 0-3 làm cấu trúc khung. |
| **Framework Web** | React 18 + TypeScript + Vite + Tailwind CSS | Dùng router React Router DOM v6, biểu tượng Lucide-React, trình soạn thảo Monaco Editor. |
| **Bản Desktop & Gọi Server** | Electron 31 (`electron/main.cjs`, `preload.cjs`) | Bản desktop gọi backend qua HTTP REST (`apiFetch` kèm Bearer JWT) và WebSocket (Socket.IO port 4000) giống hệt bản Web. |
| **Bộ chấm (Judge Engine)** | `server/judge.cjs` + hàng đợi `server/queue.cjs` | Chấm g++ C++17, tính subtask test cases. Tái sử dụng 100%, móc thêm hook sự kiện khi bài nộp đạt AC để cập nhật Mastery, cờ học vẹt và lịch ôn. Hook chạy bất đồng bộ tách biệt, không chặn hay gây lỗi tiến trình chấm. |
| **Bảng điểm & Tài khoản** | `server/database/repos/leaderboard.cjs`, `users.cjs`, `server/auth.cjs` | Tài khoản do giáo viên tạo/import, phân quyền `host` (giáo viên) và `user` (học sinh). |

---

## 2. THIẾT KẾ DỮ LIỆU & MIGRATION

### 2.1. Cột mở rộng cho các bảng hiện có
- **Bảng `problems`**:
  - `loai_bai VARCHAR(30) DEFAULT 'goc'`: Phân loại bài tập (`goc`, `bien_the`, `tim_loi`, `kiem_tra`, `on_lai`, **`dem`** [bài tập đệm củng cố khi học sinh yếu]).
  - `bai_goc_id VARCHAR(50) REFERENCES problems(id) ON DELETE SET NULL`: Liên kết bài biến thể hoặc bài đệm với bài gốc tương ứng.
  - `code_loi TEXT DEFAULT NULL`: Đoạn mã nguồn có lỗi cho sẵn cho bài `tim_loi`.
  - `gioi_han_phut INT DEFAULT NULL`: Thời gian làm bài cho bài `kiem_tra`.
  - `thoi_gian_toi_thieu_giay INT DEFAULT 60`: Thời gian tối thiểu hợp lệ để hoàn thành bài này (thay vì ngưỡng 120s cứng).
  - `topic_id VARCHAR(50) DEFAULT NULL`: Khóa ngoại mềm trỏ tới chủ đề (`topic-1` .. `topic-11`).

- **Bảng `submissions`**:
  - `topic_id VARCHAR(50) DEFAULT NULL`: Gắn bài nộp với chủ đề lộ trình.
  - `loai_bai VARCHAR(30) DEFAULT 'goc'`: Loại bài tương ứng tại thời điểm nộp.
  - `so_lan_nop INT DEFAULT 1`: Số thứ tự lần nộp của học sinh cho bài này.
  - `thoi_gian_den_ac INT DEFAULT NULL`: Thời gian từ lúc học sinh bấm mở bài (`opened_at`) đến khi AC (giây).
  - `muc_goi_y_da_dung INT DEFAULT 0`: Mức gợi ý cao nhất đã mở khi làm bài (0, 1, 2, 3).
  - `code_hash VARCHAR(64) DEFAULT NULL`: Mã băm SHA-256 sau khi đã chuẩn hóa mã nguồn C++ (loại bỏ comment, khoảng trắng, đổi tên biến).

### 2.2. Các bảng trong PostgreSQL
1. **`schema_migrations`**: Theo dõi các migration đã áp dụng an toàn.
2. **`problem_open`**: Ghi nhận thời điểm học sinh mở bài tập để tính chính xác `thoi_gian_den_ac`.
3. **`mastery`**: Theo dõi độ thành thạo của học sinh theo từng chủ đề (`trang_thai`: `chua_hoc`, `dang_hoc`, `tam_dat`, `dat`, `can_on`).
4. **`prediction_question`**: Câu hỏi trắc nghiệm tư duy ở Bước 2 ("Đoán trước").
5. **`prediction_answer`**: Lịch sử trả lời câu hỏi trắc nghiệm (cho phép thử nhiều lần; **KHÔNG tính vào điểm mastery, chỉ dùng mở Bước 3 và lưu vết cho giáo viên**).
6. **`exam_session`**: Quản lý phiên làm bài kiểm tra cuối chủ đề có khóa giờ server.
7. **`hint`**: Ngân hàng gợi ý có "giá" cho từng bài tập.
8. **`user_hint_usage`**: Ghi nhận học sinh đã mở gợi ý mức nào để trừ điểm tự lực.
9. **`review_schedule`**: Lịch ôn tập ngắt quãng (Spaced Review: ngày +3, +7, +14).
10. **`flag`**: Cờ cảnh báo dấu hiệu học vẹt / bế tắc cho giáo viên.
11. **Bảng `settings` & Cấu hình Anti-Rote**:
   - Lưu tại key `'anti_rote_config'`:
     ```json
     {
       "mastery_pass_threshold": 70,
       "weight_variant": 0.35,
       "weight_exam": 0.30,
       "weight_review_day7": 0.20,
       "weight_independence": 0.15,
       "hint_penalties": { "1": 5, "2": 15, "3": 30 },
       "wrong_submit_penalty": 2,
       "variant_fail_threshold": 3,
       "review_wait_days": 7,
       "min_token_threshold_for_hash": 25,
       "red_flag_consecutive_fails": 8,
       "red_flag_inactivity_days": 7
     }
     ```

---

## 3. CÔNG THỨC VÀ QUY TẮC TÍNH ĐIỂM MASTERY CHÍNH THỨC

### 3.1. 4 Thành phần (Mỗi thành phần 0 - 100)
1. **Biến thể (`score_variant`):** Lấy điểm cao nhất của mỗi bài biến thể trong chủ đề (quy về 0-100), rồi lấy trung bình cộng. Bài chưa làm tính 0.
2. **Kiểm tra (`score_exam`):** Điểm trung bình 3 bài của phiên thi tốt nhất (bài chưa nộp tính 0). Chưa thi thì thành phần này **chưa có**.
3. **Ôn lại +7 (`score_review_day7`):** Kết quả bài ôn mốc +7 ngày (AC = 100, chưa AC = điểm chấm của judge). Chưa đến hạn thì **chưa có**.
4. **Tự lực (`score_independence`):** Mỗi bài bắt đầu 100, trừ theo mức gợi ý cao nhất đã dùng (5/15/30), trừ `wrong_submit_penalty` (2đ) cho mỗi lần nộp sai trước khi AC. Sàn 0. Điểm tự lực = Trung bình trên các bài đã làm.
*(Lưu ý: Câu hỏi "Đoán trước" không tham gia vào công thức Mastery, chỉ dùng để mở khóa Bước 3).*

### 3.2. Cơ chế chia lại trọng số khi thành phần "chưa có"
- Thành phần nào "chưa có" (`available = false`) thì chia lại trọng số cho các thành phần còn lại:
  $$\text{Mastery} = \frac{\sum_{c \in \text{Available}} w_c \times S_c}{\sum_{c \in \text{Available}} w_c}$$
- Ghi rõ trong `chi_tiet_diem` từng thành phần: `score`, `weight`, `effective_weight`, `available`.

### 3.3. Quy tắc xác định trạng thái (`trang_thai`)
- `chua_hoc`: Chưa nộp bài nào trong chủ đề.
- `dang_hoc`: Điểm $< 70$ HOẶC **chưa có ít nhất 1 bài biến thể đạt AC (100đ)**.
- `tam_dat`: Điểm $\ge 70$, đã AC ít nhất 1 bài biến thể, NHƯNG thành phần ôn lại +7 chưa có (chưa đến hạn).
- `dat`: Điểm $\ge 70$, đã AC ít nhất 1 bài biến thể, VÀ bài ôn lại mốc +7 đã đạt (AC = 100).
- `can_on`: Đã từng `dat` hoặc `tam_dat`, nhưng làm sai bài ôn mốc +7.

### 3.4. Nguyên tắc Chuẩn hóa và So khớp Mã Hash (Phát hiện Trùng Lặp Cấu Trúc)
- **Cơ chế chuẩn hóa:** Bỏ comment (`//`, `/* */`), bỏ khoảng trắng thừa, bỏ chỉ thị tiền xử lý (`#include`, `#define`, `#pragma`), chỉ đổi tên những định danh **do học sinh khai báo** (biến, hàm, struct, tham số). Giữ nguyên tuyệt đối từ khóa, toán tử, hằng số và toàn bộ hàm/kiểu của thư viện chuẩn (`lower_bound`, `upper_bound`, `sqrt`, `abs`, `swap`, `reverse`, `memset`, `getline`, `INT_MAX`, `LLONG_MAX`, v.v.).
- **Ngưỡng lọc token:** Chỉ sinh `code_hash` khi số lượng token $\ge \text{min\_token\_threshold}$ (mặc định 25, hoặc cấu hình riêng theo bài tập qua `problems.min_token_hash`) để tránh báo nhầm các đoạn code quá ngắn.
- **Lời giải chuẩn (Canonical Solution):** Bỏ qua không báo trùng nếu mã hash có $\ge 30\%$ học sinh đạt AC trong cùng bài tập (`canonical_hash_ratio`).
- **LƯU Ý PHÁP LÝ & SƯ PHẠM QUAN TRỌNG:** Việc so khớp mã hash chỉ mang tính chất **tín hiệu cảnh báo kỹ thuật hỗ trợ giáo viên theo dõi và định hướng**, **tuyệt đối không phải bằng chứng kết luận** hành vi gian lận hay xử phạt học sinh. Giáo viên luôn xem xét trực tiếp bài làm và trao đổi cùng học sinh.

---

## 4. DỮ LIỆU SEED & BỘ KIỂM THỬ
- Bảng Prefix Sum (Phase 2, Topic 6) làm mẫu đầy đủ với kho $\ge 6$ bài kiểm tra, lời giải chuẩn và brute-force.
- Chạy unit test kiểm tra từng thành phần độc lập trước khi tích hợp API.
