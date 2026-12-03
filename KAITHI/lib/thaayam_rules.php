<?php
declare(strict_types=1);

/*
 * Thaayam, one common Kerala version. Pure functions, no database.
 *
 * 5×5 board, 2–4 players, 4 pawns each, one die (1–6).
 * - Each player starts on the middle square of their side. Pawns go round the outer ring
 *   anticlockwise (16 squares), then into the inner ring the other way (8 squares), then the centre.
 * - A 1 ("thaayam") brings a pawn onto the board.
 * - 1, 5 or 6, or capturing a pawn, gives another throw (at most 3 extra throws in a turn).
 * - Landing on an opponent sends their pawns home, except on the crossed safe squares
 *   (the four start squares and the centre).
 * - You cannot go into the inner ring until you have captured at least once; until then you keep
 *   circling the outer ring.
 * - The centre needs an exact throw. First to bring all 4 pawns to the centre wins.
 *
 * Pawn positions: -1 = not out yet, 0..23 = on the path, 24 = home in the centre.
 */

const TH_PAWNS = 4;
const TH_CENTRE = 24;
const TH_OUTER = 16;
const TH_MAX_BONUS = 3;

/** Path for the player on side 0 (bottom), as [row, col]. */
function th_base_path(): array
{
    $outer = [[4, 2], [4, 3], [4, 4], [3, 4], [2, 4], [1, 4], [0, 4], [0, 3],
              [0, 2], [0, 1], [0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [4, 1]];
    $inner = [[3, 1], [2, 1], [1, 1], [1, 2], [1, 3], [2, 3], [3, 3], [3, 2]];
    return array_merge($outer, $inner, [[2, 2]]);
}

/** Same path turned to face side $side (0 bottom, 1 right, 2 top, 3 left). */
function th_path(int $side): array
{
    static $cache = [];
    if (!isset($cache[$side])) {
        $path = th_base_path();
        for ($k = 0; $k < $side; $k++) {
            $path = array_map(fn($p) => [4 - $p[1], $p[0]], $path);
        }
        $cache[$side] = $path;
    }
    return $cache[$side];
}

function th_sides(int $players): array
{
    return [2 => [0, 2], 3 => [0, 1, 2], 4 => [0, 1, 2, 3]][$players] ?? [0, 2];
}

function th_is_safe(array $rc): bool
{
    return in_array($rc, [[4, 2], [2, 4], [0, 2], [2, 0], [2, 2]], true);
}

function th_new_round(array $seats): array
{
    $sides = th_sides(count($seats));
    $st = ['order' => array_values($seats), 'side' => [], 'pawns' => [], 'captured' => [],
           'turn' => $seats[0], 'stage' => 'roll', 'roll' => null, 'bonus' => 0, 'winner' => null, 'last' => null];
    foreach (array_values($seats) as $i => $s) {
        $st['side'][$s] = $sides[$i];
        $st['pawns'][$s] = array_fill(0, TH_PAWNS, -1);
        $st['captured'][$s] = false;
    }
    return $st;
}

function th_coord(array $st, int $seat, int $pos): ?array
{
    return $pos < 0 ? null : th_path($st['side'][$seat])[$pos];
}

/** Where pawn $i would land with $roll, or null if it can't move. */
function th_target(array $st, int $seat, int $i, int $roll): ?int
{
    $pos = $st['pawns'][$seat][$i];
    if ($pos === TH_CENTRE) {
        return null;
    }
    if ($pos === -1) {
        return $roll === 1 ? 0 : null;
    }
    $np = $pos + $roll;
    if ($pos < TH_OUTER && $np >= TH_OUTER && !$st['captured'][$seat]) {
        $np %= TH_OUTER;                    // not allowed inside yet: keep circling
    }
    return $np > TH_CENTRE ? null : $np;
}

/** Pawn indexes that can move. Pawns sharing a square count once. */
function th_legal(array $st, int $seat, int $roll): array
{
    $out = [];
    $seen = [];
    foreach ($st['pawns'][$seat] as $i => $pos) {
        if (isset($seen[$pos])) {
            continue;
        }
        if (th_target($st, $seat, $i, $roll) !== null) {
            $out[] = $i;
            $seen[$pos] = true;
        }
    }
    return $out;
}

/**
 * Move pawn $i by $roll (call th_legal first).
 * Returns ['captured' => n, 'home' => bool, 'won' => bool, 'again' => bool].
 */
function th_move(array &$st, int $seat, int $i, int $roll): array
{
    $to = th_target($st, $seat, $i, $roll);
    $st['pawns'][$seat][$i] = $to;
    $captured = 0;
    $rc = th_coord($st, $seat, $to);
    if ($to !== TH_CENTRE && !th_is_safe($rc)) {
        foreach ($st['order'] as $other) {
            if ($other === $seat) {
                continue;
            }
            foreach ($st['pawns'][$other] as $j => $p) {
                if ($p >= 0 && $p < TH_CENTRE && th_coord($st, $other, $p) === $rc) {
                    $st['pawns'][$other][$j] = -1;
                    $captured++;
                }
            }
        }
    }
    if ($captured) {
        $st['captured'][$seat] = true;
    }
    $won = count(array_filter($st['pawns'][$seat], fn($p) => $p === TH_CENTRE)) === TH_PAWNS;
    if ($won) {
        $st['winner'] = $seat;
    }
    return ['captured' => $captured, 'home' => $to === TH_CENTRE, 'won' => $won,
            'again' => !$won && th_bonus($roll, $captured) && $st['bonus'] < TH_MAX_BONUS];
}

function th_bonus(int $roll, int $captured = 0): bool
{
    return in_array($roll, [1, 5, 6], true) || $captured > 0;
}

/** Pawn the server moves on a timeout: a capture if there is one, else the pawn furthest along. */
function th_auto_pawn(array $st, int $seat, int $roll): int
{
    $legal = th_legal($st, $seat, $roll);
    $best = $legal[0];
    $bestScore = -1;
    foreach ($legal as $i) {
        $copy = $st;
        $r = th_move($copy, $seat, $i, $roll);
        $score = $r['captured'] * 100 + ($r['home'] ? 50 : 0) + $st['pawns'][$seat][$i];
        if ($score > $bestScore) {
            $best = $i;
            $bestScore = $score;
        }
    }
    return $best;
}

function th_next_seat(array $st, int $seat): int
{
    $i = array_search($seat, $st['order'], true);
    return $st['order'][($i + 1) % count($st['order'])];
}
