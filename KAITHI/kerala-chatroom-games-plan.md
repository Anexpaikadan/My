# Kerala Chat-Room Games — Build Plan (PHP + MySQL)

A web app where a host creates a game room, shares it on WhatsApp, friends join from the link, and when the room is full everyone plays the chosen game while chatting in the same room.

Games in v1:
- **Kallan-Police** (Raja · Manthri · Police · Kallan chit game), 4 players
- **Rummy** (13-card Indian rummy), 2–6 players

Points only. No real money, no deposits, no prizes. Real-money rummy is a legal problem in both India and Saudi Arabia.

---

## 1. How it works for players

1. **Host** opens the app → picks a game → sets the number of players → taps **Create room**.
2. The app makes a room code (e.g. `K7QM2X`) and shows a **Share on WhatsApp** button:
   `https://wa.me/?text=` + urlencode(`🎲 Kallan-Police — join my room (1/4): https://yoursite/game/join.php?r=K7QM2X`)
   On phones, also offer `navigator.share()`.
3. **Friends** tap the link → `join.php` shows the game name, who's in, and seats left → they type a nickname → they're in the lobby.
4. The **lobby** has a live player list and chat. When the room is **full**, the game **auto-starts**. The host can also start early once the minimum number of players has joined.
5. After the last round: a **final scoreboard**, plus **Rematch** (same room, same people) or **Share result** to WhatsApp.

## 2. Stack

| layer | choice | why |
| --- | --- | --- |
| web | PHP 8 + plain HTML/CSS/JS | Runs on Hostinger shared hosting with no build step |
| realtime | **AJAX polling every 1.5 s** | Shared hosting can't run a WebSocket server. Polling is fine for 2–6 players per room |
| database | MySQL 8 / MariaDB (InnoDB, utf8mb4) | Already on Hostinger; transactions + row locks for game moves |
| DB access | PDO with prepared statements | No ORM needed |
| auth | Guest players: random token in cookie + localStorage, stored as sha256 | No signup friction; a refresh or reconnect keeps the seat |
| jobs | Hostinger cron, hourly `cron/cleanup.php` | Removes abandoned rooms and old action logs |
| payments / email | none | Points-only game |
| hosting | Subfolder or subdomain on an existing domain | e.g. `/game/` |

**Realtime upgrade path:** if traffic grows, move polling to a small Node/Socket.IO or Pusher/Ably channel. The PHP API stays the source of truth.

## 3. Folder structure

```
/game
  index.php            S1 Home — pick game, create room
  join.php             S2 Join page (WhatsApp link target, Open Graph preview tags)
  room.php             S3 Lobby + S4/S6 game table + chat (one page, views switch by state)
  api.php              JSON router: ?action=...
  /lib
    db.php             PDO connect, SET time_zone = '+00:00'
    auth.php           player token → player row
    room.php           create/join/leave/start, version bump, system messages
    kp.php             Kallan-Police engine
    rummy.php          Rummy engine (deck, deal, validate, score)
    view.php           builds each player's view (hides other players' cards/chits)
  /assets
    app.js             polling loop, render, actions with action_id
    style.css
    /cards             card SVGs (original artwork)
  /cron
    cleanup.php
  config.php           DB credentials (outside public_html if possible)
```

## 4. Screens

| ID | Screen | Contents |
| --- | --- | --- |
| S1 | Home | Nickname, game picker (Kallan-Police / Rummy), players 2–6, rounds, Create |
| S2 | Join | Game, host name, "3/4 joined", nickname box, Join. Shows "Room full" or "Game started" when you can't join |
| S3 | Lobby | Seats, ready status, chat, WhatsApp share button, host "Start now" |
| S4 | Kallan-Police table | My chit (flip animation), revealed chits, Police picks a suspect, chat |
| S5 | Round result | Who was who, points this round, running totals, next-round countdown |
| S6 | Rummy table | My 13 cards (drag to group), stock, discard pile, wild joker, timer, Drop / Declare |
| S7 | Final results | Ranking, Rematch, Share result to WhatsApp |

## 5. Game rules (server enforces everything)

### Kallan-Police (4 players)
- Each round, 4 chits are shuffled (`random_int` Fisher–Yates) and dealt: **Raja 1000, Manthri 800, Police 100, Kallan 0**. Points are editable in the room's `settings` JSON.
- Raja is revealed to everyone. Police is revealed next.
- Police picks which of the 2 unrevealed players is the Kallan.
  - **Correct:** everyone gets their chit's points.
  - **Wrong:** Police and Kallan **swap** points.
