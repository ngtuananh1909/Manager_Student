# Bàn giao Thiết kế ChauCaoJudge — Bảng Mapping & Quy tắc UI

## 1. Bảng Mapping 24 Component (3 Pre-auth · 11 Student · 10 Teacher + 2 Shared T11/T12)

| ID | Route / Điều kiện mount | Component | Biến thể đã thiết kế | Thao tác chính |
| --- | --- | --- | --- | --- |
| `A01` | Khởi động (chưa chọn role máy) | `DeviceRoleSetup` | Default, UpdateNotification, Dark/Light | Chọn Máy chủ / Máy học sinh, đổi theme |
| `A02` | Host chưa có admin | `FirstRunSetup` | Form khởi tạo, validation, g++ check | Tạo admin, phòng máy, lớp `10A1` |
| `A03` | Chưa đăng nhập | `LoginView` | Dark + Light Mode + Modal LAN/Internet | Đăng nhập/Đăng ký, dò mDNS, nhập IP thủ công |
| `S01` | `/contests`, `/contests/:contestId` | `ContestsView` | Danh sách (Dark+Light), PIN/Lớp modal, Phòng thi | Lọc tab, nhập PIN, mở đề gốc, Kết thúc phiên |
| `S02` | `/problem-detail`, `/contests/:id/problem/:pid` | `ProblemDetail` | 1440×900, 1280×720, Light Mode, Offline & Khóa | Biên dịch, Chạy thử, Nộp bài, xin mở khóa |
| `S03` | `/problems` | `ProblemsView` | Danh sách có lọc chủ đề/độ khó/trạng thái | Tìm bài, lọc, mở IDE làm bài |
| `S04` | `/workspace` | `WorkspaceView` | IDE cá nhân + trạng thái sửa cục bộ khi offline | Tạo file, chạy cục bộ, Stress Test, Big-O |
| `S05` | `/roadmap` | `RoadmapView` | 9 chặng + chi tiết `read`/`solve` + Video LAN | Đánh dấu đã đọc, mở bài luyện, xem video |
| `S06` | `/arena` | `ArenaTournamentView` | Trong trận 1v1 + đồng hồ + Bảng hạng Arena | Nộp bài Arena, đầu hàng, ghép cặp/bot |
| `S07` | `/sandbox` | `CustomContestSandbox` | Wizard 3 bước + chọn bài kho / tự nhập đề | Tạo phòng tự luyện cá nhân, thi thử |
| `S08` | `/leaderboard` | `LeaderboardView` | 2 tab Rating & Điểm kỳ thi (dùng chung `T11`) | Lọc lớp, mở học bạ cá nhân (chờ chốt quyền xem HS khác) |
| `S09` | `/submissions` | `SubmissionsHistory` | Bảng lịch sử + Diff Test mẫu + Giới hạn chi tiết | Xem code, diff expected/actual |
| `S10` | `/badges` | `BadgesView` | 4 tab Thành tựu/Gacha/Hiệu ứng/Đổi quà | Quay Gacha (có Giảm chuyển động), đổi quà |
| `S11` | `/transcript` | `StudentTranscriptView` | KPI, biểu đồ Rating, chứng nhận (dùng chung `T12`) | Xem tiến độ Rating và chứng nhận |
| `T01` | `/teacher/contests` | `ContestManager` | Danh sách + Wizard 4 bước + Pre-flight + Projector Card | Tạo/sửa kỳ thi, mở Live Monitor |
| `T02` | `/teacher/problems` | `ProblemManager` | Danh sách + form sửa đề & import test `.inp/.out` | Import cặp test, chỉnh giới hạn ms/MB |
| `T03` | `/teacher/roadmap` | `RoadmapManager` | 4 tab Tiến độ lớp (Ma trận), Curriculum, Chủ đề, Video | Theo dõi nhịp học, gắn bài luyện |
| `T04` | `/teacher/students` | `StudentManager` | 2 tab Chuyên cần & Danh sách tài khoản | Cấp thêm giờ, mở khóa, reset MK, tạo hàng loạt |
| `T05` | `/teacher/live-monitor` | `LiveMonitor` | Lưới 1440×900, 1280×720, Light Mode, Ma trận điểm | Xem FPS/trạng thái luồng, Inspector, khóa/nhắc nhở |
| `T06` | `/teacher/anti-cheat` | `PlagiarismView` | So khớp code cạnh nhau & Cảnh báo hành vi | Quét ngưỡng tương đồng, đánh dấu đã xử lý |
| `T07` | `/teacher/classes` | `ClassManager` | Danh sách lớp đa-lớp + nhập hàng loạt có review lỗi | Copy mã mời, dán danh sách, chuyển năm học |
| `T08` | `/teacher/statistics` | `StatisticsView` | 3 tab Tổng quan/Bài nộp/Báo cáo + phổ điểm | Lọc, xuất CSV/Excel, in báo cáo PDF |
| `T09` | `/teacher/achievements` | `AchievementsManager` | 4 tab Duyệt đổi quà/Thành tựu/Kho quà/Gacha | Duyệt/từ chối đổi quà, cấp vé Gacha |
| `T10` | `/teacher/settings` | `JudgeSettings` | 6 nhóm cấu hình + Chẩn đoán Rust Sandbox + SQLite | Sao lưu/khôi phục SQLite, migration, Theme Policy |
| `T11`/`T12` | `/teacher/leaderboard`, `/teacher/transcript` | Dùng chung `S08`, `S11` | Teacher shell + đường nối Bảng xếp hạng → Học bạ HS | Xem học bạ chi tiết từng học sinh |
| `Shell` | Overlay từ mọi màn hình | `Theme Studio, Avatar & VFX` | Dark/Light/Cozy/Custom, chia sẻ mã, Giảm chuyển động | Đổi theme, khóa policy trường, bật/tắt VFX |

## 2. Quy tắc Bố cục, Trạng thái & Kiểm đếm
- **Khung hiển thị:** Chính `1440×900`, Lab thu gọn `1280×720` (`S02`, `T05`). Khi hẹp hơn `1024px`, sidebar thu thành rail `64px`, bảng rộng cuộn ngang giữ cột định danh đầu tiên.
- **Thứ tự Tab & Focus:** Mọi input/button đều có `focus-visible:ring-2` theo token `primary`.
- **Trạng thái dữ liệu:** Phân biệt rõ **Mất Internet** vs **Mất kết nối LAN**, **Draft lưu cục bộ** vs **Bài máy chấm đã nhận**, và **Chi tiết bị giới hạn** khi quy chế thi ẩn test.
- **Lưu ý cần Product Owner chốt:** Quyền học sinh xem học bạ của học sinh khác từ `S08` (hiện để ghi chú *"chờ chốt quyền hiển thị"*), luồng bắt buộc đổi mật khẩu lần đầu, và các checker nâng cao của backend Rust nếu có UI tương ứng.
