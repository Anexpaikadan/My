-- KAITHI migration 002: Kazhutha + Thaayam, public tables for "Play online".
-- Run once in phpMyAdmin on a database created from the original schema.sql.
SET NAMES utf8mb4;

ALTER TABLE rooms MODIFY game ENUM('kallan_police','rummy','kazhutha','thaayam') NOT NULL;
ALTER TABLE rooms ADD COLUMN is_public TINYINT(1) NOT NULL DEFAULT 0 AFTER status;
ALTER TABLE rooms ADD KEY ix_rooms_public (is_public, status, game, created_at);
ALTER TABLE rooms DROP CONSTRAINT ck_rooms_max;
ALTER TABLE rooms ADD CONSTRAINT ck_rooms_max CHECK (max_players BETWEEN 2 AND 8);

-- Whole-round state for Kazhutha and Thaayam (JSON). Never sent to browsers as-is.
CREATE TABLE game_states (
  round_id    BIGINT UNSIGNED PRIMARY KEY,
  state       JSON NOT NULL,
  updated_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_gs_round FOREIGN KEY (round_id) REFERENCES rounds(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
