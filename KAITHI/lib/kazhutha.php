<?php
declare(strict_types=1);

/* Kazhutha flow on top of lib/kazhutha_rules.php. The donkey of each round gets 1 point; fewest wins. */

function kz_start_round(int $roomId): void
{
    $room = q('SELECT * FROM rooms WHERE id = ?', [$roomId])->fetch();
    $seats = array_map('intval', q("SELECT seat FROM room_players WHERE room_id = ? AND status <> 'left' ORDER BY seat",
        [$roomId])->fetchAll(PDO::FETCH_COLUMN));
    if (count($seats) < 2) {
        finish_game($roomId);
        return;
    }
    $st = kz_new_round($seats);
    gs_new_round($room, $st['turn'], $st);
    $names = rm_names($roomId);
    sys_msg($roomId, 'sys.kz_round', ['no' => (int)$room['current_round'] + 1, 'name' => $names[$st['turn']]['name']]);
}

/** Apply a card for $seat (already checked legal) and move the round on. */
function kz_apply(array $room, array $round, array &$st, int $seat, string $card): void
{
    $roomId = (int)$room['id'];
    $ev = kz_play($st, $seat, $card);
    $names = rm_names($roomId);
    if ($ev['type'] === 'cut') {
        sys_msg($roomId, 'sys.kz_cut', ['cutter' => $names[$ev['cutter']]['name'], 'taker' => $names[$ev['taker']]['name'], 'n' => $ev['n']]);
    }
    foreach ($ev['safe'] as $s) {
        sys_msg($roomId, 'sys.kz_safe', ['name' => $names[$s]['name']]);
    }
    gs_save((int)$round['id'], $st);
    if ($ev['donkey'] !== null) {
        q('UPDATE room_players SET score = score + 1 WHERE room_id = ? AND seat = ?', [$roomId, $ev['donkey']]);
        sys_msg($roomId, 'sys.kz_donkey', ['name' => $names[$ev['donkey']]['name']]);
        gs_end_round($room, (int)$round['id'], null);
        return;
    }
    gs_set_turn($room, (int)$round['id'], $st['turn']);
}

function kazhutha_play(array $p, string $code, string $card, string $actionId): array
{
    return gs_move($p, $code, $actionId, 'kz_play', 'kazhutha', function ($room, $round, array $st, int $seat) use ($card) {
        $why = kz_illegal($st, $seat, $card);
        if ($why !== null) {
            $msg = ['lead_ace' => 'Start with the A♠', 'follow_suit' => 'You must follow the suit that was led',
                    'not_in_hand' => 'That card is not in your hand'][$why] ?? 'You cannot play that now';
            throw new ApiError('kz_' . $why, $msg, 409);
        }
        kz_apply($room, $round, $st, $seat, $card);
        return [];
    });
}

function kz_tick(array $room): bool
{
    return gs_tick($room, function (array $room, array $round) {
        if ($round['phase'] === 'scored') {
            gs_next_or_finish($room, 2);
            return;
        }
        $st = gs_load((int)$round['id']);
        $seat = (int)$round['turn_seat'];
        kz_apply($room, $round, $st, $seat, kz_auto_card($st, $seat));
    });
}

function kazhutha_view(array $room, int $mySeat): ?array
{
    $round = gs_round($room);
    if (!$round) {
        return null;
    }
    $st = gs_load((int)$round['id']);
    $myTurn = $st['turn'] === $mySeat && $round['phase'] === 'turns';
    $hand = isset($st['hands'][$mySeat]) ? kz_sort($st['hands'][$mySeat]) : [];
    $legal = $myTurn ? array_values(array_filter($hand, fn($c) => kz_illegal($st, $mySeat, $c) === null)) : [];
    $seats = [];
    foreach ($st['order'] as $s) {
        $place = array_search($s, $st['out'], true);
        $seats[] = ['seat' => $s, 'cards' => count($st['hands'][$s]), 'safe' => $place === false ? null : $place + 1];
    }
    return [
        'id'          => (int)$round['id'],
        'no'          => (int)$round['round_no'],
        'phase'       => $round['phase'],
        'turn_seat'   => $round['phase'] === 'turns' ? $st['turn'] : null,
        'deadline_ms' => $round['deadline_ms'] === null ? null : (int)$round['deadline_ms'],
        'in_round'    => in_array($mySeat, $st['order'], true),
        'my_hand'     => $hand,
        'legal'       => $legal,
        'trick'       => $st['trick'],
        'first'       => $st['first'],
        'last'        => $st['last'],
        'gone'        => $st['gone'],
        'seats'       => $seats,
        'donkey'      => $st['donkey'],
    ];
}
