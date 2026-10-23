# 🎓 ChauCaoJudge (SchoolJudge LAN) — v1.4.0

> **Hệ thống Quản lý Kỳ thi, Giám sát Thời gian thực, Special Judge & Tự động Chấm điểm Lập trình Chạy Mạng Cục Bộ (LAN) Dành Cho Trường Học.**

ChauCaoJudge được thiết kế chuyên biệt cho phòng máy tin học trường học, các kỳ thi chọn Học sinh giỏi (HSG) các cấp, kỳ thi Olympic và các câu lạc bộ Tin học. Hệ thống hoạt động **100% trong mạng nội bộ (LAN / Wi-Fi phòng máy)**, **không phụ thuộc kết nối Internet**, bảo mật dữ liệu tuyệt đối, chống gian lận đa tầng, tích hợp công nghệ **Special Judge / Custom Checker** chuẩn Themis & Testlib, hệ thống tính **Rating Codeforces nâng cao**, và vận hành trên nền tảng **PostgreSQL 16 (Docker)** kèm giao diện quản trị trực quan.

---

## 📑 Mục Lục
1. [🌟 Điểm Nổi Bật](#-điểm-nổi-bật)
2. [⚖️ Special Judge & Custom Checker Engine](#️-special-judge--custom-checker-engine)
3. [📈 Hệ Thống Tính Rating Nâng Cao (Codeforces Style)](#-hệ-thống-tính-rating-nâng-cao-codeforces-style)
4. [📄 Trình Xem Đề & Soạn Thảo Đa Định Dạng (DOCX, PDF, KaTeX Math)](#-trình-xem-đề--soạn-thảo-đa-định-dạng-docx-pdf-katex-math)
5. [🗄️ Kiến Trúc CSDL Hybrid: PostgreSQL 16 & Dual-Mode DB](#️-kiến-trúc-csdl-hybrid-postgresql-16--dual-mode-db)
6. [⚙️ 3 Chế Độ Chấm & Tính Điểm Chuyên Nghiệp](#️-3-chế-độ-chấm--tính-điểm-chuyên-nghiệp)
7. [🛡️ Phòng Chống Gian Lận & Giám Sát Thời Gian Thực](#️-phòng-chống-gian-lận--giám-sát-thời-gian-thực)
8. [🐳 Hướng Dẫn Triển Khai Docker 1-Click](#-hướng-dẫn-triển-khai-docker-1-click)
9. [💻 Hướng Dẫn Cài Đặt & Khởi Chạy Ứng Dụng](#-hướng-dẫn-cài-đặt--khởi-chạy-ứng-dụng)
10. [📦 Đóng Gói Ứng Dụng Desktop Electron (Windows .exe)](#-đóng-gói-ứng-dụng-desktop-electron-windows-exe)
11. [🧪 Bộ Kiểm Thử Tự Động (Test Suite)](#-bộ-kiểm-thử-tự-động-test-suite)
12. [📁 Cấu Trúc Thư Mục](#-cấu-trúc-thư-mục)
13. [📝 Prompt Chuyển Đổi Đề Thi DOCX Chuẩn Hóa](#-prompt-chuyển-đổi-đề-thi-docx-chuẩn-hóa)

---

## 🌟 Điểm Nổi Bật

- **Mạng LAN 1-Click Tự Động (Auto-Discovery):** Máy chủ giáo viên phát tín hiệu UDP Beacon qua cổng `41234`. Máy học sinh chỉ cần bật ứng dụng là tự động nhận diện phòng thi để kết nối, **không cần cấu hình hay nhập địa chỉ IP thủ công**.
- **Special Judge Toàn Diện:** Hỗ trợ bài toán số thực có sai số epsilon, in tập nghiệm không phân biệt thứ tự, và chạy Custom Checker viết bằng C++ (`checker.cpp`) hoặc Python (`checker.py`) theo chuẩn Themis / Testlib.
- **Rating Codeforces Luôn Tăng:** Đánh giá phong độ học sinh qua từng kỳ thi. Bảo đảm rating không bao giờ giảm ($\Delta \ge +5$), nhân hệ số theo độ khó đề thi ($1.0\times - 1.75\times$), thưởng điểm đặc biệt cho **First AC (First Blood)**, **One-Shot AC**, và **Quét sạch đề (All AC)**.
- **Docker Sandbox & Native Toolchain:** Chấm bài cách ly trong container Docker (`gcc:13-bookworm`) với trần bộ nhớ cấu hình linh hoạt (tối đa **5 GB**), tắt mạng triệt để, tự động dọn dẹp tiến trình zombie khi TLE. Tự động chuyển đổi sang compiler native nếu máy không có Docker.
- **Cơ Sở Dữ Liệu PostgreSQL 16 Hybrid:** Dữ liệu quan hệ (User, Lớp học N:N, Đề bài, Bài nộp) được lưu trữ chuẩn ACID trong PostgreSQL 16. Testcase nặng `.inp`/`.out` được lưu riêng tại `storage/testcases/`, bảo mật tuyệt đối, không gửi test ẩn cho học sinh.
- **Chế Độ Dự Phòng Kép (Dual-Mode Safety Net):** Hệ thống hỗ trợ chuyển mạch nhanh giữa PostgreSQL và file JSON truyền thống (`schooljudge_data.json`) chỉ với một biến môi trường, bảo đảm kỳ thi không bao giờ bị gián đoạn.

---

## ⚖️ Special Judge & Custom Checker Engine

Hệ thống chấm thi tích hợp sẵn engine kiểm tra kết quả nâng cao, giải quyết triệt để các bài toán không thể chấm bằng so sánh chuỗi thông thường:

```text
               KẾT QUẢ CHẠY CỦA THÍ SINH
                          │
          ┌───────────────┼───────────────┐
          ▼               ▼               ▼
     Sai Số Float   Không Thứ Tự   Custom Checker
    (Tolerance Eps)  (Unordered)  (C++ / Python / Themis)
          │               │               │
          └───────────────┼───────────────┘
                          │
                          ▼
            KẾT QUẢ: AC / WA + DIAGNOSTIC
```

### 1. Sai Số Số Thực (Floating-Point Tolerance)
- Hỗ trợ các bài toán tính toán hình học, xác suất, giải tích có nghiệm thực.
- So sánh sai số tuyệt đối và tương đối: $|A - B| \le \epsilon$ hoặc $\frac{|A - B|}{\max(|B|, 10^{-9})} \le \epsilon$ (mặc định $\epsilon = 10^{-6}$).
- Tự động cấu hình qua trường `floatTolerance` trong bài tập.

### 2. So Khớp Tập Hợp Không Phân Biệt Thứ Tự (Unordered Output)
- Phù hợp với bài toán liệt kê hoán vị, tập hợp đỉnh đồ thị, danh sách nghiệm mà đề bài không yêu cầu thứ tự in ra.
- Tự động chuẩn hóa, tách token khoảng trắng và sắp xếp tập hợp trước khi đối sánh.

### 3. Custom Checker (Chuẩn Themis / Testlib / Codeforces)
- Giáo viên chỉ cần đặt file `checker.cpp`, `checker.cc` hoặc `checker.py` vào thư mục `storage/testcases/<id>/` (hoặc nhập code checker trực tiếp vào bài tập).
- **Quy chuẩn gọi lệnh CLI:**
  ```bash
  checker <input_file> <user_output_file> <answer_file>
  ```
- **Quy ước trả về:**
  - Exit code `0`: **Accepted (AC)**.
  - Exit code khác `0`: **Wrong Answer (WA)**.
  - Thông báo in ra `stdout`/`stderr` của checker sẽ được gửi về giao diện học sinh để giải thích chi tiết lỗi sai.
- Tự động biên dịch trước khi chấm hàng loạt testcase bằng native `g++` hoặc container Docker chuyên dụng.

---

## 📈 Hệ Thống Tính Rating Nâng Cao (Codeforces Style)

Hệ thống tính điểm trình độ (Rating) được xây dựng theo mô hình Elo Codeforces, được tối ưu hóa cho môi trường giáo dục phổ thông:

```text
Điểm Cơ Bản       Thành Tích Đặc Biệt      Độ Khó Kỳ Thi       Rating Delta
┌───────────┐     ┌──────────────────┐     ┌───────────┐      ┌────────────┐
│ Rank (65) │  +  │ First AC (+15)   │  ×  │ Multiplier│  ═   │   DELTA    │
│ Score (45)│     │ One-Shot AC (+5) │     │(1.0 - 1.7)│      │ [ +5, +300]│
│ Elo (35)  │     │ All AC (+25)     │     └───────────┘      └────────────┘
└───────────┘     │ Hard Solve (+10) │
                  └──────────────────┘
```

### Quy Tắc Tính Rating
1. **Rating Luôn Luôn Tăng ($\Delta \ge +5$):** Khuyến khích tinh thần học tập và tính chuyên cần. Tham gia và nộp bài hợp lệ chắc chắn được tăng rating (tối thiểu $+5$, tối đa $+300$).
2. **Hệ Số Độ Khó Kỳ Thi (Contest Difficulty Multiplier):**
   - Đề có nhiều bài *Khó*, *Nâng cao*, hoặc kỳ thi cấp *HSG*, *Chuyên đề*: Hệ số dao động từ **$1.0\times$ đến $1.75\times$**. Cùng một thứ hạng nhưng thi đề HSG sẽ được cộng rating nhiều hơn đề cơ bản.
3. **Thưởng Thành Tích Phong Phú Trong Kỳ Thi:**
   - 🩸 **First AC (First Blood):** Thưởng $+15$ rating / bài cho thí sinh đầu tiên toàn kỳ thi giải được bài toán đó.
   - 🎯 **One-Shot AC (Độ chuẩn xác):** Thưởng $+5$ rating / bài khi thí sinh AC ngay lần nộp đầu tiên mà không mắc lỗi.
   - 🏆 **All AC (Quét sạch đề):** Thưởng $+25$ rating cho thí sinh giải toàn bộ bài trong đề thi với điểm tuyệt đối.
   - 💡 **Hard Problem Solver:** Thưởng $+10$ rating khi giải thành công bài toán mức Khó hoặc Nâng cao.
4. **Minh Bạch Lịch Sử:** Mỗi kỳ thi ghi nhận đầy đủ `oldRating`, `newRating`, `delta`, `difficultyMultiplier`, `firstAcCount`, `oneShotCount` trong lịch sử thi đấu của học sinh.
5. **Cấu Hình Đặc Biệt:** Hỗ trợ thiết lập mức rating mặc định riêng cho các tài khoản đặc biệt (ví dụ: tài khoản `phatta2008` mặc định xuất phát từ $10,000$ điểm).

---

## 📄 Trình Xem Đề & Soạn Thảo Đa Định Dạng (DOCX, PDF, KaTeX Math)

- **Trình Đọc Đề Linh Hoạt (`StatementViewer`):**
  - Xem trực tiếp tài liệu Word (`.docx`) và `.pdf` nhúng ngay trong ứng dụng không cần cài Office.
  - Hỗ trợ công thức toán học TeX/LaTeX mượt mà qua component `MathText` (KaTeX).
- **Monaco Code Editor Chuyên Nghiệp:**
  - Tích hợp bộ gợi ý cú pháp Code::Blocks CP: `#include <bits/stdc++.h>`, `fastio`, `vector`, `pair`, `priority_queue`, `sort()`, `binary_search()`.
  - Phím tắt: `Ctrl + S` tự động lưu bản thảo liên tục (chống mất code khi gặp sự cố điện), `Ctrl + Enter` chạy thử nhanh.
- **Hỗ Trợ Đầy Đủ Cả 2 Phương Thức I/O:**
  - Nhập/xuất file chuẩn HSG: `freopen("<ten_bai>.inp", "r", stdin);` và `freopen("<ten_bai>.out", "w", stdout);`.
  - Nhập/xuất bàn phím chuẩn quốc tế: `std::cin` và `std::cout`.

---

## 🗄️ Kiến Trúc CSDL Hybrid: PostgreSQL 16 & Dual-Mode DB

Hệ thống áp dụng mô hình **Hybrid Storage** phân tách rõ rệt giữa dữ liệu quan hệ và tệp tin:

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│                      TẦNG QUẢN LÝ DỮ LIỆU HYBRID                            │
├──────────────────────────────────────┬──────────────────────────────────────┤
│     POSTGRESQL 16 (DOCKER LOCAL)     │       FILESYSTEM (Ổ ĐĨA CỨNG)        │
│   • classes (Lớp học)                │   • storage/testcases/<problemId>/   │
│   • users (Tài khoản học sinh & GV)  │     ├── test01.inp, test01.out       │
│   • student_enrollments (Học sinh N:N│     ├── test02.inp, test02.out       │
│   • problems (Metadata, HTML đề)     │     ├── checker.cpp / checker.py     │
│   • test_cases (Điểm, cờ trap/sample)│     └── testXX.inp, testXX.out       │
│   • contests & contest_targets       │   • storage/statements/              │
│   • submissions & submission_details │     └── Đề bài gốc (.docx, .pdf)     │
│   • leaderboard & achievements       │   • uploads/pdfs/                    │
└──────────────────────────────────────┴──────────────────────────────────────┘
```

### Chuyển Mạch An Toàn (Dual-Mode Safety Net)
- **Mặc định:** Chạy với PostgreSQL 16 hiệu năng cao, hỗ trợ truy vấn đồng thời hơn 50 thí sinh nộp bài cùng lúc.
- **Dự phòng (Fallback):** Đổi sang file JSON truyền thống chỉ bằng một tham số:
  ```bash
  SCHOOLJUDGE_DB_MODE=json npm run dev
  ```

---

## ⚙️ 3 Chế Độ Chấm & Tính Điểm Chuyên Nghiệp

1. **🔵 Vừa chấm vừa nộp (`LIVE_BEST`):** Học sinh nộp bài và nhận phản hồi tức thì. Kết quả tính theo lần nộp có điểm số cao nhất.
2. **🟣 Olympic (`OLYMPIC_LATEST`):** Chuẩn quy chế thi Olympic Tin học / VNOI. Điểm số tính theo lần nộp gần nhất theo thời gian (Latest).
3. **🟡 Chấm thử (`PRETEST`):** Trong giờ thi chỉ chấm trên bộ test mẫu / test sơ bộ. Kết quả chính thức được giáo viên rejudge toàn bộ sau khi kết thúc kỳ thi.

---

## 🛡️ Phòng Chống Gian Lận & Giám Sát Thời Gian Thực

- **Chống Chuyển Tab (Anti-Cheat):** Tự động phát hiện học sinh rời khỏi màn hình làm bài, thu nhỏ cửa sổ hoặc mở ứng dụng ngoài và gửi thông báo cảnh báo tức thì về máy giáo viên.
- **Giám Sát Thời Gian Thực (Live Monitor):** Giáo viên theo dõi danh sách thí sinh trực tuyến, tiến độ giải từng bài, số lần nộp, cảnh báo vi phạm.
- **Quyền Can Thiệp Của Giáo Viên:** Cộng thêm phút làm bài, cho phép nộp lại (Reopen), hoặc đình chỉ thi đối với thí sinh vi phạm quy chế.

---

## 🐳 Hướng Dẫn Triển Khai Docker 1-Click

Dự án có sẵn file `docker-compose.yml`. Trên máy mới, bạn chỉ cần mở Terminal tại thư mục dự án và chạy:

```bash
docker compose up -d
```

### Dịch vụ khởi động tự động:
1. **PostgreSQL 16** (`postgres:16-alpine`): CSDL chính trên cổng `5432`, tự động nạp toàn bộ 17 bảng quan hệ từ `server/database/schema.sql`.
2. **pgweb UI** (`sosedoff/pgweb`): Giao diện web trực quan quản trị CSDL tại 👉 **[http://localhost:5000](http://localhost:5000)** (chỉ mở cho máy Host).

### Các lệnh Docker hữu ích:
```bash
# Xem trạng thái container
docker compose ps

# Tắt / Bật CSDL
docker compose stop
docker compose start

# Xem log CSDL
docker compose logs -f postgres
```

---

## 💻 Hướng Dẫn Cài Đặt & Khởi Chạy Ứng Dụng

### Yêu Cầu Hệ Thống:
- **Hệ điều hành:** Windows 10 / 11 (64-bit) hoặc Linux.
- **Node.js:** Phiên bản `>= 18.0.0` (Khuyên dùng Node 20 LTS).
- **Docker:** Docker Desktop hoặc Docker Engine (để chạy PostgreSQL và Sandbox C++).

### 1. Cài đặt các gói phụ thuộc:
```bash
npm install
```

### 2. Khởi động CSDL:
```bash
docker compose up -d
```

### 3. Chạy môi trường phát triển (Development):
```bash
npm run dev
```
- Máy chủ giáo viên: `http://localhost:5173`
- Máy trạm học sinh kết nối qua: `http://<IP_MAY_CHU>:5173` (hoặc mở ứng dụng Desktop tự động quét LAN).

### 4. Khởi chạy ứng dụng Desktop (Electron):
```bash
npm run electron:dev
```

---

## 📦 Đóng Gói Ứng Dụng Desktop Electron (Windows .exe)

```bash
# Đóng gói bộ cài đặt Setup NSIS (Windows 64-bit)
npm run build:exe

# Đóng gói bản Portable (chạy ngay không cần cài đặt)
npm run build:portable
```
File thực thi hoàn chỉnh sẽ được tạo trong thư mục `release/`.

---

## 🧪 Bộ Kiểm Thử Tự Động (Test Suite)

Dự án tích hợp bộ unit test và integration test toàn diện:

```bash
npm test
```

### Hạng mục kiểm thử:
- ✅ Special Judge (Float tolerance $\pm\epsilon$, Unordered token set, Custom compiled C++ checker).
- ✅ Hệ thống Rating Codeforces (Bảo đảm rating luôn tăng $\Delta \ge 5$, Contest difficulty multiplier, First AC, One-shot AC).
- ✅ Xác thực người dùng, bảo mật mật khẩu, session persistence.
- ✅ Phân quyền giáo viên / học sinh, phòng chống gian lận.
- ✅ Chấm bài Docker Sandbox cách ly (AC, WA, TLE, MLE, RE, CE).
- ✅ Tích hợp PostgreSQL 16 Hybrid Storage.

---

## 📁 Cấu Trúc Thư Mục

```text
Manager_Student/
├── docker-compose.yml        # Docker Compose 1-Click (PostgreSQL 16 + pgweb UI)
├── storage/                  # Lưu trữ file vật lý (Phương án B Hybrid)
│   ├── testcases/            # File .inp, .out và checker.cpp/checker.py của bài tập
│   └── statements/           # File đề bài gốc (.docx, .pdf)
├── server/                   # Mã nguồn Backend Node.js
│   ├── database/             # Tầng dữ liệu PostgreSQL
│   │   ├── schema.sql        # DDL khởi tạo 17 bảng CSDL chuẩn quan hệ
│   │   ├── pool.cjs          # Connection Pool pg & Quản lý Transaction
│   │   ├── index.cjs         # Facade chuyển mạch Dual-mode (PostgreSQL / JSON)
│   │   ├── pgAdapter.cjs     # Adapter tương thích API, RAM Cache & Rating Engine
│   │   └── repos/            # 8 Repository module viết bằng SQL thuần
│   ├── db.cjs                # Database JSON dự phòng (Lưới an toàn fallback 100%)
│   ├── judge.cjs             # Special Judge, Docker Sandbox & Native C++ Runner
│   ├── queue.cjs             # Hàng đợi đa luồng điều phối chấm bài
│   ├── scoring.cjs           # Thuật toán tính điểm (Live, Olympic, Pretest)
│   └── lanDiscovery.cjs      # Cơ chế phát & quét UDP Beacon mạng LAN
├── src/                      # Giao diện Frontend React + TypeScript
│   ├── components/           # UI Components (StatementViewer, MathText, VerdictBadge...)
│   ├── context/              # AuthContext, NetworkContext
│   ├── lib/                  # Tiện ích API, Monaco C++ snippets, scoring client
│   └── views/                # Giao diện Student & Teacher
├── tests/                    # Bộ kiểm thử tự động
├── package.json              # Thông tin dự án & scripts (v1.4.0)
└── README.md                 # Tài liệu hướng dẫn sử dụng toàn diện
```

---

## 📝 Prompt Chuyển Đổi Đề Thi DOCX Chuẩn Hóa

Khi chuẩn bị đề thi từ file Word (.docx) của giáo viên, bạn có thể sử dụng prompt sau cho AI để đưa về định dạng chuẩn của ChauCaoJudge:

```text
Bạn là trợ lý chuyên gia chuẩn hóa đề thi Tin học dành cho hệ thống chấm bài SchoolJudge LAN.
Nhiệm vụ của bạn: Tôi sẽ cung cấp một đề thi Tin học. Bạn hãy đọc hiểu và CHUYỂN ĐỔI TOÀN BỘ ĐỀ THI ĐÓ về đúng CẤU TRÚC CHUẨN của SchoolJudge LAN dưới đây:

---
QUY TẮC BẮT BUỘC:
1. PHẦN ĐẦU ĐỀ THI:
   - Dòng tên kỳ thi: KỲ THI ...
   - Dòng thời gian: Thời gian: [X] phút (ví dụ: Thời gian: 180 phút)
   - Mã đề (nếu có): Mã đề: [MÃ]

2. BẢNG TỔNG QUAN ĐỀ THI:
   - Tiêu đề: TỔNG QUAN ĐỀ THI
   - Mỗi bài thi nằm trên 1 dòng gồm đúng 5 thành phần:
     [STT] [Tên bài] [MÃ_BÀI].* [MÃ_BÀI].INP [MÃ_BÀI].OUT
   - MÃ_BÀI viết HOA, không dấu (ví dụ: SUM, ARRAY, GRAPH).

3. NỘI DUNG TỪNG BÀI:
   - Tiêu đề: Bài [Số]. [Tên bài] ([Điểm] điểm)
   - Đoạn mô tả bài toán.
   - Bắt đầu câu hỏi bằng: "Yêu cầu: ..."
   - Bắt đầu dữ liệu vào bằng: "Dữ liệu vào: Đọc từ tệp văn bản [MÃ_BÀI].INP ..."
   - Bắt đầu dữ liệu ra bằng: "Dữ liệu ra: Ghi ra tệp văn bản [MÃ_BÀI].OUT ..."
   - Phần giới hạn: Tiêu đề là "Subtask:" hoặc "Giới hạn:" (Subtask 1 (X%): ...)
   - Bảng ví dụ:
     Bắt đầu bằng chữ "Ví dụ:"
     Tiêu đề: [MÃ_BÀI].INP    [MÃ_BÀI].OUT    Giải thích ví dụ
     Các dòng dữ liệu cách nhau ít nhất 4 khoảng trắng.

4. CUỐI ĐỀ THI:
   - Thêm dòng: ---------- HẾT ----------
---
[DÁN NỘI DUNG ĐỀ THI CỦA BẠN VÀO ĐÂY]
```

---

## 🛡️ Bản Quyền & Giấy Phép
Dự án được xây dựng và phát triển phục vụ công tác giảng dạy, thi đấu và bồi dưỡng Học sinh giỏi Tin học trong các trường phổ thông.  
Mọi đóng góp, đề xuất tính năng và báo lỗi xin vui lòng tạo Issue hoặc gửi Pull Request lên repository.
