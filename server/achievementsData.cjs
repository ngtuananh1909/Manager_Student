// Default 100 Achievements and School Rewards for ChauCaoJudge LAN
const DEFAULT_ACHIEVEMENTS = [
  // 1. KHỞI ĐẦU (BEGINNER - 10)
  {
    id: "ACH_BEG_01",
    code: "FIRST_SUBMIT",
    name: "Bước Chân Đầu Tiên",
    description: "Thực hiện lần nộp bài đầu tiên trên hệ thống",
    icon: "🌱",
    category: "BEGINNER",
    conditionType: "FIRST_SUBMISSION",
    conditionValue: 1,
    points: 10,
    rarity: "COMMON",
    isActive: true
  },
  {
    id: "ACH_BEG_02",
    code: "FIRST_AC",
    name: "Phát Súng Đầu Tiên",
    description: "Đạt điểm tuyệt đối (Accepted) đầu tiên",
    icon: "🎯",
    category: "BEGINNER",
    conditionType: "FIRST_AC",
    conditionValue: 1,
    points: 20,
    rarity: "COMMON",
    isActive: true
  },
  {
    id: "ACH_BEG_03",
    code: "SOLVE_3",
    name: "Vượt Ải Nhẹ Nhàng",
    description: "Giải chính xác 3 bài toán khác nhau",
    icon: "🥉",
    category: "BEGINNER",
    conditionType: "AC_COUNT",
    conditionValue: 3,
    points: 25,
    rarity: "COMMON",
    isActive: true
  },
  {
    id: "ACH_BEG_04",
    code: "SOLVE_5",
    name: "Khởi Động Lập Trình",
    description: "Giải chính xác 5 bài toán trên hệ thống",
    icon: "🚀",
    category: "BEGINNER",
    conditionType: "AC_COUNT",
    conditionValue: 5,
    points: 30,
    rarity: "COMMON",
    isActive: true
  },
  {
    id: "ACH_BEG_05",
    code: "SUBMIT_5",
    name: "Làm Quen Bàn Phím",
    description: "Thực hiện tổng cộng 5 lần nộp bài",
    icon: "⌨️",
    category: "BEGINNER",
    conditionType: "SUBMISSION_COUNT",
    conditionValue: 5,
    points: 15,
    rarity: "COMMON",
    isActive: true
  },
  {
    id: "ACH_BEG_06",
    code: "SUBMIT_10",
    name: "Chăm Chỉ Ban Đầu",
    description: "Thực hiện tổng cộng 10 lần nộp bài",
    icon: "📝",
    category: "BEGINNER",
    conditionType: "SUBMISSION_COUNT",
    conditionValue: 10,
    points: 20,
    rarity: "COMMON",
    isActive: true
  },
  {
    id: "ACH_BEG_07",
    code: "SUBMIT_15",
    name: "Kiên Trì Không Bỏ Cuộc",
    description: "Thực hiện tổng cộng 15 lần nộp bài để tìm ra lời giải",
    icon: "💪",
    category: "BEGINNER",
    conditionType: "SUBMISSION_COUNT",
    conditionValue: 15,
    points: 25,
    rarity: "COMMON",
    isActive: true
  },
  {
    id: "ACH_BEG_08",
    code: "SOLVE_8",
    name: "Tân Binh Tiềm Năng",
    description: "Giải thành công 8 bài toán",
    icon: "⭐",
    category: "BEGINNER",
    conditionType: "AC_COUNT",
    conditionValue: 8,
    points: 35,
    rarity: "COMMON",
    isActive: true
  },
  {
    id: "ACH_BEG_09",
    code: "SOLVE_10",
    name: "Vượt Mốc Số 10",
    description: "Chạm mốc 10 bài toán được AC",
    icon: "🌟",
    category: "BEGINNER",
    conditionType: "AC_COUNT",
    conditionValue: 10,
    points: 50,
    rarity: "UNCOMMON",
    isActive: true
  },
  {
    id: "ACH_BEG_10",
    code: "FIRST_CONTEST",
    name: "Chào Sân Thi Đấu",
    description: "Tham gia một kỳ thi chính thức lần đầu tiên",
    icon: "🏁",
    category: "BEGINNER",
    conditionType: "CONTEST_COUNT",
    conditionValue: 1,
    points: 30,
    rarity: "COMMON",
    isActive: true
  },

  // 2. CHINH PHỤC BÀI TẬP (PROBLEM_SOLVING - 15)
  {
    id: "ACH_SOL_01",
    code: "SOLVE_15",
    name: "Khám Phá Thuật Toán",
    description: "Giải quyết thành công 15 bài toán",
    icon: "🧩",
    category: "PROBLEM_SOLVING",
    conditionType: "AC_COUNT",
    conditionValue: 15,
    points: 60,
    rarity: "UNCOMMON",
    isActive: true
  },
  {
    id: "ACH_SOL_02",
    code: "SOLVE_20",
    name: "Thợ Rèn Thuật Toán",
    description: "Giải quyết thành công 20 bài toán",
    icon: "⚒️",
    category: "PROBLEM_SOLVING",
    conditionType: "AC_COUNT",
    conditionValue: 20,
    points: 80,
    rarity: "UNCOMMON",
    isActive: true
  },
  {
    id: "ACH_SOL_03",
    code: "SOLVE_25",
    name: "Càng Học Càng Hay",
    description: "Giải quyết thành công 25 bài toán",
    icon: "📚",
    category: "PROBLEM_SOLVING",
    conditionType: "AC_COUNT",
    conditionValue: 25,
    points: 100,
    rarity: "UNCOMMON",
    isActive: true
  },
  {
    id: "ACH_SOL_04",
    code: "SOLVE_30",
    name: "Nhà Thám Hiểm Code",
    description: "Giải quyết thành công 30 bài toán",
    icon: "🧭",
    category: "PROBLEM_SOLVING",
    conditionType: "AC_COUNT",
    conditionValue: 30,
    points: 120,
    rarity: "RARE",
    isActive: true
  },
  {
    id: "ACH_SOL_05",
    code: "SOLVE_35",
    name: "Bộ Não Sắc Bén",
    description: "Giải quyết thành công 35 bài toán",
    icon: "🧠",
    category: "PROBLEM_SOLVING",
    conditionType: "AC_COUNT",
    conditionValue: 35,
    points: 140,
    rarity: "RARE",
    isActive: true
  },
  {
    id: "ACH_SOL_06",
    code: "SOLVE_40",
    name: "Chiến Binh Logic",
    description: "Giải quyết thành công 40 bài toán",
    icon: "🛡️",
    category: "PROBLEM_SOLVING",
    conditionType: "AC_COUNT",
    conditionValue: 40,
    points: 160,
    rarity: "RARE",
    isActive: true
  },
  {
    id: "ACH_SOL_07",
    code: "SOLVE_45",
    name: "Người Giải Đố Xuất Sắc",
    description: "Giải quyết thành công 45 bài toán",
    icon: "💡",
    category: "PROBLEM_SOLVING",
    conditionType: "AC_COUNT",
    conditionValue: 45,
    points: 180,
    rarity: "RARE",
    isActive: true
  },
  {
    id: "ACH_SOL_08",
    code: "SOLVE_50",
    name: "Nửa Trăm Bài AC",
    description: "Chạm mốc ấn tượng 50 bài AC trên bảng vàng",
    icon: "🏅",
    category: "PROBLEM_SOLVING",
    conditionType: "AC_COUNT",
    conditionValue: 50,
    points: 200,
    rarity: "EPIC",
    isActive: true
  },
  {
    id: "ACH_SOL_09",
    code: "SOLVE_60",
    name: "Cao Thủ C++ Cấp 1",
    description: "Giải quyết thành công 60 bài toán",
    icon: "🎖️",
    category: "PROBLEM_SOLVING",
    conditionType: "AC_COUNT",
    conditionValue: 60,
    points: 240,
    rarity: "EPIC",
    isActive: true
  },
  {
    id: "ACH_SOL_10",
    code: "SOLVE_70",
    name: "Cao Thủ C++ Cấp 2",
    description: "Giải quyết thành công 70 bài toán",
    icon: "⚡",
    category: "PROBLEM_SOLVING",
    conditionType: "AC_COUNT",
    conditionValue: 70,
    points: 280,
    rarity: "EPIC",
    isActive: true
  },
  {
    id: "ACH_SOL_11",
    code: "SOLVE_80",
    name: "Đại Sư Lập Trình",
    description: "Giải quyết thành công 80 bài toán",
    icon: "🧙",
    category: "PROBLEM_SOLVING",
    conditionType: "AC_COUNT",
    conditionValue: 80,
    points: 320,
    rarity: "EPIC",
    isActive: true
  },
  {
    id: "ACH_SOL_12",
    code: "SOLVE_90",
    name: "Tiệm Cận Cột Mốc 100",
    description: "Giải quyết thành công 90 bài toán",
    icon: "🔮",
    category: "PROBLEM_SOLVING",
    conditionType: "AC_COUNT",
    conditionValue: 90,
    points: 360,
    rarity: "EPIC",
    isActive: true
  },
  {
    id: "ACH_SOL_13",
    code: "SOLVE_100",
    name: "Trăm Bài Vang Dội",
    description: "Chạm mốc 100 bài toán được AC!",
    icon: "👑",
    category: "PROBLEM_SOLVING",
    conditionType: "AC_COUNT",
    conditionValue: 100,
    points: 500,
    rarity: "LEGENDARY",
    isActive: true
  },
  {
    id: "ACH_SOL_14",
    code: "SOLVE_120",
    name: "Thợ Săn AC Thượng Thừa",
    description: "Giải quyết thành công 120 bài toán",
    icon: "💎",
    category: "PROBLEM_SOLVING",
    conditionType: "AC_COUNT",
    conditionValue: 120,
    points: 600,
    rarity: "LEGENDARY",
    isActive: true
  },
  {
    id: "ACH_SOL_15",
    code: "SOLVE_150",
    name: "Đại Kiện Tướng Thuật Toán",
    description: "Chạm mốc 150 bài toán được giải trọn vẹn",
    icon: "🏆",
    category: "PROBLEM_SOLVING",
    conditionType: "AC_COUNT",
    conditionValue: 150,
    points: 800,
    rarity: "LEGENDARY",
    isActive: true
  },

  // 3. ĐẤU TRƯỜNG & KỲ THI (CONTEST - 15)
  {
    id: "ACH_CON_01",
    code: "CONTEST_2",
    name: "Kinh Nghiệm Thực Chiến",
    description: "Tham gia thi đấu 2 kỳ thi chính thức",
    icon: "⚔️",
    category: "CONTEST",
    conditionType: "CONTEST_COUNT",
    conditionValue: 2,
    points: 40,
    rarity: "COMMON",
    isActive: true
  },
  {
    id: "ACH_CON_02",
    code: "CONTEST_3",
    name: "Tam Trận Liên Tiếp",
    description: "Tham gia thi đấu 3 kỳ thi chính thức",
    icon: "🎪",
    category: "CONTEST",
    conditionType: "CONTEST_COUNT",
    conditionValue: 3,
    points: 60,
    rarity: "UNCOMMON",
    isActive: true
  },
  {
    id: "ACH_CON_03",
    code: "CONTEST_5",
    name: "Đấu Thủ Dạn Dày",
    description: "Tham gia thi đấu 5 kỳ thi chính thức",
    icon: "🛡️",
    category: "CONTEST",
    conditionType: "CONTEST_COUNT",
    conditionValue: 5,
    points: 100,
    rarity: "UNCOMMON",
    isActive: true
  },
  {
    id: "ACH_CON_04",
    code: "CONTEST_7",
    name: "Chiến Binh Phòng Máy",
    description: "Tham gia thi đấu 7 kỳ thi chính thức",
    icon: "🏹",
    category: "CONTEST",
    conditionType: "CONTEST_COUNT",
    conditionValue: 7,
    points: 140,
    rarity: "RARE",
    isActive: true
  },
  {
    id: "ACH_CON_05",
    code: "CONTEST_10",
    name: "Kỳ Cựu Đấu Trường",
    description: "Hoàn thành 10 kỳ thi trên hệ thống",
    icon: "🎖️",
    category: "CONTEST",
    conditionType: "CONTEST_COUNT",
    conditionValue: 10,
    points: 200,
    rarity: "RARE",
    isActive: true
  },
  {
    id: "ACH_CON_06",
    code: "CONTEST_15",
    name: "Bền Bỉ Mọi Cuộc Thi",
    description: "Hoàn thành 15 kỳ thi trên hệ thống",
    icon: "🏵️",
    category: "CONTEST",
    conditionType: "CONTEST_COUNT",
    conditionValue: 15,
    points: 300,
    rarity: "EPIC",
    isActive: true
  },
  {
    id: "ACH_CON_07",
    code: "CONTEST_20",
    name: "Trăm Trận Không Sờn",
    description: "Hoàn thành 20 kỳ thi chính thức",
    icon: "🔱",
    category: "CONTEST",
    conditionType: "CONTEST_COUNT",
    conditionValue: 20,
    points: 400,
    rarity: "EPIC",
    isActive: true
  },
  {
    id: "ACH_CON_08",
    code: "CONTEST_25",
    name: "Huyền Thoại Đấu Trường",
    description: "Tham gia 25 kỳ thi",
    icon: "⚜️",
    category: "CONTEST",
    conditionType: "CONTEST_COUNT",
    conditionValue: 25,
    points: 500,
    rarity: "LEGENDARY",
    isActive: true
  },
  {
    id: "ACH_CON_09",
    code: "PERFECT_1",
    name: "Điểm Số Tuyệt Đối",
    description: "Đạt 100% điểm tối đa trong một kỳ thi",
    icon: "💯",
    category: "CONTEST",
    conditionType: "PERFECT_SCORE",
    conditionValue: 1,
    points: 100,
    rarity: "RARE",
    isActive: true
  },
  {
    id: "ACH_CON_10",
    code: "PERFECT_2",
    name: "Cú Đúp Hoàn Hảo",
    description: "Đạt điểm tuyệt đối trong 2 kỳ thi khác nhau",
    icon: "🔥",
    category: "CONTEST",
    conditionType: "PERFECT_SCORE",
    conditionValue: 2,
    points: 200,
    rarity: "EPIC",
    isActive: true
  },
  {
    id: "ACH_CON_11",
    code: "PERFECT_3",
    name: "Tam Tuyệt Đỉnh Cao",
    description: "Đạt điểm tuyệt đối trong 3 kỳ thi khác nhau",
    icon: "🌟",
    category: "CONTEST",
    conditionType: "PERFECT_SCORE",
    conditionValue: 3,
    points: 300,
    rarity: "EPIC",
    isActive: true
  },
  {
    id: "ACH_CON_12",
    code: "PERFECT_5",
    name: "Bất Khả Chiến Bại",
    description: "Đạt điểm tuyệt đối trong 5 kỳ thi",
    icon: "👑",
    category: "CONTEST",
    conditionType: "PERFECT_SCORE",
    conditionValue: 5,
    points: 500,
    rarity: "LEGENDARY",
    isActive: true
  },
  {
    id: "ACH_CON_13",
    code: "CONTEST_TOP1",
    name: "Ngôi Quán Quân",
    description: "Đứng vị trí số 1 trên Bảng Xếp Hạng của kỳ thi",
    icon: "🥇",
    category: "CONTEST",
    conditionType: "PERFECT_SCORE",
    conditionValue: 1,
    points: 150,
    rarity: "RARE",
    isActive: true
  },
  {
    id: "ACH_CON_14",
    code: "CONTEST_TOP2",
    name: "Á Quân Xuất Sắc",
    description: "Đạt vị trí Top 2 trong kỳ thi chính thức",
    icon: "🥈",
    category: "CONTEST",
    conditionType: "CONTEST_COUNT",
    conditionValue: 2,
    points: 80,
    rarity: "UNCOMMON",
    isActive: true
  },
  {
    id: "ACH_CON_15",
    code: "CONTEST_TOP3",
    name: "Top 3 Bảng Vàng",
    description: "Đứng trong Top 3 Bảng Xếp Hạng",
    icon: "🥉",
    category: "CONTEST",
    conditionType: "CONTEST_COUNT",
    conditionValue: 3,
    points: 60,
    rarity: "UNCOMMON",
    isActive: true
  },

  // 4. CHUỖI NGÀY RÈN LUYỆN (STREAK - 10)
  {
    id: "ACH_STR_01",
    code: "STREAK_2",
    name: "Giữ Vững Nhịp Độ",
    description: "Duy trì chuỗi luyện tập 2 ngày liên tục",
    icon: "🌱",
    category: "STREAK",
    conditionType: "STREAK",
    conditionValue: 2,
    points: 20,
    rarity: "COMMON",
    isActive: true
  },
  {
    id: "ACH_STR_02",
    code: "STREAK_3",
    name: "Thói Quen Tích Cực",
    description: "Duy trì chuỗi luyện tập 3 ngày liên tục",
    icon: "🔥",
    category: "STREAK",
    conditionType: "STREAK",
    conditionValue: 3,
    points: 35,
    rarity: "COMMON",
    isActive: true
  },
  {
    id: "ACH_STR_03",
    code: "STREAK_4",
    name: "Không Bỏ Lỡ Ngày Nào",
    description: "Duy trì chuỗi luyện tập 4 ngày liên tục",
    icon: "⚡",
    category: "STREAK",
    conditionType: "STREAK",
    conditionValue: 4,
    points: 50,
    rarity: "UNCOMMON",
    isActive: true
  },
  {
    id: "ACH_STR_04",
    code: "STREAK_5",
    name: "5 Ngày Say Mê",
    description: "Duy trì chuỗi luyện tập 5 ngày liên tục",
    icon: "💥",
    category: "STREAK",
    conditionType: "STREAK",
    conditionValue: 5,
    points: 70,
    rarity: "UNCOMMON",
    isActive: true
  },
  {
    id: "ACH_STR_05",
    code: "STREAK_7",
    name: "Một Tuần Siêu Đẳng",
    description: "Duy trì chuỗi luyện tập suốt 7 ngày liên tục",
    icon: "📅",
    category: "STREAK",
    conditionType: "STREAK",
    conditionValue: 7,
    points: 100,
    rarity: "RARE",
    isActive: true
  },
  {
    id: "ACH_STR_06",
    code: "STREAK_10",
    name: "10 Ngày Cháy Bỏng",
    description: "Duy trì chuỗi luyện tập 10 ngày liên tục",
    icon: "🌟",
    category: "STREAK",
    conditionType: "STREAK",
    conditionValue: 10,
    points: 150,
    rarity: "RARE",
    isActive: true
  },
  {
    id: "ACH_STR_07",
    code: "STREAK_14",
    name: "Nửa Tháng Kiên Định",
    description: "Duy trì chuỗi luyện tập 14 ngày liên tục",
    icon: "🏅",
    category: "STREAK",
    conditionType: "STREAK",
    conditionValue: 14,
    points: 200,
    rarity: "EPIC",
    isActive: true
  },
  {
    id: "ACH_STR_08",
    code: "STREAK_21",
    name: "3 Tuần Thành Thói Quen",
    description: "Lập trình liên tục trong 21 ngày",
    icon: "💎",
    category: "STREAK",
    conditionType: "STREAK",
    conditionValue: 21,
    points: 300,
    rarity: "EPIC",
    isActive: true
  },
  {
    id: "ACH_STR_09",
    code: "STREAK_30",
    name: "Một Tháng Huyền Thoại",
    description: "Duy trì streak tròn 30 ngày liên tục",
    icon: "👑",
    category: "STREAK",
    conditionType: "STREAK",
    conditionValue: 30,
    points: 500,
    rarity: "LEGENDARY",
    isActive: true
  },
  {
    id: "ACH_STR_10",
    code: "STREAK_60",
    name: "Kỷ Lục Gia Bền Bỉ",
    description: "Duy trì chuỗi luyện tập 60 ngày không ngừng nghỉ",
    icon: "🏆",
    category: "STREAK",
    conditionType: "STREAK",
    conditionValue: 60,
    points: 1000,
    rarity: "LEGENDARY",
    isActive: true
  },

  // 5. TỐC ĐỘ & PHẢN XẠ (SPEED - 10)
  {
    id: "ACH_SPD_01",
    code: "FAST_1",
    name: "Tốc Độ Ánh Sáng",
    description: "Nộp bài đạt AC trong vòng 5 phút đầu tiên sau khi mở đề",
    icon: "⚡",
    category: "SPEED",
    conditionType: "FAST_SOLVE",
    conditionValue: 1,
    points: 50,
    rarity: "UNCOMMON",
    isActive: true
  },
  {
    id: "ACH_SPD_02",
    code: "FAST_2",
    name: "Hai Nháy Chớp Nhoáng",
    description: "Nộp bài AC cực nhanh 2 lần",
    icon: "🏃",
    category: "SPEED",
    conditionType: "FAST_SOLVE",
    conditionValue: 2,
    points: 80,
    rarity: "UNCOMMON",
    isActive: true
  },
  {
    id: "ACH_SPD_03",
    code: "FAST_3",
    name: "Tia Chớp Phòng Máy",
    description: "Nộp bài AC cực nhanh 3 lần",
    icon: "🐆",
    category: "SPEED",
    conditionType: "FAST_SOLVE",
    conditionValue: 3,
    points: 110,
    rarity: "RARE",
    isActive: true
  },
  {
    id: "ACH_SPD_04",
    code: "FAST_5",
    name: "Bàn Tay Nhanh Nhất",
    description: "Nộp bài AC cực nhanh 5 lần",
    icon: "🌪️",
    category: "SPEED",
    conditionType: "FAST_SOLVE",
    conditionValue: 5,
    points: 160,
    rarity: "RARE",
    isActive: true
  },
  {
    id: "ACH_SPD_05",
    code: "FAST_8",
    name: "Siêu Thanh Lập Trình",
    description: "Nộp bài AC cực nhanh 8 lần",
    icon: "🚀",
    category: "SPEED",
    conditionType: "FAST_SOLVE",
    conditionValue: 8,
    points: 220,
    rarity: "EPIC",
    isActive: true
  },
  {
    id: "ACH_SPD_06",
    code: "FAST_10",
    name: "Vua Tốc Độ",
    description: "Nộp bài AC cực nhanh 10 lần",
    icon: "🏎️",
    category: "SPEED",
    conditionType: "FAST_SOLVE",
    conditionValue: 10,
    points: 300,
    rarity: "EPIC",
    isActive: true
  },
  {
    id: "ACH_SPD_07",
    code: "FAST_15",
    name: "Phản Xạ Vô Song",
    description: "Nộp bài AC cực nhanh 15 lần",
    icon: "🦅",
    category: "SPEED",
    conditionType: "FAST_SOLVE",
    conditionValue: 15,
    points: 400,
    rarity: "EPIC",
    isActive: true
  },
  {
    id: "ACH_SPD_08",
    code: "FAST_20",
    name: "Đỉnh Cao Tốc Độ",
    description: "Nộp bài AC cực nhanh 20 lần",
    icon: "☄️",
    category: "SPEED",
    conditionType: "FAST_SOLVE",
    conditionValue: 20,
    points: 500,
    rarity: "LEGENDARY",
    isActive: true
  },
  {
    id: "ACH_SPD_09",
    code: "TIME_LIMIT_PRO",
    name: "Tối Ưu Thời Gian Chạy",
    description: "Bài làm đạt AC với thời gian chạy dưới 10ms",
    icon: "⏱️",
    category: "SPEED",
    conditionType: "FAST_SOLVE",
    conditionValue: 1,
    points: 40,
    rarity: "UNCOMMON",
    isActive: true
  },
  {
    id: "ACH_SPD_10",
    code: "MEM_OPTIMIZER",
    name: "Tiết Kiệm Bộ Nhớ",
    description: "Bài nộp dùng dưới 5MB RAM đạt trọn vẹn điểm",
    icon: "💾",
    category: "SPEED",
    conditionType: "FAST_SOLVE",
    conditionValue: 1,
    points: 40,
    rarity: "UNCOMMON",
    isActive: true
  },

  // 6. ĐỘ CHÍNH XÁC & BẢN LĨNH (ACCURACY - 10)
  {
    id: "ACH_ACC_01",
    code: "ACC_ONE_SHOT_1",
    name: "Một Phát Ăn Ngay",
    description: "Nộp bài đầu tiên là AC ngay không qua lần sửa lỗi nào",
    icon: "🎯",
    category: "ACCURACY",
    conditionType: "AC_COUNT",
    conditionValue: 1,
    points: 30,
    rarity: "COMMON",
    isActive: true
  },
  {
    id: "ACH_ACC_02",
    code: "ACC_ONE_SHOT_3",
    name: "Thiện Xạ Lập Trình",
    description: "3 bài liên tiếp nộp 1 lần là AC ngay",
    icon: "🏹",
    category: "ACCURACY",
    conditionType: "AC_COUNT",
    conditionValue: 3,
    points: 70,
    rarity: "UNCOMMON",
    isActive: true
  },
  {
    id: "ACH_ACC_03",
    code: "ACC_ONE_SHOT_5",
    name: "Trăm Phát Trăm Trúng",
    description: "5 bài liên tiếp nộp 1 lần là AC ngay",
    icon: "🔫",
    category: "ACCURACY",
    conditionType: "AC_COUNT",
    conditionValue: 5,
    points: 120,
    rarity: "RARE",
    isActive: true
  },
  {
    id: "ACH_ACC_04",
    code: "ACC_ONE_SHOT_10",
    name: "Không Tì Vết",
    description: "10 bài nộp đạt AC ngay lần thử đầu tiên",
    icon: "💎",
    category: "ACCURACY",
    conditionType: "AC_COUNT",
    conditionValue: 10,
    points: 250,
    rarity: "EPIC",
    isActive: true
  },
  {
    id: "ACH_ACC_05",
    code: "NO_WA_3",
    name: "Né Bẫy Thành Công",
    description: "Vượt qua 3 bài có test bẫy mà không dính Wrong Answer",
    icon: "🕸️",
    category: "ACCURACY",
    conditionType: "AC_COUNT",
    conditionValue: 3,
    points: 50,
    rarity: "UNCOMMON",
    isActive: true
  },
  {
    id: "ACH_ACC_06",
    code: "NO_TLE_5",
    name: "Khắc Tinh TLE",
    description: "Giải 5 bài tập lớn không bị vượt quá thời gian",
    icon: "⌛",
    category: "ACCURACY",
    conditionType: "AC_COUNT",
    conditionValue: 5,
    points: 60,
    rarity: "UNCOMMON",
    isActive: true
  },
  {
    id: "ACH_ACC_07",
    code: "CLEAN_CODE",
    name: "Code Sạch Chuẩn Mực",
    description: "Hoàn thành bài tập không bị lỗi biên dịch Compile Error",
    icon: "✨",
    category: "ACCURACY",
    conditionType: "AC_COUNT",
    conditionValue: 2,
    points: 30,
    rarity: "COMMON",
    isActive: true
  },
  {
    id: "ACH_ACC_08",
    code: "BUG_HUNTER",
    name: "Thợ Săn Bug",
    description: "Sửa bài từ trạng thái WA/TLE thành AC thành công",
    icon: "🐛",
    category: "ACCURACY",
    conditionType: "AC_COUNT",
    conditionValue: 2,
    points: 40,
    rarity: "COMMON",
    isActive: true
  },
  {
    id: "ACH_ACC_09",
    code: "MASTER_TRAP",
    name: "Phá Bẫy Đại Tài",
    description: "Vượt qua 10 test case hiểm hóc",
    icon: "🕵️",
    category: "ACCURACY",
    conditionType: "AC_COUNT",
    conditionValue: 10,
    points: 150,
    rarity: "RARE",
    isActive: true
  },
  {
    id: "ACH_ACC_10",
    code: "PERFECTIONIST",
    name: "Người Theo Đuổi Hoàn Hảo",
    description: "Tỉ lệ AC trên tổng nộp bài đạt trên 80%",
    icon: "🏅",
    category: "ACCURACY",
    conditionType: "AC_COUNT",
    conditionValue: 20,
    points: 200,
    rarity: "EPIC",
    isActive: true
  },

  // 7. CẦN CÙ & NỖ LỰC (DEDICATION - 15)
  {
    id: "ACH_DED_01",
    code: "SUB_25",
    name: "Nỗ Lực Không Ngừng",
    description: "Đạt mốc 25 lượt nộp bài",
    icon: "🔨",
    category: "DEDICATION",
    conditionType: "SUBMISSION_COUNT",
    conditionValue: 25,
    points: 30,
    rarity: "COMMON",
    isActive: true
  },
  {
    id: "ACH_DED_02",
    code: "SUB_50",
    name: "Miệt Mài Rèn Luyện",
    description: "Đạt mốc 50 lượt nộp bài",
    icon: "📚",
    category: "DEDICATION",
    conditionType: "SUBMISSION_COUNT",
    conditionValue: 50,
    points: 50,
    rarity: "UNCOMMON",
    isActive: true
  },
  {
    id: "ACH_DED_03",
    code: "SUB_75",
    name: "Người Thợ Chăm Chỉ",
    description: "Đạt mốc 75 lượt nộp bài",
    icon: "🛠️",
    category: "DEDICATION",
    conditionType: "SUBMISSION_COUNT",
    conditionValue: 75,
    points: 75,
    rarity: "UNCOMMON",
    isActive: true
  },
  {
    id: "ACH_DED_04",
    code: "SUB_100",
    name: "Trăm Lần Thử Thách",
    description: "Cán mốc 100 lượt nộp bài thử sức",
    icon: "💯",
    category: "DEDICATION",
    conditionType: "SUBMISSION_COUNT",
    conditionValue: 100,
    points: 100,
    rarity: "RARE",
    isActive: true
  },
  {
    id: "ACH_DED_05",
    code: "SUB_150",
    name: "Tinh Thần Thép",
    description: "Đạt mốc 150 lượt nộp bài",
    icon: "🛡️",
    category: "DEDICATION",
    conditionType: "SUBMISSION_COUNT",
    conditionValue: 150,
    points: 150,
    rarity: "RARE",
    isActive: true
  },
  {
    id: "ACH_DED_06",
    code: "SUB_200",
    name: "Ý Chí Bất Diệt",
    description: "Đạt mốc 200 lượt nộp bài",
    icon: "🔥",
    category: "DEDICATION",
    conditionType: "SUBMISSION_COUNT",
    conditionValue: 200,
    points: 200,
    rarity: "RARE",
    isActive: true
  },
  {
    id: "ACH_DED_07",
    code: "SUB_250",
    name: "Khai Phá Tiềm Năng",
    description: "Đạt mốc 250 lượt nộp bài",
    icon: "⛏️",
    category: "DEDICATION",
    conditionType: "SUBMISSION_COUNT",
    conditionValue: 250,
    points: 250,
    rarity: "EPIC",
    isActive: true
  },
  {
    id: "ACH_DED_08",
    code: "SUB_300",
    name: "Ba Trăm Lần Nộp",
    description: "Đạt mốc 300 lượt nộp bài",
    icon: "⚔️",
    category: "DEDICATION",
    conditionType: "SUBMISSION_COUNT",
    conditionValue: 300,
    points: 300,
    rarity: "EPIC",
    isActive: true
  },
  {
    id: "ACH_DED_09",
    code: "SUB_400",
    name: "Chiến Binh Bền Bỉ",
    description: "Đạt mốc 400 lượt nộp bài",
    icon: "🦁",
    category: "DEDICATION",
    conditionType: "SUBMISSION_COUNT",
    conditionValue: 400,
    points: 400,
    rarity: "EPIC",
    isActive: true
  },
  {
    id: "ACH_DED_10",
    code: "SUB_500",
    name: "Nửa Ngàn Lần Cố Gắng",
    description: "Cán mốc 500 lượt nộp bài đầy ấn tượng",
    icon: "🌟",
    category: "DEDICATION",
    conditionType: "SUBMISSION_COUNT",
    conditionValue: 500,
    points: 500,
    rarity: "LEGENDARY",
    isActive: true
  },
  {
    id: "ACH_DED_11",
    code: "SUB_600",
    name: "Không Ngại Khó Khăn",
    description: "Đạt mốc 600 lượt nộp bài",
    icon: "🏔️",
    category: "DEDICATION",
    conditionType: "SUBMISSION_COUNT",
    conditionValue: 600,
    points: 600,
    rarity: "LEGENDARY",
    isActive: true
  },
  {
    id: "ACH_DED_12",
    code: "SUB_700",
    name: "Bàn Phím Rực Lửa",
    description: "Đạt mốc 700 lượt nộp bài",
    icon: "💥",
    category: "DEDICATION",
    conditionType: "SUBMISSION_COUNT",
    conditionValue: 700,
    points: 700,
    rarity: "LEGENDARY",
    isActive: true
  },
  {
    id: "ACH_DED_13",
    code: "SUB_800",
    name: "Chiến Tích Vang Lừng",
    description: "Đạt mốc 800 lượt nộp bài",
    icon: "🏰",
    category: "DEDICATION",
    conditionType: "SUBMISSION_COUNT",
    conditionValue: 800,
    points: 800,
    rarity: "LEGENDARY",
    isActive: true
  },
  {
    id: "ACH_DED_14",
    code: "SUB_900",
    name: "Tiệm Cận Ngàn Lần",
    description: "Đạt mốc 900 lượt nộp bài",
    icon: "🪐",
    category: "DEDICATION",
    conditionType: "SUBMISSION_COUNT",
    conditionValue: 900,
    points: 900,
    rarity: "LEGENDARY",
    isActive: true
  },
  {
    id: "ACH_DED_15",
    code: "SUB_1000",
    name: "Huyền Thoại 1000 Lần Nộp",
    description: "Cán mốc vĩ đại 1000 lượt nộp bài!",
    icon: "🌌",
    category: "DEDICATION",
    conditionType: "SUBMISSION_COUNT",
    conditionValue: 1000,
    points: 1500,
    rarity: "LEGENDARY",
    isActive: true
  },

  // 8. THÀNH TỰU ĐẶC BIỆT (SPECIAL - 8)
  {
    id: "ACH_SPE_01",
    code: "NIGHT_OWL",
    name: "Cú Đêm Lập Trình",
    description: "Nộp bài và đạt AC vào khung giờ từ 22h đến 6h sáng",
    icon: "🦉",
    category: "SPECIAL",
    conditionType: "CUSTOM",
    conditionValue: 1,
    points: 50,
    rarity: "RARE",
    isActive: true
  },
  {
    id: "ACH_SPE_02",
    code: "EARLY_BIRD",
    name: "Chú Chim Sớm",
    description: "Nộp bài giải bài thành công trước 7h sáng",
    icon: "🌅",
    category: "SPECIAL",
    conditionType: "CUSTOM",
    conditionValue: 1,
    points: 50,
    rarity: "RARE",
    isActive: true
  },
  {
    id: "ACH_SPE_03",
    code: "COMEBACK_KID",
    name: "Cú Lội Ngược Dòng",
    description: "Đạt AC sau hơn 5 lần nộp bài thất bại liên tiếp",
    icon: "🔄",
    category: "SPECIAL",
    conditionType: "CUSTOM",
    conditionValue: 1,
    points: 60,
    rarity: "RARE",
    isActive: true
  },
  {
    id: "ACH_SPE_04",
    code: "CUSTOM_RUNNER",
    name: "Nhà Thử Nghiệm",
    description: "Sử dụng tính năng Chạy thử (Custom Input) hơn 10 lần",
    icon: "🧪",
    category: "SPECIAL",
    conditionType: "CUSTOM",
    conditionValue: 10,
    points: 30,
    rarity: "COMMON",
    isActive: true
  },
  {
    id: "ACH_SPE_05",
    code: "SUNDAY_WARRIOR",
    name: "Chiến Binh Cuối Tuần",
    description: "Chăm chỉ giải bài vào ngày Thứ 7 hoặc Chủ Nhật",
    icon: "🏖️",
    category: "SPECIAL",
    conditionType: "CUSTOM",
    conditionValue: 1,
    points: 40,
    rarity: "UNCOMMON",
    isActive: true
  },
  {
    id: "ACH_SPE_06",
    code: "DIFF_CONQUEROR",
    name: "Thử Thách Khó Nhằn",
    description: "Giải bài toán có độ khó 'Khó' thành công",
    icon: "🧗",
    category: "SPECIAL",
    conditionType: "AC_COUNT",
    conditionValue: 1,
    points: 80,
    rarity: "RARE",
    isActive: true
  },
  {
    id: "ACH_SPE_07",
    code: "TRIPLE_DIFF",
    name: "Tam Trận Khó",
    description: "Chinh phục 3 bài tập độ khó 'Khó'",
    icon: "🐲",
    category: "SPECIAL",
    conditionType: "AC_COUNT",
    conditionValue: 3,
    points: 150,
    rarity: "EPIC",
    isActive: true
  },
  {
    id: "ACH_SPE_08",
    code: "LUCKY_SEVEN",
    name: "Con Số May Mắn",
    description: "Đạt AC đúng vào lần nộp thứ 7 của một bài",
    icon: "🍀",
    category: "SPECIAL",
    conditionType: "CUSTOM",
    conditionValue: 1,
    points: 77,
    rarity: "RARE",
    isActive: true
  },

  // 9. ĐỈNH CAO LẬP TRÌNH (MASTERY - 7)
  {
    id: "ACH_MAS_01",
    code: "ALGO_MASTER",
    name: "Bậc Thầy Thuật Toán",
    description: "Đạt trên 500 điểm tích lũy thành tích",
    icon: "🔮",
    category: "MASTERY",
    conditionType: "AC_COUNT",
    conditionValue: 50,
    points: 200,
    rarity: "EPIC",
    isActive: true
  },
  {
    id: "ACH_MAS_02",
    code: "GRANDMASTER",
    name: "Đại Sư C++ Trường Học",
    description: "Đạt trên 1000 điểm tích lũy và giải hơn 80 bài",
    icon: "👑",
    category: "MASTERY",
    conditionType: "AC_COUNT",
    conditionValue: 80,
    points: 500,
    rarity: "LEGENDARY",
    isActive: true
  },
  {
    id: "ACH_MAS_03",
    code: "PROFESSOR",
    name: "Giáo Sư Phòng Máy",
    description: "Hoàn thành hơn 10 kỳ thi và trên 100 bài AC",
    icon: "🎓",
    category: "MASTERY",
    conditionType: "AC_COUNT",
    conditionValue: 100,
    points: 600,
    rarity: "LEGENDARY",
    isActive: true
  },
  {
    id: "ACH_MAS_04",
    code: "HALL_OF_FAME",
    name: "Ngôi Đền Danh Vọng",
    description: "Sở hữu hơn 30 danh hiệu thành tựu khác nhau",
    icon: "🏛️",
    category: "MASTERY",
    conditionType: "AC_COUNT",
    conditionValue: 30,
    points: 400,
    rarity: "LEGENDARY",
    isActive: true
  },
  {
    id: "ACH_MAS_05",
    code: "UNSTOPPABLE",
    name: "Chiến Thần Không Thể Cản Phá",
    description: "Đạt chuỗi AC và streak trên 15 ngày",
    icon: "⚡",
    category: "MASTERY",
    conditionType: "STREAK",
    conditionValue: 15,
    points: 350,
    rarity: "EPIC",
    isActive: true
  },
  {
    id: "ACH_MAS_06",
    code: "ALL_ROUNDER",
    name: "Toàn Năng Xuất Chúng",
    description: "Giải đủ bài ở mọi mức độ: Dễ, Trung bình và Khó",
    icon: "⭐",
    category: "MASTERY",
    conditionType: "AC_COUNT",
    conditionValue: 20,
    points: 250,
    rarity: "EPIC",
    isActive: true
  },
  {
    id: "ACH_MAS_07",
    code: "LEGEND_OF_SCHOOL",
    name: "Huyền Thoại Trường Học",
    description: "Đạt thành tích cao nhất được vinh danh toàn trường",
    icon: "🏆",
    category: "MASTERY",
    conditionType: "AC_COUNT",
    conditionValue: 120,
    points: 1000,
    rarity: "LEGENDARY",
    isActive: true
  }
];