- 5 / 10 rounds (host's choice). Highest total wins.
- If Police doesn't guess within 30 s, the server picks at random.

### Rummy (13-card Indian rummy, 2–6 players)
- 2–4 players: 1 deck + 1 printed joker. 5–6 players: 2 decks + 2 jokers. Random wild-joker rank each round.
- Turn: **draw** (stock or discard pile) → **discard** one card. 30 s turn timer.
- **Declare** needs every card grouped, with at least **2 sequences, one of them pure** (no jokers). The rest can be sets or sequences.
- Scoring: the winner gets 0. Each loser gets the value of ungrouped cards, **capped at 80**. First drop 20, middle drop 40, wrong show 80.
- Lowest total after N deals wins (or a "pool 101" mode later).
- Shuffling, dealing and validation happen **only on the server**. The browser only sends "draw from stock", "discard 7H", "declare with these groups".

## 6. Database (10 tables)

Access rule: **every query checks in PHP** that the caller (from their token) is seated in that room. There's no row-level security in MySQL, so the data layer does it.

| table | purpose |
| --- | --- |
| `players` | guest identity (token hash, nickname, last_seen_at) |
| `rooms` | code, game, host, max_players, status, settings JSON, round counters, **version** |
| `room_players` | seat, running score, active/away/left. Unique (room, seat) stops double-booking the last seat |
| `rounds` | one row per round: phase, whose turn, turn_deadline |
| `kp_chits` | secret role per player per round. Unique (round, role) |
| `kp_guesses` | Police's single guess per round (round_id is the primary key, so guesses can't be repeated) |
| `rummy_states` | full deal as JSON (stock, discard, hands). Never sent to browsers |
| `rummy_scores` | per-player result and penalty per deal |
| `messages` | chat + system lines, polled by `id > last_seen` |
| `actions_log` | `(player_id, action_id)` primary key, so a double tap counts once |

Full SQL is in the appendix.

## 7. API (`api.php?action=…`, JSON)

| method · action | does | who | input | output |
| --- | --- | --- | --- | --- |
| POST `hello` | create/refresh guest player | anyone | nickname | player token (cookie) |
| POST `room_create` | make room + share link | player | game, max_players, rounds | code, join_url, whatsapp_url |
| GET `room_info` | preview for join page | anyone | code | game, host, seats taken/total, status |
| POST `room_join` | take a free seat | player | code | seat or error `full` / `started` |
| POST `room_leave` | leave seat | seated player | code | ok |
| POST `room_start` | start early | host | code | ok |
| GET `poll` | new chat + my view if changed | seated player | code, since_msg, v | messages[], version, view? |
| POST `chat` | send message/emoji | seated player | code, body, action_id | ok |
| POST `kp_guess` | Police picks suspect | Police this round | code, target_seat, action_id | round result |
| POST `rummy_draw` | draw from stock/discard | player whose turn it is | code, from, action_id | card |
| POST `rummy_discard` | discard a card | player whose turn it is | code, card, action_id | ok |
| POST `rummy_drop` | drop out of deal | seated player, own turn | code, action_id | penalty |
| POST `rummy_declare` | show hand | player whose turn it is | code, groups[], action_id | valid / wrong show |
| POST `rematch` | new game, same room | host | code | ok |

