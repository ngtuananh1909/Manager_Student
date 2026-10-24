-- 002_flag_trang_thai.sql: Them cot trang_thai ('mo', 'da_xem', 'tu_dong_dong') cho bang flag

ALTER TABLE flag ADD COLUMN IF NOT EXISTS trang_thai VARCHAR(20) DEFAULT 'mo';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_flag_trang_thai'
  ) THEN
    ALTER TABLE flag ADD CONSTRAINT chk_flag_trang_thai 
      CHECK (trang_thai IN ('mo', 'da_xem', 'tu_dong_dong'));
  END IF;
END $$;

-- Dong bo cac co cu da duoc giao vien xem
UPDATE flag SET trang_thai = 'da_xem' WHERE da_xem = true AND (trang_thai IS NULL OR trang_thai = 'mo');