// Default School Rewards (Phần thưởng thực tế)
const DEFAULT_REWARDS = [
  {
    id: "RWD_01",
    name: "Ly Nước Ngọt Mát Lạnh",
    description: "Đổi 1 ly nước ngọt tự chọn tại căng tin trường học",
    icon: "🥤",
    pointsRequired: 150,
    stock: 50,
    isActive: true
  },
  {
    id: "RWD_02",
    name: "Ly Trà Sữa Trân Châu",
    description: "1 ly trà sữa thơm ngon nạp năng lượng sau giờ lập trình",
    icon: "🧋",
    pointsRequired: 300,
    stock: 20,
    isActive: true
  },
  {
    id: "RWD_03",
    name: "Bịch Bánh Snack Giòn Rụm",
    description: "1 bịch bánh snack thơm ngon cho giờ giải lao",
    icon: "🍪",
    pointsRequired: 100,
    stock: 60,
    isActive: true
  },
  {
    id: "RWD_04",
    name: "Thanh Chocolate Năng Lượng",
    description: "Thanh chocolate giúp tỉnh táo tư duy thuật toán",
    icon: "🍫",
    pointsRequired: 120,
    stock: 40,
    isActive: true
  },
  {
    id: "RWD_05",
    name: "Cây Bút Bi Chuyên Dụng",
    description: "Cây bút bi mực xanh cao cấp ghi chép bài học",
    icon: "🖊️",
    pointsRequired: 80,
    stock: 100,
    isActive: true
  },
  {
    id: "RWD_06",
    name: "Cuốn Tập Học Sinh 96 Trang",
    description: "Tập vở ô ly dày dặn cho học kỳ mới",
    icon: "📚",
    pointsRequired: 90,
    stock: 80,
    isActive: true
  },
  {
    id: "RWD_07",
    name: "Vé Miễn Trực Nhật 1 Buổi",
    description: "Đặc quyền miễn trực nhật phòng máy hoặc lớp học 1 buổi",
    icon: "🎫",
    pointsRequired: 250,
    stock: 15,
    isActive: true
  },
  {
    id: "RWD_08",
    name: "Huy Hiệu Ngôi Sao Lập Trình",
    description: "Huy hiệu kim loại cài áo vinh danh lập trình viên xuất sắc",
    icon: "⭐",
    pointsRequired: 200,
    stock: 30,
    isActive: true
  },
  {
    id: "RWD_09",
    name: "Balo Học Sinh Năng Động",
    description: "Balo vải cao cấp chống nước in logo trường học",
    icon: "🎒",
    pointsRequired: 800,
    stock: 5,
    isActive: true
  },
  {
    id: "RWD_10",
    name: "Tràng Pháo Tay Toàn Trường",
    description: "Được tuyên dương và nhận tràng pháo tay trước toàn thể lớp",
    icon: "👏",
    pointsRequired: 50,
    stock: 999,
    isActive: true
  }
];

