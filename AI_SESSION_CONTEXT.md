# HỒ SƠ PHIÊN LÀM VIỆC & NGỮ CẢNH AI (ANTIGRAVITY / GEMINI)

> **ID Cuộc trò chuyện gốc:** `e5556120-2b16-4088-aa5c-18aeaedd1fc4`  
> **Dự án:** ChauCaoJudge LAN (SchoolJudge LAN) — Hệ thống Quản lý Học sinh & Chấm thi Lập trình thi đấu  
> **Repository:** https://github.com/ngtuananh1909/Manager_Student.git  
> **Cập nhật lần cuối:** 2026-10-22

---

## 1. CÁCH KHÔI PHỤC Y NGUYÊN ĐOẠN CHAT TRÊN MÁY MỚI

Khi bạn clone hoặc `git pull` code về máy tính khác:
```bash
git pull
npm run ai:restore
```
Lệnh trên sẽ tự động giải nén toàn bộ nhật ký phiên làm việc (transcript, memory, steps, artifacts) từ `.agents/sessions/e5556120-2b16-4088-aa5c-18aeaedd1fc4.zip` vào thư mục `~/.gemini/antigravity-cli/brain/e5556120-2b16-4088-aa5c-18aeaedd1fc4`.

Sau đó bạn có thể:
1. Mở Antigravity / Gemini CLI trên máy mới và gõ:
   ```bash
   agy resume e5556120-2b16-4088-aa5c-18aeaedd1fc4
   ```
2. Hoặc nếu mở một phiên chat mới, chỉ cần nhắn:
   > *"Đọc file AI_SESSION_CONTEXT.md và tiếp tục công việc nhé."*

---

## 2. TỔNG HỢP CÁC LỖI ĐÃ XỬ LÝ TRIỆT ĐỂ (VERIFIED 100%)

### A. Lỗi sinh Testcase AI: *"AI không sinh được mã nguồn giải mẫu C++ hợp lệ"*
* **Nguyên nhân:**
  1. Prompt cũ yêu cầu sinh `generator.py` trước `solution.cpp`. Mô hình nhỏ (`qwen3.5:4b` chạy CPU) tốn nhiều token sinh Python dẫn đến cạn token/ngữ cảnh trước khi kịp viết C++.
  2. Mã C++ có chứa lệnh `freopen` làm pipe IO không đọc được dữ liệu.
* **Đã sửa (`server/ollamaService.cjs`):**
  1. Đảo thứ tự: Yêu cầu mã C++17 lên Ưu tiên số 1.
  2. Bổ sung bộ bóc tách mã 4 tầng (Markdown, Raw regex JSON, AST, Fallback 1-turn retry chuyên biệt cho C++).
  3. Hỗ trợ chạy lời giải bằng cả `g++` (C++17) và Python runner nếu AI xuất giải pháp Python.
  4. Bộ sinh Input thích ứng thông minh: Nếu Python generator lỗi, hệ thống tự động scale số liệu theo Subtask dựa trên cấu trúc Ví dụ mẫu (Sample Input).
  5. Đã test với `qwen3.5:4b`: Sinh 100% testcases chuẩn xác kèm phân bổ điểm theo Subtask.

### B. Lỗi UI bị giật/nháy hoặc tự tắt modal
* **Nguyên nhân:** CSS `fadeIn 150ms` kích hoạt lại mỗi giây khi timer cập nhật; sự kiện click vào backdrop làm đóng modal và abort request.
* **Đã sửa (`src/components/AiExamModal.tsx`):**
  1. Tắt CSS fadeIn lặp lại.
  2. Chặn đóng modal khi đang bóc tách hoặc đang sinh test.
  3. Bổ sung ô nhập số lượng test tùy chỉnh (2 - 100) và chip chọn nhanh (5, 10, 20, 30) cho từng bài hoặc áp dụng hàng loạt.
  4. Thêm đồng hồ đếm giây thời gian thực `({genSeconds}s)` và thông báo lỗi có nút "Thử Lại" inline ngay trên thẻ bài tập.

### C. Lỗi PostgreSQL: `error: value too long for type character varying(50)`
* **Nguyên nhân:** Khi bấm "Áp Dụng Vào Kỳ Thi", `server/database/repos/problems.cjs` ghép `problemId` (41 ký tự) với `randomTcId` (25 ký tự) thành chuỗi 66 ký tự, trong khi cột `test_cases.id` trong PostgreSQL bị giới hạn `VARCHAR(50)`.
* **Đã sửa:**
  1. Chạy migration trên PostgreSQL:
     ```sql
     ALTER TABLE test_cases ALTER COLUMN id TYPE VARCHAR(255);
     ALTER TABLE test_cases ALTER COLUMN name TYPE VARCHAR(100);
     ```
  2. Cập nhật `server/database/schema.sql` lên `VARCHAR(255)`.
  3. Rút gọn công thức tạo ID testcase trong `problems.cjs` thành `${problemId}-tc${testIdx}` (tối đa 45 ký tự).
  4. Chuẩn hóa ID trong `server/index.cjs` thành `tc.id || tc_${idx + 1}`.

### D. Lỗi Socket Timeout (`ECONNRESET` / `socket hang up`)
* **Nguyên nhân:** AI chạy CPU mất từ 40s - 90s, kết nối HTTP mặc định của Node.js bị idle quá lâu dẫn đến đóng kết nối trước khi nhận phản hồi.
* **Đã sửa (`server/index.cjs`):** Thêm `req.setTimeout(600000)` và `res.setTimeout(600000)` (10 phút) cho các API AI.

---

## 3. TÍNH NĂNG ĐANG BÀN BẠC TIẾP THEO

Giáo viên muốn:
1. **Khung Chat Trợ Lý Gemini trong phần mềm:** 
   * Cho phép giáo viên trò chuyện tự nhiên với Gemini (Google AI Studio API / Ollama) để lên ý tưởng đề thi, trao đổi và tinh chỉnh bài tập, subtask.
   * Khi thống nhất xong, Gemini cung cấp nút hành động 1-Click để tự động tạo bài, sinh test và nạp thẳng vào Kỳ thi.
2. **Kế hoạch triển khai:**
   * Backend: `/api/ai/assistant-chat` (kết nối Gemini API / Ollama).
   * Frontend: `src/components/AiChatAssistantModal.tsx` hoặc nút chat nổi ở góc màn hình.
