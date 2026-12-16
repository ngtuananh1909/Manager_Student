import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Sparkles, FolderOpen, Trophy, ShieldCheck, Layers } from 'lucide-react';
import { AppModal } from './ui/AppModal';

export interface UpdateLogsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface LogGroup {
  title: string;
  icon: 'vfx' | 'ide' | 'trophy' | 'shield';
  items: string[];
}

interface VersionRelease {
  version: string;
  tag: string;
  summary: string;
  groups: LogGroup[];
}

const RELEASES: VersionRelease[] = [
  {
    version: 'v2.1.5',
    tag: 'Mới nhất · So với v2.1.4',
    summary:
      'Nâng cấp toàn diện hệ thống hiệu ứng lên GPU WebGL GLSL Shader thời gian thực, thẻ bài Hall of Fame 3D Holographic Foil, điêu khắc lại toàn bộ Khung Avatar & Viền Màn Hình kèm 6 bộ khung Huyền Thoại mới miễn phí, nâng tốc độ chia sẻ màn hình Live Monitor lên 30 FPS và khắc phục triệt để các lỗi USB / Đồng hồ / Xem trước đề trong Phòng Thi Olympic.',
    groups: [
      {
        title: 'Hiệu Ứng GPU WebGL GLSL & Hall of Fame 3D Holographic Foil',
        icon: 'vfx',
        items: [
          'Tích hợp động cơ shader GPU WebGL1 GLSL thuần (WebGLVfxCanvas, không phụ thuộc thư viện nặng) với 3 chế độ hiệu ứng riêng: Nhật Thực Trảm Không (eclipse_sever), Triệu Hồi Tinh Tú (celestial_summon) và Cực Quang Lăng Kính (prism_aurora).',
          'Kết nối trực tiếp WebGL Shader vào màn hình chúc mừng AC / Lên hạng (Celebration3D) và Quay Gacha (GachaReveal3DModal) cho các bậc từ Expert trở lên, đồng bộ nhịp beat và góc nghiêng chuột parallax thời gian thực.',
          'Tự động tôn trọng video cutscene cá nhân, chế độ giảm chuyển động (Reduced Motion), tắt 3D và chế độ Tập trung Thi chính thức (Exam Focus), đồng thời giải phóng ngữ cảnh GPU sạch sẽ khi đóng.',
          'Nâng cấp thẻ thành viên Hall of Fame với hiệu ứng 3D Holographic Foil nghiêng theo con trỏ chuột và ánh quang phổ hiếm cho các bậc cao.',
        ],
      },
      {
        title: 'Điêu Khắc 3D Toàn Bộ Khung & Thêm 6 Bộ Khung Huyền Thoại Mới',
        icon: 'trophy',
        items: [
          'Nâng cấp toàn bộ Khung Avatar (Specialist → Legendary Grandmaster) với lớp chạm khắc SVG 3D, ánh gương quét chéo mặt khung, đổ bóng kim loại nổi và vương miện/huy hiệu đỉnh khung sắc nét.',
          'Nâng cấp toàn bộ 5 Viền Màn Hình hiện có (Galaxy Nebula, Frost Ice, Cyber Circuit, Sakura Petals, Streak Aura) với 4 họa tiết góc điêu khắc SVG và 4 thanh năng lượng chạy dọc 4 cạnh, tự đổi màu theo chuỗi AC.',
          'Bổ sung 6 bộ khung Huyền Thoại mới hoàn toàn (đủ cả Khung Avatar 3D + Viền Màn Hình đồng bộ, mở sẵn miễn phí): Hư Không Vô Cực, Bạch Long Ngọc Bích, Phượng Hoàng Thánh Hỏa, Lôi Thần Tinh Vực, Thiên Nga Băng Tuyết và Hoa Hồng Huyết Nguyệt.',
          'Nâng tổng danh mục lên 133 vật phẩm (27 Khung Avatar, 13 Viền Màn Hình, 27 vật phẩm miễn phí mặc định) mà vẫn giữ nguyên tỉ lệ rơi và 106 vật phẩm trong hồ Gacha.',
          'Tự động ẩn họa tiết góc viền khi ở chế độ IDE toàn màn hình, tắt 3D hoặc đang trong kỳ thi chính thức.',
        ],
      },
      {
        title: 'Live Monitor — Chia Sẻ Màn Hình Siêu Mượt Lên Tới 30 FPS',
        icon: 'shield',
        items: [
          'Mở rộng tốc độ khung hình Live Monitor lên tới 30 FPS ở cả chế độ Lưới tổng quan (0.5 / 1 / 2 / 5 / 15 / 30 FPS) và chế độ Phóng to 1 học sinh (6 / 15 / 30 FPS, mặc định 30 FPS).',
          'Bổ sung sự kiện đồng bộ thời gian thực monitor:set_focus_fps giữa máy giáo viên và máy học sinh.',
          'Nâng trần ghi hình getDisplayMedia và hạ ngưỡng trễ vòng lặp gửi ảnh trên StudentBroadcaster (40ms → 10ms) giúp quan sát màn hình học sinh mượt như video trực tiếp qua LAN.',
        ],
      },
      {
        title: 'Phòng Thi Olympic Sandbox — Sửa Lỗi USB, Đồng Hồ & Xem Trước Đề',
        icon: 'ide',
        items: [
          'Khắc phục lỗi cửa sổ USB Thu Bài tự đóng ngay khi vừa bật trong chế độ Sandbox (sửa điều kiện đồng bộ timer grace và bổ sung kiểm tra mousedown/click trên lớp nền AppModal).',
          'Mở khóa nút "Ký xác nhận kết thúc (0 bài)" kèm hộp thoại xác nhận rõ ràng và cơ chế tự động thoát an toàn khi hết giờ grace, đảm bảo học sinh không bao giờ bị kẹt trong cửa sổ USB khi chưa có tệp hợp lệ.',
          'Sửa lỗi thanh đồng hồ đếm ngược bị chữ trắng trên nền trắng khi app đang dùng theme Sáng / Cozy (tách khỏi bộ lọc inline style toàn cục, cố định nền tối #0f172a với chữ vàng sáng #fde047 và nền đỏ khi còn dưới 5 phút).',
          'Sửa 4 lỗi ở cửa sổ Xem Trước Đề (Preview / Đề Thi Chính Thức): đồng bộ nút đổi Sáng/Tối vào ProblemStatementReader, bật lại khả năng bôi đen/sao chép chữ đề bài, tự động hiển thị fallbackHtml (statementHtml) khi bài chưa có mô tả thuần, bổ sung hiển thị phần Giải thích dưới Ví dụ mẫu và bỏ thanh cuộn kép khi xem Đề gốc PDF.',
        ],
      },
    ],
  },
  {
    version: 'v2.1.4',
    tag: 'So với v2.1.3',
    summary:
      'Tích hợp chế độ Olympic OS Sandbox ngay trong Phòng Tự Luyện (/sandbox) kèm Drag-to-Edge Snap Assist & phím tắt cửa sổ; nâng cấp Live Monitor thành Interactive Control Center (ghim học sinh, lọc theo ghim, chuyển nhanh Prev/Next trong Inspector); và bổ sung chế độ Xem trước kỳ thi như học sinh (Preview as Student) trong Quản lý Kỳ Thi.',
    groups: [
      {
        title: 'Olympic OS Sandbox & Thi Thử Cá Nhân (/sandbox)',
        icon: 'ide',
        items: [
          'Thêm nút chuyển đổi chế độ "Olympic OS" ngay trên thanh công cụ Phòng Tự Luyện (/sandbox), cho phép thi thử đề cá nhân trong môi trường giả lập Windows 11 / macOS + Code::Blocks / Dev-C++ và nộp bài chấm trực tiếp.',
          'Bổ sung Drag-to-Edge Snap Assist (kéo cửa sổ sát mép trái/phải/trên để hiện khung xem trước và tự động chia nửa màn hình hoặc phóng to) trong OlympicCodeBlocksWorkbench.',
          'Hỗ trợ phím tắt cửa sổ nhanh Alt + Mũi tên Trái / Phải / Lên để chia đôi hoặc phóng to cửa sổ đang focus.',
        ],
      },
      {
        title: 'Live Monitor — Interactive Control Center',
        icon: 'shield',
        items: [
          'Thêm tính năng Ghim học sinh (Pin) trực tiếp trên từng ô màn hình CCTV và trong Inspector; học sinh được ghim luôn ưu tiên lên đầu lưới và lưu bền vững theo từng kỳ thi.',
          'Bổ sung bộ lọc KPI "Đã ghim" giúp giáo viên theo dõi nhanh nhóm thí sinh cần chú ý.',
          'Nâng cấp Unified Inspector với nút điều hướng Trước / Sau (Prev / Next) và nút Ghim ngay trên thanh tiêu đề để chuyển nhanh giữa các thí sinh mà không cần đóng mở lại cửa sổ.',
        ],
      },
      {
        title: 'Contest Preview — Xem Trước Kỳ Thi Như Học Sinh',
        icon: 'vfx',
        items: [
          'Thêm nút "Xem Trước Như Học Sinh" trong cả danh sách kỳ thi lẫn form Wizard tạo/chỉnh sửa kỳ thi (hỗ trợ xem trước cả bản nháp chưa lưu).',
          'Modal Xem Trước gồm 2 chế độ: (1) Sảnh chờ (Lobby) hiển thị mô tả, quy định chống gian lận, I/O, mã PIN và danh sách bài tập; (2) Giao diện Phòng thi mẫu với đề PDF/DOCX/văn bản, test mẫu và khung code mẫu.',
        ],
      },
    ],
  },
  {
    version: 'v2.1.3',
    tag: 'So với v2.0.0',
    summary:
      'Hall of Fame chia sẻ hồ sơ thành tích, phòng thi Olympic với console tương tác và IDE giống thật, sửa hiển thị đề, đồng bộ bố cục đề/IDE. Tối ưu tốc độ tải đầu cho máy học sinh (giãn nhịp prefetch chống nghẽn kết nối), hoàn thiện Auto Update LAN (hỗ trợ cả Desktop & Web + tùy chỉnh thư mục & tải lên .exe), bổ sung Khảo sát trải nghiệm Google Forms cho học sinh, trọn bộ Nhật Thực Trảm Không và hệ thống Nhiệm vụ & Cày điểm.',
    groups: [
      {
        title: 'Hall of Fame — Vinh Danh & Chia Sẻ Hồ Sơ Thành Tích',
        icon: 'trophy',
        items: [
          'Thêm mục Hall of Fame vào menu của cả học sinh và giáo viên.',
          'Bục Top 3 dùng lại đúng bục 3D của trang Bảng Xếp Hạng, tự đổi màu theo hạng rating.',
          'Lưới thẻ thành viên: avatar, khung, tên, lớp, châm ngôn, hạng rating, số AC, số kỳ thi, chuỗi ngày và số huy hiệu.',
          'Thẻ hiển thị giải thưởng cao nhất của thành viên ngay trên thẻ.',
          'Ô tìm kiếm theo tên hoặc lớp.',
          '5 kiểu sắp xếp: Rating, Giải thưởng, Huy hiệu, Bài đã giải, Chuỗi ngày.',
          'Bấm vào thẻ mở hồ sơ cá nhân dạng trading-card, viền và hào quang đổi theo hạng rating.',
          'Hồ sơ có 9 chỉ số: rating hiện tại, rating cao nhất, bài đã giải (AC), kỳ thi tham gia, hạng tốt nhất, số lần lên bục, chuỗi ngày, số huy hiệu, số giải thưởng.',
          'Biểu đồ rating theo từng kỳ thi (tối đa 30 kỳ gần nhất).',
          'Bộ sưu tập huy hiệu phân màu theo độ hiếm: Thường, Khá, Hiếm, Sử thi, Huyền thoại, Thần thoại.',
          'Mục Thành tích & Giải thưởng chia theo năm, mỗi giải có huy chương Vàng / Bạc / Đồng / Đặc biệt.',
          'Học sinh tự bật/tắt công khai hồ sơ ngay trên banner đầu trang (mặc định tắt).',
          'Tự đặt châm ngôn (tối đa 80 ký tự) và phần giới thiệu (tối đa 200 ký tự).',
          'Chọn tối đa 6 huy hiệu trưng bày, hệ thống chỉ nhận huy hiệu mà học sinh thật sự đã đạt.',
          'Giáo viên xem được toàn bộ hồ sơ; học sinh chỉ xem hồ sơ của mình và hồ sơ đã công khai.',
          'Chỉ hiển thị tên, lớp, rating và huy hiệu — không lộ username, bài nộp, mã nguồn hay testcase.',
          'Dữ liệu cài đặt lưu riêng trong data/hall_of_fame.json, chạy được với cả hai loại cơ sở dữ liệu.',
          'Giao diện dùng đúng màu, font và bo góc của theme đang chọn (Sáng / Tối / Cozy / Custom), không còn khung tối cố định.',
          'Có hiệu ứng vào mượt và tự tắt khi hệ thống bật giảm chuyển động; hỗ trợ điều hướng bàn phím với viền focus.',
        ],
      },
      {
        title: 'Phòng Thi Olympic: Console Chạy Thật Như Terminal',
        icon: 'ide',
        items: [
          'Console tương tác thật: máy chủ biên dịch một lần rồi chạy chương trình như tiến trình sống, stdout/stderr truyền về từng đoạn ngay khi in ra.',
          'Lời nhắc printf/cout hiện tức thì không cần fflush, giống console thật.',
          'Nhập dữ liệu trực tiếp trong cửa sổ console, mỗi dòng nhấn Enter, cin/scanf nhận ngay khi cần.',
          'Ctrl+C dừng chương trình, Ctrl+Z / Ctrl+D báo hết dữ liệu nhập, mũi tên lên/xuống lấy lại dòng đã gõ.',
          'Kết thúc hiện đúng kiểu từng IDE: "Process returned 0 (0x0) execution time" + "Press any key to continue" (Code::Blocks), "Process exited after … seconds with return value …" (Dev-C++).',
          'Nhấn phím bất kỳ để đóng console sau khi chạy xong.',
          'Thanh trạng thái console: Đang biên dịch / Đang chạy (kèm giây) / Đã kết thúc (kèm mã thoát) / Không chạy được; các nút Dừng, Sao chép, Chạy lại.',
          'Giao diện console theo theme: Windows Terminal (nút đóng đỏ khi rê chuột) hoặc Terminal.app (3 nút tròn, tiêu đề ở giữa).',
          'Lỗi biên dịch hiện thẳng trong console kèm hướng dẫn sửa rồi chạy lại.',
          'Giới hạn an toàn: tối đa 10 phút mỗi phiên, output 2 MB, dữ liệu nhập 1 MB; phiên tự dừng khi đóng cửa sổ hoặc mất kết nối.',
          'Chương trình đọc/ghi tệp bằng freopen / ifstream vẫn dùng tệp .INP / .OUT trong C:\\ThiSinh\\ như cũ.',
        ],
      },
      {
        title: 'Phòng Thi Olympic: Code::Blocks 20.03 & Dev-C++ 6.3 Giống Thật',
        icon: 'ide',
        items: [
          'Thanh menu Code::Blocks đủ 14 mục: File, Edit, View, Search, Project, Build, Debug, Fortran, wxSmith, Tools, Plugins, DoxyBlocks, Settings, Help.',
          'Thanh menu Dev-C++ đủ 10 mục: File, Edit, Search, View, Project, Execute, Tools, AStyle, Window, Help.',
          'Menu có menu con (File → New), dấu ✓ cho mục bật/tắt, rê chuột đổi menu liền, mục không dùng trong phòng thi làm xám.',
          'Phím tắt đúng từng IDE: Code::Blocks (Ctrl+F9 Build, Ctrl+F10 Run, F9 Build and run, Ctrl+F11 Rebuild); Dev-C++ (F9 Compile, F10 Run, F11 Compile & Run, F12 Rebuild All).',
          'Thêm Ctrl+Shift+S lưu tất cả, Ctrl+W đóng tệp, Ctrl+Tab chuyển tab (Dev-C++).',
          'Thanh công cụ icon phẳng kiểu Win32: New, Open, Save, Save all, Undo, Redo, Cut, Copy, Paste, Find, Replace, Build, Run, Build and run, Rebuild, Abort, Debug.',
          'Panel trái: Projects / Symbols (Code::Blocks) và Project / Classes (Dev-C++).',
          'Tab Symbols liệt kê hàm, struct, biến toàn cục, macro của tệp đang mở; có ô lọc và bấm để nhảy tới dòng.',
          'Khung dưới Code::Blocks: Code::Blocks, Search results, Build log, Build messages, Debugger.',
          'Khung dưới Dev-C++ nằm sát đáy: Compiler, Resource, Compile Log, Debug, Find Results, Console, Close.',
          'Tìm kiếm trong tất cả các tệp đang mở, hiện file / dòng / nội dung, bấm để nhảy tới.',
          'Build messages tô màu lỗi và cảnh báo, bấm vào dòng để nhảy tới vị trí lỗi; có mục Jump to first error.',
          'Thanh trạng thái Code::Blocks: đường dẫn, C/C++, WINDOWS-1252, Line / Col / Pos, Insert, Read/Write, default.',
          'Thanh trạng thái Dev-C++: Line, Col, Sel, Lines, Length, Insert, "Done parsing in …".',
          'Trình soạn thảo bật gấp mã, ký hiệu lề, hướng dẫn thụt lề và Ctrl + lăn chuột để phóng to chữ.',
          'Gợi ý mã giống IDE thật: từ khóa C++, tên thư viện chuẩn, từ trong tệp và tên header sau #include; bật/tắt trong Settings → Editor hoặc Tools → Editor Options.',
          'Menu AStyle → Format current file căn lại thụt lề toàn bộ tệp.',
          'Sửa lỗi khởi tạo gợi ý mã (Cannot assign to property of [object Module]) làm màn hình IDE phòng thi bị lỗi.',
        ],
      },
      {
        title: 'Phòng Thi Olympic: Hiển Thị Đề, Công Thức & Theme macOS',
        icon: 'ide',
        items: [
          'Tự nối lại công thức bị hỏng khi nhập đề, ví dụ "1 \\le N <=$10^{5}$" thành $1 \\le N \\le 10^{5}$.',
          'Hiển thị đúng ≤, ≥, ≠, lũy thừa và chỉ số dưới; không còn chữ đỏ của KaTeX hay ký tự $ dư.',
          'Xử lý cả công thức thiếu dấu $ đóng và các chuỗi so sánh không có dấu $ như "1 <= N <= 10^5".',
          'Các mục "1. Bài toán", "2. Dữ liệu vào", "3. Kết quả", "4. Ràng buộc & Subtasks" thành tiêu đề rõ ràng với biểu tượng riêng.',
          'Bỏ icon bị lặp trên tiêu đề, bỏ tiêu đề trùng và dòng bảng thừa kiểu "Subtask 5 | - | Ví dụ".',
          'Ví dụ hiển thị dạng thẻ Input / Output / Giải thích, không còn khối Markdown thô bị lặp (hiện cả dấu * và dấu backtick).',
          'Đề cũ bị mất xuống dòng được tách lại thành tiêu đề, bảng, khối mã.',
          'Câu chưa có đề báo rõ "Câu này chưa có nội dung đề trên hệ thống" kèm tên tệp cần nộp thay vì hiện thông báo sai của cả kỳ thi.',
          'Theme macOS: cửa sổ phóng to dừng trên Dock, không còn bị Dock che thanh trạng thái.',
          'Theme macOS: biểu tượng Apple hiển thị đúng trên Windows, tiêu đề cửa sổ không còn logo Windows.',
          'Sửa lỗi nút Mở biểu mẫu khảo sát (Google Forms) không phản ứng trong app Electron: liên kết http/https giờ mở bằng trình duyệt mặc định.',
        ],
      },
      {
        title: 'Đồng Bộ Bố Cục Đề Bài & IDE',
        icon: 'shield',
        items: [
          'Trang bài tập / kỳ thi luôn mở ở chế độ chia đôi: đề bên trái, IDE bên phải.',
          'Không còn trường hợp đề bị ẩn do cài đặt chế độ xem lần trước (chỉ IDE hoặc chỉ đề).',
          'ChauCao IDE: khung đề bài liên kết chuyển sang bên trái editor, thống nhất với trang kỳ thi.',
          'Thanh kéo đổi độ rộng khung đề đổi hướng cho khớp vị trí mới (kéo sang phải thì khung đề rộng ra).',
          'Vẫn đổi được chế độ xem trong lúc làm bài; lần vào sau sẽ quay lại chia đôi.',
        ],
      },
      {
        title: 'Cutscene 2D, Anime VFX & Bộ Nhật Thực Trảm Không (Eclipse Sever)',
        icon: 'vfx',
        items: [
          'Ra mắt siêu phẩm Anime AC Cutscene 4 hồi "Nhật Thực Trảm Không — Eclipse Sever" với 2 tranh nền 16:9 độc quyền, nứt thực tại 3 nhịp, chém tách đôi màn hình theo kinh tuyến, khung impact shougeki-e, ấn SVG song nguyệt riêng và âm thanh WebAudio 4 hồi.',
          'Bổ sung trọn bộ 7 slot Nhật Thực Trảm Không (121 vật phẩm đồng bộ server) gồm cả hiệu ứng ngoài AC: Screen Takeover, Viền màn hình plasma, Vệt chuột Kiếm Khí, Nền hạt Tàn Lửa, Sóng Click chữ thập, Khung Avatar, Biển Tên & Hào Quang Hồ Sơ kèm nút "Trang bị Trọn Bộ VFX Nhật Thực" 1 chạm trong VFX Studio.',
          '17 tranh nền Anime & LGM 16:9 (1280×720) bundle offline + 15 hoa văn ấn AC SVG độc bản và 7 phong cách ấn (Orb, Prism, Blade, HUD, Monarch, Reality Fracture, Eclipse).',
          'Nâng cấp toàn bộ hạng dưới LGM (Newbie → Grandmaster) với 5 tranh nền 2D riêng, biểu tượng vector 2D động phủ màn hình (Phượng hoàng đập cánh, Rồng có cánh, Cánh Băng, Sen Ngọc 2 tầng, Mặt trời Synthwave, Cánh Cực Quang, Cánh Pha Lê, Bướm Linh Hồn), Rank Breaker tách tinh thể và vết nứt 3 nhịp phủ 4 cạnh.',
          'Tương tác chuột 3D parallax + sóng click trực tiếp trên nền cutscene và hỗ trợ Video Cutscene (.mp4/.webm) qua máy chủ LAN hoặc IndexedDB cá nhân.',
        ],
      },
      {
        title: 'Hệ Thống Cày Điểm Mới: Nhiệm Vụ, Mốc AC & Đổi Shard',
        icon: 'trophy',
        items: [
          'Thêm tab "Nhiệm Vụ & Cày Điểm" với 5 Nhiệm vụ Ngày & Tuần tự reset (Khởi động hôm nay, Cày đều 3 bài/ngày, One-Shot nộp 1 lần ăn ngay, Chiến binh tuần 10 AC, Giữ nhịp 3 ngày/tuần) thưởng điểm và Vé Gacha.',
          'Thêm 5 Mốc Thưởng AC dài hạn (10 / 25 / 50 / 100 / 250 bài AC khác nhau) nhận thưởng điểm và Vé Quay tự động chống nhận trùng.',
          'Thêm tính năng Đổi Mảnh Tinh Hoa (100 Shard → 1 Vé Quay Gacha) giao dịch atomic để tận dụng shard dư từ Gacha.',
          'Khắc phục lỗi không ghi nhận thành tích đã đạt điều kiện (tự động backfill từ lịch sử nộp bài) và đồng bộ chính xác Streak trên thanh điều hướng.',
        ],
      },
      {
        title: 'Workspace IDE, Code Completion & Đồng Bộ Theme',
        icon: 'ide',
        items: [
          'Thêm nút bật/tắt nhanh Code Completion (Gợi ý: Bật / Tắt) ngay trên thanh trạng thái và trong modal Tùy chỉnh IDE (cập nhật động không remount Monaco Editor).',
          'Sửa triệt để lỗi popup gợi ý không tự đóng sau khi gõ dấu cách, dấu chấm phẩy (;), dấu phẩy, ngoặc đóng hoặc dấu bằng khiến bấm Enter bị tự điền nhầm.',
          'Hỗ trợ mở trực tiếp thư mục cục bộ từ máy tính vào Workspace và chỉnh sửa đa định dạng tệp mã nguồn, dữ liệu test và cấu hình.',
          'Đồng bộ hoàn toàn màu sắc modal Nhật ký cập nhật (Update Logs) theo mọi theme Sáng / Tối / Cozy / Custom Theme.',
        ],
      },
      {
        title: 'Hiệu Năng, Auto Update LAN & An Toàn Phòng Thi',
        icon: 'shield',
        items: [
          'Giãn nhịp prefetch nền (Staggered Prefetch): ưu tiên tải xong màn hình chính của học sinh trước rồi mới nạp rải rác các tab phụ, tránh nghẽn giới hạn 6 kết nối HTTP và bỏ preload Monaco 4.5 MB lúc mới vào.',
          'Persistent Snapshot Cache (apiCache): nạp sẵn dữ liệu danh sách từ đĩa ngay lúc mở app (~10ms không hiện vòng xoay chờ) và tự đối chiếu ngầm bằng ETag 304.',
          'Auto Update LAN hoàn thiện: cho phép Admin tùy chỉnh thư mục updates (VD: D:\\updates), tải lên trực tiếp file .exe kèm tính SHA-256 tự động tạo manifest và phát thông báo cập nhật ngay tới toàn bộ máy học sinh (cả Electron & trình duyệt Web).',
          'Bổ sung hộp thoại Khảo sát trải nghiệm ChauCaoJudge (Google Forms) bắt buộc 1 lần cho học sinh, tự ẩn khi đang thi chính thức (Exam Focus).',
          'Sửa dứt điểm lỗi không thể đăng xuất khi không có máy chủ Admin (logout cục bộ 0ms) và cố định thanh menu tài khoản ở đáy sidebar.',
          'Preload bất đồng bộ ảnh nền & decal RGBA trong suốt với cache offscreen, tăng tốc codeNormalizer (Rust NAPI có fallback JS), giữ chặt chế độ Exam Focus khi thi chính thức.',
        ],
      },
    ],
  },
  {
    version: 'v2.0.0',
    tag: 'Phiên bản nền tảng trước đó',
    summary:
      'Ra mắt Lộ trình HSG 9 chặng 342 bài tập, ChauCao IDE tích hợp VS Code, thư viện Video LAN và động cơ chấm Rust Win32 Sandbox + SQLite WAL.',
    groups: [
      {
        title: 'Lộ trình, IDE & Học liệu LAN',
        icon: 'ide',
        items: [
          'Lộ trình 9 chặng 342 bài tập chuẩn hóa cùng đồng bộ tiến độ lớp học từ SQLite PgAdapter.',
          'ChauCao IDE, xuất cấu hình VS Code, nhập đề từ Web OJ và Thư viện Video bài giảng stream nội bộ.',
        ],
      },
      {
        title: 'Máy chấm Rust Sandbox & Gacha 8 Bậc',
        icon: 'shield',
        items: [
          'Chấm song song Rust Win32 Sandbox (NAPI-RS) + Precompiled Header tăng tốc biên dịch C++.',
          'Gacha 8 bậc Codeforces, Đấu trường 1v1 và trình xem đề gốc .docx/.pdf chuẩn bản in.',
        ],
      },
    ],
  },
];