const DEFAULT_ACHIEVEMENT_BY_ID = new Map(DEFAULT_ACHIEVEMENTS.map(a => [a.id, a]));

function isAcceptedStatus(status) {
  return status === 'AC' || status === 'Accepted';
}

function normalizeDifficultyTier(difficulty) {
  const raw = String(difficulty || '').trim().toLowerCase();
  if (!raw) return 'unknown';
  if (raw.includes('khó') || raw.includes('hard') || raw.includes('nâng cao')) return 'hard';
  if (raw.includes('trung bình') || raw.includes('medium')) return 'medium';
  if (raw.includes('dễ') || raw.includes('cơ bản') || raw.includes('easy')) return 'easy';
  return 'unknown';
}

function getDateParts(ts, tzOffsetMinutes = null) {
  const ms = typeof ts === 'number' ? ts : Date.parse(ts);
  if (!Number.isFinite(ms)) return null;
  if (typeof tzOffsetMinutes === 'number' && Number.isFinite(tzOffsetMinutes)) {
    const shifted = new Date(ms + tzOffsetMinutes * 60 * 1000);
    return {
      dayIndex: Math.floor(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()) / 86400000),
      hour: shifted.getUTCHours(),
      dayOfWeek: shifted.getUTCDay(),
      ms
    };
  }
  const d = new Date(ms);
  return {
    dayIndex: Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000),
    hour: d.getHours(),
    dayOfWeek: d.getDay(),
    ms
  };
}

