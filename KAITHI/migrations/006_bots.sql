-- KAITHI migration 006: computer players for open tables ("Play online" fills empty seats after 20 seconds).
SET NAMES utf8mb4;
ALTER TABLE players ADD COLUMN is_bot TINYINT(1) NOT NULL DEFAULT 0 AFTER nickname;
ALTER TABLE rooms ADD COLUMN search_from DATETIME(3) NULL AFTER created_at;  -- a rematch restarts the 20-second search
