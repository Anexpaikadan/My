<?php
declare(strict_types=1);

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
const AWAY_SECONDS = 30;
const GAMES = ['kallan_police', 'rummy', 'kazhutha', 'thaayam', 'ludo'];

/**
 * Per game: player limits, allowed round counts, whether the lowest total wins,
 * and the defaults an open "Play online" table uses.
 */
function game_meta(string $game): array
{
    switch ($game) {
        case 'kallan_police':
            return ['name' => 'Kallan-Police', 'min' => 4, 'max' => 4, 'rounds' => [5, 10], 'low_wins' => false,
                    'quick' => ['max' => 4, 'rounds' => 5]];
        case 'rummy':
            return ['name' => 'Rummy', 'min' => 2, 'max' => 6, 'rounds' => [1, 3, 5], 'low_wins' => true,
                    'quick' => ['max' => 4, 'rounds' => 3]];
        case 'kazhutha':
            return ['name' => 'Kazhutha', 'min' => 3, 'max' => 8, 'rounds' => [1, 3, 5], 'low_wins' => true,
                    'quick' => ['max' => 5, 'rounds' => 3]];
        case 'ludo':
            return ['name' => 'Ludo', 'min' => 2, 'max' => 4, 'rounds' => [1, 3], 'low_wins' => false,
                    'quick' => ['max' => 4, 'rounds' => 1]];
        case 'thaayam':
            return ['name' => 'Thaayam', 'min' => 2, 'max' => 4, 'rounds' => [1, 3], 'low_wins' => false,
                    'quick' => ['max' => 4, 'rounds' => 1]];
    }
    throw new ApiError('bad_game', 'Unknown game');
}

function game_settings(string $game): array
{
    switch ($game) {
        case 'kallan_police':
            return ['points' => KP_DEFAULT_POINTS, 'guess_seconds' => 30, 'result_seconds' => 7];
        case 'rummy':
            return ['turn_seconds' => 30, 'result_seconds' => 15];
        case 'kazhutha':
            return ['turn_seconds' => 20, 'result_seconds' => 10];
        case 'ludo':
            return ['turn_seconds' => 20, 'result_seconds' => 12, 'pawns' => 4];
        default:
            return ['turn_seconds' => 20, 'result_seconds' => 10];
    }
}

