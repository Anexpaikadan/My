<?php
declare(strict_types=1);

/* Thaayam flow on top of lib/thaayam_rules.php. The winner of each game gets 1 point; most wins. */

function th_start_round(int $roomId): void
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
    $st = th_new_round($seats);
    $st['turn'] = $seats[($no - 1) % count($seats)]; // a different player starts each game
    gs_new_round($room, $st['turn'], $st);
    sys_msg($roomId, 'sys.th_round', ['no' => $no, 'name' => rm_names($roomId)[$st['turn']]['name']]);
}

/** Pass the turn (or keep it for a bonus throw) and reset the timer. */
function th_after(array $room, array $round, array &$st, int $seat, bool $again): void
{
    $st['roll'] = null;
    $st['stage'] = 'roll';
    if ($again) {
        $st['bonus']++;
    } else {
        $st['bonus'] = 0;
        $st['turn'] = th_next_seat($st, $seat);
    }
    gs_save((int)$round['id'], $st);
    gs_set_turn($room, (int)$round['id'], $st['turn']);
}

function th_apply_move(array $room, array $round, array &$st, int $seat, int $pawn): void
{
    $roomId = (int)$room['id'];
    $roll = (int)$st['roll'];
    $from = $st['pawns'][$seat][$pawn];
    $r = th_move($st, $seat, $pawn, $roll);
    $st['last'] = ['seat' => $seat, 'roll' => $roll, 'pawn' => $pawn, 'from' => $from,
                   'to' => $st['pawns'][$seat][$pawn], 'captured' => $r['captured']];
    $names = rm_names($roomId);
    if ($r['captured']) {
        sys_msg($roomId, 'sys.th_capture', ['name' => $names[$seat]['name'], 'n' => $r['captured']]);
    }
    if ($r['won']) {
        q('UPDATE room_players SET score = score + 1 WHERE room_id = ? AND seat = ?', [$roomId, $seat]);
        sys_msg($roomId, 'sys.th_win', ['name' => $names[$seat]['name']]);
        $st['roll'] = null;
        gs_save((int)$round['id'], $st);
        gs_end_round($room, (int)$round['id'], $seat);
        return;
    }
    th_after($room, $round, $st, $seat, $r['again']);
}

/** Throw the die. With no move the turn passes (or you throw again on 1/5/6); with one move it is made for you. */
function th_do_roll(array $room, array $round, array &$st, int $seat): array
{
    $roll = random_int(1, 6);
    $st['roll'] = $roll;
    $st['last'] = ['seat' => $seat, 'roll' => $roll, 'pawn' => null];
    $legal = th_legal($st, $seat, $roll);
    if (!$legal) {
        th_after($room, $round, $st, $seat, th_bonus($roll) && $st['bonus'] < TH_MAX_BONUS);
        return ['roll' => $roll, 'moved' => false];
    }
    if (count($legal) === 1) {
        th_apply_move($room, $round, $st, $seat, $legal[0]);
        return ['roll' => $roll, 'moved' => true];
    }
    $st['stage'] = 'move';
    gs_save((int)$round['id'], $st);
    gs_set_turn($room, (int)$round['id'], $seat);
    return ['roll' => $roll, 'moved' => false, 'choose' => $legal];
}

function thaayam_roll(array $p, string $code, string $actionId): array
{
    return gs_move($p, $code, $actionId, 'th_roll', 'thaayam', function ($room, $round, array $st, int $seat) {
        if ($st['stage'] !== 'roll') {
            throw new ApiError('th_move_first', 'Move a pawn first', 409);
        }
        return th_do_roll($room, $round, $st, $seat);
    });
}

function thaayam_move(array $p, string $code, int $pawn, string $actionId): array
{
    return gs_move($p, $code, $actionId, 'th_move', 'thaayam', function ($room, $round, array $st, int $seat) use ($pawn) {
        if ($st['stage'] !== 'move') {
            throw new ApiError('th_roll_first', 'Throw the die first', 409);
        }
        // a pawn sharing a square with a listed pawn moves the same way, so accept any pawn that can move
        if ($pawn < 0 || $pawn >= TH_PAWNS || th_target($st, $seat, $pawn, (int)$st['roll']) === null) {
            throw new ApiError('th_bad_pawn', 'That pawn cannot move', 409);
        }
        th_apply_move($room, $round, $st, $seat, $pawn);
        return [];
    });
}

function th_tick(array $room): bool
{
    return gs_tick($room, function (array $room, array $round) {
        if ($round['phase'] === 'scored') {
            gs_next_or_finish($room, 2);
            return;
        }
        $st = gs_load((int)$round['id']);
        $seat = (int)$round['turn_seat'];
        if ($st['stage'] === 'roll') {
            th_do_roll($room, $round, $st, $seat);
        } else {
            th_apply_move($room, $round, $st, $seat, th_auto_pawn($st, $seat, (int)$st['roll']));
        }
    });
}

function thaayam_view(array $room, int $mySeat): ?array
{
    $round = gs_round($room);
    if (!$round) {
        return null;
    }
    $st = gs_load((int)$round['id']);
    $pawns = [];
    foreach ($st['order'] as $s) {
        foreach ($st['pawns'][$s] as $i => $pos) {
            $pawns[] = ['seat' => $s, 'i' => $i, 'pos' => $pos, 'rc' => th_coord($st, $s, $pos)];
        }
    }
    $myTurn = $round['phase'] === 'turns' && $st['turn'] === $mySeat;
    $movable = [];
    if ($myTurn && $st['stage'] === 'move') {
        foreach ($st['pawns'][$mySeat] as $i => $pos) {
            $to = th_target($st, $mySeat, $i, (int)$st['roll']);
            if ($to !== null) {
                $movable[] = ['i' => $i, 'to' => $to, 'rc' => th_coord($st, $mySeat, $to)];
            }
        }
    }
    $sides = [];
    foreach ($st['side'] as $s => $side) {
        $sides[] = ['seat' => (int)$s, 'side' => $side, 'captured' => $st['captured'][$s],
                    'home' => count(array_filter($st['pawns'][$s], fn($p) => $p === TH_CENTRE)),
                    'path' => th_path($side)];   // the squares this side walks, so the client can hop a pawn along them
    }
    return [
        'id'          => (int)$round['id'],
        'no'          => (int)$round['round_no'],
        'phase'       => $round['phase'],
        'turn_seat'   => $round['phase'] === 'turns' ? $st['turn'] : null,
        'deadline_ms' => $round['deadline_ms'] === null ? null : (int)$round['deadline_ms'],
        'stage'       => $st['stage'],
        'roll'        => $st['roll'],
        'bonus'       => $st['bonus'],
        'pawns'       => $pawns,
        'sides'       => $sides,
        'movable'     => $movable,
        'last'        => $st['last'],
        'winner'      => $st['winner'],
        'in_round'    => in_array($mySeat, $st['order'], true),
    ];
}
