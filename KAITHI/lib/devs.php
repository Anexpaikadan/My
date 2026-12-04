<?php
declare(strict_types=1);

/*
 * Developer page: login, developers, releases (version + notes + optional .apk), app version, broadcasts, stats.
 * Login is a signed cookie (developer id + expiry + HMAC with config 'app_secret'), valid 8 hours.
 */

const DEV_COOKIE = 'kg_dev';
const DEV_HOURS = 8;
const APK_MAX_BYTES = 150 * 1024 * 1024;

function app_secret(): string
{
    $s = (string)(config()['app_secret'] ?? '');
    if (strlen($s) < 32) {
        throw new ApiError('not_set_up', 'Developer page is not set up: add app_secret to config.php (php tools/make_keys.php)', 503);
    }
    return $s;
}

function app_setting(string $k, string $default = ''): string
{
    $v = q('SELECT v FROM app_settings WHERE k = ?', [$k])->fetchColumn();
    return $v === false ? $default : (string)$v;
}

function app_version(): string
{
    static $v = null;
    if ($v === null) {
        try {
            $v = app_setting('app_version', '1.0.0');
        } catch (Throwable $e) {
            $v = '1.0.0'; // before migration 003
        }
    }
    return $v;
}

function current_dev(): ?array
{
    $c = $_COOKIE[DEV_COOKIE] ?? '';
    if (!preg_match('/^(\d+)\.(\d+)\.([a-f0-9]{64})$/', $c, $m)) {
        return null;
    }
    [, $id, $exp, $sig] = $m;
    if ((int)$exp < time() || !hash_equals(hash_hmac('sha256', "$id.$exp", app_secret()), $sig)) {
        return null;
    }
    $d = q('SELECT id, username FROM developers WHERE id = ?', [$id])->fetch();
    return $d ?: null;
}

function require_dev(): array
{
    $d = current_dev();
    if (!$d) {
        throw new ApiError('dev_login', 'Please log in', 401);
    }
    return $d;
}

function dev_set_cookie(?int $id): void
{
    $exp = time() + DEV_HOURS * 3600;
    $value = $id === null ? '' : "$id.$exp." . hash_hmac('sha256', "$id.$exp", app_secret());
    setcookie(DEV_COOKIE, $value, [
        'expires' => $id === null ? time() - 3600 : $exp, 'path' => (app_path() ?: '') . '/',
        'secure' => is_https(), 'httponly' => true, 'samesite' => 'Strict',
    ]);
}

function dev_login(string $username, string $password): array
{
    rate_limit('dev_login', 5, 900); // 5 tries per 15 minutes per address
    app_secret();
    $d = q('SELECT * FROM developers WHERE username = ?', [$username])->fetch();
    // verify even for unknown names so timing doesn't reveal which usernames exist
    $ok = password_verify($password, $d['password_hash'] ?? password_hash(random_bytes(12), PASSWORD_DEFAULT));
    if (!$d || !$ok) {
        throw new ApiError('dev_bad_login', 'Wrong username or password', 401);
    }
    q('UPDATE developers SET last_login_at = NOW(3) WHERE id = ?', [$d['id']]);
    dev_set_cookie((int)$d['id']);
    return ['username' => $d['username']];
}

function dev_create(string $username, string $password): int
{
    if (!preg_match('/^[A-Za-z0-9_.-]{3,40}$/', $username)) {
        throw new ApiError('dev_bad_name', 'Username: 3–40 letters, numbers, dot, dash or underscore');
    }
    if (strlen($password) < 10) {
        throw new ApiError('dev_weak_password', 'Password must be at least 10 characters');
    }
    try {
        q('INSERT INTO developers (username, password_hash) VALUES (?, ?)', [$username, password_hash($password, PASSWORD_DEFAULT)]);
    } catch (PDOException $e) {
        throw new ApiError('dev_exists', 'That username is taken', 409);
    }
    return (int)db()->lastInsertId();
}

function dev_list(): array
{
    return q('SELECT id, username, created_at, last_login_at FROM developers ORDER BY id')->fetchAll();
}

function dev_remove(array $me, int $id): void
{
    if ($id === (int)$me['id']) {
        throw new ApiError('dev_self', 'You cannot remove yourself');
    }
    q('DELETE FROM developers WHERE id = ?', [$id]);
}

// ---------------------------------------------------------------- releases

function uploads_dir(): string
{
    $dir = __DIR__ . '/../uploads';
    if (!is_dir($dir)) {
        mkdir($dir, 0750, true);
        file_put_contents("$dir/.htaccess", "Require all denied\n");
    }
    return $dir;
}

