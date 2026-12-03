-- KAITHI migration 003: installable app, push notifications, developer page, releases.
SET NAMES utf8mb4;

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
