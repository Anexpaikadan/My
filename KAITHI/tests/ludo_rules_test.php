<?php
// php tests/ludo_rules_test.php
declare(strict_types=1);
require __DIR__ . '/../lib/ludo_rules.php';

$pass = $fail = 0;
function t(bool $cond, string $label): void
{
    global $pass, $fail;
    $cond ? $pass++ : $fail++;
    echo ($cond ? '  ok    ' : '  FAIL  ') . $label . "\n";
}

// ---- board
$track = ld_track();
t(count($track) === 52 && count(array_unique(array_map('json_encode', $track))) === 52, 'track has 52 different squares');
$adjacent = true;
$diag = 0;
for ($k = 0; $k < 52; $k++) {
    [$a, $b] = [$track[$k], $track[($k + 1) % 52]];
    $d = abs($a[0] - $b[0]) + abs($a[1] - $b[1]);
    if ($d === 2 && abs($a[0] - $b[0]) === 1) {
        $diag++;               // the four inner corners step diagonally, as on a real board
    } elseif ($d !== 1) {
        $adjacent = false;
    }
}
t($adjacent && $diag === 4, 'every track square touches the next one (diagonal only at the 4 inner corners)');
$inside = true;
foreach ($track as [$r, $c]) {
    $inArm = ($r >= 6 && $r <= 8) || ($c >= 6 && $c <= 8);
    $centre = $r >= 6 && $r <= 8 && $c >= 6 && $c <= 8;
    if (!$inArm || $centre) {
        $inside = false;
    }
}
t($inside, 'track stays on the cross, outside the centre');
foreach ([0, 1, 2, 3] as $side) {
    $p = ld_path($side);
    t(count($p) === 57 && $p[56] === [7, 7], "side $side: path of 57 squares ending at home");
    t($p[0] === ld_cw([6, 1], $side), "side $side: starts on its own start square");
    $col = array_slice($p, 51, 5);
    $own = true;
    foreach ($col as $rc) {
        if (in_array($rc, $track, true)) {
            $own = false;
        }
    }
    t($own, "side $side: home column is off the shared track");
    t(abs($p[50][0] - $p[51][0]) + abs($p[50][1] - $p[51][1]) === 1, "side $side: home column starts next to the last track square");
}
$starts = array_map(fn($s) => ld_path($s)[0], [0, 1, 2, 3]);
t(count(array_unique(array_map('json_encode', $starts))) === 4, 'four different start squares');
t(count(ld_safe_squares()) === 8 && ld_is_safe([6, 1]) && ld_is_safe([2, 6]) && !ld_is_safe([6, 2]), '8 safe squares: starts and stars');
foreach ([0, 1, 2, 3] as $side) {
    $slot = ld_yard_slot($side, 0);
    $yard = ld_cw([0, 0], $side);
    t(abs($slot[0] - $yard[0]) <= 5 && abs($slot[1] - $yard[1]) <= 5, "side $side: yard pawns sit in its own corner");
}
t(ld_sides(2) === [0, 2] && ld_sides(3) === [0, 1, 2], '2 players sit opposite');

// ---- moves
$st = ld_new_round([0, 1, 2, 3]);
t($st['pawns'][0] === [-1, -1, -1, -1], 'all pawns start in the yard');
t(ld_legal($st, 0, 5) === [] && ld_legal($st, 0, 6) === [0], 'only a 6 brings a pawn out (yard pawns count once)');
$r = ld_move($st, 0, 0, 6);
t($st['pawns'][0][0] === 0 && $r['again'], 'out on the start square, and a 6 throws again');
$st['pawns'][0][0] = 54;
t(ld_target($st, 0, 0, 2) === 56 && ld_target($st, 0, 0, 3) === null, 'home needs an exact throw');
$r = ld_move($st, 0, 0, 2);
t($r['home'] && $r['again'] && !$r['finished'], 'a pawn home throws again');

// capture
$st = ld_new_round([0, 1]);                  // sides 0 and 2
$sq = ld_path(0)[10];
$pos2 = array_search($sq, ld_path(2), true);
$st['pawns'][2 - 2 + 1] = [$pos2, -1, -1, -1];
$st['pawns'][0] = [7, -1, -1, -1];
$r = ld_move($st, 0, 0, 3);
t($r['captured'] === 1 && $st['pawns'][1][0] === -1 && $r['again'], 'landing on an opponent sends it to the yard, throw again');
// safe square
$st = ld_new_round([0, 1]);
$star = ld_path(0)[8];
$st['pawns'][1] = [array_search($star, ld_path(2), true), -1, -1, -1];
$st['pawns'][0] = [5, -1, -1, -1];
$r = ld_move($st, 0, 0, 3);
t($r['captured'] === 0 && $st['pawns'][1][0] >= 0 && !$r['again'], 'no capture on a star square');
// opponents' home columns are not shared
$st = ld_new_round([0, 1]);
$st['pawns'][1] = [53, -1, -1, -1];
$st['pawns'][0] = [40, -1, -1, -1];
ld_move($st, 0, 0, 2);
t($st['pawns'][1][0] === 53, 'pawns in a home column are out of reach');

// finishing places
$st = ld_new_round([0, 1, 2], 2);
t(count($st['pawns'][0]) === 2, 'quick mode: 2 pawns each');
$st['pawns'][1] = [56, 55];
$r = ld_move($st, 1, 1, 1);
t($r['finished'] && !$r['again'] && $st['places'] === [1], 'all pawns home: first place, no extra throw');
t(ld_next_seat($st, 0) === 2 && ld_next_seat($st, 2) === 0, 'finished players are skipped');
t(!ld_over($st), 'race goes on with two left');
$st['pawns'][2] = [56, 50];
ld_move($st, 2, 1, 6);
t(ld_over($st) && $st['places'] === [1, 2, 0], 'last player left takes last place');
t(ld_points(0, 3) === 2 && ld_points(1, 3) === 1 && ld_points(2, 3) === 0 && ld_points(0, 2) === 1, 'points by place');

// auto move picks a capture
$st = ld_new_round([0, 1]);
$st['pawns'][0] = [3, 20, -1, -1];
$st['pawns'][1] = [array_search(ld_path(0)[24], ld_path(2), true), -1, -1, -1];
t(ld_auto_pawn($st, 0, 4) === 1, 'timeout move takes a capture');
$st['pawns'][1] = [-1, -1, -1, -1];
t(ld_auto_pawn($st, 0, 6) === 2, 'otherwise brings a pawn out on a 6');

echo "\n$pass passed, $fail failed\n";
exit($fail ? 1 : 0);
