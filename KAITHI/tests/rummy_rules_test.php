<?php
// php tests/rummy_rules_test.php
declare(strict_types=1);
require __DIR__ . '/../lib/rummy_rules.php';

$pass = $fail = 0;
function t(bool $cond, string $label): void
{
    global $pass, $fail;
    if ($cond) {
        $pass++;
    } else {
        $fail++;
        echo "FAIL  $label\n";
    }
}
function cards(string $s): array
{
    return preg_split('/\s+/', trim($s));
}
function cls(string $s, string $wild = '7'): ?string
{
    return rm_classify(cards($s), $wild);
}

// ---- deck
$d1 = rm_new_deck(1);
$d2 = rm_new_deck(2);
t(count($d1) === 53 && count(array_unique($d1)) === 53, '1 deck = 52 + 1 joker, unique ids');
t(count($d2) === 106 && count(array_unique($d2)) === 106, '2 decks = 104 + 2 jokers, unique ids');
t(array_reduce($d2, fn($ok, $c) => $ok && rm_valid_card_id($c), true), 'all ids valid');
t(!rm_valid_card_id('1H1') && !rm_valid_card_id('7H3') && !rm_valid_card_id('XX'), 'bad ids rejected');

// ---- values
t(rm_card_value('AS1', '7') === 10 && rm_card_value('KD1', '7') === 10 && rm_card_value('TD1', '7') === 10, 'A K T = 10');
t(rm_card_value('5C1', '7') === 5, 'pip value');
t(rm_card_value('7C1', '7') === 0 && rm_card_value('XX1', '7') === 0, 'jokers are 0');
t(rm_wild_rank('XX1') === 'A' && rm_wild_rank('9D2') === '9', 'printed joker cut makes aces wild');

// ---- pure sequences
t(cls('4H1 5H1 6H1') === RM_PURE, '4-5-6 hearts pure');
t(cls('6H1 4H1 5H1') === RM_PURE, 'order does not matter');
t(cls('AS1 2S1 3S1') === RM_PURE, 'A-2-3 pure');
t(cls('QS1 KS1 AS1') === RM_PURE, 'Q-K-A pure');
t(cls('KS1 AS1 2S1') === null, 'K-A-2 wrap not allowed');
t(cls('6H1 7H1 8H1') === RM_PURE, 'wild 7 in its own place keeps it pure');
t(cls('9C1 TC1 JC1 QC1 KC1') === RM_PURE, '5-card pure run');
t(cls('4H1 5H1') === null, 'two cards is not a meld');
t(cls('4H1 4H2 5H1 6H1') === null, 'duplicate rank in sequence fails');

// ---- impure sequences
t(cls('4H1 XX1 6H1') === RM_IMPURE, 'printed joker fills gap');
t(cls('4H1 7S1 6H1') === RM_IMPURE, 'wild 7 of other suit fills gap');
t(cls('4H1 5H1 XX1') === RM_IMPURE, 'joker extends the end');
t(cls('QD1 KD1 XX2') === RM_IMPURE, 'Q-K-joker (joker as ace)');
t(cls('AD1 XX1 3D1') === RM_IMPURE, 'A-joker-3');
t(cls('3D1 XX1 XX2 7C1 8D1') === null, '3 and 8 need 6 cards; 5 is not enough');
t(cls('3D1 XX1 XX2 7C1 6D1') === RM_IMPURE, '3 j j j 6 → 3-4-5-6 + extra joker');
t(cls('3D1 XX1 9D1') === null, 'gap too wide for jokers');
t(cls('4H1 XX1 6S1') === null, 'mixed suits fail even with joker');

// ---- sets
t(cls('8H1 8S1 8D1') === RM_SET, 'three 8s');
t(cls('8H1 8S1 8D1 8C1') === RM_SET, 'four 8s');
t(cls('8H1 8S1 8H2') === null, 'same suit twice (2 decks) is not a set');
t(cls('8H1 8S1 XX1') === RM_SET, 'joker in set');
t(cls('8H1 8S1 8D1 8C1 XX1') === null, 'set of 5 not allowed');
t(cls('8H1 9S1 XX1') === null, 'mixed ranks not a set');
t(cls('XX1 XX2 7H1') === RM_SET, 'jokers only group is allowed as a set');

