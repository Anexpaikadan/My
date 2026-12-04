<?php
declare(strict_types=1);

/**
 * What one player is allowed to see. Other players' secret chits
 * (and later, rummy hands) never leave the server.
 */
function build_view(array $room, array $me): array
{
    $roomId = (int)$room['id'];
    $meta = game_meta($room['game']);
    $mySeat = (int)$me['seat'];

    $rows = q('SELECT rp.seat, rp.score, rp.status, rp.player_id, p.nickname,
                      p.is_bot, (p.is_bot = 0 AND p.last_seen_at < NOW(3) - INTERVAL ' . AWAY_SECONDS . ' SECOND) AS away
               FROM room_players rp JOIN players p ON p.id = rp.player_id
               WHERE rp.room_id = ? ORDER BY rp.seat', [$roomId])->fetchAll();

    $players = [];
    $hostSeat = null;
    foreach ($rows as $row) {
        $isHost = (int)$row['player_id'] === (int)$room['host_player_id'];
        if ($isHost) {
            $hostSeat = (int)$row['seat'];
        }
        $players[] = [
            'seat'    => (int)$row['seat'],
            'name'    => $row['nickname'],
            'score'   => (int)$row['score'],
            'away'    => (int)$row['away'] === 1,
            'left'    => $row['status'] === 'left',
            'is_host' => $isHost,
            'bot'     => (int)$row['is_bot'] === 1,
        ];
    }
    $joined = count(array_filter($players, fn($x) => !$x['left']));

    $view = [
        'room' => [
            'code'          => $room['code'],
            'game'          => $room['game'],
            'game_name'     => $meta['name'],
            'status'        => $room['status'],
            'max_players'   => (int)$room['max_players'],
            'min_players'   => $meta['min'],
            'rounds_total'  => (int)$room['rounds_total'],
            'current_round' => (int)$room['current_round'],
            'host_seat'     => $hostSeat,
            'is_public'     => (int)$room['is_public'] === 1,
            'autostart_ms'  => $room['status'] === 'waiting' && (int)$room['is_public'] ? public_autostart_ms($room) : null,
        ],
        'me'      => ['seat' => $mySeat, 'is_host' => $hostSeat === $mySeat],
        'players' => $players,
        'share'   => share_info($room['code'], $room['game'], $joined, (int)$room['max_players']),
        'round'   => null,
    ];

    if ((int)$room['current_round'] > 0) {
        switch ($room['game']) {
            case 'kallan_police': $view['round'] = kp_view($room, $mySeat); break;
            case 'rummy': $view['round'] = rummy_view($room, $mySeat); break;
            case 'kazhutha': $view['round'] = kazhutha_view($room, $mySeat); break;
            case 'ludo': $view['round'] = ludo_view($room, $mySeat); break;
            default: $view['round'] = thaayam_view($room, $mySeat);
        }
    }
    return $view;
}

/** Milliseconds an open table still looks for real players before computer players fill it. */
function public_autostart_ms(array $room): int
{
    return (int)q('SELECT GREATEST(0, TIMESTAMPDIFF(MICROSECOND, NOW(3), COALESCE(search_from, created_at) + INTERVAL '
        . BOT_WAIT_SECONDS . ' SECOND)) DIV 1000 FROM rooms WHERE id = ?', [$room['id']])->fetchColumn();
}

function kp_view(array $room, int $mySeat): ?array
{
    $round = q('SELECT id, round_no, phase, turn_seat,
                       CASE WHEN turn_deadline IS NULL THEN NULL
                            ELSE GREATEST(0, TIMESTAMPDIFF(MICROSECOND, NOW(3), turn_deadline)) DIV 1000 END AS deadline_ms
                FROM rounds WHERE room_id = ? AND round_no = ?', [$room['id'], $room['current_round']])->fetch();
    if (!$round) {
        return null;
    }
    $chits = q('SELECT c.role, c.revealed, c.points, rp.seat
                FROM kp_chits c JOIN room_players rp ON rp.room_id = ? AND rp.player_id = c.player_id
                WHERE c.round_id = ? ORDER BY rp.seat', [$room['id'], $round['id']])->fetchAll();
    $scored = $round['phase'] === 'scored';

    $out = [
        'no'          => (int)$round['round_no'],
        'phase'       => $round['phase'],
        'police_seat' => $round['turn_seat'] === null ? null : (int)$round['turn_seat'],
        'deadline_ms' => $round['deadline_ms'] === null ? null : (int)$round['deadline_ms'],
        'my_role'     => null,
        'chits'       => [],
        'guess'       => null,
    ];
    foreach ($chits as $c) {
        $seat = (int)$c['seat'];
        $visible = (int)$c['revealed'] === 1 || $seat === $mySeat;
        if ($seat === $mySeat) {
            $out['my_role'] = $c['role'];
        }
        $out['chits'][] = [
            'seat'   => $seat,
            'role'   => $visible ? $c['role'] : null,
            'points' => $scored ? (int)$c['points'] : null,
        ];
    }
    if ($scored) {
        $g = q('SELECT g.correct, rp.seat FROM kp_guesses g
                JOIN room_players rp ON rp.room_id = ? AND rp.player_id = g.guessed_player_id
                WHERE g.round_id = ?', [$room['id'], $round['id']])->fetch();
        if ($g) {
            $out['guess'] = ['seat' => (int)$g['seat'], 'correct' => (int)$g['correct'] === 1];
        }
    }
    return $out;
}
