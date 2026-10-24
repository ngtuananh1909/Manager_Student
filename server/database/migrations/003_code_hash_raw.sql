-- 003_code_hash_raw.sql: Them cot code_hash_raw luu ma bam goc
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS code_hash_raw VARCHAR(64);
CREATE INDEX IF NOT EXISTS idx_submissions_code_hash ON submissions(problem_id, code_hash) WHERE status = 'AC';
