# 🎓 ChauCaoJudge (SchoolJudge LAN) — v1.9.0

> **Hệ thống Quản lý Kỳ thi, Tự động Chấm điểm C++ bằng Rust Win32 Sandbox, Giám sát Thời gian thực, Lộ trình HSG & Đấu trường 1v1 — Chạy 100% Offline mạng LAN hoặc Online qua Cloudflare Tunnel.**

ChauCaoJudge được thiết kế chuyên biệt cho phòng máy tin học trường học, các kỳ thi chọn Học sinh giỏi (HSG) các cấp, kỳ thi Olympic và câu lạc bộ Tin học. Từ phiên bản **v1.9.0**, hệ thống chuyển hoàn toàn sang **CSDL SQLite WAL nhúng trực tiếp (`better-sqlite3`, không cần cài Docker)** kết hợp **Rust Win32 Sandbox (NAPI-RS)** với hiệu năng chấm hàng chục bài/giây, giao diện **GSAP + GPU 3D 60fps** (0 Three.js, 0 CDN ngoài), xem đề gốc chuẩn **100% bản in Word/PDF**, và tương thích cập nhật mượt mà từ các bản cũ qua Cloudflare Tunnel.

---

## 📑 Mục Lục
1. [🌟 Điểm Nổi Bật v1.9.0](#-điểm-nổi-bật-v190)
2. [⚡ Động Cơ Chấm Bài Rust Win32 Sandbox & Special Judge](#-động-cơ-chấm-bài-rust-win32-sandbox--special-judge)
3. [📄 Xem Đề Gốc Nguyên Bản 100% & Exam Parser v2](#-xem-đề-gốc-nguyên-bản-100--exam-parser-v2)
4. [🖥️ Giám Sát Trực Tiếp (Live Monitor) Siêu Mượt 50–100+ Máy](#️-giám-sát-trực-tiếp-live-monitor-siêu-mượt-50100-máy)
5. [🎨 Giao Diện Đa Chủ Đề, Chia Sẻ Theme & 80 Vật Phẩm 3D Codeforces](#-giao-diện-đa-chủ-đề-chia-sẻ-theme--80-vật-phẩm-3d-codeforces)
6. [🗄️ Kiến Trúc SQLite WAL Hybrid, Auto-Backup & Chuyển Data từ Docker](#️-kiến-trúc-sqlite-wal-hybrid-auto-backup--chuyển-data-từ-docker)
7. [💻 Hướng Dẫn Cài Đặt & Khởi Chạy (LAN & Cloudflare Tunnel)](#-hướng-dẫn-cài-đặt--khởi-chạy-lan--cloudflare-tunnel)
8. [📦 Đóng Gói Ứng Dụng Desktop Electron (Windows .exe)](#-đóng-gói-ứng-dụng-desktop-electron-windows-exe)
9. [🧪 Bộ Kiểm Thử Tự Động (Test Suite)](#-bộ-kiểm-thử-tự-động-test-suite)
10. [📁 Cấu Trúc Thư Mục](#-cấu-trúc-thư-mục)
11. [📝 Prompt Chuyển Đổi Đề Thi DOCX Chuẩn Hóa](#-prompt-chuyển-đổi-đề-thi-docx-chuẩn-hóa)

---

## 🌟 Điểm Nổi Bật v1.9.0

- **Không cần Docker — Cài là chạy ngay:** SQLite WAL nhúng trực tiếp (`better-sqlite3`) + bộ nhớ đệm RAM O(1) (`PgAdapter` + `responseCache` pre-gzipped + `304 ETag`) cho tốc độ phản hồi API `< 1ms` và chuyển tab 0ms (`KeepAliveViews`).
- **Rust Win32 Sandbox (NAPI-RS) + Precompiled Header (`bits/stdc++.h.gch`):** Chấm bài song song đa nhân theo topology CPU (Intel Hybrid / AMD Ryzen CCD / VM), cách ly tiến trình bằng Win32 Job Object + Low-IL Restricted Token, và tăng tốc biên dịch `#include <bits/stdc++.h>` lên **2,2 – 2,4 lần** (`~0,7s` cả link `-static`).
- **Tài sản 100% Offline (0 CDN ngoài):** Toàn bộ font chữ (`public/fonts/*.woff2`), `pdfjs-dist` CMaps (`public/cmaps/`), 12 preset Avatar SVG và hiệu ứng 3D chạy hoàn toàn nội bộ trong mạng phòng máy không có Internet.
- **Đề Gốc Nguyên Bản 100% ngay lúc làm bài:** Tự động xuất `.docx → .pdf` chuẩn bản in Microsoft Word (COM) / LibreOffice, chuyển đổi 1 chạm **📑 Full Đề Gốc ↔ 📝 Tóm tắt & Ví dụ ↔ ⛶ Toàn màn hình** mà không mất code trong Monaco Editor.
- **Chạy Thử (Custom Run) chuẩn IDE:** Phím tắt `Ctrl + Enter` trực tiếp trong Monaco, hiển thị đồng thời `STDOUT`, `STDERR / DEBUG (cerr)`, `⏱ ms`, `💾 MB`, tự nhận diện `freopen` / `ifstream` / `fstream`, và khóa chống spam (`429`) trên server.
- **Phòng Tự Luyện Cá Nhân (Riêng Tư 100%):** Học sinh tự tạo đề thi thử nhiều bài cho riêng mình (chọn từ Kho Bài Tập công khai, tự nhập test, hoặc bóc tách file `.docx`/`.pdf`), có đồng hồ đếm ngược, chấm bài Cyber Lab 3D mà không lộ test ẩn và không ai khác thấy được.
- **Học Sinh Đa Lớp (N:N) & Phạm Vi Đề Linh Hoạt:** Một học sinh có thể thuộc nhiều lớp/đội tuyển cùng lúc; một kỳ thi áp dụng cho Toàn trường / Khối / Nhiều lớp / Cá nhân mà không cần nhân bản đề.
- **Lộ Trình HSG 9 Chặng RPG 3D + Đấu Trường 1v1 Esports + Gacha 8 Bậc Codeforces (80 vật phẩm đa bảng màu) + Đổi Avatar Realtime + Chia Sẻ Theme Custom (`SJ-XXXXXX`).**

---

## ⚡ Động Cơ Chấm Bài Rust Win32 Sandbox & Special Judge

- **Chấm Song Song & An Toàn Tuyệt Đối (`native-judge/` → `server/native_judge.node`):**
  - Thực thi `gradeBatch` song song nhiều testcase trên Rust Tokio worker pool, tự đo CPU Time, Peak Memory, và tính LCS Diff ngay trong native code.
  - Cách ly bằng Win32 `Job Object` (`JOB_OBJECT_UILIMIT_ALL`) + Low-IL Restricted Token, kết hợp phân tích tĩnh chặn `<windows.h>`, socket và shell injection.
  - **Cấu hình CPU Profile nóng (Hot-Apply):** Hỗ trợ chế độ *Yên tĩnh / Cân bằng / Turbo / Công bằng tuyệt đối / Tùy chỉnh* ngay trong *Cài đặt Máy chấm*, luôn chừa nhân cho UI & hệ điều hành.
  - Tự động dự phòng sang Native `g++` hoặc Docker (`gcc:13-bookworm`) khi chạy trên hệ điều hành khác.
- **Special Judge & Custom Checker Engine:**
  - **Số thực (Float Tolerance):** $|A - B| \le \epsilon$ hoặc sai số tương đối $\le \epsilon$ (mặc định $10^{-6}$).
  - **Tập nghiệm không thứ tự (Unordered Output):** tự tách token và chuẩn hóa thứ tự.
  - **Custom Checker chuẩn Themis / Testlib (`checker.cpp` / `checker.py`):** gọi theo chuẩn `checker <input_file> <user_output_file> <answer_file>`, trả exit code `0` là `AC`.
- **3 Chế Độ Chấm Điểm:** `LIVE_BEST` (điểm cao nhất), `OLYMPIC_LATEST` (lần nộp cuối chuẩn HSG/VNOI), và `PRETEST` (chấm sơ bộ trong giờ, rejudge sau giờ thi).

---

## 📄 Xem Đề Gốc Nguyên Bản 100% & Exam Parser v2

- **Hiển thị Đề Gốc Chuẩn In Ấn (`StatementViewer`, `PdfDocumentViewer`, `DocxDocumentViewer`):**
  - Với file `.docx`/`.doc`: backend ưu tiên xuất sang PDF vector bằng **Microsoft Word COM** (ẩn cửa sổ, read-only, tự dọn sạch tiến trình) hoặc dự phòng **LibreOffice headless** / `docx-preview` nguyên bản — giữ trọn vẹn công thức OMML/MathType, bảng biểu, màu chữ, căn lề và ngắt trang.
  - Tự co giãn **Fit Width** theo `ResizeObserver` khi kéo thanh chia đôi `35/65`, `45/55`, `60/40`, bỏ hoàn toàn lỗi 2 thanh cuộn lồng nhau.
- **Exam Parser v2 (`server/reformParser.cjs`) & Contest Wizard 4 Bước (`src/components/ContestWizard/`):**
  - Với `.docx`: đọc trực tiếp `word/document.xml` chuyển **Word Equation OMML (`<m:oMath>`) → LaTeX (`$...$`)**, giữ nguyên chỉ số trên/dưới (`10^5`), ghép đúng bảng Ví dụ nhiều dòng / Subtask và bỏ qua bảng tổng quan tránh tách bài giả.
  - Với `.pdf`: trích xuất theo tọa độ `(x, y)` bằng `pdfjs-dist` hoàn toàn nội bộ.
  - Wizard 4 bước: Preset 1 chạm (*15p / 45p / HSG / Online*), phạm vi N:N hiển thị sĩ số đủ điều kiện thực tế, Pre-flight Checklist + chạy thử code mẫu AC, Nhân bản kỳ thi (Clone), Sinh mã PIN ngẫu nhiên & **Thẻ Chiếu Phòng Thi 3D (Projector Card)**, lưu nháp test lớn qua IndexedDB (`draftIdb.ts`).

---

## 🖥️ Giám Sát Trực Tiếp (Live Monitor) Siêu Mượt 50–100+ Máy

- **Luồng Ảnh JPEG Nhị Phân:** `electron/main.cjs` nén màn hình bằng `toJPEG` (`8–15 KB/frame` ở lưới `320×180`, nâng lên `960×540 @ 6 FPS` khi giáo viên phóng to 1 máy), truyền nhị phân qua Socket.IO thay vì Base64 JSON nặng nề, và vẫn chụp màn hình thật khi học sinh Alt+Tab.
- **Zero-Re-Render DOM Pipeline (`src/lib/liveFrameBus.ts`):** Cập nhật trực tiếp `imgRef.current.src = blobUrl` ngoài React (`0` React re-render khi nhận frame), thu hồi `URL.revokeObjectURL` chuẩn xác.
- **Phân Trang & Command Center VFX:** Chọn tốc độ `0.5 / 1 / 2 FPS`, nút *Tạm dừng*, phân trang `12–16` màn hình/trang (chỉ stream các máy đang hiển thị), sóng Radar Online, viền đỏ cảnh báo rời tab, và nổ **Mini-AC Spark Burst** ngay trên ô học sinh vừa đạt AC 100đ.

---

## 🎨 Giao Diện Đa Chủ Đề, Chia Sẻ Theme & 80 Vật Phẩm 3D Codeforces

- **4 Giao Diện & Custom Theme Studio + Chia Sẻ Cộng Đồng (`CustomThemeStudioModal.tsx`, `themeStore.cjs`):**
  - Chuyển đổi tức thì giữa **Dark**, **Light**, **Cozy Pastel Bento & Sticker** và **Custom Theme** (kèm hiệu ứng View Transition vòng tròn lan tỏa & kiểm tra tương phản WCAG AA).
  - **Chia Sẻ Theme Custom:** Đăng theme cá nhân kèm hiệu ứng 3D lấy mã **`SJ-XXXXXX`**, duyệt Thư viện Cộng đồng (Tìm kiếm, Phổ biến/Mới nhất, ❤️ Like, Xem thử trực tiếp, Áp dụng 1 chạm).
- **Gacha 8 Bậc Codeforces (x1/x10, Pity, Shards) & 80 Vật Phẩm Đa Bảng Màu:**
  - Đủ 8 bậc tỉ lệ chuẩn (`Newbie 34% → Legendary Grandmaster 0.5%`), bảo hiểm Pity minh bạch (`CM @ 10`, `Master @ 25`, `GM @ 50`, `LGM @ 80`), đổi Huy hiệu đã mở khóa lấy Vé Gacha miễn phí, quay x10 chắc chắn `≥ Expert`, hiệu ứng **Đột Phá Bậc Rank (Rank-Break Fake-Out)** khi trúng GM/LGM.
  - **80 vật phẩm** (20 AC 3D Effects · 20 Khung Avatar 3D · 20 Bảng Tên · 20 Hào Quang Hồ Sơ): Rarity đại diện cho đẳng cấp & tầng kỹ xảo 3D với nhiều phong cách màu nghệ thuật độc lập (*Celestial Prism Nova*, *Sakura Cyber Dragon*, *Black–Red Singularity*, *Abyssal Frost*, *Solaris Gold*, *Emerald Lotus*, *Neon Synthwave*, *Midnight Aurora*...).
- **Đổi Avatar & Hiển Thị Realtime Xuyên Màn Hình:** 12 Preset SVG offline + Upload cắt vuông `256×256` (~15–30 KB, kiểm tra magic bytes JPEG/PNG/WebP `≤ 512 KB`, chặn SVG/HTML/traversal), đồng bộ tức thì qua Socket.IO lên Sidebar, Bảng Xếp Hạng 3D Hall of Fame, Đấu trường 1v1, Học bạ 3D Holographic, Quản lý Học sinh (có nút kiểm duyệt Xóa Avatar) và Live Monitor.
- **An Toàn Tuyệt Đối Khi Thi:** Toàn bộ hiệu ứng nền, Banner toàn trường (`GlobalEventBanner3D`), click ripple và âm thanh synth **tự động tắt sạch** trong chế độ thi chính thức (`data-exam-focus="true"`), khi bật `data-ui-3d="off"`, hoặc `prefers-reduced-motion`.

---

## 🗄️ Kiến Trúc SQLite WAL Hybrid, Auto-Backup & Chuyển Data từ Docker

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                 TẦNG DỮ LIỆU EMBEDDED SQLITE WAL + FILESYSTEM                │
├───────────────────────────────────────┬──────────────────────────────────────┤
│   data/schooljudge.db (SQLite WAL)    │        FILESYSTEM (Ổ ĐĨA CỨNG)       │
│  • 35 bảng cốt lõi + 5 composite idx  │  • storage/testcases/<problemId>/    │
│  • Hybrid RAM: bỏ code/details nặng   │    ├── test01.inp, test01.out        │
│    khỏi RAM, phân trang SQLite 1M+ sub│    └── checker.cpp / checker.py      │
│  • user_cosmetics_* & gacha_history   │  • uploads/pdfs/ (Đề gốc & PDF in)   │
│  • user_theme_preferences &           │  • uploads/avatars/ (Avatar 256px)   │
│    shared_custom_themes               │  • data/backups/ (Auto-keep 7 bản)   │
└───────────────────────────────────────┴──────────────────────────────────────┘
```

- **Sao lưu & Khôi phục trực tuyến (`server/database/backupManager.cjs`):** Tự động backup định kỳ không khóa máy (giữ 7 bản mới nhất), cho phép tải về và khôi phục 1 chạm kèm tự tạo bản cứu hộ `pre-restore-*.bak`.
- **Chuyển dữ liệu từ bản cũ Docker PostgreSQL (`v1.8.4`) sang SQLite (`v1.9.0`):**
  - Chạy file **`CHUYEN-DATA-TU-DOCKER.bat`** hoặc bấm nút **Chuyển dữ liệu từ Docker** ngay trong mục *Cài đặt Máy chấm* (`server/database/postgresMigrator.cjs`) — tự tạo `.bak` an toàn và chuyển trọn vẹn 35 bảng + `storage/` + `uploads/`.

---

## 💻 Hướng Dẫn Cài Đặt & Khởi Chạy (LAN & Cloudflare Tunnel)

### Yêu Cầu Hệ Thống
- **Hệ điều hành:** Windows 10 / 11 (64-bit) *(khuyên dùng để chạy Rust Win32 Sandbox & MS Word COM)* hoặc Linux.
- **Node.js:** `>= 20.x` (đã kiểm chứng trên Node 24 LTS).
- **Trình biên dịch C++:** MinGW-w64 / MSYS2 `g++` (trong `PATH` hoặc đi kèm). *(Không cần Docker!)*

### 1. Cài đặt phụ thuộc
```powershell
npm install
```

### 2. Chạy chế độ phát triển (Dev + Electron Desktop)
```powershell
# Chạy Server + Vite UI + Electron App
npm run electron:dev

# Hoặc chỉ chạy Server + Vite UI (truy cập trình duyệt)
npm run dev
```

### 3. Chạy bản Production cho học sinh sử dụng (1 cổng duy nhất `4000`)
Cổng `4000` tự phục vụ trọn gói cả giao diện Web (`dist/`), REST API, Socket.IO, Đề gốc và Avatar:
```powershell
npm run build
npm run server
```
- **Trong mạng LAN / Wi-Fi trường học:** mở cổng `4000` qua `setup-firewall.ps1`, học sinh truy cập `http://<IP-LAN-MÁY-CHỦ>:4000` (hoặc app Electron tự dò UDP Beacon).
- **Phát qua Internet miễn phí bằng Cloudflare Quick Tunnel (link random `trycloudflare.com`):**
  ```powershell
  .\cloudflared.exe tunnel --url http://localhost:4000
  ```
- **Hoặc chạy tên miền cố định (Named Tunnel):** dùng `npm run tunnel` / `Chay_Tunnel_Internet.bat` (cấu hình trong `cloudflared-config.yml`).

### 4. Biên dịch lại Rust Win32 Sandbox (chỉ khi sửa mã Rust trong `native-judge/`)
```powershell
npm run build:native
```

---

## 📦 Đóng Gói Ứng Dụng Desktop Electron (Windows .exe)

```powershell
# Đóng gói bộ cài đặt Setup NSIS (Windows 64-bit) -> release/ChauCaoJudge_Setup_1.9.0.exe
npm run build:exe

# Đóng gói bản Portable (chạy ngay không cần cài đặt)
npm run build:portable

# Kiểm tra tương thích Auto-Update từ bản cũ (v1.8.4), ABI native & chống rò rỉ testcase
node scripts/verify-update-compat.cjs
```
*(Bản cài đặt lưu toàn bộ dữ liệu tại `%APPDATA%\chaucaojudge\` và loại trừ tuyệt đối `storage/testcases/` & `*.db` khỏi gói `app.asar`.)*

---

## 🧪 Bộ Kiểm Thử Tự Động (Test Suite)

```powershell
# 1. Kiểm tra TypeScript & Build Production
npm run typecheck
npm run build

# 2. Chạy toàn bộ bộ Unit & Integration Tests (181/181 PASS)
npm test

# 3. Chạy các bộ test chuyên sâu SQLite, Concurrency & E2E Rust Sandbox
node tests/test_sqlite_database.cjs
node tests/test_concurrency.cjs
node tests/test_e2e_robustness.cjs

# 4. Kiểm định đóng gói & tương thích cập nhật Tunnel (10/10 PASS)
node scripts/verify-update-compat.cjs
```

### Các hạng mục được kiểm thử tự động
- ✅ Rust Win32 Sandbox (Low-IL/Restricted Token, Job Object, `gradeBatch`, CPU Topology, PCH `bits/stdc++.h.gch`, Custom Run `cerr`/`ifstream`/`429`).
- ✅ Exam Parser v2 (`.docx` OMML `<m:oMath>` → LaTeX, multi-line samples, `.pdf` tọa độ) & 100%-Fidelity DOCX→PDF (MS Word COM + LibreOffice fallback).
- ✅ SQLite Hybrid Scalability (120+ submissions pagination, compact `submission_details`, 0% mất lịch sử), Auto-Backup/Restore & Docker PG → SQLite Migrator.
- ✅ 80-Item Multi-Palette Gacha/Pity/Shards, Avatar Upload Magic-Bytes/Traversal Security, Global Spectacle Broadcasts, Custom Theme Sharing Hub (`SJ-XXXXXX`, XSS guard), và Phòng Tự Luyện Cá Nhân (cách ly tuyệt đối theo `userId`).
- ✅ Special Judge, Rating Codeforces, N:N Multi-Class Eligibility, Anti-Rote Spaced Repetition & Live Monitor Binary JPEG.

---

## 📁 Cấu Trúc Thư Mục

```text
Manager_Student/
├── native-judge/               # Rust NAPI-RS Win32 Sandbox, CpuPool, LCS Diff & PCH Compiler
├── electron/                   # Electron Main (CSP, Binary JPEG screen:capture, Auto-Updater)
├── public/                     # 100% Offline assets (fonts/*.woff2, cmaps/*, theme-boot.js)
├── server/                     # Backend Node.js + Express 5 + Socket.IO
│   ├── database/               # Embedded SQLite WAL (pool, pgAdapter, backupManager,
│   │   │                       # postgresMigrator, themeStore, cosmeticsStore, repos/)
│   ├── cosmeticsCatalog.cjs    # Danh mục 80 vật phẩm đa bảng màu & 8 bậc Codeforces
│   ├── judge.cjs               # Điều phối Rust Sandbox / Native g++ / Docker & Special Judge
│   ├── reformParser.cjs        # Exam Parser v2 (.docx OMML XML + .pdf tọa độ)
│   ├── responseCache.cjs       # HyperCache pre-gzipped RAM + ETag 304
│   ├── arena.cjs               # Engine Đấu trường 1v1 Swiss/Bot & ELO
│   └── index.cjs               # REST API, Socket.IO & Static Production Host (Port 4000)
├── src/                        # Frontend React 19 + TypeScript + Vite 8 + GSAP
│   ├── components/             # Celebration3D, GachaReveal3DModal, UserAvatar3D, AvatarPickerModal,
│   │   │                       # CustomThemeStudioModal, GlobalEventBanner3D, StatementViewer,
│   │   │                       # ContestWizard/, SplitFlap3D, IsometricBarChart3D...
│   ├── context/                # AuthContext, NetworkContext, ThemeContext
│   ├── lib/                    # api.ts, apiCache.ts, prefetcher.ts, liveFrameBus.ts, draftIdb.ts
│   ├── styles/                 # celebration-3d.css, cosmetics-codeforces.css, cozy-bento.css...
│   ├── types/                  # cosmetics.ts, customTheme.ts
│   └── views/                  # Student/ & Teacher/ views
├── tests/                      # 181+ automated tests (unit, API, security, concurrency, E2E)
├── scripts/                    # verify-update-compat.cjs, build-native.cjs, sign-update.cjs...
├── CHUYEN-DATA-TU-DOCKER.bat   # Công cụ 1 chạm chuyển data Docker PostgreSQL -> SQLite
└── README.md                   # Tài liệu hướng dẫn & kiến trúc v1.9.0
```

---

## 📝 Prompt Chuyển Đổi Đề Thi DOCX Chuẩn Hóa

Khi chuẩn bị đề thi từ file Word (`.docx`) của giáo viên, bạn có thể dùng trực tiếp **Exam Parser v2** trong app, hoặc dùng prompt sau cho AI để đưa về định dạng chuẩn của ChauCaoJudge:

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
