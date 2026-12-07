# Nhật ký cập nhật — ChauCaoJudge (SchoolJudge LAN)

## v2.1.2 (So với v2.0.0)

### 0. Bổ sung mới trong v2.1.2 (Tốc độ tải User, Auto Update & Khảo sát)
- **Tối ưu tốc độ tải đầu cho máy học sinh (`src/lib/prefetcher.ts`):** bỏ preload `ProblemDetail`/Monaco (4.5 MB) lúc mới mở và giãn nhịp prefetch nền (`900ms` delay, từng nhóm 2 mục cách nhau `220ms`) để màn hình chính không bị nghẽn hàng đợi 6 kết nối HTTP/1.1.
- **Auto Update Broadcast toàn diện (`UpdateNotification.tsx`):** nhận thông báo `system:update_available` từ Admin trên cả **Electron Desktop** lẫn **trình duyệt Web**, tự xóa cờ bỏ qua phiên bản khi Admin chủ động phát thông báo.
- **Hộp thoại Khảo sát trải nghiệm (`SurveyGateModal.tsx`):** yêu cầu học sinh mở và hoàn thành phiếu khảo sát Google Forms (1 lần theo `user.id`, tự ẩn khi đang thi chính thức `Exam Focus`).
- **Persistent Snapshot Cache (`src/lib/apiCache.ts`):** nạp đồng bộ snapshot danh sách nóng từ `localStorage` ngay khi mở app (~10ms không spinner) rồi tự kiểm tra nền bằng `ETag 304`; tự xóa sạch khi đăng xuất.
- **Auto Update LAN hoàn chỉnh:** hỗ trợ tùy chỉnh thư mục cập nhật (`PUT /api/update/config`, VD: `D:\updates`), API `POST /api/update/upload` stream trực tiếp file `.exe` + kiểm tra header PE/MZ + tự tính SHA-256 + tự ghi `update-manifest.json` + tự phát Socket.IO tới học sinh.
- **Sửa lỗi Logout khi không có máy chủ Admin:** xóa phiên cục bộ tức thì (0ms) trước khi gửi thu hồi token nền (timeout 2s), đồng thời cố định nút Tài khoản / Đăng xuất ở đáy sidebar không bị đẩy khuất màn hình.

### 1. Hệ thống Cutscene AC, VFX Anime 2D & Bộ Nhật Thực Trảm Không (Eclipse Sever)
- **Siêu phẩm Anime AC Cutscene 4 hồi *Nhật Thực Trảm Không — Eclipse Sever* (`ac_anime_eclipse_sever`)**: 2 tranh nền 16:9 độc quyền (`eclipse-sever-void.jpg`, `eclipse-sever-after.jpg`), đóng băng mưa đỏ-vàng, 3 vòng Astral Guillotine Rings, nứt thực tại 3 nhịp, chém tách đôi màn hình bằng `ctx.clip()`, khung impact 2-frame `shougeki-e`, ấn SVG song nguyệt riêng (`data-seal-style="eclipse"`) và âm thanh WebAudio 4 hồi.
- **Trọn bộ 7 slot Nhật Thực Trảm Không (121 vật phẩm đồng bộ server)** mở rộng cả các hiệu ứng **ngoài AC**: Screen Takeover (`tk_eclipse_sever`), Viền màn hình plasma 4 cạnh (`vb_eclipse_sever`), Vệt chuột Kiếm Khí (`ct_eclipse_sever`), Nền hạt Tàn Lửa (`eclipse_embers`), Sóng Click chữ thập (`eclipse_slash`), Khung Avatar (`frame_eclipse_sever`), Biển Tên (`name_eclipse_sever`) & Hào Quang Hồ Sơ (`aura_eclipse_sever`) kèm nút **Trang bị Trọn Bộ VFX Nhật Thực** 1 chạm trong VFX Studio.
- **17 cảnh minh họa Anime & LGM 16:9 (`1280×720`) 100% offline** + **15 hoa văn ấn AC SVG độc bản (`AnimeSealArt`)** thuộc 7 phong cách (*Orb*, *Prism*, *Blade*, *HUD*, *Monarch*, *Reality Fracture*, *Eclipse*) kèm 3 lớp decal RGBA trong suốt, xung méo không gian SVG (`feDisplacementMap`) và chớp tương phản *Impact Frame*.
- **Nâng cấp toàn bộ các hạng dưới LGM (`Newbie` → `Grandmaster`)**:
  - Vẽ mới 5 tranh nền Anime 2D 16:9 riêng theo từng bậc rank (*Grandmaster Crimson Eclipse*, *Master Volcanic Twilight*, *Candidate Master Aurora Eclipse*, *Expert Sapphire Sanctuary*, *Specialist/Pupil/Newbie Dawn Horizon*).
  - Bổ sung **biểu tượng 2D vector động phủ toàn màn hình (`AnimatedRankHero2D`)**: *Phượng hoàng lửa đập cánh & uốn đuôi*, *Rồng Đế Vương có cánh*, *Cánh Băng tinh thể*, *Đóa Sen Ngọc Bích 2 tầng nở*, *Mặt trời Synthwave*, *Cánh Cực Quang*, *Cánh Kiếm Pha Lê*, và *Bướm Linh Hồn Đuôi Én*.
  - Làm lại **Rank Breaker (`RankBreakerSigil`)** với tinh thể tách đôi dọc đường rạn plasma và hiệu ứng **vết nứt thực tại 3 nhịp phủ kín 4 cạnh màn hình** kèm giật nhịp camera.