/** Seconds for this seat's turn. Players who left get a quick auto-move so the table keeps going. */
function turn_secs(array $room, int $seat): int
{
    $row = q("SELECT rp.status = 'left' AS gone, p.is_bot FROM room_players rp JOIN players p ON p.id = rp.player_id
              WHERE rp.room_id = ? AND rp.seat = ?", [$room['id'], $seat])->fetch();
    if ($row && (int)$row['is_bot'] === 1) {
        return BOT_THINK_SECONDS;
    }
    return $row && (int)$row['gone'] === 1 ? 3 : (int)(room_settings($room)['turn_seconds'] ?? 30);
}

function new_room_code(): string
{
    do {
        $code = '';
        for ($i = 0; $i < 6; $i++) {
            $code .= CODE_ALPHABET[random_int(0, strlen(CODE_ALPHABET) - 1)];
        }
    } while (q('SELECT 1 FROM rooms WHERE code = ?', [$code])->fetch());
    return $code;
}

function share_info(string $code, string $game, int $joined, int $max): array
{
    $url = base_url() . '/join.php?r=' . $code;
    $text = t('share.text', ['game' => t('game.' . $game), 'n' => $joined, 'max' => $max, 'url' => $url]);
    return [
        'code'         => $code,
        'join_url'     => $url,
        'share_text'   => $text,
        'whatsapp_url' => 'https://wa.me/?text=' . rawurlencode($text),
    ];
}

/** Lock the room row for the rest of the transaction. */
function lock_room(string $code): array
{
    $r = q('SELECT * FROM rooms WHERE code = ? FOR UPDATE', [$code])->fetch();
    if (!$r) {
        throw new ApiError('not_found', 'Room not found', 404);
    }
    return $r;
}

function find_room(string $code): array
{
    $r = q('SELECT * FROM rooms WHERE code = ?', [$code])->fetch();
    if (!$r) {
        throw new ApiError('not_found', 'Room not found', 404);
    }
    return $r;
}

function seat_of(int $roomId, int $playerId): ?array
{
    $rp = q('SELECT * FROM room_players WHERE room_id = ? AND player_id = ?', [$roomId, $playerId])->fetch();
    return $rp ?: null;
}

function require_seat(array $room, array $player): array
{
    $rp = seat_of((int)$room['id'], (int)$player['id']);
    if (!$rp || $rp['status'] === 'left') {
        throw new ApiError('not_seated', 'You are not in this room', 403);
    }
    return $rp;
}

function room_settings(array $room): array
{
    $s = json_decode((string)$room['settings'], true);
    return is_array($s) ? $s : [];
}

function bump_version(int $roomId): void
{
    q('UPDATE rooms SET version = version + 1 WHERE id = ?', [$roomId]);
}

/** System line in the chat, stored as a message key + values so each player reads it in their own language. */
function sys_msg(int $roomId, string $key, array $params = []): void
{
    $body = json_encode(['k' => $key, 'p' => (object)$params], JSON_UNESCAPED_UNICODE);
    q("INSERT INTO messages (room_id, player_id, kind, body) VALUES (?, NULL, 'system', ?)", [$roomId, $body]);
}

/** Record an action id. False means we already did this one (double tap / retry). */
function log_action(int $playerId, int $roomId, string $actionId, string $action): bool
{
    $st = q('INSERT IGNORE INTO actions_log (action_id, player_id, room_id, action) VALUES (?, ?, ?, ?)',
        [$actionId, $playerId, $roomId, $action]);
    return $st->rowCount() === 1;
}

function seated_count(int $roomId): int
{
    return (int)q("SELECT COUNT(*) FROM room_players WHERE room_id = ? AND status <> 'left'", [$roomId])->fetchColumn();
}

// ---------------------------------------------------------------- actions

function room_create(array $p, string $game, int $maxPlayers, int $rounds, array $opts = []): array
{
    rate_limit('room_create', 10, 60);
    game_meta($game);
    $extra = [];
    if ($game === 'ludo' && (int)($opts['pawns'] ?? 4) === 2) {
        $extra['pawns'] = 2;   // quick mode
    }
    return tx(fn() => create_room_row($p, $game, $maxPlayers, $rounds, false, $extra));
}

/** Insert a room with its host in seat 0. Caller runs inside a transaction. */
function create_room_row(array $p, string $game, int $maxPlayers, int $rounds, bool $public, array $extra = []): array
{
    $meta = game_meta($game);
    $maxPlayers = max($meta['min'], min($meta['max'], $maxPlayers));
    $rounds = in_array($rounds, $meta['rounds'], true) ? $rounds : $meta['quick']['rounds'];
    $code = new_room_code();
    q('INSERT INTO rooms (code, game, is_public, host_player_id, max_players, settings, rounds_total) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [$code, $game, $public ? 1 : 0, $p['id'], $maxPlayers, json_encode($extra + game_settings($game)), $rounds]);
    $roomId = (int)db()->lastInsertId();
    q('INSERT INTO room_players (room_id, player_id, seat) VALUES (?, ?, 0)', [$roomId, $p['id']]);
    sys_msg($roomId, $public ? 'sys.opened_table' : 'sys.made_room', ['name' => $p['nickname']]);
    return share_info($code, $game, 1, $maxPlayers);
}

/**
 * "Play online now": sit at the oldest open table for this game that has a free seat,
 * or open a new one. Returns the room code.
 */
function quick_match(array $p, string $game): array
{
    rate_limit('quick_match', 20, 60);
    $meta = game_meta($game);
    return tx(function () use ($p, $game, $meta) {
        $mine = q("SELECT r.code FROM rooms r JOIN room_players rp ON rp.room_id = r.id
                   WHERE rp.player_id = ? AND rp.status <> 'left' AND r.is_public = 1 AND r.status IN ('waiting', 'playing')
                     AND r.game = ? LIMIT 1", [$p['id'], $game])->fetchColumn();
        if ($mine) {
            return ['code' => $mine, 'joined' => 'already'];
        }
        $r = q("SELECT r.* FROM rooms r
                WHERE r.is_public = 1 AND r.status = 'waiting' AND r.game = ?
                  AND (SELECT COUNT(*) FROM room_players rp WHERE rp.room_id = r.id) < r.max_players
                ORDER BY r.created_at LIMIT 1 FOR UPDATE", [$game])->fetch();
        if ($r) {
            join_locked($p, $r);
            return ['code' => $r['code'], 'joined' => 'table'];
        }
        $info = create_room_row($p, $game, $meta['quick']['max'], $meta['quick']['rounds'], true);
        return ['code' => $info['code'], 'joined' => 'new'];
    });
}

/**
 * Open tables look for real players for BOT_WAIT_SECONDS (counted from when the table opened, or from the
 * rematch); then computer players take the empty seats and the game starts.
 */
function public_autostart(array $room): bool
{
    if ($room['status'] !== 'waiting' || !(int)$room['is_public'] || public_autostart_ms($room) > 0) {
        return false;
    }
    return tx(function () use ($room) {
        $r = lock_room($room['code']);
        if ($r['status'] !== 'waiting' || public_autostart_ms($r) > 0 || humans_seated((int)$r['id']) === 0) {
            return false;
        }
        bot_fill($r);
        start_game((int)$r['id']);
        bump_version((int)$r['id']);
        return true;
    });
}

function room_info(string $code): array
{
    rate_limit('room_info', 30, 60);
    $r = find_room($code);
    $meta = game_meta($r['game']);
    $host = q('SELECT nickname FROM players WHERE id = ?', [$r['host_player_id']])->fetchColumn();
    $names = q("SELECT p.nickname FROM room_players rp JOIN players p ON p.id = rp.player_id
                WHERE rp.room_id = ? AND rp.status <> 'left' ORDER BY rp.seat", [$r['id']])->fetchAll(PDO::FETCH_COLUMN);
    return [
        'code'        => $r['code'],
        'game'        => $r['game'],
        'game_name'   => $meta['name'],
        'host'        => (string)$host,
        'players'     => $names,
        'taken'       => count($names),
        'max_players' => (int)$r['max_players'],
        'status'      => $r['status'],
        'rounds'      => (int)$r['rounds_total'],
    ];
}

function room_join(array $p, string $code): array
{
    rate_limit('room_join', 20, 60);
    return tx(fn() => join_locked($p, lock_room($code)));
}

/** Take a seat in a room the caller has already locked. */
function join_locked(array $p, array $r): array
{
    {
        $roomId = (int)$r['id'];
        $rp = seat_of($roomId, (int)$p['id']);

        if ($rp) { // already have a seat: this is a rejoin
            if ($rp['status'] === 'left') {
                q("UPDATE room_players SET status = 'active' WHERE id = ?", [$rp['id']]);
                sys_msg($roomId, 'sys.back', ['name' => $p['nickname']]);
                bump_version($roomId);
            }
            return ['seat' => (int)$rp['seat']];
        }
        if ($r['status'] === 'finished' || $r['status'] === 'abandoned') {
            throw new ApiError('over', 'This game is over', 409);
        }
        if ($r['status'] !== 'waiting') {
            throw new ApiError('started', 'This game has already started', 409);
        }
        $taken = array_map('intval', q('SELECT seat FROM room_players WHERE room_id = ?', [$roomId])->fetchAll(PDO::FETCH_COLUMN));
        $max = (int)$r['max_players'];
        if (count($taken) >= $max) {
            throw new ApiError('full', 'Sorry, the room is full', 409);
        }
        $seat = 0;
        while (in_array($seat, $taken, true)) {
            $seat++;
        }
        q('INSERT INTO room_players (room_id, player_id, seat) VALUES (?, ?, ?)', [$roomId, $p['id'], $seat]);
        sys_msg($roomId, 'sys.joined', ['name' => $p['nickname'], 'n' => count($taken) + 1, 'max' => $max]);
        if (count($taken) + 1 === $max) {
            start_game($roomId);
        }
        bump_version($roomId);
        return ['seat' => $seat];
    }
}

function room_start(array $p, string $code): array
{
    return tx(function () use ($p, $code) {
        $r = lock_room($code);
        require_seat($r, $p);
        if ((int)$r['host_player_id'] !== (int)$p['id']) {
            throw new ApiError('not_host', 'Only the host can start', 403);
        }
        if ($r['status'] !== 'waiting') {
            throw new ApiError('started', 'The game has already started', 409);
        }
        $meta = game_meta($r['game']);
        $n = seated_count((int)$r['id']);
        if ($n < $meta['min']) {
            throw new ApiError('need_players', "{$meta['name']} needs at least {$meta['min']} players", 409);
        }
        start_game((int)$r['id']);
        bump_version((int)$r['id']);
        return [];
    });
}

function room_leave(array $p, string $code): array
{
    return tx(function () use ($p, $code) {
        $r = lock_room($code);
        $roomId = (int)$r['id'];
        $rp = seat_of($roomId, (int)$p['id']);
        if (!$rp || $rp['status'] === 'left') {
            return [];
        }
        voice_drop($roomId, (int)$p['id']);
        if ($r['status'] === 'waiting') {
            q('DELETE FROM room_players WHERE id = ?', [$rp['id']]);
            sys_msg($roomId, 'sys.left', ['name' => $p['nickname']]);
            if ((int)$r['host_player_id'] === (int)$p['id']) {
                $next = q('SELECT rp.player_id, pl.nickname FROM room_players rp JOIN players pl ON pl.id = rp.player_id
                           WHERE rp.room_id = ? AND pl.is_bot = 0 ORDER BY rp.seat LIMIT 1', [$roomId])->fetch();
                if ($next) {
                    q('UPDATE rooms SET host_player_id = ? WHERE id = ?', [$next['player_id'], $roomId]);
                    sys_msg($roomId, 'sys.new_host', ['name' => $next['nickname']]);
                } else {
                    q("UPDATE rooms SET status = 'abandoned' WHERE id = ?", [$roomId]);
                }
            }
        } else {
            q("UPDATE room_players SET status = 'left' WHERE id = ?", [$rp['id']]);
            sys_msg($roomId, 'sys.left_game', ['name' => $p['nickname']]);
            if ($r['status'] === 'playing' && $r['game'] === 'rummy') {
                rm_on_leave($r, (int)$rp['seat']);
            }
            if (humans_seated($roomId) === 0) { // only computer players left: close the table
                q("UPDATE rooms SET status = 'abandoned' WHERE id = ?", [$roomId]);
            }
        }
        bump_version($roomId);
        return [];
    });
}

function rematch(array $p, string $code): array
{
    return tx(function () use ($p, $code) {
        $r = lock_room($code);
        require_seat($r, $p);
        $roomId = (int)$r['id'];
        if ((int)$r['host_player_id'] !== (int)$p['id']) {
            throw new ApiError('not_host', 'Only the host can start a rematch', 403);
        }
        if ($r['status'] !== 'finished') {
            throw new ApiError('not_finished', 'The game is still going', 409);
        }
        q('DELETE FROM rounds WHERE room_id = ?', [$roomId]); // cascades to chits and guesses
        q("DELETE FROM room_players WHERE room_id = ? AND status = 'left'", [$roomId]);
        q("UPDATE room_players SET score = 0, status = 'active' WHERE room_id = ?", [$roomId]);
        q("UPDATE rooms SET status = 'waiting', current_round = 0, search_from = NOW(3) WHERE id = ?", [$roomId]);
        sys_msg($roomId, 'sys.rematch', ['name' => $p['nickname']]);
        if (seated_count($roomId) >= (int)$r['max_players']) {
            start_game($roomId);
        }
        bump_version($roomId);
        return [];
    });
}

/** On open tables strangers can only send these: quick phrases (translated on each phone) and emoji. */
const QUICK_CHAT = ['qc.hi', 'qc.gl', 'qc.nice', 'qc.wp', 'qc.hurry', 'qc.oops', 'qc.thanks', 'qc.gg',
                    '👏', '😂', '🔥', '😮', '🙏', '🚓', '😈'];

function chat(array $p, string $code, string $body, string $actionId): array
{
    $body = clean_text($body, 500);
    if ($body === '') {
        throw new ApiError('empty', 'Type a message');
    }
    $r = find_room($code);
    require_seat($r, $p);
    $roomId = (int)$r['id'];
    $public = (int)$r['is_public'] === 1;
    if ($public && !in_array($body, QUICK_CHAT, true)) {
        throw new ApiError('quick_only', 'On open tables you can send quick phrases and emoji only', 403);
    }
    $recent = q('SELECT 1 FROM messages WHERE room_id = ? AND player_id = ? AND created_at > NOW(3) - INTERVAL 1 SECOND LIMIT 1',
        [$roomId, $p['id']])->fetch();
    if ($recent) {
        throw new ApiError('slow_down', 'One message a second, please', 429);
    }
    if (!log_action((int)$p['id'], $roomId, $actionId, 'chat')) {
        return ['dup' => true];
    }
    q('INSERT INTO messages (room_id, player_id, kind, body) VALUES (?, ?, ?, ?)',
        [$roomId, $p['id'], $public ? 'emoji' : 'chat', $body]);
    return [];
}

// ---------------------------------------------------------------- game dispatch

function start_game(int $roomId): void
{
    $r = q('SELECT * FROM rooms WHERE id = ?', [$roomId])->fetch();
    q("UPDATE rooms SET status = 'playing', current_round = 0 WHERE id = ?", [$roomId]);
    sys_msg($roomId, 'sys.game_on');
    notify_room_started($r);
    start_round($r['game'], $roomId);
}

function start_round(string $game, int $roomId): void
{
    switch ($game) {
        case 'kallan_police': kp_start_round($roomId); break;
        case 'rummy': rm_start_deal($roomId); break;
        case 'kazhutha': kz_start_round($roomId); break;
        case 'ludo': ld_start_round($roomId); break;
        default: th_start_round($roomId);
    }
}

/** Lazy timers: whoever polls first after a deadline moves the game on. */
function game_tick(array $room): bool
{
    if ($room['status'] !== 'playing') {
        return false;
    }
    switch ($room['game']) {
        case 'kallan_police': return kp_tick($room);
        case 'rummy': return rm_tick($room);
        case 'kazhutha': return kz_tick($room);
        case 'ludo': return ld_tick($room);
        default: return th_tick($room);
    }
}

function finish_game(int $roomId): void
{
    $game = q('SELECT game FROM rooms WHERE id = ?', [$roomId])->fetchColumn();
    q("UPDATE rooms SET status = 'finished' WHERE id = ?", [$roomId]);
    q('UPDATE rounds SET turn_deadline = NULL WHERE room_id = ?', [$roomId]);
    $order = game_meta($game)['low_wins'] ? 'ASC' : 'DESC'; // rummy, kazhutha: fewest points wins
    $rows = q("SELECT p.nickname, rp.score FROM room_players rp JOIN players p ON p.id = rp.player_id
               WHERE rp.room_id = ? AND rp.status <> 'left' ORDER BY rp.score {$order}", [$roomId])->fetchAll();
    if ($rows) {
        $top = (int)$rows[0]['score'];
        $winners = array_column(array_filter($rows, fn($x) => (int)$x['score'] === $top), 'nickname');
        sys_msg($roomId, 'sys.game_over', ['names' => implode(' & ', $winners), 'score' => $top]);
    }
    bot_goodbye($roomId);
}

// ---------------------------------------------------------------- poll

function poll(array $p, string $code, int $since, int $clientVersion): array
{
    $r = find_room($code);
    $rp = require_seat($r, $p);
    $roomId = (int)$r['id'];

    q('UPDATE players SET last_seen_at = NOW(3) WHERE id = ? AND last_seen_at < NOW(3) - INTERVAL 5 SECOND', [$p['id']]);

    if (game_tick($r) || public_autostart($r)) {
        $r = find_room($code);
    }

    if ($since <= 0) {
        $msgs = q('SELECT * FROM (
                     SELECT m.id, m.kind, m.body, m.player_id, m.created_at, p.nickname
                     FROM messages m LEFT JOIN players p ON p.id = m.player_id
                     WHERE m.room_id = ? ORDER BY m.id DESC LIMIT 50) t ORDER BY id', [$roomId])->fetchAll();
    } else {
        $msgs = q('SELECT m.id, m.kind, m.body, m.player_id, m.created_at, p.nickname
                   FROM messages m LEFT JOIN players p ON p.id = m.player_id
                   WHERE m.room_id = ? AND m.id > ? ORDER BY m.id LIMIT 100', [$roomId, $since])->fetchAll();
    }
    $messages = array_map(fn($m) => [
        'id'   => (int)$m['id'],
        'kind' => $m['kind'],
        'body' => $m['body'],
        'name' => $m['nickname'],
        'mine' => $m['player_id'] !== null && (int)$m['player_id'] === (int)$p['id'],
        'at'   => str_replace(' ', 'T', (string)$m['created_at']) . 'Z',
    ], $msgs);

    $presence = q('SELECT rp.seat, (p.is_bot = 0 AND p.last_seen_at < NOW(3) - INTERVAL ' . AWAY_SECONDS . ' SECOND) AS away
                   FROM room_players rp JOIN players p ON p.id = rp.player_id WHERE rp.room_id = ?', [$roomId])->fetchAll();

    $out = [
        'version'  => (int)$r['version'],
        'messages' => $messages,
        'away'     => array_values(array_map(fn($x) => (int)$x['seat'], array_filter($presence, fn($x) => (int)$x['away'] === 1))),
    ];
    if ($clientVersion !== (int)$r['version']) {
        $out['view'] = build_view($r, $rp);
    }
    $voice = voice_poll($r, $p);
    if ($voice !== null) {
        $out['voice'] = $voice;
    }
    return $out;
}