/** Create a draft release. $file is one entry of $_FILES, or null for a web-only update. */
function release_create(array $dev, string $version, string $notes, ?array $file): array
{
    if (!preg_match('/^\d{1,3}\.\d{1,3}\.\d{1,4}$/', $version)) {
        throw new ApiError('rel_bad_version', 'Version must look like 1.2.3');
    }
    if (version_compare($version, app_version(), '<=')) {
        throw new ApiError('rel_old_version', 'Version must be newer than the current ' . app_version());
    }
    $notes = mb_substr(trim($notes), 0, 1000);
    $name = $size = $sha = null;
    if ($file && ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
        if ($file['error'] !== UPLOAD_ERR_OK) {
            throw new ApiError('rel_upload_failed', 'Upload failed (error ' . (int)$file['error'] . '). The file may be over the server limit.');
        }
        if (strtolower(pathinfo((string)$file['name'], PATHINFO_EXTENSION)) !== 'apk') {
            throw new ApiError('rel_not_apk', 'Only Android .apk files can be uploaded here');
        }
        if ($file['size'] <= 0 || $file['size'] > APK_MAX_BYTES) {
            throw new ApiError('rel_too_big', 'The .apk must be smaller than 150 MB');
        }
        $fh = fopen($file['tmp_name'], 'rb');
        $magic = fread($fh, 4);
        fclose($fh);
        if ($magic !== "PK\x03\x04") {
            throw new ApiError('rel_not_apk', 'That file is not a real .apk (Android apps are zip files)');
        }
        $name = 'kaithi-' . $version . '-' . bin2hex(random_bytes(6)) . '.apk';
        $dest = uploads_dir() . '/' . $name;
        if (!move_uploaded_file($file['tmp_name'], $dest) && !rename($file['tmp_name'], $dest)) {
            throw new ApiError('rel_upload_failed', 'Could not save the file');
        }
        $size = filesize($dest);
        $sha = hash_file('sha256', $dest);
    }
    try {
        q('INSERT INTO app_releases (version, notes, file_name, file_size, sha256, created_by) VALUES (?, ?, ?, ?, ?, ?)',
            [$version, $notes, $name, $size, $sha, $dev['id']]);
    } catch (PDOException $e) {
        throw new ApiError('rel_exists', 'That version already exists', 409);
    }
    return ['id' => (int)db()->lastInsertId()];
}

/** Make a release current: every open app sees "New version ready". Optionally notify everyone. */
function release_publish(int $id, bool $notifyAll): array
{
    $r = q('SELECT * FROM app_releases WHERE id = ?', [$id])->fetch();
    if (!$r) {
        throw new ApiError('not_found', 'Release not found', 404);
    }
    if (version_compare($r['version'], app_version(), '<=')) {
        throw new ApiError('rel_old_version', 'Version must be newer than the current ' . app_version());
    }
    q('UPDATE app_releases SET published_at = NOW(3) WHERE id = ?', [$id]);
    q("INSERT INTO app_settings (k, v) VALUES ('app_version', ?) ON DUPLICATE KEY UPDATE v = VALUES(v)", [$r['version']]);
    $n = 0;
    if ($notifyAll) {
        $n = notify_broadcast('update', ['k' => 'notif.update', 'p' => ['version' => $r['version'], 'notes' => $r['notes']]], 'index.php');
    }
    return ['version' => $r['version'], 'notified' => $n];
}

function release_delete(int $id): void
{
    $r = q('SELECT * FROM app_releases WHERE id = ?', [$id])->fetch();
    if (!$r) {
        return;
    }
    if ($r['published_at'] !== null && $r['version'] === app_version()) {
        throw new ApiError('rel_current', 'You cannot delete the current version');
    }
    if ($r['file_name'] && is_file(uploads_dir() . '/' . $r['file_name'])) {
        unlink(uploads_dir() . '/' . $r['file_name']);
    }
    q('DELETE FROM app_releases WHERE id = ?', [$id]);
}

function release_list(): array
{
    return q('SELECT id, version, notes, file_name IS NOT NULL AS has_apk, file_size, sha256, published_at, created_at
              FROM app_releases ORDER BY id DESC LIMIT 50')->fetchAll();
}

/** Public info for the update popup and the Get-the-app page. */
function app_info(): array
{
    $v = app_version();
    $rel = q('SELECT id, version, notes, file_name, file_size, sha256 FROM app_releases WHERE version = ? AND published_at IS NOT NULL',
        [$v])->fetch();
    $apk = q('SELECT id, version, file_size, sha256 FROM app_releases WHERE file_name IS NOT NULL AND published_at IS NOT NULL
              ORDER BY published_at DESC LIMIT 1')->fetch();
    return [
        'version' => $v,
        'notes'   => $rel['notes'] ?? '',
        'apk'     => $apk ? ['url' => 'download.php?r=' . (int)$apk['id'], 'version' => $apk['version'],
                             'size' => (int)$apk['file_size'], 'sha256' => $apk['sha256']] : null,
        'app_url' => base_url() . '/app.php',
    ];
}

function dev_stats(): array
{
    $one = fn(string $sql) => (int)q($sql)->fetchColumn();
    return [
        'version'        => app_version(),
        'players'        => $one('SELECT COUNT(*) FROM players'),
        'active_24h'     => $one('SELECT COUNT(*) FROM players WHERE last_seen_at > NOW(3) - INTERVAL 1 DAY'),
        'rooms_playing'  => $one("SELECT COUNT(*) FROM rooms WHERE status = 'playing'"),
        'rooms_waiting'  => $one("SELECT COUNT(*) FROM rooms WHERE status = 'waiting'"),
        'open_tables'    => $one("SELECT COUNT(*) FROM rooms WHERE status = 'waiting' AND is_public = 1"),
        'subscribers'    => $one('SELECT COUNT(DISTINCT player_id) FROM push_subscriptions'),
        'devices'        => $one('SELECT COUNT(*) FROM push_subscriptions'),
        'notifs_today'   => $one('SELECT COUNT(*) FROM notifications WHERE created_at > NOW(3) - INTERVAL 1 DAY'),
        'push_ready'     => push_ready(),
        'voice_relay'    => voice_relay_status(),
    ];
}

function dev_recent_broadcasts(): array
{
    return q("SELECT body, kind, url, MIN(created_at) AS sent_at, COUNT(*) AS recipients,
                     SUM(read_at IS NOT NULL) AS opened
              FROM notifications WHERE kind IN ('broadcast', 'update')
              GROUP BY body, kind, url ORDER BY sent_at DESC LIMIT 10")->fetchAll();
}