function computeActivityStreak(submissions = [], options = {}) {
  const tzOffsetMinutes = options.tzOffsetMinutes ?? null;
  const daySet = new Set();
  for (const s of submissions) {
    const parts = getDateParts(s?.submittedAt || s?.createdAt, tzOffsetMinutes);
    if (parts) daySet.add(parts.dayIndex);
  }
  if (daySet.size === 0) {
    return { currentStreak: 0, maxStreak: 0, activeDays: 0 };
  }

  const days = Array.from(daySet).sort((a, b) => a - b);
  let maxStreak = 1;
  let run = 1;
  for (let i = 1; i < days.length; i++) {
    if (days[i] === days[i - 1] + 1) {
      run += 1;
      if (run > maxStreak) maxStreak = run;
    } else {
      run = 1;
    }
  }

  const nowParts = getDateParts(options.now ?? Date.now(), tzOffsetMinutes);
  const todayIdx = nowParts ? nowParts.dayIndex : days[days.length - 1];
  const lastDay = days[days.length - 1];
  let currentStreak = 0;
  if (lastDay >= todayIdx - 1) {
    currentStreak = 1;
    for (let i = days.length - 2; i >= 0; i--) {
      if (days[i] === days[i + 1] - 1) {
        currentStreak += 1;
      } else {
        break;
      }
    }
  }

  return { currentStreak, maxStreak, activeDays: days.length };
}

