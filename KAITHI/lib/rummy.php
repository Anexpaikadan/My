<?php
declare(strict_types=1);

/*
 * Rummy game flow. The whole deal lives in rummy_states.state (JSON):
 *   order       seats in this deal, in turn order
 *   hands       seat => [card ids]
 *   stock       face-down pile (last element = top)
 *   discard     open pile (last element = top)
 *   drawn       has the current player drawn this turn?
 *   last_drawn  card the current player just drew
 *   drawn_ever  seat => true once they have drawn at least once (first vs middle drop)
 *   out         seat => 'first_drop' | 'middle_drop' | 'wrong_show'
 *   out_points  seat => penalty already charged
 *   misses      seat => timeouts in a row
 *   result      filled when the deal ends
 * Browsers never get this; rummy_view() cuts out what each player may see.
 */

function rm_load(int $roundId): array
{
    $row = q('SELECT wild_joker, state FROM rummy_states WHERE round_id = ?', [$roundId])->fetch();
    if (!$row) {
        throw new ApiError('not_now', 'No deal in progress', 409);
    }
    $state = json_decode((string)$row['state'], true);
    return [$row['wild_joker'], $state];
}

function rm_save(int $roundId, array $state): void
{
    q('UPDATE rummy_states SET state = ? WHERE round_id = ?', [json_encode($state), $roundId]);
}