Every write action:
1. `BEGIN` → `SELECT … FROM rooms WHERE code=? FOR UPDATE`
2. Insert into `actions_log` (a duplicate means it's already done, so return ok)
3. Check it's legal (right phase, right turn, card actually in hand)
4. Apply the move, add a system message, `version = version + 1`
5. `COMMIT`

**Poll flow:** the client sends `v`. If the room's version equals `v`, return only new messages (tiny response). Otherwise also return `view.php`'s per-player state. Poll also updates `last_seen_at` and does **lazy timeouts**: if `turn_deadline` has passed, auto-act (Police random guess, rummy auto-discard, or drop after 2 timeouts).

**Webhooks:** none. **Cron:** `cleanup.php` hourly marks rooms `abandoned` after 2 h with no activity, deletes them after 24 h, and prunes `actions_log` older than 1 day.

## 8. The parts that bite

- **No WebSockets on shared hosting:** use polling. Keep `poll` cheap (one indexed query when nothing changed). 6 players × 1 request/1.5 s ≈ 4 req/s per room. Watch Hostinger's entry-process limit. Slow down to 3 s when the tab is hidden (`visibilitychange`).
- **Cheating:** hands, chits and the deck stay on the server. `view.php` only sends a player their own cards, card counts for others, and the top discard.
- **Races:** two players hitting "join" on the last seat, or two moves at once. Use the room row lock plus the unique seat index.
- **Idempotency:** a double tap or a retry on bad mobile data could repeat a move. The `action_id` in `actions_log` makes the second request a no-op.
- **Stale moves:** the client sends the version it saw. Reject a move if it isn't that player's turn anymore.
- **Timers without a background worker:** enforce deadlines on the next poll from *anyone* in the room.
- **Disconnects:** no poll for 30 s → mark `away`. Their turns time out automatically. They rejoin from the same browser via the token.
- **Fair shuffle:** `random_int()` Fisher–Yates, not `rand()` / `shuffle()`.
- **XSS:** escape nicknames and chat (`textContent` in JS, `htmlspecialchars` in PHP). Limit length to 500 chars. Rate-limit chat to 1 message/sec.
- **Room code guessing:** 6 chars from a 31-letter alphabet ≈ 887 million codes. Rate-limit `room_info` / `room_join` per IP.
- **Time zones:** store UTC, show local time in the browser. Timers use server time only.
- **WhatsApp preview:** `join.php` needs `og:title`, `og:description` and `og:image` so the link shows a nice card in the chat.
- **Privacy:** no phone numbers or emails collected. Delete rooms and chat after 24 h.

## 9. Build order

1. **Vertical slice (core loop, ugly is fine)**
   S1 → S2 → S3 → S4 → S5. Tables: `players`, `rooms`, `room_players`, `messages`, `rounds`, `kp_chits`, `kp_guesses`, `actions_log`. Actions: `hello`, `room_create`, `room_info`, `room_join`, `poll`, `chat`, `kp_guess`.
   Done when: you create a room on your phone, share it to a WhatsApp group, 3 friends join, and one Kallan-Police round finishes with correct points.
2. **Must-haves:** multiple rounds + totals (S7), auto-start when full, host start early, leave/rejoin, away/timeout handling, rematch, cleanup cron.
3. **Rummy:** deck + deal + wild joker, draw/discard, drag-to-group hand (S6), declare validation (unit-test this heavily), scoring + drops, turn timer.
4. **Should-haves:** Malayalam / English toggle, sounds and chit-flip animation, emoji reactions, "share result to WhatsApp".
5. **Could-haves:** installable PWA, more Kerala games (e.g. Seven Stones / Lagori scoreboard, Aadu Puli Attam board game), spectator mode, polling → WebSocket upgrade.

## 10. Testing checklist

- 4 browsers (or incognito windows) join the same room; the last seat is taken by exactly one person when two tap together.
- Refresh mid-game: same seat, same cards.
- Kill one player's network: they become away, their turns time out, and the game continues.
- Double-tap discard: only one card leaves the hand.
- Rummy declare: valid hand, no pure sequence, wild joker used as a filler, 2-deck duplicates, wrong show = 80.
- Open dev tools as a player and confirm no other player's cards or chits appear in any response.

---

## Appendix — MySQL schema

Run once in phpMyAdmin.

```sql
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
  game            ENUM('kallan_police','rummy') NOT NULL,
  host_player_id  BIGINT UNSIGNED NOT NULL,
  max_players     TINYINT UNSIGNED NOT NULL,
  status          ENUM('waiting','playing','finished','abandoned') NOT NULL DEFAULT 'waiting',
  settings        JSON         NOT NULL,            -- rounds, points table, turn seconds, decks
  rounds_total    TINYINT UNSIGNED NOT NULL DEFAULT 5,
  current_round   TINYINT UNSIGNED NOT NULL DEFAULT 0,
  version         INT UNSIGNED NOT NULL DEFAULT 1,  -- bumped on every state change; polling compares it
  created_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_rooms_code (code),
  KEY ix_rooms_host (host_player_id),
  KEY ix_rooms_status_updated (status, updated_at),
  CONSTRAINT fk_rooms_host FOREIGN KEY (host_player_id) REFERENCES players(id) ON DELETE CASCADE,
  CONSTRAINT ck_rooms_max CHECK (max_players BETWEEN 2 AND 6)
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
```