function buildStudentAchievementMetrics({
  user = null,
  submissions = [],
  problemsById = new Map(),
  contestsById = new Map(),
  problemOpenMap = new Map(),
  attendedContestIds = [],
  contestResults = [],
  now = Date.now(),
  tzOffsetMinutes = null
} = {}) {
  const sortedSubs = submissions
    .map((sub, idx) => {
      const ms = Date.parse(sub?.submittedAt || sub?.createdAt || '');
      return { sub, idx, ms: Number.isFinite(ms) ? ms : idx };
    })
    .sort((a, b) => (a.ms - b.ms) || (a.idx - b.idx))
    .map(item => item.sub);

  const acSubmissions = [];
  const solvedProblemIds = new Set();
  const subsByProblem = new Map();
  const participatedContestIds = new Set(
    Array.isArray(attendedContestIds) ? attendedContestIds.filter(Boolean) : []
  );

  let maxPassedTests = 0;
  let totalAcPassedTests = 0;
  let hasFastExecMs = false;
  let hasLowMemoryMb = false;
  let hasNightOwl = false;
  let hasEarlyBird = false;
  let hasWeekendAc = false;
  let hasComebackKid = false;
  let consecutiveFailures = 0;

  for (const s of sortedSubs) {
    if (!s) continue;
    if (s.contestId) participatedContestIds.add(s.contestId);
    if (s.problemId) {
      if (!subsByProblem.has(s.problemId)) subsByProblem.set(s.problemId, []);
      subsByProblem.get(s.problemId).push(s);
    }

    const accepted = isAcceptedStatus(s.status);
    if (accepted) {
      acSubmissions.push(s);
      if (s.problemId) solvedProblemIds.add(s.problemId);
      const passed = Number(s.passedTests) || 0;
      if (passed > maxPassedTests) maxPassedTests = passed;
      totalAcPassedTests += passed;
      if (consecutiveFailures >= 5) hasComebackKid = true;
      consecutiveFailures = 0;

      if (s.executionTime !== null && s.executionTime !== undefined && s.executionTime !== '') {
        const execMs = Number(s.executionTime);
        if (Number.isFinite(execMs) && execMs >= 0 && execMs < 10) {
          hasFastExecMs = true;
        }
      }
      if (s.memoryUsed !== null && s.memoryUsed !== undefined && s.memoryUsed !== '') {
        const memMb = Number(s.memoryUsed);
        if (Number.isFinite(memMb) && memMb >= 0 && memMb < 5) {
          hasLowMemoryMb = true;
        }
      }

      const parts = getDateParts(s.submittedAt || s.createdAt, tzOffsetMinutes);
      if (parts) {
        if (parts.hour >= 22 || parts.hour < 6) hasNightOwl = true;
        if (parts.hour < 7) hasEarlyBird = true;
        if (parts.dayOfWeek === 0 || parts.dayOfWeek === 6) hasWeekendAc = true;
      }
    } else {
      consecutiveFailures += 1;
    }
  }

  let easySolvedCount = 0;
  let mediumSolvedCount = 0;
  let hardSolvedCount = 0;
  for (const pid of solvedProblemIds) {
    const prob = problemsById instanceof Map ? problemsById.get(pid) : problemsById?.[pid];
    const tier = normalizeDifficultyTier(prob?.difficulty);
    if (tier === 'easy') easySolvedCount += 1;
    else if (tier === 'medium') mediumSolvedCount += 1;
    else if (tier === 'hard') hardSolvedCount += 1;
  }

  let oneShotProblemCount = 0;
  let maxConsecutiveOneShot = 0;
  let currentOneShotRun = 0;
  let noWaSolvedCount = 0;
  let noTleSolvedCount = 0;
  let noCeSolvedCount = 0;
  let bugHunterSolvedCount = 0;
  let fastSolveCount = 0;
  let hasLuckySeven = false;

  for (const [pid, pSubs] of subsByProblem.entries()) {
    const firstAcIdx = pSubs.findIndex(s => isAcceptedStatus(s.status));
    const isSolved = firstAcIdx !== -1;
    if (pSubs.length >= 7 && isAcceptedStatus(pSubs[6]?.status)) {
      hasLuckySeven = true;
    }

    if (!isSolved) {
      currentOneShotRun = 0;
      continue;
    }

    if (firstAcIdx === 0) {
      oneShotProblemCount += 1;
      currentOneShotRun += 1;
      if (currentOneShotRun > maxConsecutiveOneShot) maxConsecutiveOneShot = currentOneShotRun;
    } else {
      currentOneShotRun = 0;
      bugHunterSolvedCount += 1;
    }

    if (!pSubs.some(s => s.status === 'WA' || s.status === 'Wrong Answer')) noWaSolvedCount += 1;
    if (!pSubs.some(s => s.status === 'TLE' || s.status === 'Time Limit Exceeded')) noTleSolvedCount += 1;
    if (!pSubs.some(s => s.status === 'CE' || s.status === 'Compile Error')) noCeSolvedCount += 1;

    const firstAcSub = pSubs[firstAcIdx];
    const acMs = Date.parse(firstAcSub?.submittedAt || firstAcSub?.createdAt || '');
    if (Number.isFinite(acMs)) {
      const openedRaw = problemOpenMap instanceof Map ? problemOpenMap.get(pid) : problemOpenMap?.[pid];
      const openedMs = openedRaw ? Date.parse(openedRaw) : NaN;
      const contestObj = firstAcSub?.contestId
        ? (contestsById instanceof Map ? contestsById.get(firstAcSub.contestId) : contestsById?.[firstAcSub.contestId])
        : null;
      const contestStartMs = contestObj?.startTime ? Date.parse(contestObj.startTime) : NaN;
      const firstSubMs = Date.parse(pSubs[0]?.submittedAt || pSubs[0]?.createdAt || '');

      const fastFromOpen = Number.isFinite(openedMs) && acMs >= openedMs && (acMs - openedMs) <= 300000;
      const fastFromContest = Number.isFinite(contestStartMs) && acMs >= contestStartMs && (acMs - contestStartMs) <= 300000;
      const fastFromRetry = pSubs.length >= 2 && Number.isFinite(firstSubMs) && acMs >= firstSubMs && (acMs - firstSubMs) <= 300000;
      if (fastFromOpen || fastFromContest || fastFromRetry) {
        fastSolveCount += 1;
      }
    }
  }

  let perfectContestCount = 0;
  let bestEndedRank = null;
  for (const cr of Array.isArray(contestResults) ? contestResults : []) {
    if (!cr || (Number(cr.totalSubmissions) || 0) <= 0) continue;
    if (Number(cr.maxScore) > 0 && Number(cr.score) >= Number(cr.maxScore)) {
      perfectContestCount += 1;
    }
    if (cr.isEnded && Number.isFinite(Number(cr.rank)) && Number(cr.rank) >= 1) {
      const r = Number(cr.rank);
      if (bestEndedRank === null || r < bestEndedRank) bestEndedRank = r;
    }
  }

  const streakInfo = computeActivityStreak(sortedSubs, { now, tzOffsetMinutes });
  const totalSubmissions = sortedSubs.length;

  return {
    totalSubmissions,
    acSubmissionsCount: acSubmissions.length,
    solvedCount: solvedProblemIds.size,
    participatedContestCount: participatedContestIds.size,
    easySolvedCount,
    mediumSolvedCount,
    hardSolvedCount,
    oneShotProblemCount,
    maxConsecutiveOneShot,
    noWaSolvedCount,
    noTleSolvedCount,
    noCeSolvedCount,
    bugHunterSolvedCount,
    maxPassedTests,
    totalAcPassedTests,
    acRate: totalSubmissions > 0 ? acSubmissions.length / totalSubmissions : 0,
    perfectContestCount,
    bestEndedRank,
    fastSolveCount,
    hasFastExecMs,
    hasLowMemoryMb,
    hasNightOwl,
    hasEarlyBird,
    hasWeekendAc,
    hasComebackKid,
    hasLuckySeven,
    streakInfo,
    effectiveStreak: Math.max(Number(user?.streak) || 0, streakInfo.maxStreak),
    customRunCount: Number(user?.customRunCount) || 0
  };
}