function rm_current_round(array $room): ?array
{
    $r = q('SELECT *, (turn_deadline IS NOT NULL AND turn_deadline < NOW(3)) AS due
            FROM rounds WHERE room_id = ? AND round_no = ?', [$room['id'], $room['current_round']])->fetch();
    return $r ?: null;
}

function rm_names(int $roomId): array
{
    $rows = q('SELECT rp.seat, rp.player_id, p.nickname FROM room_players rp JOIN players p ON p.id = rp.player_id
               WHERE rp.room_id = ?', [$roomId])->fetchAll();
    $out = [];
    foreach ($rows as $r) {
        $out[(int)$r['seat']] = ['name' => $r['nickname'], 'player_id' => (int)$r['player_id']];
    }
    return $out;
}

function rm_active(array $state): array
{
    return array_values(array_filter($state['order'], fn($s) => !isset($state['out'][$s])));
}

/** Deal a new hand. Caller holds the room lock. */
function rm_start_deal(int $roomId): void
{
    $room = q('SELECT * FROM rooms WHERE id = ?', [$roomId])->fetch();
    $settings = room_settings($room);
    $seats = array_map('intval', q("SELECT seat FROM room_players WHERE room_id = ? AND status <> 'left' ORDER BY seat",
        [$roomId])->fetchAll(PDO::FETCH_COLUMN));
    if (count($seats) < 2) {
        finish_game($roomId);
        return;
    }
    $no = (int)$room['current_round'] + 1;

    $deck = fy_shuffle(rm_new_deck(count($seats) <= 2 ? 1 : 2));
    $hands = [];
    foreach ($seats as $s) {
        $hands[$s] = array_splice($deck, 0, RM_HAND_SIZE);
    }
    $cut = array_pop($deck);          // the wild joker card, shown face up, out of play
    $discard = [array_pop($deck)];    // first open card

    $first = $seats[$no % count($seats)]; // dealer rotates, player after the dealer starts
    $state = [
        'order' => $seats, 'hands' => $hands, 'stock' => $deck, 'discard' => $discard,
        'drawn' => false, 'last_drawn' => null, 'drawn_ever' => new stdClass(),
        'out' => new stdClass(), 'out_points' => new stdClass(), 'misses' => new stdClass(), 'result' => null,
    ];

    q('UPDATE rooms SET current_round = ? WHERE id = ?', [$no, $roomId]);
    $secs = (int)($settings['turn_seconds'] ?? 30);
    q("INSERT INTO rounds (room_id, round_no, phase, turn_seat, turn_deadline)
       VALUES (?, ?, 'turns', ?, NOW(3) + INTERVAL {$secs} SECOND)", [$roomId, $no, $first]);
    $roundId = (int)db()->lastInsertId();
    q('INSERT INTO rummy_states (round_id, wild_joker, state) VALUES (?, ?, ?)', [$roundId, $cut, json_encode($state)]);

    $names = rm_names($roomId);
    sys_msg($roomId, 'sys.rm_deal', ['no' => $no, 'cut' => $cut, 'rank' => rm_wild_rank($cut), 'first' => $names[$first]['name']]);
}

function rm_next_turn(array $room, array $round, array &$state): void
{
    $active = rm_active($state);
    $order = $state['order'];
    $cur = array_search((int)$round['turn_seat'], $order, true);
    $next = null;
    for ($k = 1; $k <= count($order); $k++) {
        $cand = $order[($cur + $k) % count($order)];
        if (in_array($cand, $active, true)) {
            $next = $cand;
            break;
        }
    }
    $state['drawn'] = false;
    $state['last_drawn'] = null;
    $secs = (int)(room_settings($room)['turn_seconds'] ?? 30);
    q("UPDATE rounds SET turn_seat = ?, turn_deadline = NOW(3) + INTERVAL {$secs} SECOND WHERE id = ?", [$next, $round['id']]);
    rm_save((int)$round['id'], $state);
    notify_seat($room, (int)$next, 'turn', 'notif.turn');
}

function rm_take_card(array &$state, string $from, string $wildRank): string
{
    if ($from === 'discard') {
        $top = end($state['discard']);
        if ($top === false) {
            throw new ApiError('empty', 'The open pile is empty');
        }
        if (rm_is_joker($top, $wildRank)) {
            throw new ApiError('no_joker', 'You cannot pick a joker from the open pile');
        }
        return array_pop($state['discard']);
    }
    if (!$state['stock']) { // reshuffle the open pile, keeping its top card
        $top = array_pop($state['discard']);
        $state['stock'] = fy_shuffle($state['discard']);
        $state['discard'] = $top === null ? [] : [$top];
        if (!$state['stock']) {
            throw new ApiError('empty', 'No cards left to draw');
        }
    }
    return array_pop($state['stock']);
}

function rm_remove_from_hand(array &$state, int $seat, string $card): void
{
    $i = array_search($card, $state['hands'][$seat], true);
    if ($i === false) {
        throw new ApiError('not_in_hand', 'That card is not in your hand');
    }
    array_splice($state['hands'][$seat], $i, 1);
}

/** Charge a player and take them out of the deal. */
function rm_knock_out(array $room, array $round, array &$state, int $seat, string $result, int $points): void
{
    $names = rm_names((int)$room['id']);
    $state['out'] = (array)$state['out'];
    $state['out_points'] = (array)$state['out_points'];
    $state['out'][$seat] = $result;
    $state['out_points'][$seat] = $points;
    q('INSERT INTO rummy_scores (round_id, player_id, result, points) VALUES (?, ?, ?, ?)',
        [$round['id'], $names[$seat]['player_id'], $result, $points]);
    q('UPDATE room_players SET score = score + ? WHERE room_id = ? AND seat = ?', [$points, $room['id'], $seat]);
}

/** After someone leaves the deal: end it if one player is left, else pass the turn if needed. */
function rm_after_knock_out(array $room, array $round, array &$state, int $seat): void
{
    $active = rm_active($state);
    if (count($active) === 1) {
        rm_end_deal($room, $round, $state, $active[0], null);
    } elseif ((int)$round['turn_seat'] === $seat) {
        rm_next_turn($room, $round, $state);
    } else {
        rm_save((int)$round['id'], $state);
    }
}

function rm_drop_seat(array $room, array $round, array &$state, int $seat, string $why = ''): void
{
    $first = empty(((array)$state['drawn_ever'])[$seat]);
    rm_knock_out($room, $round, $state, $seat, $first ? 'first_drop' : 'middle_drop', $first ? RM_FIRST_DROP : RM_MIDDLE_DROP);
    $name = rm_names((int)$room['id'])[$seat]['name'];
    $pts = $first ? RM_FIRST_DROP : RM_MIDDLE_DROP;
    sys_msg((int)$room['id'], 'sys.rm_dropped', ['name' => $name, 'pts' => $pts, 'why' => $why]);
    rm_after_knock_out($room, $round, $state, $seat);
}

/** Score everyone still in and close the deal. */
function rm_end_deal(array $room, array $round, array &$state, int $winner, ?array $winnerGroups): void
{
    $roomId = (int)$room['id'];
    [$cut] = rm_load((int)$round['id']);
    $wild = rm_wild_rank($cut);
    $names = rm_names($roomId);
    $out = (array)$state['out'];
    $outPts = (array)$state['out_points'];

    $players = [];
    foreach ($state['order'] as $seat) {
        $hand = $state['hands'][$seat];
        if ($seat === $winner) {
            $players[$seat] = ['result' => 'won', 'points' => 0,
                'groups' => $winnerGroups ?? [$hand], 'loose' => []];
            q("INSERT INTO rummy_scores (round_id, player_id, result, points) VALUES (?, ?, 'won', 0)",
                [$round['id'], $names[$seat]['player_id']]);
        } elseif (isset($out[$seat])) {
            $players[$seat] = ['result' => $out[$seat], 'points' => (int)$outPts[$seat], 'groups' => [], 'loose' => $hand];
        } else {
            $best = rm_best_arrangement($hand, $wild);
            $players[$seat] = ['result' => 'lost', 'points' => $best['penalty'], 'groups' => $best['groups'], 'loose' => $best['loose']];
            q("INSERT INTO rummy_scores (round_id, player_id, result, points) VALUES (?, ?, 'lost', ?)",
                [$round['id'], $names[$seat]['player_id'], $best['penalty']]);
            q('UPDATE room_players SET score = score + ? WHERE room_id = ? AND seat = ?', [$best['penalty'], $roomId, $seat]);
        }
    }
    $state['result'] = ['winner_seat' => $winner, 'players' => $players];
    rm_save((int)$round['id'], $state);

    $secs = (int)(room_settings($room)['result_seconds'] ?? 15);
    q("UPDATE rounds SET phase = 'scored', winner_seat = ?, turn_seat = NULL,
       turn_deadline = NOW(3) + INTERVAL {$secs} SECOND WHERE id = ?", [$winner, $round['id']]);
    sys_msg($roomId, $winnerGroups ? 'sys.rm_win_show' : 'sys.rm_win_last',
        ['name' => $names[$winner]['name'], 'no' => (int)$round['round_no']]);
}

// ---------------------------------------------------------------- player actions

/** Shared checks for every rummy move. $fn does the move with the room locked. */
function rm_move(array $p, string $code, string $actionId, string $action, callable $fn): array
{
    return tx(function () use ($p, $code, $actionId, $action, $fn) {
        $room = lock_room($code);
        $rp = require_seat($room, $p);
        if (!log_action((int)$p['id'], (int)$room['id'], $actionId, $action)) {
            return ['dup' => true];
        }
        if ($room['status'] !== 'playing' || $room['game'] !== 'rummy') {
            throw new ApiError('not_now', 'No game running', 409);
        }
        $round = rm_current_round($room);
        if (!$round || $round['phase'] !== 'turns') {
            throw new ApiError('not_now', 'Wait for the next deal', 409);
        }
        $seat = (int)$rp['seat'];
        if ((int)$round['turn_seat'] !== $seat) {
            throw new ApiError('not_your_turn', 'It is not your turn', 409);
        }
        [$cut, $state] = rm_load((int)$round['id']);
        $state['misses'] = (array)$state['misses'];
        $state['misses'][$seat] = 0;
        $out = $fn($room, $round, $state, $seat, rm_wild_rank($cut));
        bump_version((int)$room['id']);
        return $out;
    });
}

function rummy_draw(array $p, string $code, string $from, string $actionId): array
{
    if (!in_array($from, ['stock', 'discard'], true)) {
        throw new ApiError('bad_request', 'Draw from stock or discard');
    }
    return rm_move($p, $code, $actionId, 'rummy_draw', function ($room, $round, array $state, int $seat, string $wild) use ($from) {
        if ($state['drawn']) {
            throw new ApiError('already_drew', 'You already took a card. Now discard one.', 409);
        }
        $card = rm_take_card($state, $from, $wild);
        $state['hands'][$seat][] = $card;
        $state['drawn'] = true;
        $state['last_drawn'] = $card;
        $state['drawn_ever'] = (array)$state['drawn_ever'];
        $state['drawn_ever'][$seat] = true;
        rm_save((int)$round['id'], $state);
        return ['card' => $card];
    });
}

function rummy_discard(array $p, string $code, string $card, string $actionId): array
{
    return rm_move($p, $code, $actionId, 'rummy_discard', function ($room, $round, array $state, int $seat) use ($card) {
        if (!$state['drawn']) {
            throw new ApiError('draw_first', 'Take a card first', 409);
        }
        rm_remove_from_hand($state, $seat, $card);
        $state['discard'][] = $card;
        rm_next_turn($room, $round, $state);
        return [];
    });
}

function rummy_drop(array $p, string $code, string $actionId): array
{
    return rm_move($p, $code, $actionId, 'rummy_drop', function ($room, $round, array $state, int $seat) {
        if ($state['drawn']) {
            throw new ApiError('too_late', 'You can only drop before taking a card', 409);
        }
        rm_drop_seat($room, $round, $state, $seat);
        return [];
    });
}

/** $groups: the 13 cards arranged into melds. $finish: the 14th card, thrown on the open pile. */
function rummy_declare(array $p, string $code, array $groups, string $finish, string $actionId): array
{
    return rm_move($p, $code, $actionId, 'rummy_declare',
        function ($room, $round, array $state, int $seat, string $wild) use ($groups, $finish) {
            if (!$state['drawn']) {
                throw new ApiError('draw_first', 'Take a card before you declare', 409);
            }
            $claimed = [$finish];
            foreach ($groups as $g) {
                foreach ($g as $c) {
                    $claimed[] = $c;
                }
            }
            $hand = $state['hands'][$seat];
            sort($claimed);
            sort($hand);
            if ($claimed !== $hand) {
                throw new ApiError('bad_groups', 'Your groups must use every card in your hand once, plus one card to finish');
            }
            rm_remove_from_hand($state, $seat, $finish);
            $state['discard'][] = $finish;

            [$ok, $why] = rm_check_declare($groups, $wild);
            $name = rm_names((int)$room['id'])[$seat]['name'];
            if ($ok) {
                rm_end_deal($room, $round, $state, $seat, $groups);
                return ['valid' => true];
            }
            rm_knock_out($room, $round, $state, $seat, 'wrong_show', RM_WRONG_SHOW);
            sys_msg((int)$room['id'], 'sys.rm_wrong', ['name' => $name, 'reason' => $why, 'pts' => RM_WRONG_SHOW]);
            rm_after_knock_out($room, $round, $state, $seat);
            return ['valid' => false, 'reason' => $why];
        });
}

/** Leaving mid-deal counts as a drop. Caller holds the room lock. */
function rm_on_leave(array $room, int $seat): void
{
    $round = rm_current_round($room);
    if (!$round || $round['phase'] !== 'turns') {
        return;
    }
    [, $state] = rm_load((int)$round['id']);
    if (!in_array($seat, $state['order'], true) || isset(((array)$state['out'])[$seat])) {
        return;
    }
    if ((int)$round['turn_seat'] === $seat && $state['drawn'] && $state['last_drawn']) {
        rm_remove_from_hand($state, $seat, $state['last_drawn']);
        $state['discard'][] = $state['last_drawn'];
    }
    rm_drop_seat($room, $round, $state, $seat, 'left');
}

// ---------------------------------------------------------------- timers

function rm_tick(array $room): bool
{
    $round = rm_current_round($room);
    if (!$round || !(int)$round['due']) {
        return false;
    }
    return tx(function () use ($room) {
        $room = lock_room($room['code']);
        if ($room['status'] !== 'playing') {
            return false;
        }
        $round = rm_current_round($room);
        if (!$round || !(int)$round['due']) {
            return false;
        }
        $roomId = (int)$room['id'];
        if ($round['phase'] === 'turns') {
            [$cut, $state] = rm_load((int)$round['id']);
            $seat = (int)$round['turn_seat'];
            $wild = rm_wild_rank($cut);
            $state['misses'] = (array)$state['misses'];
            $misses = ($state['misses'][$seat] ?? 0) + 1;
            $state['misses'][$seat] = $misses;
            $name = rm_names($roomId)[$seat]['name'];

            if ($misses >= 2) {
                if ($state['drawn'] && $state['last_drawn']) {
                    rm_remove_from_hand($state, $seat, $state['last_drawn']);
                    $state['discard'][] = $state['last_drawn'];
                }
                rm_drop_seat($room, $round, $state, $seat, 'timeout');
            } else {
                if (!$state['drawn']) {
                    $card = rm_take_card($state, 'stock', $wild);
                    $state['hands'][$seat][] = $card;
                    $state['drawn_ever'] = (array)$state['drawn_ever'];
                    $state['drawn_ever'][$seat] = true;
                } else {
                    $card = $state['last_drawn'] ?? end($state['hands'][$seat]);
                }
                rm_remove_from_hand($state, $seat, $card);
                $state['discard'][] = $card;
                sys_msg($roomId, 'sys.rm_timeout', ['name' => $name]);
                rm_next_turn($room, $round, $state);
            }
        } elseif ($round['phase'] === 'scored') {
            if ((int)$room['current_round'] < (int)$room['rounds_total'] && seated_count($roomId) >= 2) {
                rm_start_deal($roomId);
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

// ---------------------------------------------------------------- view

function rummy_view(array $room, int $mySeat): ?array
{
    $round = q('SELECT id, round_no, phase, turn_seat, winner_seat,
                       CASE WHEN turn_deadline IS NULL THEN NULL
                            ELSE GREATEST(0, TIMESTAMPDIFF(MICROSECOND, NOW(3), turn_deadline)) DIV 1000 END AS deadline_ms
                FROM rounds WHERE room_id = ? AND round_no = ?', [$room['id'], $room['current_round']])->fetch();
    if (!$round) {
        return null;
    }
    [$cut, $state] = rm_load((int)$round['id']);
    $out = (array)$state['out'];
    $myTurn = $round['turn_seat'] !== null && (int)$round['turn_seat'] === $mySeat;

    $seats = [];
    foreach ($state['order'] as $s) {
        $seats[] = ['seat' => $s, 'cards' => count($state['hands'][$s]), 'out' => $out[$s] ?? null];
    }
    $top = end($state['discard']);
    $inDeal = in_array($mySeat, $state['order'], true);
    $result = null;
    if ($round['phase'] === 'scored' && $state['result']) {
        $result = ['winner_seat' => $state['result']['winner_seat'], 'players' => []];
        foreach ($state['result']['players'] as $s => $r) {
            $result['players'][] = ['seat' => (int)$s] + $r;
        }
    }
    return [
        'id'            => (int)$round['id'], // unique per deal, survives rematches
        'no'            => (int)$round['round_no'],
        'phase'         => $round['phase'],
        'turn_seat'     => $round['turn_seat'] === null ? null : (int)$round['turn_seat'],
        'deadline_ms'   => $round['deadline_ms'] === null ? null : (int)$round['deadline_ms'],
        'cut_card'      => $cut,
        'wild_rank'     => rm_wild_rank($cut),
        'stock_count'   => count($state['stock']),
        'discard_top'   => $top === false ? null : $top,
        'discard_count' => count($state['discard']),
        'seats'         => $seats,
        'in_deal'       => $inDeal,
        'my_out'        => $out[$mySeat] ?? null,
        'my_hand'       => $inDeal ? $state['hands'][$mySeat] : [],
        'drawn'         => $myTurn && $state['drawn'],
        'last_drawn'    => $myTurn ? $state['last_drawn'] : null,
        'result'        => $result,
    ];
}
