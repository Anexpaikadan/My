<?php
declare(strict_types=1);

/*
 * Ludo, standard rules. Pure functions, no database.
 *
 * 15×15 board: four yards in the corners, a 52-square track round the cross, a 5-square home column
 * per colour, home in the middle. 2–4 players, 4 pawns each (quick mode: 2).
 * - A 6 brings a pawn out onto its start square.
 * - Pawns go clockwise 51 squares, then up their own home column, then home. Home needs an exact throw.
 * - A 6, a capture, or bringing a pawn home gives another throw. Three 6s in a row: the turn ends.
 * - Landing on an opponent sends it back to its yard, except on safe squares (the 4 start squares and 4 stars).
 * - Players who finish keep their place; the others play on until one is left (places 1st, 2nd, ...).
 *
 * Pawn positions: -1 = in the yard, 0..50 = on the track (0 = own start square),
 * 51..55 = own home column, 56 = home.
 */

const LD_HOME = 56;
const LD_TRACK_LAST = 50;   // last track square before the home column
const LD_MAX_SIXES = 3;

/** The 52 track squares, clockwise, starting at the start square of side 0 (yard top-left). [row, col] */
function ld_track(): array
{
    static $t = null;
    if ($t === null) {
        $t = [];
        for ($c = 1; $c <= 5; $c++) { $t[] = [6, $c]; }
        for ($r = 5; $r >= 0; $r--) { $t[] = [$r, 6]; }
        $t[] = [0, 7];
        $t[] = [0, 8];
        for ($r = 1; $r <= 5; $r++) { $t[] = [$r, 8]; }
        for ($c = 9; $c <= 14; $c++) { $t[] = [6, $c]; }
        $t[] = [7, 14];
        $t[] = [8, 14];
        for ($c = 13; $c >= 9; $c--) { $t[] = [8, $c]; }
        for ($r = 9; $r <= 14; $r++) { $t[] = [$r, 8]; }
        $t[] = [14, 7];
        $t[] = [14, 6];
        for ($r = 13; $r >= 9; $r--) { $t[] = [$r, 6]; }
        for ($c = 5; $c >= 0; $c--) { $t[] = [8, $c]; }
        $t[] = [7, 0];
        $t[] = [6, 0];
    }
    return $t;
}

/** Turn a square a quarter clockwise round the centre. */
function ld_cw(array $rc, int $times = 1): array
{
    for ($k = 0; $k < $times % 4; $k++) {
        $rc = [$rc[1], 14 - $rc[0]];
    }
    return $rc;
}

/** Path for side $side (0 top-left yard, 1 top-right, 2 bottom-right, 3 bottom-left): 0..50 track, 51..55 home column, 56 home. */
function ld_path(int $side): array
{
    static $cache = [];
    if (!isset($cache[$side])) {
        $base = array_slice(ld_track(), 0, LD_TRACK_LAST + 1);
        for ($c = 1; $c <= 5; $c++) {
            $base[] = [7, $c];
        }
        $base[] = [7, 7];
        $cache[$side] = array_map(fn($rc) => ld_cw($rc, $side), $base);
    }
    return $cache[$side];
}

/** Where pawn $i of side $side sits in its yard. */
function ld_yard_slot(int $side, int $i): array
{
    $slots = [[1, 1], [1, 4], [4, 1], [4, 4]];
    $rc = $slots[$i % 4];
    return ld_cw([$rc[0] + 0, $rc[1] + 0], $side);
}

/** Start squares and stars: no captures there. */
function ld_safe_squares(): array
{
    static $s = null;
    if ($s === null) {
        $s = [];
        foreach ([0, 1, 2, 3] as $side) {
            $s[] = ld_cw([6, 1], $side);   // start
            $s[] = ld_cw([2, 6], $side);   // star, 8 ahead of the start
        }
    }
    return $s;
}

function ld_is_safe(array $rc): bool
{
    return in_array($rc, ld_safe_squares(), true);
}

/** 2 players sit opposite each other; 3 leave one corner empty. */
function ld_sides(int $players): array
{
    return [2 => [0, 2], 3 => [0, 1, 2], 4 => [0, 1, 2, 3]][$players] ?? [0, 2];
}

function ld_new_round(array $seats, int $pawns = 4): array
{
    $pawns = $pawns === 2 ? 2 : 4;
    $sides = ld_sides(count($seats));
    $st = ['order' => array_values($seats), 'side' => [], 'pawns' => [], 'npawns' => $pawns,
           'turn' => $seats[0], 'stage' => 'roll', 'roll' => null, 'sixes' => 0,
           'places' => [], 'last' => null];
    foreach (array_values($seats) as $i => $s) {
        $st['side'][$s] = $sides[$i];
        $st['pawns'][$s] = array_fill(0, $pawns, -1);
    }
    return $st;
}

