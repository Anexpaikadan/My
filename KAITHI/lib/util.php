<?php
declare(strict_types=1);

/** An error the browser is allowed to see. */
final class ApiError extends RuntimeException
{
    public string $codeName;
    public int $http;

    public function __construct(string $codeName, string $message, int $http = 400)
    {
        parent::__construct($message);
        $this->codeName = $codeName;
        $this->http = $http;
    }
}

function h(?string $s): string
{
    return htmlspecialchars((string)$s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function is_https(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
}

function client_ip(): string
{
    return (string)($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0');
}

/** Folder the app lives in, e.g. "/game" (or "" at the web root). */
function app_path(): string
{
    $dir = str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/'));
    return rtrim($dir, '/');
}

function base_url(): string
{
    $c = config();
    if (!empty($c['base_url'])) {
        return rtrim((string)$c['base_url'], '/');
    }
    $scheme = is_https() ? 'https' : 'http';
    $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
    return $scheme . '://' . $host . app_path();
}

/** Trim, drop control characters, collapse spaces, cut to $max characters. */
function clean_text(string $s, int $max): string
{
    $s = preg_replace('/[\x00-\x1F\x7F\x{200B}-\x{200F}\x{202A}-\x{202E}]/u', ' ', $s) ?? '';
    $s = preg_replace('/\s+/u', ' ', $s) ?? '';
    $s = trim($s);
    return mb_substr($s, 0, $max, 'UTF-8');
}

function clean_code($code): string
{
    $code = strtoupper(trim((string)$code));
    if (!preg_match('/^[A-Z2-9]{6}$/', $code)) {
        throw new ApiError('not_found', 'That room code does not look right', 404);
    }
    return $code;
}

function clean_action_id($id): string
{
    $id = (string)$id;
    if (!preg_match('/^[A-Za-z0-9]{16}$/', $id)) {
        throw new ApiError('bad_request', 'Missing action id');
    }
    return $id;
}

function clean_card($card): string
{
    $card = (string)$card;
    if (!preg_match('/^(?:[A2-9TJQK][SHDC]|XX)[12]$/', $card)) {
        throw new ApiError('bad_card', 'That is not a card');
    }
    return $card;
}

/** Fair shuffle with a cryptographic random source. */
function fy_shuffle(array $a): array
{
    $a = array_values($a);
    for ($i = count($a) - 1; $i > 0; $i--) {
        $j = random_int(0, $i);
        [$a[$i], $a[$j]] = [$a[$j], $a[$i]];
    }
    return $a;
}
