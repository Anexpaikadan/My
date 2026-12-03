<?php
declare(strict_types=1);

/*
 * 13-card Indian rummy rules. Pure functions, no database.
 *
 * Card ids are 3 characters: rank + suit + deck number.
 *   rank: A 2 3 4 5 6 7 8 9 T J Q K     suit: S H D C
 *   printed jokers are "XX1", "XX2".
 *   e.g. "7H1" = seven of hearts from deck 1, "TS2" = ten of spades from deck 2.
 * The wild joker is a cut card; every card of that rank is a joker.
 * If the cut card is a printed joker, aces are wild.
 */

const RM_RANKS = 'A23456789TJQK';
const RM_SUITS = 'SHDC';
const RM_HAND_SIZE = 13;
const RM_MAX_PENALTY = 80;
const RM_FIRST_DROP = 20;
const RM_MIDDLE_DROP = 40;
const RM_WRONG_SHOW = 80;

const RM_PURE = 'pure';
const RM_IMPURE = 'impure';
const RM_SET = 'set';

function rm_new_deck(int $decks): array
{
    $cards = [];
    for ($d = 1; $d <= $decks; $d++) {
        foreach (str_split(RM_SUITS) as $s) {
            foreach (str_split(RM_RANKS) as $r) {
                $cards[] = $r . $s . $d;
            }
        }
        $cards[] = 'XX' . $d;
    }
    return $cards;
}

function rm_valid_card_id(string $c): bool
{
    return (bool)preg_match('/^(?:[A2-9TJQK][SHDC]|XX)[12]$/', $c);
}

function rm_rank_num(string $card): int
{
    return strpos(RM_RANKS, $card[0]) + 1; // A=1 .. K=13
}

function rm_wild_rank(string $cutCard): string
{
    return $cutCard[0] === 'X' ? 'A' : $cutCard[0];
}

function rm_is_joker(string $card, string $wildRank): bool
{
    return $card[0] === 'X' || $card[0] === $wildRank;
}

function rm_card_value(string $card, string $wildRank): int
{
    if (rm_is_joker($card, $wildRank)) {
        return 0;
    }
    $n = rm_rank_num($card);
    return ($n === 1 || $n >= 10) ? 10 : $n;
}

function rm_hand_value(array $cards, string $wildRank): int
{
    $sum = 0;
    foreach ($cards as $c) {
        $sum += rm_card_value($c, $wildRank);
    }
    return $sum;
}

function rm_is_consecutive(array $nums): bool
{
    sort($nums);
    foreach ($nums as $i => $n) {
        if ($n !== $nums[0] + $i) {
            return false;
        }
    }
    return true;
}

/** Same suit, consecutive, no stand-ins. A wild-rank card in its own place is fine. */
function rm_is_pure_sequence(array $cards): bool
{
    if (count($cards) < 3) {
        return false;
    }
    $suit = $cards[0][1];
    $nums = [];
    foreach ($cards as $c) {
        if ($c[0] === 'X' || $c[1] !== $suit) {
            return false;
        }
        $nums[] = rm_rank_num($c);
    }
    if (count(array_unique($nums)) !== count($nums)) {
        return false;
    }
    if (rm_is_consecutive($nums)) {
        return true;
    }
    if (in_array(1, $nums, true)) { // try the ace high: Q K A
        return rm_is_consecutive(array_map(fn($n) => $n === 1 ? 14 : $n, $nums));
    }
    return false;
}

/** Same suit with jokers filling the gaps. Needs at least one joker and one natural. */
function rm_is_impure_sequence(array $cards, string $wildRank): bool
{
    $n = count($cards);
    if ($n < 3 || $n > 13) {
        return false;
    }
    $natural = array_values(array_filter($cards, fn($c) => !rm_is_joker($c, $wildRank)));
    if (!$natural || count($natural) === $n) {
        return false;
    }
    $suit = $natural[0][1];
    $nums = [];
    foreach ($natural as $c) {
        if ($c[1] !== $suit) {
            return false;
        }
        $nums[] = rm_rank_num($c);
    }
    if (count(array_unique($nums)) !== count($nums)) {
        return false;
    }
    foreach ([false, true] as $aceHigh) {
        $v = $aceHigh ? array_map(fn($x) => $x === 1 ? 14 : $x, $nums) : $nums;
        if (max($v) - min($v) + 1 <= $n) {
            return true;
        }
    }
    return false;
}

/** 3 or 4 cards of one rank, all different suits; jokers can stand in. */
function rm_is_set(array $cards, string $wildRank): bool
{
    $n = count($cards);
    if ($n < 3) {
        return false;
    }
    $natural = array_values(array_filter($cards, fn($c) => !rm_is_joker($c, $wildRank)));
    if (!$natural) {
        return true; // a group of jokers only
    }
    if ($n > 4) {
        return false;
    }
    $rank = $natural[0][0];
    $suits = [];
    foreach ($natural as $c) {
        if ($c[0] !== $rank || isset($suits[$c[1]])) {
            return false;
        }
        $suits[$c[1]] = true;
    }
    return true;
}

