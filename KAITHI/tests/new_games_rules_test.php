<?php
// php tests/new_games_rules_test.php
declare(strict_types=1);
require __DIR__ . '/../lib/util.php';
require __DIR__ . '/../lib/kazhutha_rules.php';
require __DIR__ . '/../lib/thaayam_rules.php';

$pass = $fail = 0;
function t(bool $cond, string $label): void
{
    global $pass, $fail;
    $cond ? $pass++ : $fail++;
    if (!$cond) {
        echo "FAIL  $label\n";
    }
}

// ============================================================ Kazhutha
t(count(kz_deck()) === 52 && count(array_unique(kz_deck())) === 52, 'kazhutha deck is 52 unique cards');
t(kz_rank('AS1') === 14 && kz_rank('2H1') === 2 && kz_rank('TD1') === 10, 'ace high, ten is 10');

$st = kz_new_round([0, 1, 2]);
t(array_sum(array_map('count', $st['hands'])) === 52, 'all 52 cards dealt');
t(max(array_map('count', $st['hands'])) - min(array_map('count', $st['hands'])) <= 1, 'hands differ by at most one card');
t(in_array('AS1', $st['hands'][$st['turn']], true), 'A♠ holder leads');
$other = kz_sort(array_values(array_diff($st['hands'][$st['turn']], ['AS1'])))[0];
t(kz_illegal($st, $st['turn'], $other) === 'lead_ace', 'must open with A♠');
t(kz_illegal($st, ($st['turn'] + 1) % 3, 'AS1') === 'not_your_turn', 'out of turn refused');

// A small hand-made round: 3 players, known hands.
$mk = function (array $hands): array {
    $st = kz_new_round([0, 1, 2], array_fill(0, 3, 'X'));
    $st['hands'] = $hands;
    $st['turn'] = 0;
    $st['trick_players'] = [0, 1, 2];
    $st['first'] = false;
    return $st;
};

// everyone follows: trick cleared, highest leads next
$st = $mk([0 => ['5H1', '2C1'], 1 => ['KH1', '3C1'], 2 => ['9H1', '4C1']]);
kz_play($st, 0, '5H1');
t(kz_illegal($st, 1, '3C1') === 'follow_suit', 'must follow suit when you can');
kz_play($st, 1, 'KH1');
$ev = kz_play($st, 2, '9H1');
t($ev['type'] === 'cleared' && $ev['winner'] === 1 && $st['turn'] === 1, 'everyone followed: K♥ wins and leads');
t($st['gone'] === 3 && !$st['trick'], 'cleared cards leave the game');

// cut: the highest of the led suit picks the trick up
$st = $mk([0 => ['5H1', '2C1'], 1 => ['KH1', '3C1'], 2 => ['4C1', '6C1']]);
kz_play($st, 0, '5H1');
kz_play($st, 1, 'KH1');
t(kz_illegal($st, 2, '4C1') === null, 'no hearts: may cut with anything');
$ev = kz_play($st, 2, '4C1');
t($ev['type'] === 'cut' && $ev['cutter'] === 2 && $ev['taker'] === 1 && $ev['n'] === 3, 'cut: K♥ player picks up 3 cards');
t(count($st['hands'][1]) === 4 && in_array('4C1', $st['hands'][1], true), 'taker holds the picked-up cards');
t($st['turn'] === 1, 'taker leads next');

// going safe and the donkey
$st = $mk([0 => ['5H1'], 1 => ['KH1', '3C1'], 2 => ['9H1']]);
kz_play($st, 0, '5H1');
kz_play($st, 1, 'KH1');
$ev = kz_play($st, 2, '9H1');
t($ev['safe'] === [0, 2] && $ev['donkey'] === 1 && $st['donkey'] === 1, 'players 0 and 2 safe, player 1 is the kazhutha');

// leader goes out on a cleared trick: next active player leads
$st = $mk([0 => ['AH1'], 1 => ['2H1', '3C1'], 2 => ['3H1', '4C1']]);
kz_play($st, 0, 'AH1');
kz_play($st, 1, '2H1');
$ev = kz_play($st, 2, '3H1');
t($ev['safe'] === [0] && $st['turn'] === 1 && $st['trick_players'] === [1, 2], 'winner went out: next active seat leads, only active players in the trick');

// auto-play choices
$st = $mk([0 => ['5H1', 'AC1'], 1 => ['KH1', '2H1', 'QS1'], 2 => ['4C1', 'KD1']]);
t(kz_auto_card($st, 0) === '5H1', 'auto lead: lowest card');
kz_play($st, 0, '5H1');
t(kz_auto_card($st, 1) === '2H1', 'auto follow: lowest of the suit');
kz_play($st, 1, '2H1');
t(kz_auto_card($st, 2) === 'KD1', 'auto cut: highest card');

