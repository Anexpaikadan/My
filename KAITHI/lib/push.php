<?php
declare(strict_types=1);

/*
 * Web Push without extra libraries.
 * We send pushes with no payload (so nothing needs encrypting): the phone's service worker
 * wakes up and fetches the newest notification text from api.php?action=notif_latest.
 * Each push is signed with the app's VAPID key (ES256 JWT), which every push service requires.
 */

/** Only real browser push services; never let a client make the server call any other URL. */
const PUSH_HOSTS = ['fcm.googleapis.com', 'android.googleapis.com', 'updates.push.services.mozilla.com',
                    'push.apple.com', 'notify.windows.com'];

function b64u(string $s): string
{
    return rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
}

function push_ready(): bool
{
    $c = config();
    return !empty($c['vapid_public']) && !empty($c['vapid_private_pem']) && function_exists('curl_init');
}

function push_endpoint_ok(string $endpoint): bool
{
    $u = parse_url($endpoint);
    if (($u['scheme'] ?? '') !== 'https' || empty($u['host']) || strlen($endpoint) > 1000) {
        return false;
    }
    foreach (PUSH_HOSTS as $h) {
        if ($u['host'] === $h || str_ends_with($u['host'], '.' . $h)) {
            return true;
        }
    }
    return false;
}

/** ECDSA signature from OpenSSL (DER) to the raw 64-byte r||s form JWT needs. */
function der_to_raw(string $der): string
{
    $pos = 2;                                     // SEQUENCE tag + length (always short form for P-256)
    $out = '';
    for ($i = 0; $i < 2; $i++) {
        $len = ord($der[$pos + 1]);               // INTEGER tag, length
        $int = substr($der, $pos + 2, $len);
        $out .= str_pad(ltrim($int, "\x00"), 32, "\x00", STR_PAD_LEFT);
        $pos += 2 + $len;
    }
    return $out;
}

function vapid_subject(): string
{
    $c = config();
    if (!empty($c['vapid_subject'])) {
        return (string)$c['vapid_subject'];
    }
    $base = base_url();
    return str_starts_with($base, 'https://') ? $base : 'https://localhost';
}

function vapid_jwt(string $audience): string
{
    $head = b64u(json_encode(['typ' => 'JWT', 'alg' => 'ES256']));
    $claims = b64u(json_encode(['aud' => $audience, 'exp' => time() + 12 * 3600, 'sub' => vapid_subject()]));
    $data = "$head.$claims";
    $key = openssl_pkey_get_private((string)config()['vapid_private_pem']);
    if (!$key || !openssl_sign($data, $der, $key, OPENSSL_ALGO_SHA256)) {
        throw new RuntimeException('VAPID signing failed');
    }
    return $data . '.' . b64u(der_to_raw($der));
}

/** Wake one device. Returns the push service's HTTP status (201 = accepted, 404/410 = gone). */
function push_send(string $endpoint): int
{
    if (!push_endpoint_ok($endpoint)) {
        return 400;
    }
    $u = parse_url($endpoint);
    $ch = curl_init($endpoint);
    curl_setopt_array($ch, [
        CURLOPT_POST           => true,
        CURLOPT_POSTFIELDS     => '',
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT        => 5,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_PROTOCOLS      => CURLPROTO_HTTPS,
        CURLOPT_HTTPHEADER     => [
            'TTL: 3600',
            'Urgency: high',
            'Content-Length: 0',
            'Authorization: vapid t=' . vapid_jwt($u['scheme'] . '://' . $u['host']) . ', k=' . config()['vapid_public'],
        ],
    ]);
    curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    return $code;
}
