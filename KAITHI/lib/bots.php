<?php
declare(strict_types=1);

/*
 * Computer players for open tables. "Play online" looks for real players for BOT_WAIT_SECONDS;
 * then computer players take the empty seats and the game starts. A computer player is an ordinary
 * seat whose turn timer is short (turn_secs), so each game's own timeout move plays for it.
 * Rummy and Kallan-Police get a proper move instead of the timeout penalty.
 */

const BOT_WAIT_SECONDS = 20;    // how long an open table looks for real players
const BOT_THINK_SECONDS = 2;    // a computer player's turn timer
const BOT_NAMES = ['Appu', 'Kuttan', 'Unni', 'Ammu', 'Chinnu', 'Kichu', 'Pachu', 'Ponnu', 'Shibu', 'Tintu',
                   'Laali', 'Joppan', 'Kunjumon', 'Manikuttan', 'Sheela', 'Biju', 'Thankappan', 'Molly'];

function seat_is_bot(int $roomId, int $seat): bool
{
    return (int)q('SELECT p.is_bot FROM room_players rp JOIN players p ON p.id = rp.player_id
                   WHERE rp.room_id = ? AND rp.seat = ?', [$roomId, $seat])->fetchColumn() === 1;
}

/** Real people still in the room. */
function humans_seated(int $roomId): int
{
    return (int)q("SELECT COUNT(*) FROM room_players rp JOIN players p ON p.id = rp.player_id
                   WHERE rp.room_id = ? AND rp.status <> 'left' AND p.is_bot = 0", [$roomId])->fetchColumn();
}

/** Seat computer players in every empty seat. Caller holds the room lock. */
function bot_fill(array $room): int
{
    $roomId = (int)$room['id'];
    $taken = array_map('intval', q('SELECT seat FROM room_players WHERE room_id = ?', [$roomId])->fetchAll(PDO::FETCH_COLUMN));
    $names = q('SELECT p.nickname FROM room_players rp JOIN players p ON p.id = rp.player_id WHERE rp.room_id = ?',
        [$roomId])->fetchAll(PDO::FETCH_COLUMN);
    $added = 0;
    for ($seat = 0; $seat < (int)$room['max_players']; $seat++) {
        if (in_array($seat, $taken, true)) {
            continue;
        }
        $bot = bot_pick($names);
        q('INSERT INTO room_players (room_id, player_id, seat) VALUES (?, ?, ?)', [$roomId, $bot['id'], $seat]);
        sys_msg($roomId, 'sys.bot_joined', ['name' => $bot['nickname']]);
        $names[] = $bot['nickname'];
        $added++;
    }
    return $added;
}

/** A computer player who is not at another table, with a name nobody at this table has. */
function bot_pick(array $namesHere): array
{
    $free = array_values(array_diff(BOT_NAMES, $namesHere));
    shuffle($free);
    foreach ($free as $name) {
        $bot = q("SELECT p.id, p.nickname FROM players p WHERE p.is_bot = 1 AND p.nickname = ?
                    AND NOT EXISTS (SELECT 1 FROM room_players rp JOIN rooms r ON r.id = rp.room_id
                                    WHERE rp.player_id = p.id AND r.status IN ('waiting', 'playing'))
                  LIMIT 1", [$name])->fetch();
        if ($bot) {
            return $bot;
        }
    }
    $name = $free[0] ?? ('Kuttan ' . random_int(2, 99));
    q('INSERT INTO players (token_hash, nickname, is_bot) VALUES (?, ?, 1)', [hash('sha256', 'bot:' . random_bytes(16)), $name]);
    return ['id' => (int)db()->lastInsertId(), 'nickname' => $name];
}

/** At the end of a game one computer player says "good game". */
function bot_goodbye(int $roomId): void
{
    $bot = q("SELECT p.id FROM room_players rp JOIN players p ON p.id = rp.player_id
              WHERE rp.room_id = ? AND p.is_bot = 1 ORDER BY RAND() LIMIT 1", [$roomId])->fetchColumn();
    if ($bot) {
        q("INSERT INTO messages (room_id, player_id, kind, body) VALUES (?, ?, 'emoji', 'qc.gg')", [$roomId, $bot]);
    }
}

// ---------------------------------------------------------------- Rummy

/**
 * One whole Rummy turn for a computer player: take the open card if it fits a meld, else draw;
 * then throw the card that leaves the best hand, and show if the hand is complete.
 */
function rm_bot_turn(array $room, array $round, array &$state, int $seat, string $wild): void
{
    $hand = $state['hands'][$seat];
    if (!$state['drawn']) {
        $top = end($state['discard']);
        $from = 'stock';
        if ($top !== false && !rm_is_joker($top, $wild)) {
            $a = rm_best_arrangement(array_merge($hand, [$top]), $wild);
            if (!in_array($top, $a['loose'], true)) {
                $from = 'discard';
            }
        }
        $card = rm_take_card($state, $from, $wild);
        $state['hands'][$seat][] = $card;
        $state['drawn'] = true;
        $state['last_drawn'] = $card;
        $state['drawn_ever'] = (array)$state['drawn_ever'];
        $state['drawn_ever'][$seat] = true;
        $hand = $state['hands'][$seat];
    }

    // Only throw cards that are not in a meld (all of them if everything fits).
    $now = rm_best_arrangement($hand, $wild);
    $cands = $now['loose'] ?: $hand;
    $best = null;
    foreach (array_unique($cands) as $c) {
        $rest = $hand;
        array_splice($rest, array_search($c, $rest, true), 1);
        $a = rm_best_arrangement($rest, $wild);
        $win = !$a['loose'] && rm_check_declare($a['groups'], $wild)[0];
        $score = [$win ? 0 : 1, $a['penalty'], rm_is_joker($c, $wild) ? 1 : 0, -rm_card_value($c, $wild)];
        if ($best === null || $score < $best['score']) {
            $best = ['score' => $score, 'card' => $c, 'win' => $win, 'groups' => $a['groups']];
        }
    }
    rm_remove_from_hand($state, $seat, $best['card']);
    $state['discard'][] = $best['card'];
    if ($best['win']) {
        rm_end_deal($room, $round, $state, $seat, $best['groups']);
    } else {
        rm_next_turn($room, $round, $state);
    }
}
