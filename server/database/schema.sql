-- ============================================================================
-- ChauCaoJudge LAN — PostgreSQL 16 Database Schema (Phương án B: Hybrid)
-- ============================================================================

-- Bật extension pgcrypto nếu cần UUID
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. Classes (Lớp học)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS classes (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    grade INT,                                  -- Khối: 6, 7, 8, 9...
    teacher VARCHAR(100) DEFAULT 'Giáo viên',
    join_code VARCHAR(20) UNIQUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_classes_grade ON classes(grade);

-- ----------------------------------------------------------------------------
-- 2. Users (Tài khoản người dùng: Giáo viên & Học sinh)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(50) PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    password_hash VARCHAR(128) NOT NULL,        -- SHA-256
    full_name VARCHAR(100) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'user',   -- 'host' | 'user'
    streak INT DEFAULT 1,
    is_locked BOOLEAN DEFAULT FALSE,
    must_change_password BOOLEAN DEFAULT FALSE,
    contest_rating INT DEFAULT 1200,            -- Codeforces Rating mặc định
    rating_history JSONB DEFAULT '[]'::jsonb,   -- Lịch sử biến động rating các contest
    points INT DEFAULT 0,                       -- Điểm thưởng tích lũy (Reward Points)
    arena_wins INT DEFAULT 0,
    arena_losses INT DEFAULT 0,
    arena_draws INT DEFAULT 0,
    device_hardware_hash VARCHAR(64),
    device_os_hash VARCHAR(64),
    device_registered_at TIMESTAMPTZ,
    device_unreliable BOOLEAN DEFAULT FALSE,
    sbd VARCHAR(50),
    room VARCHAR(50),
    computer_number VARCHAR(50),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- ----------------------------------------------------------------------------
-- 3. Student Enrollments (Quan hệ N:N Học sinh ↔ Lớp học)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS student_enrollments (
    student_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,
    class_id VARCHAR(50) REFERENCES classes(id) ON DELETE CASCADE,
    enrolled_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (student_id, class_id)
);

CREATE INDEX IF NOT EXISTS idx_enrollments_student ON student_enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_class ON student_enrollments(class_id);

-- ----------------------------------------------------------------------------
-- 4. Problems (Ngân hàng Bài tập)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS problems (
    id VARCHAR(50) PRIMARY KEY,
    code VARCHAR(50) UNIQUE NOT NULL,           -- 'SUM', 'TONG', 'BAI01'
    title VARCHAR(200) NOT NULL,
    difficulty VARCHAR(50) DEFAULT 'Trung bình',
    points NUMERIC(6, 2) DEFAULT 100,
    time_limit INT DEFAULT 1000,                -- Mili-giây
    memory_limit INT DEFAULT 256,               -- Megabytes
    category VARCHAR(50) DEFAULT 'C++11',
    description TEXT DEFAULT '',
    statement TEXT DEFAULT '',
    statement_html TEXT DEFAULT '',             -- HTML trích xuất từ .docx
    sample_code TEXT DEFAULT '',
    pdf_url VARCHAR(255) DEFAULT '',
    pdf_file_name VARCHAR(255) DEFAULT '',
    samples JSONB DEFAULT '[]'::jsonb,          -- Mảng sample input/output công khai
    test_count INT DEFAULT 0,
    skills JSONB DEFAULT '[]'::jsonb,
    role VARCHAR(30) DEFAULT 'practice',
    review_status VARCHAR(30) DEFAULT 'needs_admin_review',
    lesson_id VARCHAR(50) DEFAULT '',
    stage_id VARCHAR(50) DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_problems_code ON problems(code);

-- ----------------------------------------------------------------------------
-- 5. Test Cases (Metadata Testcase — Phương án B: Trỏ file đĩa)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS test_cases (
    id VARCHAR(255) PRIMARY KEY,
    problem_id VARCHAR(50) REFERENCES problems(id) ON DELETE CASCADE,
    test_index INT NOT NULL,                    -- Thứ tự 1, 2, 3...
    name VARCHAR(100) DEFAULT '',                -- 'test01'
    score NUMERIC(6, 2) NOT NULL DEFAULT 0,
    is_sample BOOLEAN DEFAULT FALSE,
    is_trap BOOLEAN DEFAULT FALSE,
    input_path VARCHAR(255) NOT NULL,           -- 'storage/testcases/prob-1/test01.inp'
    output_path VARCHAR(255) NOT NULL,          -- 'storage/testcases/prob-1/test01.out'
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_testcases_prob ON test_cases(problem_id, test_index);

-- ----------------------------------------------------------------------------
-- 6. Contests (Kỳ thi)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS contests (
    id VARCHAR(50) PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    description TEXT DEFAULT '',
    mode VARCHAR(20) DEFAULT 'offline',         -- 'offline' (LAN) | 'online' (Internet)
    scope_type VARCHAR(20) NOT NULL DEFAULT 'ALL', -- 'ALL' | 'GRADE' | 'CLASS' | 'STUDENT'
    total_score NUMERIC(6, 2) DEFAULT 100,
    memory_limit INT DEFAULT 256,
    category VARCHAR(50) DEFAULT 'regular',
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    duration_minutes INT DEFAULT 45,
    status VARCHAR(20) DEFAULT 'running',       -- 'upcoming' | 'running' | 'ended'
    grading_mode VARCHAR(30) DEFAULT 'direct',  -- 'direct' | 'batch_after_deadline'
    freeze_scoreboard_minutes INT DEFAULT 15,
    pin_code VARCHAR(50) DEFAULT '',
    hide_test_details_for_students BOOLEAN DEFAULT TRUE,
    require_freopen BOOLEAN DEFAULT FALSE,
    allow_reopen BOOLEAN DEFAULT TRUE,
    io_mode VARCHAR(20) DEFAULT 'stdin',        -- 'stdin' | 'freopen'
    scoring_mode VARCHAR(30) DEFAULT 'LIVE_BEST', -- 'LIVE_BEST' | 'OLYMPIC_LATEST' | 'PRETEST'
    ip_whitelist TEXT DEFAULT '',
    anti_cheat JSONB DEFAULT '{"preventTabSwitch": true, "maxTabViolations": 3, "preventCopyPaste": false}'::jsonb,
    pdf_url VARCHAR(255) DEFAULT '',
    pdf_file_name VARCHAR(255) DEFAULT '',
    statement_html TEXT DEFAULT '',
    ratings_calculated BOOLEAN DEFAULT FALSE,
    ratings_calculated_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_contests_status ON contests(status);
CREATE INDEX IF NOT EXISTS idx_contests_time ON contests(start_time, end_time);

-- ----------------------------------------------------------------------------
-- 7. Contest Targets (Phạm vi thi: Khối, Lớp, hoặc Học sinh cụ thể)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS contest_targets (
    id SERIAL PRIMARY KEY,
    contest_id VARCHAR(50) REFERENCES contests(id) ON DELETE CASCADE,
    target_type VARCHAR(20) NOT NULL,           -- 'GRADE' | 'CLASS' | 'STUDENT'
    target_id VARCHAR(50) NOT NULL              -- '6' (khối 6) hoặc 'cls-xxx' hoặc 'usr-xxx'
);

CREATE INDEX IF NOT EXISTS idx_contest_targets ON contest_targets(contest_id, target_type);

-- ----------------------------------------------------------------------------
-- 8. Contest Problems (Bài tập thuộc Kỳ thi N:N)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS contest_problems (
    contest_id VARCHAR(50) REFERENCES contests(id) ON DELETE CASCADE,
    problem_id VARCHAR(50) REFERENCES problems(id) ON DELETE CASCADE,
    order_index INT DEFAULT 1,
    score_weight NUMERIC(6, 2) DEFAULT 100,
    PRIMARY KEY (contest_id, problem_id)
);

CREATE INDEX IF NOT EXISTS idx_contest_problems_contest ON contest_problems(contest_id, order_index);

-- ----------------------------------------------------------------------------
-- 9. Submissions (Bài nộp)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS submissions (
    id VARCHAR(50) PRIMARY KEY,
    user_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,
    problem_id VARCHAR(50) REFERENCES problems(id) ON DELETE CASCADE,
    contest_id VARCHAR(50) REFERENCES contests(id) ON DELETE SET NULL,
    code TEXT NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'QUEUED', -- 'QUEUED'|'JUDGING'|'AC'|'WA'|'TLE'|'MLE'|'RE'|'CE'|'INFRASTRUCTURE_ERROR'
    score NUMERIC(6, 2) DEFAULT 0,
    passed_tests INT DEFAULT 0,
    total_tests INT DEFAULT 0,
    execution_time INT DEFAULT 0,               -- ms
    memory_used NUMERIC(8, 2) DEFAULT 0,        -- MB
    compile_error TEXT DEFAULT NULL,
    is_virtual BOOLEAN DEFAULT FALSE,
    participation_type VARCHAR(20) DEFAULT 'REAL', -- 'REAL' | 'VIRTUAL'
    virtual_session_id VARCHAR(50) DEFAULT NULL,
    submitted_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_submissions_user_prob ON submissions(user_id, problem_id);
CREATE INDEX IF NOT EXISTS idx_submissions_contest ON submissions(contest_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_submissions_status ON submissions(status);

-- ----------------------------------------------------------------------------
-- 10. Submission Details (Chi tiết kết quả từng Testcase)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS submission_details (
    id SERIAL PRIMARY KEY,
    submission_id VARCHAR(50) REFERENCES submissions(id) ON DELETE CASCADE,
    test_index INT NOT NULL,
    name VARCHAR(50) DEFAULT '',
    status VARCHAR(30) NOT NULL,                -- 'AC' | 'WA' | 'TLE' | 'MLE' | 'RE'
    time INT DEFAULT 0,                         -- ms
    memory NUMERIC(8, 2) DEFAULT 0,             -- MB
    score_earned NUMERIC(6, 2) DEFAULT 0,
    message TEXT DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS idx_sub_details_sub ON submission_details(submission_id, test_index);

-- ----------------------------------------------------------------------------
-- 11. Contest Attendance (Điểm danh phòng thi & Giám sát)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS contest_attendance (
    contest_id VARCHAR(50) REFERENCES contests(id) ON DELETE CASCADE,
    user_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,
    status VARCHAR(20) DEFAULT 'active',        -- 'active' | 'suspended' | 'completed'
    extra_minutes INT DEFAULT 0,                -- Bù giờ cho thí sinh
    reopened BOOLEAN DEFAULT FALSE,
    joined_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (contest_id, user_id)
);

-- ----------------------------------------------------------------------------
-- 12. Virtual Sessions (Thi thử ảo)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS virtual_sessions (
    id VARCHAR(50) PRIMARY KEY,
    contest_id VARCHAR(50) REFERENCES contests(id) ON DELETE CASCADE,
    user_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,
    status VARCHAR(20) DEFAULT 'running',       -- 'running' | 'finished' | 'paused'
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    duration_minutes INT DEFAULT 45,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_virtual_sessions_user ON virtual_sessions(user_id, contest_id);

-- ----------------------------------------------------------------------------
-- 13. Gamification: Achievements, Badges, Rewards
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS achievements (
    id VARCHAR(50) PRIMARY KEY,
    code VARCHAR(50) UNIQUE NOT NULL,
    title VARCHAR(100) NOT NULL,
    description TEXT DEFAULT '',
    icon VARCHAR(50) DEFAULT 'Award',
    category VARCHAR(50) DEFAULT 'general',
    points INT DEFAULT 10,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS student_achievements (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,
    achievement_id VARCHAR(50) REFERENCES achievements(id) ON DELETE CASCADE,
    unlocked_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (user_id, achievement_id)
);

CREATE TABLE IF NOT EXISTS rewards (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    description TEXT DEFAULT '',
    points_cost INT DEFAULT 100,
    icon VARCHAR(50) DEFAULT 'Gift',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reward_redemptions (
    id VARCHAR(50) PRIMARY KEY,
    user_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,
    reward_id VARCHAR(50) REFERENCES rewards(id) ON DELETE CASCADE,
    redeemed_at TIMESTAMPTZ DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 14. Settings (Cấu hình hệ thống Key-Value JSONB)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS settings (
    key VARCHAR(50) PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 15. Roadmap Curriculum: Stages, Lessons, Skills, Read Progress
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS roadmap_skills (
    id VARCHAR(50) PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    stage_id VARCHAR(50) NOT NULL,
    week_introduced INT DEFAULT 1,
    description TEXT DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS roadmap_stages (
    id VARCHAR(50) PRIMARY KEY,
    stage_order INT NOT NULL,
    title VARCHAR(200) NOT NULL,
    week_range VARCHAR(50) DEFAULT '',
    month_range VARCHAR(50) DEFAULT '',
    goal TEXT DEFAULT '',
    hours_per_week INT DEFAULT 8,
    estimated_total_hours INT DEFAULT 24,
    skill_gained_at_end TEXT DEFAULT '',
    pass_score INT DEFAULT 70,
    checkpoint_problem_ids JSONB DEFAULT '[]'::jsonb,
    stage_type VARCHAR(30) DEFAULT 'practice',
    skills_introduced JSONB DEFAULT '[]'::jsonb,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS roadmap_lessons (
    id VARCHAR(50) PRIMARY KEY,
    stage_id VARCHAR(50) REFERENCES roadmap_stages(id) ON DELETE CASCADE,
    lesson_order INT NOT NULL,
    stage_order INT DEFAULT 1,
    week INT DEFAULT 1,
    title VARCHAR(255) NOT NULL,
    short_theory_note TEXT DEFAULT '',
    worked_example JSONB NOT NULL DEFAULT '{}'::jsonb,
    difficulty VARCHAR(50) DEFAULT 'Dễ',
    estimated_minutes INT DEFAULT 60,
    prerequisite_ids JSONB DEFAULT '[]'::jsonb,
    new_skills JSONB DEFAULT '[]'::jsonb,
    review_skills JSONB DEFAULT '[]'::jsonb,
    problem_ids JSONB DEFAULT '[]'::jsonb,
    hints JSONB DEFAULT '[]'::jsonb,
    completion_type VARCHAR(20) DEFAULT 'solve',
    review_status VARCHAR(30) DEFAULT 'needs_admin_review',
    external_contest_refs JSONB DEFAULT '[]'::jsonb,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_roadmap_lessons_stage ON roadmap_lessons(stage_id, lesson_order);

CREATE TABLE IF NOT EXISTS roadmap_lesson_reads (
    user_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,
    lesson_id VARCHAR(50) REFERENCES roadmap_lessons(id) ON DELETE CASCADE,
    read_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (user_id, lesson_id)
);


-- ----------------------------------------------------------------------------
-- 16. Anti-Rote Learning System ("Học thật, không học vẹt")
-- ----------------------------------------------------------------------------
ALTER TABLE problems ADD COLUMN IF NOT EXISTS loai_bai VARCHAR(30) DEFAULT NULL;
ALTER TABLE problems ADD COLUMN IF NOT EXISTS bai_goc_id VARCHAR(50) REFERENCES problems(id) ON DELETE SET NULL;
ALTER TABLE problems ADD COLUMN IF NOT EXISTS code_loi TEXT DEFAULT NULL;
ALTER TABLE problems ADD COLUMN IF NOT EXISTS gioi_han_phut INT DEFAULT NULL;
ALTER TABLE problems ADD COLUMN IF NOT EXISTS thoi_gian_toi_thieu_giay INT DEFAULT 60;
ALTER TABLE problems ADD COLUMN IF NOT EXISTS min_token_hash INT DEFAULT NULL;
ALTER TABLE problems ADD COLUMN IF NOT EXISTS topic_id VARCHAR(50) DEFAULT NULL;

ALTER TABLE submissions ADD COLUMN IF NOT EXISTS topic_id VARCHAR(50) DEFAULT NULL;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS loai_bai VARCHAR(30) DEFAULT NULL;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS so_lan_nop INT DEFAULT 1;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS thoi_gian_den_ac INT DEFAULT NULL;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS muc_goi_y_da_dung INT DEFAULT 0;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS code_hash VARCHAR(64) DEFAULT NULL;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS code_hash_raw VARCHAR(64) DEFAULT NULL;
CREATE INDEX IF NOT EXISTS idx_submissions_code_hash ON submissions(problem_id, code_hash) WHERE status = 'AC';

CREATE TABLE IF NOT EXISTS problem_open (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,
    problem_id VARCHAR(50) REFERENCES problems(id) ON DELETE CASCADE,
    opened_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (user_id, problem_id)
);

CREATE TABLE IF NOT EXISTS mastery (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,
    topic_id VARCHAR(50) NOT NULL,
    diem NUMERIC(5, 2) DEFAULT 0,
    trang_thai VARCHAR(20) DEFAULT 'chua_hoc',
    chi_tiet_diem JSONB DEFAULT '{}'::jsonb,
    ngay_dat TIMESTAMPTZ DEFAULT NULL,
    cap_nhat_luc TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (user_id, topic_id)
);

CREATE TABLE IF NOT EXISTS prediction_question (
    id VARCHAR(50) PRIMARY KEY,
    topic_id VARCHAR(50) NOT NULL,
    code TEXT NOT NULL,
    cau_hoi TEXT NOT NULL,
    dap_an JSONB NOT NULL,
    dap_an_dung INT NOT NULL,
    giai_thich TEXT NOT NULL,
    thu_tu INT DEFAULT 1,
    tao_luc TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS prediction_answer (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,
    question_id VARCHAR(50) REFERENCES prediction_question(id) ON DELETE CASCADE,
    lan_thu INT NOT NULL DEFAULT 1,
    chon INT NOT NULL,
    dung BOOLEAN NOT NULL,
    luc TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS exam_session (
    id VARCHAR(50) PRIMARY KEY,
    user_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,
    topic_id VARCHAR(50) NOT NULL,
    selected_problem_ids JSONB NOT NULL,
    gioi_han_phut INT DEFAULT 45,
    bat_dau_luc TIMESTAMPTZ DEFAULT NOW(),
    ket_thuc_luc TIMESTAMPTZ NOT NULL,
    trang_thai VARCHAR(20) DEFAULT 'dang_lam',
    diem NUMERIC(5, 2) DEFAULT 0,
    tao_luc TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS hint (
    id SERIAL PRIMARY KEY,
    problem_id VARCHAR(50) REFERENCES problems(id) ON DELETE CASCADE,
    muc INT NOT NULL,
    noi_dung TEXT NOT NULL,
    UNIQUE (problem_id, muc)
);

CREATE TABLE IF NOT EXISTS user_hint_usage (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,
    problem_id VARCHAR(50) REFERENCES problems(id) ON DELETE CASCADE,
    muc_cao_nhat INT NOT NULL DEFAULT 1,
    mo_luc TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (user_id, problem_id)
);

CREATE TABLE IF NOT EXISTS review_schedule (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,
    topic_id VARCHAR(50) NOT NULL,
    problem_id VARCHAR(50) REFERENCES problems(id) ON DELETE CASCADE,
    interval_day INT NOT NULL,
    ngay_den_han DATE NOT NULL,
    da_lam BOOLEAN DEFAULT FALSE,
    ket_qua VARCHAR(20) DEFAULT NULL,
    tao_luc TIMESTAMPTZ DEFAULT NOW(),
    cap_nhat_luc TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS flag (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,
    topic_id VARCHAR(50) NOT NULL,
    loai_co VARCHAR(50) NOT NULL,
    mau VARCHAR(20) NOT NULL,
    ly_do TEXT NOT NULL,
    chi_tiet JSONB DEFAULT '{}'::jsonb,
    tao_luc TIMESTAMPTZ DEFAULT NOW(),
    da_xem BOOLEAN DEFAULT FALSE,
    trang_thai VARCHAR(20) DEFAULT 'mo'
);

CREATE INDEX IF NOT EXISTS idx_flag_user_topic_trang_thai ON flag(user_id, topic_id, loai_co, trang_thai);

CREATE TABLE IF NOT EXISTS flag_signal (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,
    topic_id VARCHAR(50) NOT NULL,
    problem_id VARCHAR(50) REFERENCES problems(id) ON DELETE CASCADE,
    loai_tin_hieu VARCHAR(50) NOT NULL,
    chi_tiet JSONB DEFAULT '{}'::jsonb,
    tao_luc TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_flag_signal_user_topic ON flag_signal(user_id, topic_id);
CREATE INDEX IF NOT EXISTS idx_flag_signal_type ON flag_signal(user_id, topic_id, loai_tin_hieu);
