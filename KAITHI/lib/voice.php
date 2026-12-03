<?php
declare(strict_types=1);

/*
 * Voice chat / group call in a room.
 *
 * The sound goes straight from phone to phone (WebRTC, one connection per pair, fine for up to 8 players).
 * The server only does two small jobs:
 *   1. keeps the list of who is in the call (voice_members), and
 *   2. passes each phone's connection message (offer / answer) to the other phone, through the normal poll.
 * Nothing is recorded, and no audio ever touches the server.
 *
 * Players are addressed by seat, so phones never learn each other's player ids.
 * Voice is for private rooms only: open "Play online" tables are strangers, who get quick chat only.
 */

const VOICE_STALE_SECONDS = 90;      // no poll for this long = dropped from the call (background tabs poll slowly)
const VOICE_MAX_SDP = 12000;

function voice_enabled(): bool
{
    return (bool)(config()['voice_enabled'] ?? true);
}

/** STUN finds each phone's public address. TURN relays audio when two networks cannot reach each other directly. */
function voice_ice_servers(): array
{
    $c = config();
    if (!empty($c['ice_servers']) && is_array($c['ice_servers'])) {
        return array_values($c['ice_servers']);
    }
    return [['urls' => ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478']]];
}

/** The room, the caller's seat, and a check that voice is allowed here. */
function voice_room(array $p, string $code): array
{
    if (!voice_enabled()) {
        throw new ApiError('voice_off', 'Voice chat is turned off on this site', 403);
    }
    $r = find_room($code);
    $rp = require_seat($r, $p);
    if ((int)$r['is_public'] === 1) {
        throw new ApiError('voice_private', 'Voice chat is for private rooms with friends', 403);
    }
    if ($r['status'] === 'abandoned') {
        throw new ApiError('over', 'This game is over', 409);
    }
    return [$r, $rp];
}

function voice_members(int $roomId): array
{
    $rows = q("SELECT rp.seat, vm.muted, vm.player_id FROM voice_members vm
               JOIN room_players rp ON rp.room_id = vm.room_id AND rp.player_id = vm.player_id
               WHERE vm.room_id = ? AND rp.status <> 'left' ORDER BY rp.seat", [$roomId])->fetchAll();
    return array_map(fn($x) => ['seat' => (int)$x['seat'], 'muted' => (int)$x['muted'] === 1, 'pid' => (int)$x['player_id']], $rows);
}

function voice_public_members(array $members): array
{
    return array_map(fn($m) => ['seat' => $m['seat'], 'muted' => $m['muted']], $members);
}

function voice_join(array $p, string $code, bool $muted): array
{
    rate_limit('voice_join', 30, 60);
    [$r, $rp] = voice_room($p, $code);
    $roomId = (int)$r['id'];
    q('INSERT INTO voice_members (room_id, player_id, muted) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE muted = VALUES(muted), last_ping = NOW(3), joined_at = NOW(3)',
        [$roomId, $p['id'], $muted ? 1 : 0]);
    // old connection messages for me are from an earlier call: drop them
    q('DELETE FROM voice_signals WHERE room_id = ? AND to_player = ?', [$roomId, $p['id']]);
    return [
        'seat'        => (int)$rp['seat'],
        'members'     => voice_public_members(voice_members($roomId)),
        'ice_servers' => voice_ice_servers(),
    ];
}

function voice_leave(array $p, string $code): array
{
    $r = find_room($code);
    voice_drop((int)$r['id'], (int)$p['id']);
    return [];
}

/** Take a player out of the call and tell the others' phones to hang up on them. */
function voice_drop(int $roomId, int $playerId): void
{
    $gone = q('DELETE FROM voice_members WHERE room_id = ? AND player_id = ?', [$roomId, $playerId])->rowCount();
    q('DELETE FROM voice_signals WHERE room_id = ? AND (to_player = ? OR from_player = ?)', [$roomId, $playerId, $playerId]);
    if ($gone) {
        q("INSERT INTO voice_signals (room_id, from_player, to_player, kind, body)
           SELECT room_id, ?, player_id, 'bye', '' FROM voice_members WHERE room_id = ?", [$playerId, $roomId]);
    }
}

function voice_mute(array $p, string $code, bool $muted): array
{
    [$r] = voice_room($p, $code);
    q('UPDATE voice_members SET muted = ? WHERE room_id = ? AND player_id = ?', [$muted ? 1 : 0, $r['id'], $p['id']]);
    return [];
}

/** Pass a connection message to one other phone in the call. */
function voice_signal(array $p, string $code, int $toSeat, string $kind, string $body): array
{
    rate_limit('voice_signal', 120, 60);
    if (!in_array($kind, ['offer', 'answer'], true)) {
        throw new ApiError('bad_signal', 'Bad voice message');
    }
    if ($body === '' || strlen($body) > VOICE_MAX_SDP || !str_starts_with($body, 'v=0')) {
        throw new ApiError('bad_signal', 'Bad voice message');
    }
    [$r] = voice_room($p, $code);
    $roomId = (int)$r['id'];
    $members = voice_members($roomId);
    $me = array_filter($members, fn($m) => $m['pid'] === (int)$p['id']);
    $to = array_values(array_filter($members, fn($m) => $m['seat'] === $toSeat));
    if (!$me) {
        throw new ApiError('voice_not_in', 'Join the call first', 409);
    }
    if (!$to || $to[0]['pid'] === (int)$p['id']) {
        throw new ApiError('voice_gone', 'That player is not in the call', 409);
    }
    $waiting = (int)q('SELECT COUNT(*) FROM voice_signals WHERE room_id = ? AND to_player = ?', [$roomId, $to[0]['pid']])->fetchColumn();
    if ($waiting > 40) {
        throw new ApiError('slow_down', 'Too many voice messages', 429);
    }
    // a newer offer/answer to the same phone replaces an older one that was never picked up
    q('DELETE FROM voice_signals WHERE room_id = ? AND from_player = ? AND to_player = ?', [$roomId, $p['id'], $to[0]['pid']]);
    q('INSERT INTO voice_signals (room_id, from_player, to_player, kind, body) VALUES (?, ?, ?, ?, ?)',
        [$roomId, $p['id'], $to[0]['pid'], $kind, $body]);
    return [];
}

/**
 * Called from every poll: who is in the call, and (if I am in it) the connection messages waiting for me.
 * Messages are deleted once handed over.
 */
function voice_poll(array $r, array $p): ?array
{
    if (!voice_enabled() || (int)$r['is_public'] === 1) {
        return null;
    }
    $roomId = (int)$r['id'];
    $stale = q('SELECT player_id FROM voice_members WHERE room_id = ? AND last_ping < NOW(3) - INTERVAL ' . VOICE_STALE_SECONDS . ' SECOND',
        [$roomId])->fetchAll(PDO::FETCH_COLUMN);
    foreach ($stale as $pid) {
        voice_drop($roomId, (int)$pid);
    }
    $inCall = q('UPDATE voice_members SET last_ping = NOW(3) WHERE room_id = ? AND player_id = ?', [$roomId, $p['id']])->rowCount() > 0
        || q('SELECT 1 FROM voice_members WHERE room_id = ? AND player_id = ?', [$roomId, $p['id']])->fetch();
    $members = voice_members($roomId);
    $out = ['members' => voice_public_members($members), 'in_call' => (bool)$inCall, 'signals' => []];
    if (!$inCall) {
        return $out;
    }
    $rows = q('SELECT s.id, s.kind, s.body, rp.seat FROM voice_signals s
               JOIN room_players rp ON rp.room_id = s.room_id AND rp.player_id = s.from_player
               WHERE s.room_id = ? AND s.to_player = ? ORDER BY s.id LIMIT 20', [$roomId, $p['id']])->fetchAll();
    if ($rows) {
        $ids = array_map(fn($x) => (int)$x['id'], $rows);
        q('DELETE FROM voice_signals WHERE room_id = ? AND to_player = ? AND id <= ?', [$roomId, $p['id'], max($ids)]);
    }
    $out['signals'] = array_map(fn($x) => ['from' => (int)$x['seat'], 'kind' => $x['kind'], 'sdp' => $x['body']], $rows);
    return $out;
}