// full random rounds always finish with one donkey
for ($g = 0; $g < 30; $g++) {
    $n = random_int(3, 8);
    $st = kz_new_round(range(0, $n - 1));
    $steps = 0;
    while ($st['donkey'] === null && $steps < 5000) {
        $seat = $st['turn'];
        $card = kz_auto_card($st, $seat);
        if (kz_illegal($st, $seat, $card) !== null) {
            break;
        }
        kz_play($st, $seat, $card);
        $steps++;
    }
    if ($st['donkey'] === null) {
        // cycles are possible in theory with fixed strategies; random play breaks them
        while ($st['donkey'] === null && $steps < 20000) {
            $seat = $st['turn'];
            $hand = $st['hands'][$seat];
            shuffle($hand);
            foreach ($hand as $c) {
                if (kz_illegal($st, $seat, $c) === null) {
                    kz_play($st, $seat, $c);
                    break;
                }
            }
            $steps++;
        }
    }
    $cards = array_sum(array_map('count', $st['hands'])) + $st['gone'];
    t($st['donkey'] !== null && $cards === 52, "random $n-player round ends with a donkey, no cards lost ($steps plays)");
}

// ============================================================ Thaayam
t(count(th_base_path()) === 25 && count(array_unique(array_map('json_encode', th_base_path()))) === 25, 'path visits 25 distinct squares');
t(th_path(1)[0] === [2, 4] && th_path(2)[0] === [0, 2] && th_path(3)[0] === [2, 0], 'each side starts in its middle square');
t(th_path(0)[24] === [2, 2] && th_path(3)[24] === [2, 2], 'everyone ends in the centre');
t(th_sides(2) === [0, 2], 'two players sit opposite');

$st = th_new_round([0, 1]);
t(th_legal($st, 0, 3) === [] && th_legal($st, 0, 1) === [0], 'only a 1 brings a pawn out (pawns at home count once)');
th_move($st, 0, 0, 1);
t($st['pawns'][0][0] === 0 && th_is_safe(th_coord($st, 0, 0)), 'new pawn lands on its safe start square');

// no capture yet: keep circling the outer ring
$st = th_new_round([0, 1]);
$st['pawns'][0][0] = 14;
t(th_target($st, 0, 0, 4) === 2, 'without a capture, pawn wraps round the outer ring');
$st['captured'][0] = true;
t(th_target($st, 0, 0, 4) === 18, 'after a capture, pawn goes into the inner ring');
$st['pawns'][0][0] = 22;
t(th_target($st, 0, 0, 2) === 24 && th_target($st, 0, 0, 3) === null, 'centre needs an exact throw');

// capture on an open square, not on a safe one
$st = th_new_round([0, 1]);           // seat 0 bottom, seat 1 top
$st['pawns'][0][0] = 3;               // bottom path index 3 = [3,4]
$p1 = array_search([3, 4], th_path(2), true);
$st['pawns'][1][0] = $p1 - 2;
$r = th_move($st, 1, 0, 2);
t($r['captured'] === 1 && $st['pawns'][0][0] === -1 && $st['captured'][1], 'landing on an opponent sends it home');
t($r['again'], 'a capture earns another throw');

$st = th_new_round([0, 1]);
$st['pawns'][0][0] = 8;               // index 8 = [0,2], top start square: safe
$st['pawns'][1][0] = -1;
$r = th_move($st, 1, 0, 1);           // seat 1 enters onto [0,2]
t($r['captured'] === 0 && $st['pawns'][0][0] === 8, 'no capture on a safe square');
t(th_bonus(5) && th_bonus(6) && th_bonus(1) && !th_bonus(4), '1, 5 and 6 give another throw');

// winning
$st = th_new_round([0, 1]);
$st['pawns'][0] = [24, 24, 24, 21];
$st['captured'][0] = true;
$r = th_move($st, 0, 3, 3);
t($r['won'] && $st['winner'] === 0 && !$r['again'], 'last pawn home wins');

// auto pawn prefers a capture
$st = th_new_round([0, 1]);
$st['pawns'][0] = [3, 10, -1, -1];
$st['pawns'][1][0] = array_search(th_path(0)[5], th_path(2), true);
t(th_auto_pawn($st, 0, 2) === 0, 'timeout move takes the capture');

echo "$pass passed, $fail failed\n";
exit($fail ? 1 : 0);
