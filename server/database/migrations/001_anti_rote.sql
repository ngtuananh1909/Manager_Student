-- ============================================================================
-- ChauCaoJudge LAN — Migration 001: Anti-Rote Learning System
-- ============================================================================

-- 1. Mở rộng bảng problems
ALTER TABLE problems ADD COLUMN IF NOT EXISTS loai_bai VARCHAR(30) DEFAULT 'goc';
ALTER TABLE problems ADD COLUMN IF NOT EXISTS bai_goc_id VARCHAR(50) REFERENCES problems(id) ON DELETE SET NULL;
ALTER TABLE problems ADD COLUMN IF NOT EXISTS code_loi TEXT DEFAULT NULL;
ALTER TABLE problems ADD COLUMN IF NOT EXISTS gioi_han_phut INT DEFAULT NULL;
ALTER TABLE problems ADD COLUMN IF NOT EXISTS thoi_gian_toi_thieu_giay INT DEFAULT 60;
ALTER TABLE problems ADD COLUMN IF NOT EXISTS topic_id VARCHAR(50) DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_problems_topic_id ON problems(topic_id);
CREATE INDEX IF NOT EXISTS idx_problems_loai_bai ON problems(loai_bai);
CREATE INDEX IF NOT EXISTS idx_problems_bai_goc ON problems(bai_goc_id);

-- 2. Mở rộng bảng submissions
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS topic_id VARCHAR(50) DEFAULT NULL;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS loai_bai VARCHAR(30) DEFAULT 'goc';
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS so_lan_nop INT DEFAULT 1;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS thoi_gian_den_ac INT DEFAULT NULL;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS muc_goi_y_da_dung INT DEFAULT 0;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS code_hash VARCHAR(64) DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_submissions_user_topic ON submissions(user_id, topic_id);
CREATE INDEX IF NOT EXISTS idx_submissions_code_hash ON submissions(code_hash);
CREATE INDEX IF NOT EXISTS idx_submissions_topic_loai ON submissions(topic_id, loai_bai);

-- 3. Bảng problem_open (Theo dõi thời gian mở đề để tính thời gian đến AC)
CREATE TABLE IF NOT EXISTS problem_open (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,
    problem_id VARCHAR(50) REFERENCES problems(id) ON DELETE CASCADE,
    opened_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (user_id, problem_id)
);

CREATE INDEX IF NOT EXISTS idx_problem_open_user ON problem_open(user_id, problem_id);

-- 4. Bảng mastery (Đo lường mức độ thành thạo từng chủ đề)
CREATE TABLE IF NOT EXISTS mastery (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,
    topic_id VARCHAR(50) NOT NULL,
    diem NUMERIC(5, 2) DEFAULT 0,
    trang_thai VARCHAR(20) DEFAULT 'chua_hoc', -- 'chua_hoc' | 'dang_hoc' | 'tam_dat' | 'dat' | 'can_on'
    chi_tiet_diem JSONB DEFAULT '{}'::jsonb,
    ngay_dat TIMESTAMPTZ DEFAULT NULL,
    cap_nhat_luc TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (user_id, topic_id)
);

CREATE INDEX IF NOT EXISTS idx_mastery_user ON mastery(user_id);
CREATE INDEX IF NOT EXISTS idx_mastery_topic ON mastery(topic_id);
CREATE INDEX IF NOT EXISTS idx_mastery_trang_thai ON mastery(trang_thai);

-- 5. Bảng prediction_question (Câu hỏi trắc nghiệm tư duy Bước 2)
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

CREATE INDEX IF NOT EXISTS idx_pred_q_topic ON prediction_question(topic_id, thu_tu);

