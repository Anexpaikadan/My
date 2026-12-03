<?php
declare(strict_types=1);

/* Ludo flow on top of lib/ludo_rules.php. Points by finishing place (with 4 players: 3, 2, 1, 0); most points wins. */

function ld_start_round(int $roomId): void
{
    $room = q('SELECT * FROM rooms WHERE id = ?', [$roomId])->fetch();
    $seats = array_map('intval', q("SELECT seat FROM room_players WHERE room_id = ? AND status <> 'left' ORDER BY seat",
        [$roomId])->fetchAll(PDO::FETCH_COLUMN));
    if (count($seats) < 2) {
        finish_game($roomId);
        return;
    }
    $seats = array_slice($seats, 0, 4);
    $no = (int)$room['current_round'] + 1;
    $st = ld_new_round($seats, (int)(room_settings($room)['pawns'] ?? 4));
    $st['turn'] = $seats[($no - 1) % count($seats)]; // a different player starts each game
    gs_new_round($room, $st['turn'], $st);
    sys_msg($roomId, 'sys.ld_round', ['no' => $no, 'name' => rm_names($roomId)[$st['turn']]['name']]);
}

/** Pass the turn (or keep it for another throw) and reset the timer. */
function ld_after(array $room, array $round, array &$st, int $seat, bool $again): void
{
    $st['roll'] = null;
    $st['stage'] = 'roll';
    if (!$again) {
        $st['sixes'] = 0;
        $st['turn'] = ld_next_seat($st, $seat);
    }
    gs_save((int)$round['id'], $st);
    gs_set_turn($room, (int)$round['id'], $st['turn']);
}

/** Everyone but one is home: hand out points by place and close the game. */
function ld_finish_round(array $room, array $round, array &$st): void
{
    $roomId = (int)$room['id'];
    $n = count($st['order']);
    foreach ($st['places'] as $place => $seat) {
        $pts = ld_points($place, $n);
        if ($pts > 0) {
            q('UPDATE room_players SET score = score + ? WHERE room_id = ? AND seat = ?', [$pts, $roomId, $seat]);
        }
    }
    $st['roll'] = null;
    gs_save((int)$round['id'], $st);
    gs_end_round($room, (int)$round['id'], $st['places'][0] ?? null);
}

function ld_apply_move(array $room, array $round, array &$st, int $seat, int $pawn): void
{
    $roomId = (int)$room['id'];
    $roll = (int)$st['roll'];
    $from = $st['pawns'][$seat][$pawn];
    $r = ld_move($st, $seat, $pawn, $roll);
    $st['last'] = ['seat' => $seat, 'roll' => $roll, 'pawn' => $pawn, 'from' => $from,
                   'to' => $st['pawns'][$seat][$pawn], 'captured' => $r['captured'], 'home' => $r['home']];
    $names = rm_names($roomId);
    if ($r['captured']) {
        sys_msg($roomId, 'sys.ld_capture', ['name' => $names[$seat]['name'], 'n' => $r['captured']]);
    }
    if ($r['finished']) {
        sys_msg($roomId, 'sys.ld_place', ['name' => $names[$seat]['name'], 'place' => count($st['places'])]);
        if (ld_over($st)) {
            ld_finish_round($room, $round, $st);
            return;
        }
    }
    ld_after($room, $round, $st, $seat, $r['again']);
}

/**
 * Throw the die. Three 6s in a row end the turn. With no move the turn passes (a 6 still throws again);
 * with one move it is made for you.
 */
function ld_do_roll(array $room, array $round, array &$st, int $seat): array
{
    $roll = random_int(1, 6);
    $st['roll'] = $roll;
    $st['sixes'] = $roll === 6 ? $st['sixes'] + 1 : 0;
    $st['last'] = ['seat' => $seat, 'roll' => $roll, 'pawn' => null, 'three' => $st['sixes'] >= LD_MAX_SIXES];
    if ($st['sixes'] >= LD_MAX_SIXES) {
        ld_after($room, $round, $st, $seat, false);
        return ['roll' => $roll, 'moved' => false, 'three_sixes' => true];
    }
    $legal = ld_legal($st, $seat, $roll);
    if (!$legal) {
        ld_after($room, $round, $st, $seat, $roll === 6);
        return ['roll' => $roll, 'moved' => false];
    }
    if (count($legal) === 1) {
        ld_apply_move($room, $round, $st, $seat, $legal[0]);
        return ['roll' => $roll, 'moved' => true];
    }
    $st['stage'] = 'move';
    gs_save((int)$round['id'], $st);
    gs_set_turn($room, (int)$round['id'], $seat);
    return ['roll' => $roll, 'moved' => false, 'choose' => $legal];
}

