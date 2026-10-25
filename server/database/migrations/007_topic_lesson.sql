-- ============================================================================
-- MIGRATION 007: BẢNG LƯU BÀI HỌC LÝ THUYẾT BƯỚC 1 (TOPIC_LESSON)
-- ============================================================================

CREATE TABLE IF NOT EXISTS topic_lesson (
    id SERIAL PRIMARY KEY,
    topic_id VARCHAR(50) UNIQUE NOT NULL,
    tieu_de VARCHAR(255) NOT NULL,
    noi_dung_markdown TEXT NOT NULL,
    tao_luc TIMESTAMPTZ DEFAULT NOW(),
    cap_nhat_luc TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_topic_lesson_topic_id ON topic_lesson(topic_id);