// ---- declare
$wild = '7';
$good = [cards('4H1 5H1 6H1'), cards('9S1 TS1 7D1 QS1'), cards('2C1 2D1 2S1'), cards('KD1 KC1 KH1')];
t(rm_check_declare($good, $wild)[0], 'valid: pure + impure + 2 sets');
$noPure = [cards('4H1 XX1 6H1'), cards('9S1 TS1 7D1 QS1'), cards('2C1 2D1 2S1'), cards('KD1 KC1 KH1')];
t(!rm_check_declare($noPure, $wild)[0] && rm_check_declare($noPure, $wild)[1] === 'no_pure', 'no pure sequence fails');
$oneSeq = [cards('4H1 5H1 6H1'), cards('9S1 9C1 9D1'), cards('2C1 2D1 2S1 2H1'), cards('KD1 KC1 KH1')];
t(!rm_check_declare($oneSeq, $wild)[0], 'only one sequence fails');
$twoPure = [cards('4H1 5H1 6H1 7H1'), cards('9S1 TS1 JS1'), cards('2C1 2D1 2S1'), cards('KD1 KC1 KH1')];
t(rm_check_declare($twoPure, $wild)[0], 'two pure sequences fine');
$bad = [cards('4H1 5H1 6H1'), cards('9S1 TS1 JS1'), cards('2C1 2D1 3S1'), cards('KD1 KC1 KH1')];
t(!rm_check_declare($bad, $wild)[0], 'a broken group fails');
$dup = [cards('4H1 5H1 6H1'), cards('4H2 5H2 6H2'), cards('2C1 2D1 2S1'), cards('KD1 KC1 KH1')];
t(rm_check_declare($dup, $wild)[0], '2-deck duplicate sequences are both fine');

// ---- loser scoring (best arrangement)
$hand = cards('4H1 5H1 6H1 9S1 TS1 7D1 2C1 2D1 2S1 KD1 KC1 KH1 3C1');
$r = rm_best_arrangement($hand, '7');
t($r['penalty'] === 3 && $r['loose'] === ['3C1'], 'only the 3 of clubs left over → 3 points');

$hand = cards('4H1 5H1 6H1 9S1 TS1 JS1 2C1 2D1 2S1 KD1 KC1 KH1 7C1');
$r = rm_best_arrangement($hand, '7');
t($r['penalty'] === 0, 'a joker left over costs nothing');

$noPureHand = cards('4H1 XX1 6H1 9S1 7D1 JS1 2C1 2D1 5S1 KD1 KC1 QH1 8C1');
$r = rm_best_arrangement($noPureHand, '7');
t($r['penalty'] === rm_hand_value($noPureHand, '7'), 'no pure sequence → all cards count (' . $r['penalty'] . ')');

$junk = cards('KH1 KS1 QD1 QC1 JH1 JS1 TD1 TC1 AH1 AS1 9D1 9C1 8H1');
$r = rm_best_arrangement($junk, '2');
t($r['penalty'] === 80, 'high junk hand capped at 80');

$cards = [];
foreach (array_merge(...$r['groups'], ...[$r['loose']]) as $c) {
    $cards[] = $c;
}
sort($cards);
$j = $junk;
sort($j);
t($cards === $j, 'arrangement uses every card exactly once');

$t0 = microtime(true);
for ($i = 0; $i < 6; $i++) {
    $deck = rm_new_deck(2);
    shuffle($deck);
    $h = array_slice($deck, 0, 13);
    $r = rm_best_arrangement($h, 'A');
    $all = array_merge($r['loose'], ...$r['groups']);
    sort($all);
    sort($h);
    t($all === $h && $r['penalty'] <= 80, "random hand $i arranged");
}
$ms = (microtime(true) - $t0) * 1000;
t($ms < 3000, sprintf('6 random hands solved in %.0f ms', $ms));
echo sprintf("solver: %.0f ms for 6 hands\n", $ms);

echo "$pass passed, $fail failed\n";
exit($fail ? 1 : 0);
