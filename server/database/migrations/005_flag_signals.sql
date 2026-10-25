-- 005_flag_signals.sql: Bang ghi nhan cac tin hieu nghi van hoc vet (Flag Signals)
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