function rm_classify(array $cards, string $wildRank): ?string
{
    if (rm_is_pure_sequence($cards)) {
        return RM_PURE;
    }
    if (rm_is_impure_sequence($cards, $wildRank)) {
        return RM_IMPURE;
    }
    if (rm_is_set($cards, $wildRank)) {
        return RM_SET;
    }
    return null;
}

/**
 * Is this a winning show? Every group must be a meld, with at least
 * two sequences, one of them pure.
 * @return array{0: bool, 1: string} [ok, reason code: no_meld | no_pure | no_two_seq]
 */
function rm_check_declare(array $groups, string $wildRank): array
{
    $pure = $seq = 0;
    foreach ($groups as $g) {
        $t = rm_classify($g, $wildRank);
        if ($t === null) {
            return [false, 'no_meld'];
        }
        if ($t === RM_PURE) {
            $pure++;
            $seq++;
        } elseif ($t === RM_IMPURE) {
            $seq++;
        }
    }
    if ($pure < 1) {
        return [false, 'no_pure'];
    }
    if ($seq < 2) {
        return [false, 'no_two_seq'];
    }
    return [true, ''];
}

/**
 * Best way to arrange a losing hand. Used to score losers fairly without
 * making them arrange their cards after someone declares.
 *
 * Penalty rule: if the hand can make 2 sequences including a pure one,
 * only ungrouped cards count. Otherwise every card counts. Capped at 80.
 *
 * Bitmask DP over the hand (13 cards = 8192 subsets).
 * @return array{penalty:int, groups:array, loose:array}
 */
function rm_best_arrangement(array $hand, string $wildRank): array
{
    $hand = array_values($hand);
    $n = count($hand);
    $total = rm_hand_value($hand, $wildRank);
    if ($n === 0) {
        return ['penalty' => 0, 'groups' => [], 'loose' => []];
    }
    $vals = array_map(fn($c) => rm_card_value($c, $wildRank), $hand);
    $full = (1 << $n) - 1;
    $cardsOf = function (int $m) use ($hand, $n): array {
        $out = [];
        for ($i = 0; $i < $n; $i++) {
            if ($m & (1 << $i)) {
                $out[] = $hand[$i];
            }
        }
        return $out;
    };
    $lowBit = function (int $m): int {
        $i = 0;
        while (!($m & (1 << $i))) {
            $i++;
        }
        return $i;
    };

    // Every valid meld, filed under its lowest card.
    $meldsByLow = array_fill(0, $n, []);
    for ($m = 7; $m <= $full; $m++) {
        $bits = 0;
        for ($x = $m; $x; $x &= $x - 1) {
            $bits++;
        }
        if ($bits < 3) {
            continue;
        }
        $t = rm_classify($cardsOf($m), $wildRank);
        if ($t !== null) {
            $meldsByLow[$lowBit($m)][] = [$m, $t];
        }
    }

    // state = pureSeen * 3 + min(2, sequences); value = [cost, meldMask or -1, previous state]
    $memo = [0 => [0 => [0, -1, 0]]];
    $solve = function (int $mask) use (&$solve, &$memo, $meldsByLow, $vals, $lowBit): array {
        if (isset($memo[$mask])) {
            return $memo[$mask];
        }
        $i = $lowBit($mask);
        $res = [];
        foreach ($solve($mask ^ (1 << $i)) as $st => $r) { // leave card i ungrouped
            $cost = $r[0] + $vals[$i];
            if (!isset($res[$st]) || $cost < $res[$st][0]) {
                $res[$st] = [$cost, -1, $st];
            }
        }
        foreach ($meldsByLow[$i] as [$m, $t]) {
            if (($m & $mask) !== $m) {
                continue;
            }
            foreach ($solve($mask ^ $m) as $st => $r) {
                $p = intdiv($st, 3);
                $s = $st % 3;
                if ($t === RM_PURE) {
                    $p = 1;
                    $s = min(2, $s + 1);
                } elseif ($t === RM_IMPURE) {
                    $s = min(2, $s + 1);
                }
                $ns = $p * 3 + $s;
                if (!isset($res[$ns]) || $r[0] < $res[$ns][0]) {
                    $res[$ns] = [$r[0], $m, $st];
                }
            }
        }
        return $memo[$mask] = $res;
    };

    $top = $solve($full);
    $target = 5; // pure seen, 2+ sequences
    if (isset($top[$target]) && $top[$target][0] < $total) {
        $penalty = $top[$target][0];
        $st = $target;
    } else {
        $penalty = $total;
        // still show the tidiest grouping, even though every card counts
        $st = null;
        foreach ($top as $k => $r) {
            if ($st === null || $r[0] < $top[$st][0]) {
                $st = $k;
            }
        }
    }

    $groups = $loose = [];
    $mask = $full;
    while ($mask) {
        [, $m, $prev] = $memo[$mask][$st];
        if ($m === -1) {
            $i = $lowBit($mask);
            $loose[] = $hand[$i];
            $mask ^= 1 << $i;
        } else {
            $groups[] = $cardsOf($m);
            $mask ^= $m;
        }
        $st = $prev;
    }
    return ['penalty' => min(RM_MAX_PENALTY, $penalty), 'groups' => $groups, 'loose' => $loose];
}
