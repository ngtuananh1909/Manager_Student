-- ============================================================================
-- ChauCaoJudge LAN — Migration 006: Anti-Rote Refinements
-- 1. loai_bai của bài cũ là NULL (không mặc định 'goc')
-- 2. Chỉ bài được gán loại bài rõ ràng trong roadmap mới có loai_bai
-- ============================================================================

-- Bỏ DEFAULT 'goc' cho problems.loai_bai và submissions.loai_bai
ALTER TABLE problems ALTER COLUMN loai_bai DROP DEFAULT;
ALTER TABLE problems ALTER COLUMN loai_bai SET DEFAULT NULL;

ALTER TABLE submissions ALTER COLUMN loai_bai DROP DEFAULT;
ALTER TABLE submissions ALTER COLUMN loai_bai SET DEFAULT NULL;

-- Cập nhật 229 bài cũ trước đây không thuộc roadmap anti-rote về NULL
UPDATE problems 
SET loai_bai = NULL 
WHERE loai_bai = 'goc' AND (topic_id IS NULL OR topic_id = '');

-- Tương tự với submissions của các bài không có topic_id
UPDATE submissions
SET loai_bai = NULL
WHERE loai_bai = 'goc' AND (topic_id IS NULL OR topic_id = '');
