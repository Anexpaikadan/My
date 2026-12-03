<?php
// Makes the keys the app needs for push notifications and the developer page.
// Run once on the server (or your PC) and paste the printed lines into config.php:
//   php tools/make_keys.php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') {
    exit;
}

$args = ['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC];
foreach ([getenv('OPENSSL_CONF') ?: '', 'C:/xampp/apache/conf/openssl.cnf', 'C:/xampp/php/extras/ssl/openssl.cnf'] as $cnf) {
    if ($cnf && is_file($cnf)) {
        $args['config'] = $cnf; // Windows builds need the config file spelled out
        break;
    }
}
$key = openssl_pkey_new($args);
if (!$key) {
    fwrite(STDERR, "Could not make an EC key: " . openssl_error_string() . "\n");
    exit(1);
}
openssl_pkey_export($key, $pem, null, $args);
$d = openssl_pkey_get_details($key);
$public = rtrim(strtr(base64_encode("\x04" . $d['ec']['x'] . $d['ec']['y']), '+/', '-_'), '=');

echo "    // push notifications (VAPID) and developer page, made " . gmdate('Y-m-d') . "\n";
echo "    'vapid_public'      => " . var_export($public, true) . ",\n";
echo "    'vapid_private_pem' => " . var_export($pem, true) . ",\n";
echo "    'vapid_subject'     => 'https://YOUR-DOMAIN', // your site address (or mailto:you@example.com)\n";
echo "    'app_secret'        => " . var_export(bin2hex(random_bytes(32)), true) . ",\n";