function renderGroupIcon(icon: LogGroup['icon']) {
  if (icon === 'vfx') return <Sparkles size={15} />;
  if (icon === 'ide') return <FolderOpen size={15} />;
  if (icon === 'trophy') return <Trophy size={15} />;
  return <ShieldCheck size={15} />;
}

export const UpdateLogsModal: React.FC<UpdateLogsModalProps> = ({ isOpen, onClose }) => {
  const [selectedVersion, setSelectedVersion] = useState<string>('v2.1.5');
  const { pathname } = useLocation();
  const prevPathRef = useRef(pathname);

  // Auto-close modal when navigating to another route
  useEffect(() => {
    if (prevPathRef.current !== pathname) {
      prevPathRef.current = pathname;
      if (isOpen) onClose();
    }
  }, [pathname, isOpen, onClose]);

  const activeRelease = RELEASES.find((r) => r.version === selectedVersion) || RELEASES[0];

  const accent = 'var(--ccj-primary, var(--primary))';
  const accentLight = 'var(--primary-light, var(--ccj-primary, var(--primary)))';

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      icon={<Layers size={18} style={{ color: accentLight }} />}
      title="Nhật ký cập nhật (Update Logs)"
      subtitle="Lịch sử cập nhật phiên bản mới nhất v2.1.5"
      maxWidth={760}
      maxHeight="84vh"
      className="glass-panel animate-fade-in"
      headerExtra={
        <>
          {RELEASES.map((rel) => {
            const active = rel.version === activeRelease.version;
            return (
              <button
                key={rel.version}
                type="button"
                onClick={() => setSelectedVersion(rel.version)}
                style={{
                  padding: '5px 12px',
                  borderRadius: '9999px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  border: active
                    ? `1px solid ${accent}`
                    : '1px solid var(--border-medium)',
                  background: active
                    ? `color-mix(in oklab, ${accent} 18%, transparent)`
                    : 'transparent',
                  color: active ? 'var(--text-main)' : 'var(--text-muted)',
                }}
              >
                {rel.version}
              </button>
            );
          })}
        </>
      }
      bodyStyle={{
        padding: '18px 20px',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
      }}
    >
          <div
            style={{
              padding: '12px 14px',
              borderRadius: 'var(--radius-md)',
              background: `color-mix(in oklab, ${accent} 10%, var(--bg-surface-elevated))`,
              border: `1px solid color-mix(in oklab, ${accent} 32%, var(--border-subtle))`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <span style={{ fontWeight: 800, fontSize: '0.95rem', color: 'var(--text-main)' }}>
                {activeRelease.version}
              </span>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  padding: '2px 8px',
                  borderRadius: '9999px',
                  background: `color-mix(in oklab, ${accent} 20%, transparent)`,
                  color: accentLight,
                }}
              >
                {activeRelease.tag}
              </span>
            </div>
            <p style={{ margin: 0, fontSize: '0.84rem', lineHeight: 1.55, color: 'var(--text-main)', opacity: 0.88 }}>
              {activeRelease.summary}
            </p>
          </div>

          {activeRelease.groups.map((grp) => (
            <section
              key={grp.title}
              style={{
                padding: '14px 16px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <h3
                style={{
                  margin: '0 0 10px 0',
                  fontSize: '0.88rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  color: 'var(--text-main)',
                }}
              >
                <span style={{ color: accentLight, display: 'inline-flex' }}>
                  {renderGroupIcon(grp.icon)}
                </span>
                {grp.title}
              </h3>
              <ul
                style={{
                  margin: 0,
                  paddingLeft: '18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  fontSize: '0.83rem',
                  lineHeight: 1.55,
                  color: 'var(--text-main)',
                  opacity: 0.86,
                }}
              >
                {grp.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
          ))}
    </AppModal>
  );
};
