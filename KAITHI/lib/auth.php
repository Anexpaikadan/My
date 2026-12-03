<?php
declare(strict_types=1);

const TOKEN_COOKIE = 'kg_token';

/** The guest token from the header (localStorage copy) or the cookie. */
function request_token(): ?string
{
    $t = $_SERVER['HTTP_X_PLAYER_TOKEN'] ?? ($_COOKIE[TOKEN_COOKIE] ?? null);
    if (!is_string($t) || !preg_match('/^[a-f0-9]{64}$/', $t)) {
        return null;
    }
    return $t;
}

function current_player(): ?array
{
    $t = request_token();
    if ($t === null) {
        return null;
    }
    $p = q('SELECT * FROM players WHERE token_hash = ?', [hash('sha256', $t)])->fetch();
    return $p ?: null;
}

function require_player(): array
{
    $p = current_player();
    if (!$p) {
        throw new ApiError('no_player', 'Pick a nickname first', 401);
    }
    return $p;
}

function set_token_cookie(string $token): void
{
    setcookie(TOKEN_COOKIE, $token, [
        'expires'  => time() + 365 * 24 * 3600,
        'path'     => (app_path() ?: '') . '/',
        'secure'   => is_https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

/** Create a guest player, or rename the existing one. */
function hello(string $nickname): array
{
    $nick = clean_text($nickname, 24);
    if (mb_strlen($nick, 'UTF-8') < 1) {
        throw new ApiError('bad_nickname', 'Type a nickname');
    }
    $p = current_player();
    if ($p) {
        q('UPDATE players SET nickname = ?, last_seen_at = NOW(3) WHERE id = ?', [$nick, $p['id']]);
        $token = request_token();
    } else {
        rate_limit('hello_new', 20, 60);
        $token = bin2hex(random_bytes(32));
        q('INSERT INTO players (token_hash, nickname) VALUES (?, ?)', [hash('sha256', $token), $nick]);
    }
    set_token_cookie($token);
    return ['token' => $token, 'nickname' => $nick];
}