function ludo_roll(array $p, string $code, string $actionId): array
{
    return gs_move($p, $code, $actionId, 'ld_roll', 'ludo', function ($room, $round, array $st, int $seat) {
        if ($st['stage'] !== 'roll') {
            throw new ApiError('th_move_first', 'Move a pawn first', 409);
        }
        return ld_do_roll($room, $round, $st, $seat);
    });
}

function ludo_move(array $p, string $code, int $pawn, string $actionId): array
{
    return gs_move($p, $code, $actionId, 'ld_move', 'ludo', function ($room, $round, array $st, int $seat) use ($pawn) {
        if ($st['stage'] !== 'move') {
            throw new ApiError('th_roll_first', 'Throw the die first', 409);
        }
        if ($pawn < 0 || $pawn >= $st['npawns'] || ld_target($st, $seat, $pawn, (int)$st['roll']) === null) {
            throw new ApiError('th_bad_pawn', 'That pawn cannot move', 409);
        }
        ld_apply_move($room, $round, $st, $seat, $pawn);
        return [];
    });
}

function ld_tick(array $room): bool
{
    return gs_tick($room, function (array $room, array $round) {
        if ($round['phase'] === 'scored') {
            gs_next_or_finish($room, 2);
            return;
        }
        $st = gs_load((int)$round['id']);
        $seat = (int)$round['turn_seat'];
        if ($st['stage'] === 'roll') {
            ld_do_roll($room, $round, $st, $seat);
        } else {
            ld_apply_move($room, $round, $st, $seat, ld_auto_pawn($st, $seat, (int)$st['roll']));
        }
    });
}

function ludo_view(array $room, int $mySeat): ?array
{
    $round = gs_round($room);
    if (!$round) {
        return null;
    }
    $st = gs_load((int)$round['id']);
    $pawns = [];
    foreach ($st['order'] as $s) {
        foreach ($st['pawns'][$s] as $i => $pos) {
            $pawns[] = ['seat' => $s, 'i' => $i, 'pos' => $pos, 'rc' => ld_coord($st, $s, $i)];
        }
    }
    $myTurn = $round['phase'] === 'turns' && $st['turn'] === $mySeat;
    $movable = [];
    if ($myTurn && $st['stage'] === 'move') {
        foreach ($st['pawns'][$mySeat] as $i => $pos) {
            $to = ld_target($st, $mySeat, $i, (int)$st['roll']);
            if ($to !== null) {
                $movable[] = ['i' => $i, 'to' => $to, 'rc' => ld_path($st['side'][$mySeat])[$to]];
            }
        }
    }
    $n = count($st['order']);
    $sides = [];
    foreach ($st['side'] as $s => $side) {
        $place = array_search((int)$s, $st['places'], true);
        $sides[] = ['seat' => (int)$s, 'side' => $side,
                    'home' => count(array_filter($st['pawns'][$s], fn($p) => $p === LD_HOME)),
                    'yard' => count(array_filter($st['pawns'][$s], fn($p) => $p === -1)),
                    'place' => $place === false ? null : $place + 1,
                    'points' => $place === false ? null : ld_points($place, $n)];
    }
    return [
        'id'          => (int)$round['id'],
        'no'          => (int)$round['round_no'],
        'phase'       => $round['phase'],
        'turn_seat'   => $round['phase'] === 'turns' ? $st['turn'] : null,
        'deadline_ms' => $round['deadline_ms'] === null ? null : (int)$round['deadline_ms'],
        'stage'       => $st['stage'],
        'roll'        => $st['roll'],
        'sixes'       => $st['sixes'],
        'npawns'      => $st['npawns'],
        'pawns'       => $pawns,
        'sides'       => $sides,
        'movable'     => $movable,
        'last'        => $st['last'],
        'places'      => $st['places'],
        'winner'      => $st['places'][0] ?? null,
        'in_round'    => in_array($mySeat, $st['order'], true),
    ];
}
