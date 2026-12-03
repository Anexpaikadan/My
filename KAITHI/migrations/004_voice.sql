-- KAITHI migration 004: voice chat / group call in rooms.
-- The audio itself goes phone to phone (WebRTC). These tables only carry who is in the call
-- and the short connection messages (offer / answer) the phones swap to find each other.
SET NAMES utf8mb4;

-- Who is in the call right now. One row per player per room.
CREATE TABLE voice_members (
  room_id     BIGINT UNSIGNED NOT NULL,
  player_id   BIGINT UNSIGNED NOT NULL,
  muted       TINYINT(1)  NOT NULL DEFAULT 0,
  joined_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  last_ping   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),  -- refreshed by every poll; stale rows are dropped
  PRIMARY KEY (room_id, player_id),
  KEY ix_vm_ping (last_ping),
  CONSTRAINT fk_vm_room   FOREIGN KEY (room_id)   REFERENCES rooms(id)   ON DELETE CASCADE,
  CONSTRAINT fk_vm_player FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Connection messages waiting to be picked up by the next poll of the player they are for.
-- Deleted as soon as they are delivered.
CREATE TABLE voice_signals (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  room_id     BIGINT UNSIGNED NOT NULL,
  from_player BIGINT UNSIGNED NOT NULL,
  to_player   BIGINT UNSIGNED NOT NULL,
  kind        ENUM('offer','answer','bye') NOT NULL,
  body        TEXT NOT NULL,                       -- session description (SDP), up to 12 000 chars
  created_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_vs_to (room_id, to_player, id),
  KEY ix_vs_created (created_at),
  CONSTRAINT fk_vs_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
