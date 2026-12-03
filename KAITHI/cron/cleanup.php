<?php
declare(strict_types=1);
// Hourly: php /home/USER/public_html/game/cron/cleanup.php
if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit;
}
require __DIR__ . '/../lib/bootstrap.php';

$abandoned = q("UPDATE rooms SET status = 'abandoned'
                WHERE status IN ('waiting', 'playing') AND updated_at < NOW(3) - INTERVAL 2 HOUR")->rowCount();
$deleted = q('DELETE FROM rooms WHERE updated_at < NOW(3) - INTERVAL 24 HOUR')->rowCount();
$actions = q('DELETE FROM actions_log WHERE created_at < NOW(3) - INTERVAL 1 DAY')->rowCount();
$players = q('DELETE p FROM players p
              LEFT JOIN room_players rp ON rp.player_id = p.id
              LEFT JOIN rooms r ON r.host_player_id = p.id
              WHERE rp.id IS NULL AND r.id IS NULL AND p.last_seen_at < NOW(3) - INTERVAL 30 DAY')->rowCount();

$voice = q('DELETE FROM voice_signals WHERE created_at < NOW(3) - INTERVAL 10 MINUTE')->rowCount()
       + q('DELETE FROM voice_members WHERE last_ping < NOW(3) - INTERVAL 10 MINUTE')->rowCount();
echo gmdate('c') . " voice_rows={$voice}\n";
echo gmdate('c') . " abandoned={$abandoned} deleted_rooms={$deleted} actions={$actions} players={$players}\n";

// pushes that could not go out with their request, and old notifications
$push = push_flush(500);
$oldNotifs = q('DELETE FROM notifications WHERE created_at < NOW(3) - INTERVAL 30 DAY')->rowCount();
echo gmdate('c') . " push_sent={$push['sent']} push_failed={$push['failed']} old_notifications={$oldNotifs}\n";
