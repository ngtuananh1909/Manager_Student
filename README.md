# ChauCaoJudge (SchoolJudge LAN) — v2.1.5

Hệ thống tổ chức kỳ thi, chấm bài C++ tự động và giám sát phòng máy dành cho trường học, đội tuyển Học sinh giỏi (HSG) và câu lạc bộ Tin học. App chạy nội bộ qua mạng LAN không cần Internet, hoặc mở ra ngoài nhanh bằng Cloudflare Tunnel khi cần thi online.

Cơ sở dữ liệu dùng SQLite WAL nhúng sẵn (`better-sqlite3`) nên cài lên là chạy, không cần dựng Docker. Phần chấm bài viết bằng Rust (Win32 Sandbox qua NAPI-RS) để tách tiến trình an toàn và giữ tốc độ chấm ổn định khi cả phòng cùng nộp.

---

## Mục lục

1. [Có gì mới ở v2.1.5](#có-gì-mới-ở-v215)
2. [Hệ thống chấm bài và chế độ thi](#hệ-thống-chấm-bài-và-chế-độ-thi)
3. [Phòng thi Olympic Sandbox](#phòng-thi-olympic-sandbox)
4. [Đọc đề gốc và bóc tách đề thi](#đọc-đề-gốc-và-bóc-tách-đề-thi)
5. [Giám sát phòng thi (Live Monitor)](#giám-sát-phòng-thi-live-monitor)
6. [Hall of Fame, Lộ trình HSG và Hiệu ứng](#hall-of-fame-lộ-trình-hsg-và-hiệu-ứng)
7. [Dữ liệu và sao lưu](#dữ-liệu-và-sao-lưu)
8. [Cài đặt và khởi chạy](#cài-đặt-và-khởi-chạy)
9. [Đóng gói bản Windows (.exe)](#đóng-gói-bản-windows-exe)
10. [Kiểm thử tự động](#kiểm-thử-tự-động)
11. [Cấu trúc thư mục](#cấu-trúc-thư-mục)
12. [Prompt chuẩn hóa đề DOCX](#prompt-chuẩn-hóa-đề-docx)

---

## Có gì mới ở v2.1.5

- **Phòng thi Olympic Sandbox (Windows 11 & macOS):** Giả lập máy thi với Code::Blocks 20.03 và Dev-C++ 6.3, có terminal tương tác thật (nhập `cin`/`scanf` trực tiếp như console ngoài), hỗ trợ kéo cửa sổ chia đôi màn hình (Snap Assist, `Alt + Mũi tên`), cửa sổ thu bài qua USB Giám thị và chạy được ngay trong Phòng Tự Luyện (`/sandbox`).
- **Hall of Fame:** Trang vinh danh thành tích để học sinh tự chọn công khai hồ sơ, trưng bày tối đa 6 huy hiệu đã đạt, xem biểu đồ rating và lịch sử giải thưởng theo năm. Dữ liệu hiển thị chỉ gồm tên, lớp, rating và huy hiệu; không lộ username, bài nộp hay mã nguồn.
- **Xem trước kỳ thi như học sinh:** Giáo viên có thể mở chế độ xem trước (cả sảnh chờ lẫn màn hình làm bài) ngay từ danh sách kỳ thi hoặc khi đang soạn nháp trong Wizard.
- **Live Monitor nâng lên tối đa 30 FPS:** Có thêm nút ghim học sinh lên đầu lưới, bộ lọc theo học sinh đã ghim, chuyển nhanh Trước/Sau trong cửa sổ phóng to, và chọn tốc độ khung hình lên tới 30 FPS ở cả chế độ lưới lẫn phóng to.
- **Hiệu ứng AC dạng video 60 FPS & khung 3D:** Toàn bộ 13 hiệu ứng Anime AC đã được dựng sẵn thành video 1280×720 60 FPS kèm âm thanh SFX đồng bộ (mỗi clip dưới 2.5 MB, tự đồng bộ thời điểm whiteout với giao diện `AC`), bổ sung shader WebGL thời gian thực, nâng cấp toàn bộ khung avatar/viền màn hình và thêm 6 bộ khung mới miễn phí. Toàn bộ danh mục hiện có 133 vật phẩm.

---

## Hệ thống chấm bài và chế độ thi

Máy chấm chính nằm trong `native-judge/` (biên dịch thành `server/native_judge.node`), chạy song song nhiều testcase trên Tokio worker pool và cách ly tiến trình thí sinh bằng Win32 Job Object cùng Low-IL Restricted Token. Trước khi biên dịch, bộ lọc tĩnh sẽ chặn các header và lệnh hệ thống nguy hiểm như `<windows.h>`, socket hay gọi shell.

- **Precompiled Header (`bits/stdc++.h.gch`):** Rút thời gian biên dịch xuống khoảng 0.7 giây kể cả khi link tĩnh.
- **CPU Profile chỉnh nóng:** Giáo viên đổi được cấu hình nhân CPU (Yên tĩnh, Cân bằng, Turbo, Công bằng hoặc Tùy chỉnh) ngay trong mục Cài đặt Máy chấm mà không phải khởi động lại server.
- **Special Judge:** Hỗ trợ so sánh số thực theo sai số `eps` (mặc định `1e-6`), kiểm tra tập nghiệm không phân biệt thứ tự, và chạy custom checker (`checker.cpp` / `checker.py`) theo chuẩn `checker <input> <output> <answer>`.
- **3 kiểu tính điểm:** `LIVE_BEST` (lấy điểm cao nhất), `OLYMPIC_LATEST` (lấy lần nộp cuối kiểu HSG/VNOI) và `PRETEST` (chấm sơ bộ trong giờ, rejudge khi kết thúc).
- **Chạy thử (Custom Run):** Nhấn `Ctrl + Enter` trong Monaco để chạy test tay, xem đồng thời `STDOUT`, `STDERR (cerr)`, thời gian chạy và bộ nhớ, có tự nhận `freopen`/`ifstream` và giới hạn chống spam (`429`).
- **Quản lý lớp N:N:** Một học sinh có thể học nhiều lớp/đội tuyển cùng lúc; một đề thi gán được cho toàn trường, theo khối, nhiều lớp hoặc cá nhân mà không cần nhân bản đề.

Trên hệ điều hành không phải Windows, máy chấm tự chuyển sang dùng `g++` nội bộ hoặc Docker (`gcc:13-bookworm`).

---

## Phòng thi Olympic Sandbox

Chế độ này mô phỏng lại môi trường phòng thi học sinh giỏi thực tế để học sinh quen tay với thao tác lưu file đúng tên và chạy console:

- Chọn giao diện cửa sổ kiểu **Windows 11** hoặc **macOS**, chuyển nhanh giữa **Code::Blocks 20.03** và **Dev-C++ 6.3** với hệ thống menu, thanh công cụ, bảng Symbols/Classes, Build Log và phím tắt riêng (`F9`/`F11` biên dịch & chạy).
- **Console chạy thật (`server/interactiveTerminal.cjs`):** Chương trình chạy như tiến trình sống, in `stdout`/`stderr` theo thời gian thực, cho nhập `stdin` từng dòng, dừng bằng `Ctrl + C`, vẫn đọc/ghi được tệp `.INP`/`.OUT` trong thư mục ảo `C:\ThiSinh\`.
- **Thu bài qua USB Giám thị:** Chỉ nhận các tệp mã nguồn đặt đúng tên theo đề trong `C:\ThiSinh\`, có đồng hồ đếm ngược grace khi hết giờ, và cho phép xác nhận kết thúc sớm (kể cả khi chưa có bài hợp lệ) để không bao giờ bị kẹt màn hình.
- **Cửa sổ đọc đề đồng bộ:** Hỗ trợ đổi nền Sáng/Tối độc lập, bôi đen copy test mẫu, tự hiển thị `statementHtml` khi bài chưa có mô tả thuần và sửa các lỗi công thức LaTeX phổ biến.

---

## Đọc đề gốc và bóc tách đề thi

- **Hiển thị đề gốc (`StatementViewer`, `PdfDocumentViewer`, `DocxDocumentViewer`):** Với tệp `.docx`/`.doc`, server ưu tiên xuất sang PDF vector bằng Microsoft Word COM (chạy ẩn, chỉ đọc và tự dọn tiến trình) hoặc dự phòng bằng LibreOffice / `docx-preview` để giữ nguyên công thức, bảng biểu và ngắt trang. Khung xem tự co giãn theo độ rộng chia màn hình.
- **Exam Parser v2 (`server/reformParser.cjs`):** Đọc trực tiếp XML của file Word để chuyển công thức OMML (`<m:oMath>`) sang LaTeX, ghép bảng ví dụ nhiều dòng và bỏ qua bảng tổng quan. Với file PDF, bộ đọc trích xuất văn bản theo tọa độ bằng `pdfjs-dist` chạy offline.
- **Contest Wizard 4 bước:** Có sẵn preset 15p / 45p / HSG / Online, kiểm tra sĩ số đủ điều kiện theo quan hệ N:N, chạy thử code mẫu AC trước khi phát đề, nhân bản kỳ thi, tạo mã PIN, thẻ chiếu phòng thi và lưu nháp test lớn vào IndexedDB.

---

## Giám sát phòng thi (Live Monitor)

- **Truyền ảnh JPEG nhị phân qua Socket.IO:** App Electron chụp màn hình bằng `toJPEG` (vẫn ghi nhận khi học sinh Alt+Tab sang cửa sổ khác) và đẩy thẳng lên DOM qua `src/lib/liveFrameBus.ts`, không gây React re-render cho từng khung hình.
- **Tốc độ khung hình linh hoạt:** Chọn `0.5 / 1 / 2 / 5 / 15 / 30 FPS` ở lưới tổng quan và `6 / 15 / 30 FPS` khi phóng to 1 học sinh (mặc định 30 FPS).
- **Điều khiển trực tiếp:** Ghim học sinh cần theo dõi lên đầu lưới (lưu bền vững theo kỳ thi), lọc nhanh theo danh sách đã ghim, bấm Trước/Sau để duyệt từng máy ngay trong Inspector, phân trang 12–16 máy/trang để tiết kiệm băng thông LAN.

---

## Hall of Fame, Lộ trình HSG và Hiệu ứng

- **Hall of Fame (`HallOfFameView.tsx`, `server/hallOfFame.cjs`):** Bục top 3, lọc theo tên/lớp, 5 tiêu chí sắp xếp, thẻ hồ sơ kiểu trading-card có hiệu ứng foil 3D theo con trỏ chuột. Dữ liệu cài đặt lưu riêng trong `data/hall_of_fame.json`.
- **Lộ trình HSG 9 chặng & Đấu trường 1v1:** Hệ thống bài học theo chủ đề, ôn tập chống học vẹt, phòng tự luyện cá nhân tách biệt theo `userId` và đấu trường 1v1 tính ELO.
- **Theme & Chia sẻ cộng đồng:** 4 chế độ giao diện (Dark, Light, Cozy Pastel, Custom Theme), chia sẻ theme bằng mã `SJ-XXXXXX`.
- **133 vật phẩm & Gacha 8 bậc Codeforces:** Gồm 34 hiệu ứng AC (trong đó 13 hiệu ứng Anime chạy video 1280×720 60 FPS đóng gói sẵn kèm âm thanh), 27 khung avatar 3D, 21 bảng tên, 21 hào quang hồ sơ, 10 hiệu ứng toàn màn hình, 13 viền màn hình và 7 vệt chuột. Học sinh/giáo viên vẫn có thể tải video cutscene riêng (lưu IndexedDB hoặc stream qua LAN) và video cá nhân luôn được ưu tiên hơn video mặc định.
- **Tắt sạch khi thi thật:** Toàn bộ hiệu ứng nền, viền màn hình, video cutscene, banner và âm thanh tự động tắt khi bật chế độ thi chính thức (`data-exam-focus="true"`), tắt 3D (`data-ui-3d="off"`) hoặc bật giảm chuyển động trên hệ điều hành.

---

## Dữ liệu và sao lưu

```text
data/schooljudge.db (SQLite WAL)          Ổ đĩa cứng (Filesystem)
├── 35 bảng chính + 5 composite index     ├── storage/testcases/<problemId>/
├── Cache RAM tách rời code/details nặng  │   ├── test01.inp, test01.out
├── user_cosmetics_* & gacha_history      │   └── checker.cpp / checker.py
├── user_theme_preferences                ├── uploads/pdfs/ & uploads/avatars/
└── shared_custom_themes                  ├── data/hall_of_fame.json
                                          └── data/backups/ (tự giữ 7 bản)
```

- **Sao lưu & khôi phục (`server/database/backupManager.cjs`):** Tự động backup định kỳ không khóa thao tác, hỗ trợ tải về và khôi phục 1 chạm kèm bản dự phòng `pre-restore-*.bak`.
- **Chuyển dữ liệu từ bản cũ Docker PostgreSQL:** Chạy `CHUYEN-DATA-TU-DOCKER.bat` hoặc dùng nút chuyển dữ liệu trong mục *Cài đặt Máy chấm*.

---

## Cài đặt và khởi chạy

### Yêu cầu
- Windows 10/11 (64-bit) để dùng đủ Rust Win32 Sandbox và Word COM, hoặc Linux.
- Node.js `>= 20.x` (đang chạy ổn định trên Node 24 LTS).
- Trình biên dịch C++ (MinGW-w64 / MSYS2 `g++` trong `PATH`).

### Cài đặt và chạy Dev
```powershell
npm install

# Chạy đủ Server + Vite UI + Electron Desktop
npm run electron:dev

# Hoặc chỉ chạy Server + Web UI
npm run dev
```

### Chạy bản Production (cổng 4000)
Cổng `4000` phục vụ chung giao diện đã build (`dist/`), REST API, Socket.IO, đề gốc và avatar:
```powershell
npm run build
npm run server
```
- **Mạng LAN:** Mở cổng `4000` bằng `setup-firewall.ps1`, máy học sinh vào `http://<IP-LAN>:4000` hoặc để app Electron tự dò qua UDP Beacon.
- **Mở qua Internet bằng Cloudflare Tunnel:**
  ```powershell
  # Link tạm trycloudflare.com
  .\cloudflared.exe tunnel --url http://localhost:4000

  # Hoặc tên miền cố định cấu hình trong cloudflared-config.yml
  npm run tunnel
  ```

### Biên dịch lại máy chấm Rust (chỉ cần khi sửa `native-judge/`)
```powershell
npm run build:native
```

---

## Đóng gói bản Windows (.exe)

```powershell
# Bộ cài đặt NSIS -> release/ChauCaoJudge_Setup_2.1.5.exe
npm run build:exe

# Bản Portable không cần cài đặt
npm run build:portable

# Kiểm tra tương thích cập nhật & chống rò rỉ testcase trước khi phát hành
node scripts/verify-update-compat.cjs
```

Bản cài đặt lưu dữ liệu người dùng tại `%APPDATA%\chaucaojudge\` và luôn loại trừ `storage/testcases/` cùng `*.db` khỏi gói `app.asar`.

---

## Kiểm thử tự động

```powershell
# Kiểm tra kiểu TypeScript, lint và build giao diện
npm run typecheck
npm run lint
npm run build

# Chạy toàn bộ test suite
npm test

# Chạy riêng nhóm test cutscene & cosmetics
node --test tests/cutscene-config.test.cjs tests/cutscene-videos.test.cjs tests/cosmetics-gacha-avatar.test.cjs tests/round13-features.test.cjs

# Test chuyên sâu SQLite, concurrency và E2E Rust Sandbox
node tests/test_sqlite_database.cjs
node tests/test_concurrency.cjs
node tests/test_e2e_robustness.cjs
```

---

## Cấu trúc thư mục

```text
Manager_Student/
├── native-judge/               # Rust NAPI-RS Win32 Sandbox, CpuPool, LCS Diff & PCH
├── electron/                   # Electron Main (CSP, JPEG screen:capture, Auto-Updater)
├── public/                     # Tài nguyên offline: fonts/*.woff2, cmaps/*, cutscenes/*.mp4
├── server/                     # Node.js + Express 5 + Socket.IO
│   ├── database/               # SQLite WAL, backupManager, themeStore, cosmeticsStore, repos/
│   ├── cosmeticsCatalog.cjs    # Danh mục 133 vật phẩm & 8 bậc Codeforces
│   ├── cutsceneVideos.cjs      # Upload & stream video cutscene LAN (HTTP 206 Range)
│   ├── hallOfFame.cjs          # API & lưu trữ Hall of Fame
│   ├── interactiveTerminal.cjs # Tiến trình console C++ tương tác cho Olympic Sandbox
│   ├── judge.cjs               # Điều phối Rust Sandbox / g++ / Docker & Special Judge
│   ├── reformParser.cjs        # Bóc tách đề DOCX (OMML XML) & PDF tọa độ
│   ├── responseCache.cjs       # Cache RAM pre-gzipped + ETag 304
│   ├── arena.cjs               # Đấu trường 1v1 & ELO
│   └── index.cjs               # REST API, Socket.IO & Static Host (Port 4000)
├── src/                        # React 19 + TypeScript + Vite 8 + GSAP
│   ├── components/             # Celebration3D, OlympicCodeBlocksWorkbench, OlympicLiveConsole,
│   │   │                       # OlympicFinalSubmitModal, UserAvatar3D, StatementViewer,
│   │   │                       # ContestWizard/, VfxStudio/, shared/, ui/
│   ├── context/                # AuthContext, NetworkContext, ThemeContext
│   ├── lib/                    # api.ts, apiCache.ts, ideSupport.ts, mathRepair.ts, liveFrameBus.ts
│   ├── styles/                 # olympic-sandbox.css, olympic-ide.css, hall-of-fame.css, vfx-studio.css...
│   ├── types/                  # cosmetics.ts, customTheme.ts, parsedProblem.ts
│   └── views/                  # Student/ (gồm HallOfFameView, ContestsView...) & Teacher/
├── tests/                      # Unit, API, security, concurrency & E2E tests
├── scripts/                    # Script render video cutscene 60 FPS, verify-update-compat, build-native...
├── CHUYEN-DATA-TU-DOCKER.bat   # Chuyển dữ liệu từ bản Docker cũ sang SQLite
└── README.md
```

---

## Prompt chuẩn hóa đề DOCX

Nếu cần dùng AI chuẩn hóa đề Word trước khi đưa vào **Exam Parser v2**, bạn có thể dán mẫu sau:

```text
Bạn là trợ lý chuẩn hóa đề thi Tin học cho hệ thống SchoolJudge LAN.
Hãy chuyển đổi đề thi bên dưới về đúng cấu trúc sau:

1. PHẦN ĐẦU ĐỀ THI:
   - Dòng tên kỳ thi: KỲ THI ...
   - Dòng thời gian: Thời gian: [X] phút (ví dụ: Thời gian: 180 phút)
   - Mã đề (nếu có): Mã đề: [MÃ]

2. BẢNG TỔNG QUAN ĐỀ THI:
   - Tiêu đề: TỔNG QUAN ĐỀ THI
   - Mỗi bài 1 dòng gồm 5 thành phần:
     [STT] [Tên bài] [MÃ_BÀI].* [MÃ_BÀI].INP [MÃ_BÀI].OUT
   - MÃ_BÀI viết HOA, không dấu (ví dụ: SUM, ARRAY, GRAPH).

3. NỘI DUNG TỪNG BÀI:
   - Tiêu đề: Bài [Số]. [Tên bài] ([Điểm] điểm)
   - Mô tả bài toán.
   - Bắt đầu câu hỏi bằng: "Yêu cầu: ..."
   - Bắt đầu dữ liệu vào bằng: "Dữ liệu vào: Đọc từ tệp văn bản [MÃ_BÀI].INP ..."
   - Bắt đầu dữ liệu ra bằng: "Dữ liệu ra: Ghi ra tệp văn bản [MÃ_BÀI].OUT ..."
   - Phần giới hạn: Tiêu đề là "Subtask:" hoặc "Giới hạn:" (Subtask 1 (X%): ...)
   - Bảng ví dụ:
     Bắt đầu bằng chữ "Ví dụ:"
     Tiêu đề: [MÃ_BÀI].INP    [MÃ_BÀI].OUT    Giải thích ví dụ
     Các cột dữ liệu cách nhau ít nhất 4 khoảng trắng.

4. CUỐI ĐỀ THI:
   - Thêm dòng: ---------- HẾT ----------
---
[DÁN NỘI DUNG ĐỀ THI CỦA BẠN VÀO ĐÂY]
```

---

## Đóng góp

Dự án được xây dựng cho nhu cầu giảng dạy, kiểm tra và bồi dưỡng Học sinh giỏi Tin học tại trường. Nếu gặp lỗi hoặc muốn đề xuất tính năng mới, cứ mở Issue hoặc gửi Pull Request trực tiếp trên repository.
