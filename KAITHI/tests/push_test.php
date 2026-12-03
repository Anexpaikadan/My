<?php
// php tests/push_test.php   (needs config.php with VAPID keys: php tools/make_keys.php)
declare(strict_types=1);
require __DIR__ . '/../lib/bootstrap.php';

$pass = $fail = 0;
function check(bool $c, string $label): void
{
    global $pass, $fail;
    $c ? $pass++ : $fail++;
    echo ($c ? '  ok   ' : '  FAIL ') . $label . "\n";
}
function b64u_dec(string $s): string
{
    return base64_decode(strtr($s, '-_', '+/') . str_repeat('=', (4 - strlen($s) % 4) % 4));
}
/** raw r||s back to DER, so openssl_verify can check what push services check */
function raw_to_der(string $raw): string
{
    $int = function (string $x): string {
        $x = ltrim($x, "\x00");
        if ($x === '' || ord($x[0]) & 0x80) {
            $x = "\x00" . $x;
        }
        return "\x02" . chr(strlen($x)) . $x;
    };
    $body = $int(substr($raw, 0, 32)) . $int(substr($raw, 32, 32));
    return "\x30" . chr(strlen($body)) . $body;
}

check(push_ready(), 'VAPID keys present and curl available');

// public key in config matches the private key
$priv = openssl_pkey_get_private(config()['vapid_private_pem']);
$d = openssl_pkey_get_details($priv);
check(b64u("\x04" . $d['ec']['x'] . $d['ec']['y']) === config()['vapid_public'], 'public key matches private key');
check(strlen(b64u_dec(config()['vapid_public'])) === 65, 'public key is a 65-byte uncompressed P-256 point');

// JWT: header, claims, signature that verifies with the public key
$jwt = vapid_jwt('https://fcm.googleapis.com');
[$h, $c, $s] = explode('.', $jwt);
$head = json_decode(b64u_dec($h), true);
$claims = json_decode(b64u_dec($c), true);
check($head === ['typ' => 'JWT', 'alg' => 'ES256'], 'JWT header is ES256');
check($claims['aud'] === 'https://fcm.googleapis.com' && $claims['exp'] > time() && $claims['exp'] <= time() + 24 * 3600, 'audience and expiry (under 24h) are right');
check(str_starts_with($claims['sub'], 'https://') || str_starts_with($claims['sub'], 'mailto:'), 'subject is https: or mailto:');
$sig = b64u_dec($s);
check(strlen($sig) === 64, 'signature is raw 64 bytes');
$pub = openssl_pkey_get_public(openssl_pkey_get_details($priv)['key']);
check(openssl_verify("$h.$c", raw_to_der($sig), $pub, OPENSSL_ALGO_SHA256) === 1, 'signature verifies with the public key');
for ($i = 0; $i < 20; $i++) { // leading-zero r/s values are the classic bug; try many
    [$h2, $c2, $s2] = explode('.', vapid_jwt('https://updates.push.services.mozilla.com'));
    if (openssl_verify("$h2.$c2", raw_to_der(b64u_dec($s2)), $pub, OPENSSL_ALGO_SHA256) !== 1) {
        check(false, "signature $i failed to verify");
        break;
    }
}
check(true, '20 more signatures all verify');

// only real push services may be called
check(push_endpoint_ok('https://fcm.googleapis.com/fcm/send/abc123'), 'Google push address allowed');
check(push_endpoint_ok('https://updates.push.services.mozilla.com/wpush/v2/xyz'), 'Mozilla push address allowed');
check(push_endpoint_ok('https://web.push.apple.com/QGuQ'), 'Apple push address allowed');
check(!push_endpoint_ok('http://fcm.googleapis.com/fcm/send/abc'), 'plain http refused');
check(!push_endpoint_ok('https://evil.example/fcm.googleapis.com'), 'other hosts refused');
check(!push_endpoint_ok('https://fcm.googleapis.com.evil.example/x'), 'look-alike host refused');
check(!push_endpoint_ok('https://127.0.0.1/x') && !push_endpoint_ok('https://localhost/x'), 'local addresses refused');
check(push_send('https://evil.example/x') === 400, 'push_send refuses a bad address without calling it');

echo "\n$pass passed, $fail failed\n";
exit($fail ? 1 : 0);
