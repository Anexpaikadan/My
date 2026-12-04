<?php
declare(strict_types=1);

// Kallan-Police: Raja · Manthri · Police · Kallan
const KP_ROLES = ['raja', 'manthri', 'police', 'kallan'];
const KP_DEFAULT_POINTS = ['raja' => 1000, 'manthri' => 800, 'police' => 100, 'kallan' => 0];

function kp_points(array $room): array
{
    $pts = room_settings($room)['points'] ?? [];
    return array_merge(KP_DEFAULT_POINTS, array_map('intval', is_array($pts) ? $pts : []));
}

function kp_current_round(array $room): ?array
{
    $round = q('SELECT *, (turn_deadline IS NOT NULL AND turn_deadline < NOW(3)) AS due
                FROM rounds WHERE room_id = ? AND round_no = ?', [$room['id'], $room['current_round']])->fetch();
    return $round ?: null;
}

/** Deal a new round. Caller holds the room lock. */
function kp_start_round(int $roomId): void
{
    $room = q('SELECT * FROM rooms WHERE id = ?', [$roomId])->fetch();
    $settings = room_settings($room);
    $no = (int)$room['current_round'] + 1;

    $seats = q('SELECT rp.seat, rp.player_id, p.nickname FROM room_players rp JOIN players p ON p.id = rp.player_id
                WHERE rp.room_id = ? ORDER BY rp.seat', [$roomId])->fetchAll();
    if (count($seats) !== 4) {
        throw new ApiError('need_four', 'Kallan-Police needs exactly 4 players', 409);
    }
    $roles = fy_shuffle(KP_ROLES);

    q('UPDATE rooms SET current_round = ? WHERE id = ?', [$no, $roomId]);
    $secs = (int)($settings['guess_seconds'] ?? 30);
    q("INSERT INTO rounds (room_id, round_no, phase, turn_deadline)
       VALUES (?, ?, 'guess', NOW(3) + INTERVAL {$secs} SECOND)", [$roomId, $no]);
    $roundId = (int)db()->lastInsertId();

    $raja = $police = '';
    foreach ($seats as $i => $s) {
        $role = $roles[$i];
        $revealed = ($role === 'raja' || $role === 'police') ? 1 : 0;
        q('INSERT INTO kp_chits (round_id, player_id, role, revealed) VALUES (?, ?, ?, ?)',
            [$roundId, $s['player_id'], $role, $revealed]);
        if ($role === 'raja') {
            $raja = $s['nickname'];
        }
        if ($role === 'police') {
            $police = $s['nickname'];
            q('UPDATE rounds SET turn_seat = ? WHERE id = ?', [$s['seat'], $roundId]);
            if (seat_is_bot($roomId, (int)$s['seat'])) { // a computer Police thinks for a few seconds
                q('UPDATE rounds SET turn_deadline = NOW(3) + INTERVAL ' . (BOT_THINK_SECONDS + 1) . ' SECOND WHERE id = ?', [$roundId]);
            }
            notify_seat($room, (int)$s['seat'], 'turn', 'notif.turn_police');
        }
    }
    sys_msg($roomId, 'sys.kp_round', ['no' => $no, 'raja' => $raja, 'police' => $police]);
}

/** Police names a suspect. */
function kp_guess(array $p, string $code, int $targetSeat, string $actionId): array
{
    return tx(function () use ($p, $code, $targetSeat, $actionId) {
        $room = lock_room($code);
        $rp = require_seat($room, $p);
        if (!log_action((int)$p['id'], (int)$room['id'], $actionId, 'kp_guess')) {
            return ['dup' => true];
        }
        if ($room['status'] !== 'playing' || $room['game'] !== 'kallan_police') {
            throw new ApiError('not_now', 'No game running', 409);
        }
        $round = kp_current_round($room);
        if (!$round || $round['phase'] !== 'guess') {
            throw new ApiError('not_now', 'Too late, this round is already decided', 409);
        }
        if ((int)$round['turn_seat'] !== (int)$rp['seat']) {
            throw new ApiError('not_police', 'Only the Police can make the guess', 403);
        }
        kp_resolve($room, $round, $targetSeat, false);
        bump_version((int)$room['id']);
        return [];
    });
}

/** Score the round. Caller holds the room lock. */
function kp_resolve(array $room, array $round, int $targetSeat, bool $timedOut): void
{
    $roomId = (int)$room['id'];
    $chits = q('SELECT c.id, c.player_id, c.role, rp.seat, p.nickname
                FROM kp_chits c
                JOIN room_players rp ON rp.room_id = ? AND rp.player_id = c.player_id
                JOIN players p ON p.id = c.player_id
                WHERE c.round_id = ?', [$roomId, $round['id']])->fetchAll();
    $bySeat = $byRole = [];
    foreach ($chits as $c) {
        $bySeat[(int)$c['seat']] = $c;
        $byRole[$c['role']] = $c;
    }
    $target = $bySeat[$targetSeat] ?? null;
    if (!$target || !in_array($target['role'], ['manthri', 'kallan'], true)) {
        throw new ApiError('bad_target', 'Pick one of the two hidden players');
    }
    $correct = $target['role'] === 'kallan';
    $pts = kp_points($room);

    foreach ($chits as $c) {
        $award = $pts[$c['role']];
        if (!$correct && $c['role'] === 'police') {
            $award = $pts['kallan'];
        } elseif (!$correct && $c['role'] === 'kallan') {
            $award = $pts['police'];
        }
        q('UPDATE kp_chits SET points = ?, revealed = 1 WHERE id = ?', [$award, $c['id']]);
        q('UPDATE room_players SET score = score + ? WHERE room_id = ? AND player_id = ?', [$award, $roomId, $c['player_id']]);
    }
    q('INSERT INTO kp_guesses (round_id, police_player_id, guessed_player_id, correct) VALUES (?, ?, ?, ?)',
        [$round['id'], $byRole['police']['player_id'], $target['player_id'], $correct ? 1 : 0]);

    $secs = (int)(room_settings($room)['result_seconds'] ?? 7);
    q("UPDATE rounds SET phase = 'scored', turn_deadline = NOW(3) + INTERVAL {$secs} SECOND WHERE id = ?", [$round['id']]);

    $police = $byRole['police']['nickname'];
    $kallan = $byRole['kallan']['nickname'];
    $auto = $timedOut ? 1 : 0;
    if ($correct) {
        sys_msg($roomId, 'sys.kp_caught', ['police' => $police, 'kallan' => $kallan, 'auto' => $auto]);
    } else {
        sys_msg($roomId, 'sys.kp_missed', ['police' => $police, 'target' => $target['nickname'], 'kallan' => $kallan, 'auto' => $auto]);
    }
}

/** Handle an expired deadline. Returns true if the game moved on. */
function kp_tick(array $room): bool
{
    $round = kp_current_round($room);
    if (!$round || !(int)$round['due']) {
        return false; // the cheap, common case: nothing to do
    }
    return tx(function () use ($room) {
        $room = lock_room($room['code']);
        if ($room['status'] !== 'playing') {
            return false;
        }
        $round = kp_current_round($room);
        if (!$round || !(int)$round['due']) {
            return false; // someone else already handled it
        }
        $roomId = (int)$room['id'];
        if ($round['phase'] === 'guess') {
            $hidden = q("SELECT rp.seat FROM kp_chits c JOIN room_players rp ON rp.room_id = ? AND rp.player_id = c.player_id
                         WHERE c.round_id = ? AND c.role IN ('manthri', 'kallan')", [$roomId, $round['id']])->fetchAll(PDO::FETCH_COLUMN);
            kp_resolve($room, $round, (int)$hidden[random_int(0, count($hidden) - 1)],
                !seat_is_bot($roomId, (int)$round['turn_seat']));
        } elseif ($round['phase'] === 'scored') {
            if ((int)$room['current_round'] < (int)$room['rounds_total']) {
                kp_start_round($roomId);
            } else {
                finish_game($roomId);
            }
        } else {
            return false;
        }
        bump_version($roomId);
        return true;
    });
}