-- 6. Bảng prediction_answer (Lịch sử trả lời nhiều lần của học sinh)
CREATE TABLE IF NOT EXISTS prediction_answer (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,
    question_id VARCHAR(50) REFERENCES prediction_question(id) ON DELETE CASCADE,
    lan_thu INT NOT NULL DEFAULT 1,
    chon INT NOT NULL,
    dung BOOLEAN NOT NULL,
    luc TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pred_ans_user_q ON prediction_answer(user_id, question_id);

-- 7. Bảng exam_session (Phiên làm bài kiểm tra cuối chủ đề có khóa giờ)
CREATE TABLE IF NOT EXISTS exam_session (
    id VARCHAR(50) PRIMARY KEY,
    user_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,
    topic_id VARCHAR(50) NOT NULL,
    selected_problem_ids JSONB NOT NULL,
    gioi_han_phut INT DEFAULT 45,
    bat_dau_luc TIMESTAMPTZ DEFAULT NOW(),
    ket_thuc_luc TIMESTAMPTZ NOT NULL,
    trang_thai VARCHAR(20) DEFAULT 'dang_lam', -- 'dang_lam' | 'hoan_thanh' | 'het_gio'
    diem NUMERIC(5, 2) DEFAULT 0,
    tao_luc TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_exam_session_user_topic ON exam_session(user_id, topic_id);

-- 8. Bảng hint (Ngân hàng 3 mức gợi ý cho mỗi bài tập)
CREATE TABLE IF NOT EXISTS hint (
    id SERIAL PRIMARY KEY,
    problem_id VARCHAR(50) REFERENCES problems(id) ON DELETE CASCADE,
    muc INT NOT NULL, -- 1: Hướng nghĩ, 2: Ý tưởng thuật toán, 3: Khung code
    noi_dung TEXT NOT NULL,
    UNIQUE (problem_id, muc)
);

CREATE INDEX IF NOT EXISTS idx_hint_problem ON hint(problem_id);

-- 9. Bảng user_hint_usage (Theo dõi học sinh mở gợi ý để trừ điểm tự lực)
CREATE TABLE IF NOT EXISTS user_hint_usage (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,
    problem_id VARCHAR(50) REFERENCES problems(id) ON DELETE CASCADE,
    muc_cao_nhat INT NOT NULL DEFAULT 1,
    mo_luc TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (user_id, problem_id)
);

CREATE INDEX IF NOT EXISTS idx_hint_usage_user_prob ON user_hint_usage(user_id, problem_id);

-- 10. Bảng review_schedule (Lịch ôn ngắt quãng ngày +3, +7, +14)
CREATE TABLE IF NOT EXISTS review_schedule (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,
    topic_id VARCHAR(50) NOT NULL,
    problem_id VARCHAR(50) REFERENCES problems(id) ON DELETE CASCADE,
    interval_day INT NOT NULL, -- 3, 7, 14
    ngay_den_han DATE NOT NULL,
    da_lam BOOLEAN DEFAULT FALSE,
    ket_qua VARCHAR(20) DEFAULT NULL, -- 'AC' | 'WA' | NULL
    tao_luc TIMESTAMPTZ DEFAULT NOW(),
    cap_nhat_luc TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_review_schedule_user_date ON review_schedule(user_id, ngay_den_han, da_lam);
CREATE INDEX IF NOT EXISTS idx_review_schedule_topic ON review_schedule(topic_id);

-- 11. Bảng flag (Cờ cảnh báo học vẹt & cờ đỏ bỏ dở cho giáo viên)
CREATE TABLE IF NOT EXISTS flag (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,
    topic_id VARCHAR(50) NOT NULL,
    loai_co VARCHAR(50) NOT NULL, -- 'co_vang' | 'co_do'
    mau VARCHAR(20) NOT NULL,     -- 'vang' | 'do'
    ly_do TEXT NOT NULL,
    chi_tiet JSONB DEFAULT '{}'::jsonb,
    tao_luc TIMESTAMPTZ DEFAULT NOW(),
    da_xem BOOLEAN DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_flag_user ON flag(user_id);
CREATE INDEX IF NOT EXISTS idx_flag_topic ON flag(topic_id);
CREATE INDEX IF NOT EXISTS idx_flag_da_xem ON flag(da_xem);

-- 12. Cài đặt cấu hình mặc định Anti-Rote vào bảng settings
INSERT INTO settings (key, value, updated_at)
VALUES (
    'anti_rote_config',
    '{
        "mastery_pass_threshold": 70,
        "weight_variant": 0.35,
        "weight_exam": 0.30,
        "weight_review_day7": 0.20,
        "weight_independence": 0.15,
        "hint_penalties": {
            "1": 5,
            "2": 15,
            "3": 30
        },
        "submission_error_penalty": 2,
        "min_token_threshold_for_hash": 25,
        "red_flag_consecutive_fails": 8,
        "red_flag_inactivity_days": 7
    }'::jsonb,
    NOW()
)
ON CONFLICT (key) DO NOTHING;
