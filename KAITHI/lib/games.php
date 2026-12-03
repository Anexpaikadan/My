<?php
declare(strict_types=1);

/* Shared helpers for games whose round state lives in game_states (Kazhutha, Thaayam). */

function gs_load(int $roundId): array
{
    $row = q('SELECT state FROM game_states WHERE round_id = ?', [$roundId])->fetchColumn();
    if ($row === false) {
        throw new ApiError('not_now', 'No round in progress', 409);
    }
    return json_decode((string)$row, true);
}

function gs_save(int $roundId, array $st): void
{
    q('UPDATE game_states SET state = ? WHERE round_id = ?', [json_encode($st), $roundId]);
}

/** Open a new round row + its state. Caller holds the room lock. */
function gs_new_round(array $room, int $turnSeat, array $st): int
{
    $no = (int)$room['current_round'] + 1;
    q('UPDATE rooms SET current_round = ? WHERE id = ?', [$no, $room['id']]);
    $secs = turn_secs($room, $turnSeat);
    q("INSERT INTO rounds (room_id, round_no, phase, turn_seat, turn_deadline)
       VALUES (?, ?, 'turns', ?, NOW(3) + INTERVAL {$secs} SECOND)", [$room['id'], $no, $turnSeat]);
    $roundId = (int)db()->lastInsertId();
    q('INSERT INTO game_states (round_id, state) VALUES (?, ?)', [$roundId, json_encode($st)]);
    return $roundId;
}

/** Current round with 'due' (deadline passed) and 'deadline_ms' (time left). */
function gs_round(array $room): ?array
{
    $r = q('SELECT *, (turn_deadline IS NOT NULL AND turn_deadline < NOW(3)) AS due,
                   CASE WHEN turn_deadline IS NULL THEN NULL
                        ELSE GREATEST(0, TIMESTAMPDIFF(MICROSECOND, NOW(3), turn_deadline)) DIV 1000 END AS deadline_ms
            FROM rounds WHERE room_id = ? AND round_no = ?', [$room['id'], $room['current_round']])->fetch();
    return $r ?: null;
}

function gs_set_turn(array $room, int $roundId, int $seat): void
{
    $secs = turn_secs($room, $seat);
    q("UPDATE rounds SET turn_seat = ?, turn_deadline = NOW(3) + INTERVAL {$secs} SECOND WHERE id = ?", [$seat, $roundId]);
    notify_seat($room, $seat, 'turn', 'notif.turn');
}

/** Close the round: show results for a few seconds, then the next round (or the end) follows on a poll. */
function gs_end_round(array $room, int $roundId, ?int $winnerSeat): void
{
    $secs = (int)(room_settings($room)['result_seconds'] ?? 10);
    q("UPDATE rounds SET phase = 'scored', winner_seat = ?, turn_seat = NULL,
       turn_deadline = NOW(3) + INTERVAL {$secs} SECOND WHERE id = ?", [$winnerSeat, $roundId]);
}

/** After the results pause: next round, or finish the game. Caller holds the room lock. */
function gs_next_or_finish(array $room, int $minPlayers): void
{
    $roomId = (int)$room['id'];
    if ((int)$room['current_round'] < (int)$room['rounds_total'] && seated_count($roomId) >= $minPlayers) {
        start_round($room['game'], $roomId);
    } else {
        finish_game($roomId);
    }
}

/**
 * Shared shape of a game move: lock, de-duplicate, check it is this player's turn in a running round,
 * then hand over to $fn(room, round, state, seat). Bumps the version afterwards.
 */
function gs_move(array $p, string $code, string $actionId, string $action, string $game, callable $fn): array
{
    return tx(function () use ($p, $code, $actionId, $action, $game, $fn) {
        $room = lock_room($code);
        $rp = require_seat($room, $p);
        if (!log_action((int)$p['id'], (int)$room['id'], $actionId, $action)) {
            return ['dup' => true];
        }
        if ($room['status'] !== 'playing' || $room['game'] !== $game) {
            throw new ApiError('not_now', 'No game running', 409);
        }
        $round = gs_round($room);
        if (!$round || $round['phase'] !== 'turns') {
            throw new ApiError('not_now', 'Wait for the next round', 409);
        }
        $seat = (int)$rp['seat'];
        if ((int)$round['turn_seat'] !== $seat) {
            throw new ApiError('not_your_turn', 'It is not your turn', 409);
        }
        $out = $fn($room, $round, gs_load((int)$round['id']), $seat);
        bump_version((int)$room['id']);
        return $out;
    });
}

/** Run $fn under the room lock if the round's deadline has passed. */
function gs_tick(array $room, callable $fn): bool
{
    $round = gs_round($room);
    if (!$round || !(int)$round['due']) {
        return false;
    }
    return tx(function () use ($room, $fn) {
        $room = lock_room($room['code']);
        if ($room['status'] !== 'playing') {
            return false;
        }
        $round = gs_round($room);
        if (!$round || !(int)$round['due']) {
            return false;
        }
        $fn($room, $round);
        bump_version((int)$room['id']);
        return true;
    });
}
