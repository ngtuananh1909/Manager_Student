-- ============================================================================
-- ChauCaoJudge LAN — SQLite Database Schema (Zero-Config Embedded)
-- ============================================================================

-- 1. Classes (Lớp học)
CREATE TABLE IF NOT EXISTS classes (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    grade INTEGER,
    teacher TEXT DEFAULT 'Giáo viên',
    join_code TEXT UNIQUE,
    created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_classes_grade ON classes(grade);

-- 2. Users (Tài khoản người dùng: Giáo viên & Học sinh)
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    streak INTEGER DEFAULT 1,
    is_locked INTEGER DEFAULT 0,
    must_change_password INTEGER DEFAULT 0,
    contest_rating INTEGER DEFAULT 1200,
    rating_history TEXT DEFAULT '[]',
    points INTEGER DEFAULT 0,
    arena_wins INTEGER DEFAULT 0,
    arena_losses INTEGER DEFAULT 0,
    arena_draws INTEGER DEFAULT 0,
    device_hardware_hash TEXT,
    device_os_hash TEXT,
    device_registered_at TEXT,
    device_unreliable INTEGER DEFAULT 0,
    sbd TEXT,
    room TEXT,
    computer_number TEXT,
    created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- 3. Student Enrollments (Quan hệ N:N Học sinh <-> Lớp học)
CREATE TABLE IF NOT EXISTS student_enrollments (
    student_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    class_id TEXT REFERENCES classes(id) ON DELETE CASCADE,
    enrolled_at TEXT DEFAULT (datetime('now')),
    PRIMARY KEY (student_id, class_id)
);
CREATE INDEX IF NOT EXISTS idx_enrollments_student ON student_enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_class ON student_enrollments(class_id);

-- 4. Problems (Ngân hàng Bài tập)
CREATE TABLE IF NOT EXISTS problems (
    id TEXT PRIMARY KEY,
    code TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    difficulty TEXT DEFAULT 'Trung bình',
    points NUMERIC DEFAULT 100,
    time_limit INTEGER DEFAULT 1000,
    memory_limit INTEGER DEFAULT 256,
    category TEXT DEFAULT 'C++11',
    description TEXT DEFAULT '',
    statement TEXT DEFAULT '',
    statement_html TEXT DEFAULT '',
    sample_code TEXT DEFAULT '',
    pdf_url TEXT DEFAULT '',
    pdf_file_name TEXT DEFAULT '',
    samples TEXT DEFAULT '[]',
    test_count INTEGER DEFAULT 0,
    skills TEXT DEFAULT '[]',
    role TEXT DEFAULT 'practice',
    review_status TEXT DEFAULT 'needs_admin_review',
    lesson_id TEXT DEFAULT '',
    stage_id TEXT DEFAULT '',
    loai_bai TEXT DEFAULT NULL,
    bai_goc_id TEXT REFERENCES problems(id) ON DELETE SET NULL,
    code_loi TEXT DEFAULT NULL,
    gioi_han_phut INTEGER DEFAULT NULL,
    thoi_gian_toi_thieu_giay INTEGER DEFAULT 60,
    min_token_hash INTEGER DEFAULT NULL,
    topic_id TEXT DEFAULT NULL,
    created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_problems_code ON problems(code);

-- 5. Test Cases (Metadata Testcase)
CREATE TABLE IF NOT EXISTS test_cases (
    id TEXT PRIMARY KEY,
    problem_id TEXT REFERENCES problems(id) ON DELETE CASCADE,
    test_index INTEGER NOT NULL,
    name TEXT DEFAULT '',
    score NUMERIC NOT NULL DEFAULT 0,
    is_sample INTEGER DEFAULT 0,
    is_trap INTEGER DEFAULT 0,
    input_path TEXT NOT NULL,
    output_path TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_testcases_prob ON test_cases(problem_id, test_index);

-- 6. Contests (Kỳ thi)
CREATE TABLE IF NOT EXISTS contests (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    mode TEXT DEFAULT 'offline',
    scope_type TEXT NOT NULL DEFAULT 'ALL',
    total_score NUMERIC DEFAULT 100,
    memory_limit INTEGER DEFAULT 256,
    category TEXT DEFAULT 'regular',
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    duration_minutes INTEGER DEFAULT 45,
    status TEXT DEFAULT 'running',
    grading_mode TEXT DEFAULT 'direct',
    freeze_scoreboard_minutes INTEGER DEFAULT 15,
    pin_code TEXT DEFAULT '',
    hide_test_details_for_students INTEGER DEFAULT 1,
    require_freopen INTEGER DEFAULT 0,
    allow_reopen INTEGER DEFAULT 1,
    io_mode TEXT DEFAULT 'stdin',
    scoring_mode TEXT DEFAULT 'LIVE_BEST',
    ip_whitelist TEXT DEFAULT '',
    anti_cheat TEXT DEFAULT '{"preventTabSwitch": true, "maxTabViolations": 3, "preventCopyPaste": false}',
    pdf_url TEXT DEFAULT '',
    pdf_file_name TEXT DEFAULT '',
    statement_html TEXT DEFAULT '',
    ratings_calculated INTEGER DEFAULT 0,
    ratings_calculated_at TEXT,
    created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_contests_status ON contests(status);
CREATE INDEX IF NOT EXISTS idx_contests_time ON contests(start_time, end_time);

-- 7. Contest Targets (Phạm vi thi: Khối, Lớp, hoặc Học sinh cụ thể)
CREATE TABLE IF NOT EXISTS contest_targets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    contest_id TEXT REFERENCES contests(id) ON DELETE CASCADE,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_contest_targets ON contest_targets(contest_id, target_type);

-- 8. Contest Problems (Bài tập thuộc Kỳ thi N:N)
CREATE TABLE IF NOT EXISTS contest_problems (
    contest_id TEXT REFERENCES contests(id) ON DELETE CASCADE,
    problem_id TEXT REFERENCES problems(id) ON DELETE CASCADE,
    order_index INTEGER DEFAULT 1,
    score_weight NUMERIC DEFAULT 100,
    PRIMARY KEY (contest_id, problem_id)
);
CREATE INDEX IF NOT EXISTS idx_contest_problems_contest ON contest_problems(contest_id, order_index);

-- 9. Submissions (Bài nộp)
CREATE TABLE IF NOT EXISTS submissions (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    problem_id TEXT REFERENCES problems(id) ON DELETE CASCADE,
    contest_id TEXT REFERENCES contests(id) ON DELETE SET NULL,
    code TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'QUEUED',
    score NUMERIC DEFAULT 0,
    passed_tests INTEGER DEFAULT 0,
    total_tests INTEGER DEFAULT 0,
    execution_time INTEGER DEFAULT 0,
    memory_used NUMERIC DEFAULT 0,
    compile_error TEXT DEFAULT NULL,
    is_virtual INTEGER DEFAULT 0,
    participation_type TEXT DEFAULT 'REAL',
    virtual_session_id TEXT DEFAULT NULL,
    topic_id TEXT DEFAULT NULL,
    loai_bai TEXT DEFAULT NULL,
    so_lan_nop INTEGER DEFAULT 1,
    thoi_gian_den_ac INTEGER DEFAULT NULL,
    muc_goi_y_da_dung INTEGER DEFAULT 0,
    code_hash TEXT DEFAULT NULL,
    code_hash_raw TEXT DEFAULT NULL,
    submitted_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_submissions_user_prob ON submissions(user_id, problem_id);
CREATE INDEX IF NOT EXISTS idx_submissions_contest ON submissions(contest_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_submissions_status ON submissions(status);
CREATE INDEX IF NOT EXISTS idx_submissions_code_hash ON submissions(problem_id, code_hash);

-- 10. Submission Details (Chi tiết kết quả từng Testcase)
CREATE TABLE IF NOT EXISTS submission_details (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    submission_id TEXT REFERENCES submissions(id) ON DELETE CASCADE,
    test_index INTEGER NOT NULL,
    name TEXT DEFAULT '',
    status TEXT NOT NULL,
    time INTEGER DEFAULT 0,
    memory NUMERIC DEFAULT 0,
    score_earned NUMERIC DEFAULT 0,
    message TEXT DEFAULT NULL
);
CREATE INDEX IF NOT EXISTS idx_sub_details_sub ON submission_details(submission_id, test_index);

-- 11. Contest Attendance (Điểm danh phòng thi & Giám sát)
CREATE TABLE IF NOT EXISTS contest_attendance (
    contest_id TEXT REFERENCES contests(id) ON DELETE CASCADE,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    status TEXT DEFAULT 'active',
    extra_minutes INTEGER DEFAULT 0,
    reopened INTEGER DEFAULT 0,
    joined_at TEXT DEFAULT (datetime('now')),
    PRIMARY KEY (contest_id, user_id)
);

-- 12. Virtual Sessions (Thi thử ảo)
CREATE TABLE IF NOT EXISTS virtual_sessions (
    id TEXT PRIMARY KEY,
    contest_id TEXT REFERENCES contests(id) ON DELETE CASCADE,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    status TEXT DEFAULT 'running',
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    duration_minutes INTEGER DEFAULT 45,
    created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_virtual_sessions_user ON virtual_sessions(user_id, contest_id);

-- 13. Gamification: Achievements, Badges, Rewards
CREATE TABLE IF NOT EXISTS achievements (
    id TEXT PRIMARY KEY,
    code TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    icon TEXT DEFAULT 'Award',
    category TEXT DEFAULT 'general',
    points INTEGER DEFAULT 10,
    created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS student_achievements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    achievement_id TEXT REFERENCES achievements(id) ON DELETE CASCADE,
    unlocked_at TEXT DEFAULT (datetime('now')),
    UNIQUE (user_id, achievement_id)
);

CREATE TABLE IF NOT EXISTS rewards (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT DEFAULT '',
    points_cost INTEGER DEFAULT 100,
    icon TEXT DEFAULT 'Gift',
    created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS reward_redemptions (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    reward_id TEXT REFERENCES rewards(id) ON DELETE CASCADE,
    redeemed_at TEXT DEFAULT (datetime('now'))
);

-- 14. Settings (Cấu hình hệ thống Key-Value)
CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT,
    updated_at TEXT DEFAULT (datetime('now'))
);

-- 15. Roadmap Curriculum: Stages, Lessons, Skills, Read Progress
CREATE TABLE IF NOT EXISTS roadmap_skills (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    stage_id TEXT NOT NULL,
    week_introduced INTEGER DEFAULT 1,
    description TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS roadmap_stages (
    id TEXT PRIMARY KEY,
    stage_order INTEGER NOT NULL,
    title TEXT NOT NULL,
    week_range TEXT DEFAULT '',
    month_range TEXT DEFAULT '',
    goal TEXT DEFAULT '',
    hours_per_week INTEGER DEFAULT 8,
    estimated_total_hours INTEGER DEFAULT 24,
    skill_gained_at_end TEXT DEFAULT '',
    pass_score INTEGER DEFAULT 70,
    checkpoint_problem_ids TEXT DEFAULT '[]',
    stage_type TEXT DEFAULT 'practice',
    skills_introduced TEXT DEFAULT '[]',
    updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS roadmap_lessons (
    id TEXT PRIMARY KEY,
    stage_id TEXT REFERENCES roadmap_stages(id) ON DELETE CASCADE,
    lesson_order INTEGER NOT NULL,
    stage_order INTEGER DEFAULT 1,
    week INTEGER DEFAULT 1,
    title TEXT NOT NULL,
    short_theory_note TEXT DEFAULT '',
    worked_example TEXT NOT NULL DEFAULT '{}',
    difficulty TEXT DEFAULT 'Dễ',
    estimated_minutes INTEGER DEFAULT 60,
    prerequisite_ids TEXT DEFAULT '[]',
    new_skills TEXT DEFAULT '[]',
    review_skills TEXT DEFAULT '[]',
    problem_ids TEXT DEFAULT '[]',
    hints TEXT DEFAULT '[]',
    completion_type TEXT DEFAULT 'solve',
    review_status TEXT DEFAULT 'needs_admin_review',
    external_contest_refs TEXT DEFAULT '[]',
    updated_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_roadmap_lessons_stage ON roadmap_lessons(stage_id, lesson_order);

CREATE TABLE IF NOT EXISTS roadmap_lesson_reads (
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    lesson_id TEXT REFERENCES roadmap_lessons(id) ON DELETE CASCADE,
    read_at TEXT DEFAULT (datetime('now')),
    PRIMARY KEY (user_id, lesson_id)
);

-- 16. Anti-Rote Learning System ("Học thật, không học vẹt")
CREATE TABLE IF NOT EXISTS problem_open (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    problem_id TEXT REFERENCES problems(id) ON DELETE CASCADE,
    opened_at TEXT DEFAULT (datetime('now')),
    UNIQUE (user_id, problem_id)
);

CREATE TABLE IF NOT EXISTS mastery (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    topic_id TEXT NOT NULL,
    diem NUMERIC DEFAULT 0,
    trang_thai TEXT DEFAULT 'chua_hoc',
    chi_tiet_diem TEXT DEFAULT '{}',
    ngay_dat TEXT DEFAULT NULL,
    cap_nhat_luc TEXT DEFAULT (datetime('now')),
    UNIQUE (user_id, topic_id)
);

CREATE TABLE IF NOT EXISTS prediction_question (
    id TEXT PRIMARY KEY,
    topic_id TEXT NOT NULL,
    code TEXT NOT NULL,
    cau_hoi TEXT NOT NULL,
    dap_an TEXT NOT NULL,
    dap_an_dung INTEGER NOT NULL,
    giai_thich TEXT NOT NULL,
    thu_tu INTEGER DEFAULT 1,
    tao_luc TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS prediction_answer (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    question_id TEXT REFERENCES prediction_question(id) ON DELETE CASCADE,
    lan_thu INTEGER NOT NULL DEFAULT 1,
    chon INTEGER NOT NULL,
    dung INTEGER NOT NULL,
    luc TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS exam_session (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    topic_id TEXT NOT NULL,
    selected_problem_ids TEXT NOT NULL,
    gioi_han_phut INTEGER DEFAULT 45,
    bat_dau_luc TEXT DEFAULT (datetime('now')),
    ket_thuc_luc TEXT NOT NULL,
    trang_thai TEXT DEFAULT 'dang_lam',
    diem NUMERIC DEFAULT 0,
    tao_luc TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hint (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    problem_id TEXT REFERENCES problems(id) ON DELETE CASCADE,
    muc INTEGER NOT NULL,
    noi_dung TEXT NOT NULL,
    UNIQUE (problem_id, muc)
);

CREATE TABLE IF NOT EXISTS user_hint_usage (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    problem_id TEXT REFERENCES problems(id) ON DELETE CASCADE,
    muc_cao_nhat INTEGER NOT NULL DEFAULT 1,
    mo_luc TEXT DEFAULT (datetime('now')),
    UNIQUE (user_id, problem_id)
);

CREATE TABLE IF NOT EXISTS review_schedule (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    topic_id TEXT NOT NULL,
    problem_id TEXT REFERENCES problems(id) ON DELETE CASCADE,
    interval_day INTEGER NOT NULL,
    ngay_den_han TEXT NOT NULL,
    da_lam INTEGER DEFAULT 0,
    ket_qua TEXT DEFAULT NULL,
    tao_luc TEXT DEFAULT (datetime('now')),
    cap_nhat_luc TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS flag (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    topic_id TEXT NOT NULL,
    loai_co TEXT NOT NULL,
    mau TEXT NOT NULL,
    ly_do TEXT NOT NULL,
    chi_tiet TEXT DEFAULT '{}',
    tao_luc TEXT DEFAULT (datetime('now')),
    da_xem INTEGER DEFAULT 0,
    trang_thai TEXT DEFAULT 'mo'
);
CREATE INDEX IF NOT EXISTS idx_flag_user_topic_trang_thai ON flag(user_id, topic_id, loai_co, trang_thai);

CREATE TABLE IF NOT EXISTS flag_signal (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    topic_id TEXT NOT NULL,
    problem_id TEXT REFERENCES problems(id) ON DELETE CASCADE,
    loai_tin_hieu TEXT NOT NULL,
    chi_tiet TEXT DEFAULT '{}',
    tao_luc TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_flag_signal_user_topic ON flag_signal(user_id, topic_id);
CREATE INDEX IF NOT EXISTS idx_flag_signal_type ON flag_signal(user_id, topic_id, loai_tin_hieu);

CREATE TABLE IF NOT EXISTS topic_lesson (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    topic_id TEXT UNIQUE NOT NULL,
    tieu_de TEXT NOT NULL,
    noi_dung_markdown TEXT NOT NULL,
    tao_luc TEXT DEFAULT (datetime('now')),
    cap_nhat_luc TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_topic_lesson_topic_id ON topic_lesson(topic_id);

CREATE TABLE IF NOT EXISTS roadmap_topics (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    difficulty TEXT DEFAULT 'Cơ bản',
    color TEXT DEFAULT '#3b82f6',
    problem_ids TEXT DEFAULT '[]',
    sort_order INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS student_custom_contests (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    time_limit INTEGER DEFAULT 1000,
    memory_limit INTEGER DEFAULT 256,
    test_cases TEXT DEFAULT '[]',
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_student_custom_contests_user ON student_custom_contests(user_id);

CREATE TABLE IF NOT EXISTS schema_migrations (
    version TEXT PRIMARY KEY,
    applied_at TEXT DEFAULT (datetime('now'))
);
