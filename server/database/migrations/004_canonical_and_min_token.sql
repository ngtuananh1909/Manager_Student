-- 004_canonical_and_min_token.sql: Them cot min_token_hash cho problems
ALTER TABLE problems ADD COLUMN IF NOT EXISTS min_token_hash INT DEFAULT NULL;
