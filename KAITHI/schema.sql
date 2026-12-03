-- Kerala Chat-Room Games — schema (MySQL 8 / MariaDB 10.6+, Hostinger)
-- Run once in phpMyAdmin. All times are UTC: the app runs SET time_zone = '+00:00' on connect.
-- Internal ids are BIGINT auto-increment (cheap joins on shared hosting);
-- anything a browser sees is a random public code/token, never an id.

SET NAMES utf8mb4;

-- 1. Players: no signup. A random token lives in a cookie + localStorage.
CREATE TABLE players (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  token_hash    CHAR(64)     NOT NULL,              -- sha256 of the cookie token
  nickname      VARCHAR(24)  NOT NULL,
  created_at    DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at    DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  last_seen_at  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_players_token (token_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Rooms: one per WhatsApp invite link.
CREATE TABLE rooms (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code            CHAR(6)      NOT NULL,            -- e.g. K7QM2X, alphabet without 0/O/1/I
  game            ENUM('kallan_police','rummy','kazhutha','thaayam') NOT NULL,
  host_player_id  BIGINT UNSIGNED NOT NULL,
  max_players     TINYINT UNSIGNED NOT NULL,
  status          ENUM('waiting','playing','finished','abandoned') NOT NULL DEFAULT 'waiting',
  is_public       TINYINT(1)   NOT NULL DEFAULT 0,  -- 1 = open table for "Play online"
  settings        JSON         NOT NULL,            -- rounds, points table, turn seconds, decks
  rounds_total    TINYINT UNSIGNED NOT NULL DEFAULT 5,
  current_round   TINYINT UNSIGNED NOT NULL DEFAULT 0,
  version         INT UNSIGNED NOT NULL DEFAULT 1,  -- bumped on every state change; polling compares it
  created_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_rooms_code (code),
  KEY ix_rooms_host (host_player_id),
  KEY ix_rooms_status_updated (status, updated_at),
  KEY ix_rooms_public (is_public, status, game, created_at),
  CONSTRAINT fk_rooms_host FOREIGN KEY (host_player_id) REFERENCES players(id) ON DELETE CASCADE,
  CONSTRAINT ck_rooms_max CHECK (max_players BETWEEN 2 AND 8)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Who sits where. The unique seat index stops two people taking the last seat.
CREATE TABLE room_players (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  room_id     BIGINT UNSIGNED NOT NULL,
  player_id   BIGINT UNSIGNED NOT NULL,
  seat        TINYINT UNSIGNED NOT NULL,            -- 0..max_players-1
  score       INT NOT NULL DEFAULT 0,               -- running total, points only
  status      ENUM('active','away','left') NOT NULL DEFAULT 'active',
  joined_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_rp_room_player (room_id, player_id),
  UNIQUE KEY uq_rp_room_seat (room_id, seat),
  KEY ix_rp_player (player_id),
  CONSTRAINT fk_rp_room   FOREIGN KEY (room_id)   REFERENCES rooms(id)   ON DELETE CASCADE,
  CONSTRAINT fk_rp_player FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Rounds: one row per round of either game.
CREATE TABLE rounds (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  room_id       BIGINT UNSIGNED NOT NULL,
  round_no      TINYINT UNSIGNED NOT NULL,
  phase         ENUM('dealing','reveal','guess','turns','declared','scored') NOT NULL DEFAULT 'dealing',
  turn_seat     TINYINT UNSIGNED NULL,              -- whose move (rummy) / who guesses (police)
  turn_deadline DATETIME(3) NULL,                   -- enforced lazily on each poll
  winner_seat   TINYINT UNSIGNED NULL,
  created_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_rounds_room_no (room_id, round_no),
  CONSTRAINT fk_rounds_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Kallan-Police chits. Secret until the server reveals them.
CREATE TABLE kp_chits (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  round_id    BIGINT UNSIGNED NOT NULL,
  player_id   BIGINT UNSIGNED NOT NULL,
  role        ENUM('raja','manthri','police','kallan') NOT NULL,
  revealed    TINYINT(1) NOT NULL DEFAULT 0,
  points      INT NOT NULL DEFAULT 0,               -- filled when the round is scored
  created_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_kp_round_player (round_id, player_id),
  UNIQUE KEY uq_kp_round_role (round_id, role),     -- exactly one of each role
  KEY ix_kp_player (player_id),
  CONSTRAINT fk_kp_round  FOREIGN KEY (round_id)  REFERENCES rounds(id)  ON DELETE CASCADE,
  CONSTRAINT fk_kp_player FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE kp_guesses (
  round_id          BIGINT UNSIGNED PRIMARY KEY,    -- one guess per round, ever
  police_player_id  BIGINT UNSIGNED NOT NULL,
  guessed_player_id BIGINT UNSIGNED NOT NULL,
  correct           TINYINT(1) NOT NULL,
  created_at        DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_kpg_police (police_player_id),
  KEY ix_kpg_guessed (guessed_player_id),
  CONSTRAINT fk_kpg_round   FOREIGN KEY (round_id)          REFERENCES rounds(id)  ON DELETE CASCADE,
  CONSTRAINT fk_kpg_police  FOREIGN KEY (police_player_id)  REFERENCES players(id) ON DELETE CASCADE,
  CONSTRAINT fk_kpg_guessed FOREIGN KEY (guessed_player_id) REFERENCES players(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Rummy state. Whole deal as JSON: stock, discard pile, every hand.
--    Never sent to a browser; the server builds a per-player view from it.
CREATE TABLE rummy_states (
  round_id    BIGINT UNSIGNED PRIMARY KEY,
  wild_joker  CHAR(3) NOT NULL,                     -- e.g. '7H'
  state       JSON NOT NULL,                        -- {stock:[], discard:[], hands:{seat:[cards]}, drawn:bool, dropped:[seats]}
  updated_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_rs_round FOREIGN KEY (round_id) REFERENCES rounds(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE rummy_scores (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  round_id    BIGINT UNSIGNED NOT NULL,
  player_id   BIGINT UNSIGNED NOT NULL,
  result      ENUM('won','lost','first_drop','middle_drop','wrong_show','timeout') NOT NULL,
  points      SMALLINT UNSIGNED NOT NULL,           -- penalty points, capped at 80
  created_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_rsc_round_player (round_id, player_id),
  KEY ix_rsc_player (player_id),
  CONSTRAINT fk_rsc_round  FOREIGN KEY (round_id)  REFERENCES rounds(id)  ON DELETE CASCADE,
  CONSTRAINT fk_rsc_player FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
  CONSTRAINT ck_rsc_points CHECK (points <= 80)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Chat + system lines ("Ravi joined", "Police caught the Kallan!").
CREATE TABLE messages (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  room_id     BIGINT UNSIGNED NOT NULL,
  player_id   BIGINT UNSIGNED NULL,                 -- NULL for system lines
  kind        ENUM('chat','system','emoji') NOT NULL DEFAULT 'chat',
  body        VARCHAR(500) NOT NULL,
  created_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_msg_room_id (room_id, id),                 -- poll: WHERE room_id=? AND id>?
  KEY ix_msg_player (player_id),
  CONSTRAINT fk_msg_room   FOREIGN KEY (room_id)   REFERENCES rooms(id)   ON DELETE CASCADE,
  CONSTRAINT fk_msg_player FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Idempotency: a double-tap sends the same action_id twice; the second is ignored.
CREATE TABLE actions_log (
  action_id   CHAR(16) NOT NULL,                    -- random, made by the browser per tap
  player_id   BIGINT UNSIGNED NOT NULL,
  room_id     BIGINT UNSIGNED NOT NULL,
  action      VARCHAR(24) NOT NULL,
  created_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (player_id, action_id),
  KEY ix_al_room (room_id),
  KEY ix_al_created (created_at),
  CONSTRAINT fk_al_player FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
  CONSTRAINT fk_al_room   FOREIGN KEY (room_id)   REFERENCES rooms(id)   ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Whole-round state for Kazhutha and Thaayam. Never sent to browsers as-is.
CREATE TABLE game_states (
  round_id    BIGINT UNSIGNED PRIMARY KEY,
  state       JSON NOT NULL,
  updated_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_gs_round FOREIGN KEY (round_id) REFERENCES rounds(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10–14. Installable app, push notifications, developer page, releases (same as migrations/003).
-- One row per phone/browser that allowed notifications.
CREATE TABLE push_subscriptions (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  player_id     BIGINT UNSIGNED NOT NULL,
  endpoint      VARCHAR(1000) NOT NULL,
  endpoint_hash CHAR(64)      NOT NULL,          -- sha256(endpoint), for the unique key
  created_at    DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  last_ok_at    DATETIME(3)   NULL,
  fail_count    TINYINT UNSIGNED NOT NULL DEFAULT 0,
  UNIQUE KEY uq_push_endpoint (endpoint_hash),
  KEY ix_push_player (player_id),
  CONSTRAINT fk_push_player FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Each player's notification inbox. Text is a message key + values, shown in the player's language.
CREATE TABLE notifications (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  player_id   BIGINT UNSIGNED NOT NULL,
  kind        ENUM('turn','start','broadcast','update') NOT NULL,
  body        VARCHAR(1000) NOT NULL,             -- JSON {"k": key, "p": {...}} or {"title": .., "text": ..} for broadcasts
  url         VARCHAR(300) NOT NULL DEFAULT '',
  created_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  read_at     DATETIME(3) NULL,
  pushed      TINYINT(1)  NOT NULL DEFAULT 0,      -- 0 = push still to send
  KEY ix_notif_player (player_id, id),
  KEY ix_notif_pushed (pushed, created_at),
  CONSTRAINT fk_notif_player FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- People allowed into admin.php. Created from the command line: php tools/create_developer.php <name>
CREATE TABLE developers (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username      VARCHAR(40)  NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at    DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  last_login_at DATETIME(3)  NULL,
  UNIQUE KEY uq_dev_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Releases: version + notes, and optionally an Android .apk for people who install outside the Play Store.
CREATE TABLE app_releases (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  version       VARCHAR(20)  NOT NULL,
  notes         VARCHAR(1000) NOT NULL DEFAULT '',
  file_name     VARCHAR(80)  NULL,                 -- random name inside uploads/
  file_size     INT UNSIGNED NULL,
  sha256        CHAR(64)     NULL,
  published_at  DATETIME(3)  NULL,                 -- NULL = draft
  created_by    BIGINT UNSIGNED NULL,
  created_at    DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_release_version (version),
  CONSTRAINT fk_release_dev FOREIGN KEY (created_by) REFERENCES developers(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Small key/value settings (current app version, etc).
CREATE TABLE app_settings (
  k  VARCHAR(40)  NOT NULL PRIMARY KEY,
  v  VARCHAR(1000) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO app_settings (k, v) VALUES ('app_version', '1.0.0');

-- Voice chat / group call (migration 004)
-- and the short connection messages (offer / answer) the phones swap to find each other.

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
