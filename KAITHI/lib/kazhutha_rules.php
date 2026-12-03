<?php
declare(strict_types=1);

/*
 * Kazhutha (Donkey), Kerala house rules. Pure functions, no database.
 *
 * One deck, no jokers, every card dealt. Card ids as in rummy ("7H1", "AS1").
 * - The player holding A♠ leads it to start the round.
 * - Everyone must follow the led suit if they can.
 * - If everyone follows, the trick is thrown away and the highest card of the led suit leads next.
 * - If someone cannot follow, they "cut" with any card. The trick stops there and the player
 *   with the highest card of the led suit picks up every card in it, then leads next.
 * - Empty your hand and you are safe. The last player still holding cards is the kazhutha.
 */

const KZ_SUITS = 'SHDC';
const KZ_RANKS = '23456789TJQKA';   // A is high

function kz_rank(string $card): int
{
    return strpos(KZ_RANKS, $card[0]) + 2; // 2..14
}

function kz_deck(): array
{
    $cards = [];
    foreach (str_split(KZ_SUITS) as $s) {
        foreach (str_split(KZ_RANKS) as $r) {
            $cards[] = $r . $s . '1';
        }
    }
    return $cards;
}

function kz_sort(array $cards): array
{
    usort($cards, fn($a, $b) => [strpos(KZ_SUITS, $a[1]), kz_rank($a)] <=> [strpos(KZ_SUITS, $b[1]), kz_rank($b)]);
    return $cards;
}

/** Fresh round. $shuffled lets tests pass a fixed deck. */
function kz_new_round(array $seats, ?array $shuffled = null): array
{
    $deck = $shuffled ?? fy_shuffle(kz_deck());
    $hands = [];
    foreach ($seats as $s) {
        $hands[$s] = [];
    }
    foreach (array_values($deck) as $i => $card) {
        $hands[$seats[$i % count($seats)]][] = $card;
    }
    $lead = $seats[0];
    foreach ($hands as $s => $h) {
        if (in_array('AS1', $h, true)) {
            $lead = $s;
        }
    }
    return [
        'order' => array_values($seats),
        'hands' => $hands,
        'trick' => [],
        'trick_players' => kz_rotate(array_values($seats), $lead),
        'turn' => $lead,
        'first' => true,
        'out' => [],
        'gone' => 0,
        'last' => null,
        'donkey' => null,
    ];
}

/** $seats reordered to start at $from. */
function kz_rotate(array $seats, int $from): array
{
    $i = array_search($from, $seats, true);
    return $i === false ? $seats : array_merge(array_slice($seats, $i), array_slice($seats, 0, $i));
}

function kz_active(array $st): array
{
    return array_values(array_filter($st['order'], fn($s) => count($st['hands'][$s]) > 0));
}

/** Why a card can't be played right now, or null if it can. */
function kz_illegal(array $st, int $seat, string $card): ?string
{
    if ($st['donkey'] !== null) {
        return 'round_over';
    }
    if ($st['turn'] !== $seat) {
        return 'not_your_turn';
    }
    if (!in_array($card, $st['hands'][$seat], true)) {
        return 'not_in_hand';
    }
    if (!$st['trick']) {
        return ($st['first'] && $card !== 'AS1') ? 'lead_ace' : null;
    }
    $led = $st['trick'][0]['card'][1];
    if ($card[1] !== $led) {
        foreach ($st['hands'][$seat] as $c) {
            if ($c[1] === $led) {
                return 'follow_suit';
            }
        }
    }
    return null;
}

/** The highest card of the led suit in the trick: [seat, card]. */
function kz_trick_top(array $trick): array
{
    $led = $trick[0]['card'][1];
    $best = $trick[0];
    foreach ($trick as $t) {
        if ($t['card'][1] === $led && kz_rank($t['card']) > kz_rank($best['card'])) {
            $best = $t;
        }
    }
    return [$best['seat'], $best['card']];
}

/**
 * Play a card (call kz_illegal first). Returns what happened:
 *   ['type' => 'next']                                   trick continues
 *   ['type' => 'cleared', 'winner' => seat]              everyone followed; cards thrown away
 *   ['type' => 'cut', 'cutter' => seat, 'taker' => seat, 'n' => cards picked up]
 * plus 'safe' => [seats that just emptied their hand], 'donkey' => seat|null.
 */
function kz_play(array &$st, int $seat, string $card): array
{
    $i = array_search($card, $st['hands'][$seat], true);
    array_splice($st['hands'][$seat], $i, 1);
    $st['trick'][] = ['seat' => $seat, 'card' => $card];
    $led = $st['trick'][0]['card'][1];
    $ev = ['type' => 'next', 'safe' => [], 'donkey' => null];

    if ($card[1] !== $led) {                                   // cut
        [$taker] = kz_trick_top($st['trick']);
        $taken = array_column($st['trick'], 'card');
        $st['hands'][$taker] = array_merge($st['hands'][$taker], $taken);
        $ev = ['type' => 'cut', 'cutter' => $seat, 'taker' => $taker, 'n' => count($taken), 'safe' => [], 'donkey' => null];
        $next = $taker;
    } elseif (count($st['trick']) === count($st['trick_players'])) { // everyone followed
        [$winner] = kz_trick_top($st['trick']);
        $st['gone'] += count($st['trick']);
        $ev = ['type' => 'cleared', 'winner' => $winner, 'safe' => [], 'donkey' => null];
        $next = $winner;
    } else {                                                   // trick goes on
        $pos = array_search($seat, $st['trick_players'], true);
        $st['turn'] = $st['trick_players'][$pos + 1];
        return $ev;
    }

    // the trick is over
    $st['last'] = ['trick' => $st['trick']] + $ev;
    $st['trick'] = [];
    $st['first'] = false;
    foreach ($st['order'] as $s) {
        if (!$st['hands'][$s] && !in_array($s, $st['out'], true)) {
            $st['out'][] = $s;
            $ev['safe'][] = $s;
        }
    }
    $active = kz_active($st);
    if (count($active) <= 1) {
        // last one holding cards is the donkey; if nobody is, whoever won the last trick is
        $st['donkey'] = $active[0] ?? $next;
        $ev['donkey'] = $st['donkey'];
        $st['turn'] = null;
        return $ev;
    }
    if (!$st['hands'][$next]) {                                // leader went out: next active seat leads
        foreach (kz_rotate($st['order'], $next) as $s) {
            if ($st['hands'][$s]) {
                $next = $s;
                break;
            }
        }
    }
    $st['turn'] = $next;
    $st['trick_players'] = array_values(array_filter(kz_rotate($st['order'], $next), fn($s) => count($st['hands'][$s]) > 0));
    return $ev;
}

/** What the server plays when the timer runs out. */
function kz_auto_card(array $st, int $seat): string
{
    $hand = kz_sort($st['hands'][$seat]);
    if (!$st['trick']) {
        if ($st['first']) {
            return 'AS1';
        }
        usort($hand, fn($a, $b) => kz_rank($a) <=> kz_rank($b));
        return $hand[0];                                       // lead your lowest card
    }
    $led = $st['trick'][0]['card'][1];
    $follow = array_values(array_filter($hand, fn($c) => $c[1] === $led));
    if ($follow) {
        usort($follow, fn($a, $b) => kz_rank($a) <=> kz_rank($b));
        return $follow[0];                                     // lowest card of the suit
    }
    usort($hand, fn($a, $b) => kz_rank($b) <=> kz_rank($a));
    return $hand[0];                                           // cut with your highest card
}