- **Tương tác chuột thời gian thực trên cutscene** và **Video Cutscene tùy biến (`.mp4` / `.webm`)** qua máy chủ LAN (`206 Range`) hoặc IndexedDB cá nhân.

### 2. Hệ thống Cày Điểm Mới: Nhiệm Vụ, Mốc AC & Đổi Shard
- **Tab Nhiệm Vụ & Cày Điểm (`BadgesView`)**: 5 Nhiệm vụ Ngày & Tuần tự reset theo ngày/tuần ISO (*Khởi động hôm nay*, *Cày đều 3 bài/ngày*, *One-Shot nộp 1 lần ăn ngay*, *Chiến binh tuần 10 AC*, *Giữ nhịp 3 ngày/tuần*) thưởng điểm và Vé Gacha.
- **5 Mốc Thưởng AC (`10 / 25 / 50 / 100 / 250` bài AC khác nhau)**: nhận thưởng điểm (`+100đ` → `+1500đ`) và Vé Gacha (`+1` → `+8` Vé), chống nhận trùng ở tầng SQLite.
- **Đổi Mảnh Tinh Hoa → Vé Quay (`POST /api/cosmetics/exchange-shards`)**: tỷ giá `100 Shard = 1 Vé Gacha` theo giao dịch atomic.
- **Đồng bộ & truy hồi Thành tích (DB Backfill) + Streak**: tự động rà soát mở khóa thành tích từ lịch sử nộp bài và đồng bộ `user.streak` / `acStreak`.

### 3. Không gian làm việc (Workspace IDE), Code Completion & Giao diện
- **Bật/tắt nhanh Code Completion**: thêm nút 1 chạm `Gợi ý: Bật / Tắt` trên thanh trạng thái và checkbox trong modal **Tùy chỉnh IDE** (cập nhật động không remount Monaco Editor).
- **Tự đóng popup gợi ý thông minh (`attachSmartSuggestDismiss`)**: đóng ngay bảng gợi ý khi gõ dấu cách, `;`, `,`, `)`, `]`, `}`, `{`, `=` để bấm **Enter** không bị tự complete nhầm.
- **Mở thư mục trực tiếp từ máy tính vào Workspace** và hỗ trợ đa định dạng tệp mã nguồn, dữ liệu test và cấu hình.
- **Đồng bộ Theme cho modal Nhật ký cập nhật (`UpdateLogsModal`)**: ăn khớp hoàn toàn theo Sáng / Tối / Cozy / Custom Theme.

### 4. Tối ưu & Giữ vững an toàn kỳ thi
- Preload bất đồng bộ ảnh nền 16:9 & decal RGBA, cache offscreen mượt 60fps không CDN ngoài.
- Tăng tốc chuẩn hóa mã nguồn C++ (`server/codeNormalizer.cjs`) bằng Rust NAPI (`712/712` ca kiểm thử khớp 100%) có fallback JS an toàn khi đóng gói.
- Bảo toàn tuyệt đối chế độ **Khóa phòng thi (`isOfficialExam` / `data-exam-focus`)** tắt toàn bộ overlay/âm thanh khi thi chính thức và tôn trọng đầy đủ cài đặt giảm chuyển động (`prefers-reduced-motion`, `data-ui-3d="off"`).

---

## v2.0.0 (Nền tảng trước đó)

- Lộ trình HSG 9 chặng 342 bài tập chuẩn hóa (`v2.0`) cùng đồng bộ tiến độ SQLite `PgAdapter`.
- Tích hợp ChauCao IDE, cầu nối VS Code (`tasks.json` / workspace), nhập bài từ Web OJ và thư viện Video bài giảng stream qua mạng LAN.
- Động cơ chấm bài **Rust Win32 Sandbox (NAPI-RS)** với Precompiled Header (`bits/stdc++.h.gch`) và CSDL SQLite WAL nhúng trực tiếp không cần Docker.
- Hệ thống Gacha 8 bậc Codeforces, cửa hàng hiệu ứng, Đấu trường 1v1 và Xem đề gốc `.docx`/`.pdf` chuẩn bản in.
