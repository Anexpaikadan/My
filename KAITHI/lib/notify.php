<?php
declare(strict_types=1);

/*
 * Notifications: every player has an inbox (the bell on the home page). A row with pushed = 0
 * also wakes that player's phones; push_flush() sends those after the API response has gone out.
 */

const AWAY_FOR_PUSH = 20; // only push when the player hasn't looked at the app for this many seconds

function notify(int $playerId, string $kind, array $body, string $url = ''): void
{
    q('INSERT INTO notifications (player_id, kind, body, url) VALUES (?, ?, ?, ?)',
        [$playerId, $kind, json_encode($body, JSON_UNESCAPED_UNICODE), mb_substr($url, 0, 300)]);
    $GLOBALS['kg_push_pending'] = true;
}

/** Tell the player in $seat, if they are away from the app and not already told about this room. */
function notify_seat(array $room, int $seat, string $kind, string $key, array $params = []): void
{
    $p = q("SELECT rp.player_id, p.last_seen_at < NOW(3) - INTERVAL " . AWAY_FOR_PUSH . " SECOND AS away
            FROM room_players rp JOIN players p ON p.id = rp.player_id
            WHERE rp.room_id = ? AND rp.seat = ? AND rp.status = 'active'", [$room['id'], $seat])->fetch();
    if (!$p || !(int)$p['away']) {
        return;
    }
    $url = 'room.php?r=' . $room['code'];
    $recent = q('SELECT 1 FROM notifications WHERE player_id = ? AND url = ? AND kind = ? AND read_at IS NULL
                 AND created_at > NOW(3) - INTERVAL 2 MINUTE LIMIT 1', [$p['player_id'], $url, $kind])->fetch();
    if ($recent) {
        return; // one nudge per room every couple of minutes is enough
    }
    notify((int)$p['player_id'], $kind, ['k' => $key, 'p' => ['game' => $room['game']] + $params], $url);
}

function notify_room_started(array $room): void
{
    $seats = q("SELECT seat FROM room_players WHERE room_id = ? AND status = 'active'", [$room['id']])->fetchAll(PDO::FETCH_COLUMN);
    foreach ($seats as $s) {
        notify_seat($room, (int)$s, 'start', 'notif.start');
    }
}

/**
 * Message from the developer page to everyone seen in the last 30 days.
 * Players without notifications turned on still get it in their bell inbox.
 */
function notify_broadcast(string $kind, array $body, string $url = ''): int
{
    $ids = q('SELECT p.id, EXISTS(SELECT 1 FROM push_subscriptions s WHERE s.player_id = p.id) AS subscribed
              FROM players p WHERE p.last_seen_at > NOW(3) - INTERVAL 30 DAY LIMIT 20000')->fetchAll();
    $json = json_encode($body, JSON_UNESCAPED_UNICODE);
    $st = db()->prepare('INSERT INTO notifications (player_id, kind, body, url, pushed) VALUES (?, ?, ?, ?, ?)');
    foreach ($ids as $row) {
        $st->execute([$row['id'], $kind, $json, mb_substr($url, 0, 300), (int)$row['subscribed'] ? 0 : 1]);
    }
    $GLOBALS['kg_push_pending'] = true;
    return count($ids);
}

/** Notification text for the reader's language. */
function notif_text(array $row): array
{
    $b = json_decode((string)$row['body'], true) ?: [];
    if (isset($b['title'])) {                     // broadcast written by a developer
        return ['title' => (string)$b['title'], 'text' => (string)($b['text'] ?? '')];
    }
    $p = $b['p'] ?? [];
    if (isset($p['game'])) {
        $p['game'] = t('game.' . $p['game']);
    }
    return ['title' => t('notif.title'), 'text' => t((string)($b['k'] ?? ''), $p)];
}

/** Send the waiting pushes: one wake-up per player, whatever number of notifications they have. */
function push_flush(int $limit = 100): array
{
    $sent = $failed = 0;
    if (!push_ready()) {
        q('UPDATE notifications SET pushed = 1 WHERE pushed = 0');
        return ['sent' => 0, 'failed' => 0, 'skipped' => 'push not configured'];
    }
    $players = q("SELECT DISTINCT player_id FROM notifications WHERE pushed = 0 LIMIT " . (int)$limit)->fetchAll(PDO::FETCH_COLUMN);
    foreach ($players as $pid) {
        q('UPDATE notifications SET pushed = 1 WHERE player_id = ? AND pushed = 0', [$pid]);
        $subs = q('SELECT id, endpoint, fail_count FROM push_subscriptions WHERE player_id = ?', [$pid])->fetchAll();
        foreach ($subs as $s) {
            $code = push_send($s['endpoint']);
            if ($code >= 200 && $code < 300) {
                $sent++;
                q('UPDATE push_subscriptions SET last_ok_at = NOW(3), fail_count = 0 WHERE id = ?', [$s['id']]);
            } elseif ($code === 404 || $code === 410 || $code === 400) {
                $failed++;
                q('DELETE FROM push_subscriptions WHERE id = ?', [$s['id']]); // phone unsubscribed or app removed
            } else {
                $failed++;
                if ((int)$s['fail_count'] >= 4) {
                    q('DELETE FROM push_subscriptions WHERE id = ?', [$s['id']]);
                } else {
                    q('UPDATE push_subscriptions SET fail_count = fail_count + 1 WHERE id = ?', [$s['id']]);
                }
            }
        }
    }
    return ['sent' => $sent, 'failed' => $failed];
}

// ---------------------------------------------------------------- player actions

function push_subscribe(array $p, string $endpoint): array
{
    if (!push_endpoint_ok($endpoint)) {
        throw new ApiError('bad_endpoint', 'That is not a browser push address');
    }
    rate_limit('push_sub', 20, 3600);
    q('INSERT INTO push_subscriptions (player_id, endpoint, endpoint_hash) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE player_id = VALUES(player_id), fail_count = 0',
        [$p['id'], $endpoint, hash('sha256', $endpoint)]);
    return [];
}

function push_unsubscribe(array $p, string $endpoint): array
{
    q('DELETE FROM push_subscriptions WHERE endpoint_hash = ? AND player_id = ?', [hash('sha256', $endpoint), $p['id']]);
    return [];
}

function notif_list(array $p): array
{
    $rows = q('SELECT id, kind, body, url, created_at, read_at FROM notifications WHERE player_id = ? ORDER BY id DESC LIMIT 30',
        [$p['id']])->fetchAll();
    $items = [];
    foreach ($rows as $r) {
        $items[] = ['id' => (int)$r['id'], 'kind' => $r['kind'], 'url' => $r['url'], 'read' => $r['read_at'] !== null,
                    'at' => str_replace(' ', 'T', (string)$r['created_at']) . 'Z'] + notif_text($r);
    }
    $unread = (int)q('SELECT COUNT(*) FROM notifications WHERE player_id = ? AND read_at IS NULL', [$p['id']])->fetchColumn();
    $subscribed = (int)q('SELECT COUNT(*) FROM push_subscriptions WHERE player_id = ?', [$p['id']])->fetchColumn();
    return ['items' => $items, 'unread' => $unread, 'subscribed' => $subscribed > 0];
}

function notif_read(array $p): array
{
    q('UPDATE notifications SET read_at = NOW(3) WHERE player_id = ? AND read_at IS NULL', [$p['id']]);
    return [];
}

/** What the service worker shows when a push arrives. */
function notif_latest(?array $p): array
{
    $fallback = ['title' => t('notif.title'), 'text' => t('notif.generic'), 'url' => 'index.php', 'tag' => 'kaithi'];
    if (!$p) {
        return $fallback;
    }
    $r = q('SELECT * FROM notifications WHERE player_id = ? AND read_at IS NULL ORDER BY id DESC LIMIT 1', [$p['id']])->fetch();
    if (!$r) {
        return $fallback;
    }
    return notif_text($r) + ['url' => $r['url'] ?: 'index.php', 'tag' => 'kaithi-' . $r['kind'] . '-' . md5((string)$r['url'])];
}