/** Board square of a pawn (yard pawns get their yard slot). */
function ld_coord(array $st, int $seat, int $i): array
{
    $pos = $st['pawns'][$seat][$i];
    $side = $st['side'][$seat];
    return $pos < 0 ? ld_yard_slot($side, $i) : ld_path($side)[$pos];
}

/** Where pawn $i would go with $roll, or null if it can't move. */
function ld_target(array $st, int $seat, int $i, int $roll): ?int
{
    $pos = $st['pawns'][$seat][$i];
    if ($pos === LD_HOME) {
        return null;
    }
    if ($pos === -1) {
        return $roll === 6 ? 0 : null;
    }
    $np = $pos + $roll;
    return $np > LD_HOME ? null : $np;
}

/** Pawn indexes that can move. Pawns sharing a square (or the yard) count once. */
function ld_legal(array $st, int $seat, int $roll): array
{
    $out = [];
    $seen = [];
    foreach ($st['pawns'][$seat] as $i => $pos) {
        if (isset($seen[$pos])) {
            continue;
        }
        if (ld_target($st, $seat, $i, $roll) !== null) {
            $out[] = $i;
            $seen[$pos] = true;
        }
    }
    return $out;
}

function ld_done(array $st, int $seat): bool
{
    return count(array_filter($st['pawns'][$seat], fn($p) => $p === LD_HOME)) === $st['npawns'];
}

/**
 * Move pawn $i by $roll (call ld_legal first).
 * Returns ['captured' => n, 'home' => bool, 'finished' => bool (this player is done), 'again' => bool].
 */
function ld_move(array &$st, int $seat, int $i, int $roll): array
{
    $to = ld_target($st, $seat, $i, $roll);
    $st['pawns'][$seat][$i] = $to;
    $captured = 0;
    if ($to <= LD_TRACK_LAST) {
        $rc = ld_path($st['side'][$seat])[$to];
        if (!ld_is_safe($rc)) {
            foreach ($st['order'] as $other) {
                if ($other === $seat) {
                    continue;
                }
                foreach ($st['pawns'][$other] as $j => $p) {
                    if ($p >= 0 && $p <= LD_TRACK_LAST && ld_path($st['side'][$other])[$p] === $rc) {
                        $st['pawns'][$other][$j] = -1;
                        $captured++;
                    }
                }
            }
        }
    }
    $home = $to === LD_HOME;
    $finished = $home && ld_done($st, $seat);
    if ($finished) {
        $st['places'][] = $seat;
    }
    return ['captured' => $captured, 'home' => $home, 'finished' => $finished,
            'again' => !$finished && ($roll === 6 || $captured > 0 || $home)];
}

/** Players still racing, in turn order. */
function ld_playing(array $st): array
{
    return array_values(array_filter($st['order'], fn($s) => !in_array($s, $st['places'], true)));
}

/** The race is over when at most one player is left; that player takes the last place. */
function ld_over(array &$st): bool
{
    $left = ld_playing($st);
    if (count($left) > 1) {
        return false;
    }
    foreach ($left as $s) {
        $st['places'][] = $s;
    }
    return true;
}

/** Points for a finishing place: with n players, 1st gets n-1, last gets 0. */
function ld_points(int $place, int $players): int
{
    return max(0, $players - 1 - $place);
}

/** Next player still racing after $seat. */
function ld_next_seat(array $st, int $seat): int
{
    $order = $st['order'];
    $i = array_search($seat, $order, true);
    for ($k = 1; $k <= count($order); $k++) {
        $s = $order[($i + $k) % count($order)];
        if (!in_array($s, $st['places'], true)) {
            return $s;
        }
    }
    return $seat;
}

/** Pawn the server moves on a timeout: a capture, then home, then bringing one out, then the one furthest along. */
function ld_auto_pawn(array $st, int $seat, int $roll): int
{
    $legal = ld_legal($st, $seat, $roll);
    $best = $legal[0];
    $bestScore = -1;
    foreach ($legal as $i) {
        $copy = $st;
        $from = $st['pawns'][$seat][$i];
        $r = ld_move($copy, $seat, $i, $roll);
        $score = $r['captured'] * 1000 + ($r['home'] ? 500 : 0) + ($from === -1 ? 200 : 0) + $from;
        if ($score > $bestScore) {
            $best = $i;
            $bestScore = $score;
        }
    }
    return $best;
}