function evaluateAchievement(ach, metrics, context = {}) {
  if (!ach || ach.isActive === false) return false;
  const targetVal = Number(ach.conditionValue) || 1;
  const points = Number(context.currentPoints ?? 0) || 0;
  const earnedCount = Number(context.earnedCount ?? 0) || 0;
  const code = String(ach.code || '');

  switch (ach.conditionType) {
    case 'FIRST_SUBMISSION':
      return metrics.totalSubmissions >= 1;
    case 'FIRST_AC':
      return metrics.acSubmissionsCount >= 1;
    case 'SUBMISSION_COUNT':
      return metrics.totalSubmissions >= targetVal;
    case 'SOLVE_COUNT':
      return metrics.solvedCount >= targetVal;
    case 'AC_COUNT': {
      switch (code) {
        case 'ACC_ONE_SHOT_1':
          return metrics.oneShotProblemCount >= targetVal;
        case 'ACC_ONE_SHOT_3':
        case 'ACC_ONE_SHOT_5':
          return metrics.maxConsecutiveOneShot >= targetVal;
        case 'ACC_ONE_SHOT_10':
          return metrics.oneShotProblemCount >= targetVal;
        case 'NO_WA_3':
          return metrics.noWaSolvedCount >= targetVal;
        case 'NO_TLE_5':
          return metrics.noTleSolvedCount >= targetVal;
        case 'CLEAN_CODE':
          return metrics.noCeSolvedCount >= targetVal;
        case 'BUG_HUNTER':
          return metrics.bugHunterSolvedCount >= targetVal;
        case 'MASTER_TRAP':
          return metrics.maxPassedTests >= targetVal || metrics.totalAcPassedTests >= targetVal;
        case 'PERFECTIONIST':
          return metrics.totalSubmissions >= 5 && metrics.acRate >= 0.8;
        case 'DIFF_CONQUEROR':
        case 'TRIPLE_DIFF':
          return metrics.hardSolvedCount >= targetVal;
        case 'ALL_ROUNDER':
          return (
            metrics.solvedCount >= targetVal &&
            metrics.easySolvedCount >= 1 &&
            metrics.mediumSolvedCount >= 1 &&
            metrics.hardSolvedCount >= 1
          );
        case 'ALGO_MASTER':
          return points >= 500 || metrics.solvedCount >= targetVal;
        case 'GRANDMASTER':
          return points >= 1000 && metrics.solvedCount >= targetVal;
        case 'PROFESSOR':
          return metrics.participatedContestCount >= 10 && metrics.solvedCount >= targetVal;
        case 'HALL_OF_FAME':
          return earnedCount >= targetVal;
        default:
          if (DEFAULT_ACHIEVEMENT_BY_ID.has(ach.id) || code.startsWith('SOLVE_')) {
            return metrics.solvedCount >= targetVal;
          }
          return metrics.acSubmissionsCount >= targetVal;
      }
    }
    case 'CONTEST_COUNT':
      if (code === 'CONTEST_TOP2') {
        return metrics.bestEndedRank !== null && metrics.bestEndedRank <= 2;
      }
      if (code === 'CONTEST_TOP3') {
        return metrics.bestEndedRank !== null && metrics.bestEndedRank <= 3;
      }
      return metrics.participatedContestCount >= targetVal;
    case 'PERFECT_SCORE':
      if (code === 'CONTEST_TOP1') {
        return metrics.bestEndedRank === 1;
      }
      return metrics.perfectContestCount >= targetVal;
    case 'STREAK':
      return metrics.effectiveStreak >= targetVal;
    case 'FAST_SOLVE':
      if (code === 'TIME_LIMIT_PRO') return metrics.hasFastExecMs;
      if (code === 'MEM_OPTIMIZER') return metrics.hasLowMemoryMb;
      return metrics.fastSolveCount >= targetVal;
    case 'CUSTOM':
      switch (code) {
        case 'NIGHT_OWL':
          return metrics.hasNightOwl;
        case 'EARLY_BIRD':
          return metrics.hasEarlyBird;
        case 'COMEBACK_KID':
          return metrics.hasComebackKid;
        case 'CUSTOM_RUNNER':
          return metrics.customRunCount >= targetVal;
        case 'SUNDAY_WARRIOR':
          return metrics.hasWeekendAc;
        case 'LUCKY_SEVEN':
          return metrics.hasLuckySeven;
        default:
          return false;
      }
    case 'POINTS':
      return points >= targetVal;
    default:
      return false;
  }
}

function evaluateStudentAchievements({
  achievements = [],
  existingAwardIds = new Set(),
  user = null,
  ...metricsInput
} = {}) {
  const metrics = buildStudentAchievementMetrics({ user, ...metricsInput });
  const earnedSet = new Set(existingAwardIds);
  let currentPoints = Number(user?.points) || 0;
  const toAward = [];

  for (let pass = 0; pass < 3; pass++) {
    let passCount = 0;
    for (const ach of achievements) {
      if (!ach || ach.isActive === false) continue;
      if (earnedSet.has(ach.id)) continue;
      if (evaluateAchievement(ach, metrics, { currentPoints, earnedCount: earnedSet.size })) {
        earnedSet.add(ach.id);
        currentPoints += Number(ach.points) || 0;
        toAward.push(ach);
        passCount += 1;
      }
    }
    if (passCount === 0) break;
  }

  return { toAward, metrics };
}

module.exports = {
  DEFAULT_ACHIEVEMENTS,
  DEFAULT_ACHIEVEMENT_BY_ID,
  DEFAULT_REWARDS,
  isAcceptedStatus,
  computeActivityStreak,
  buildStudentAchievementMetrics,
  evaluateAchievement,
  evaluateStudentAchievements
};
