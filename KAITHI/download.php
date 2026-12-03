<?php
// Streams a published Android .apk from uploads/ (that folder is not reachable directly).
declare(strict_types=1);
require __DIR__ . '/lib/bootstrap.php';

$id = (int)($_GET['r'] ?? 0);
$rel = q('SELECT version, file_name, file_size FROM app_releases WHERE id = ? AND published_at IS NOT NULL AND file_name IS NOT NULL',
    [$id])->fetch();
$path = $rel ? uploads_dir() . '/' . basename((string)$rel['file_name']) : '';
if (!$rel || !is_file($path)) {
    http_response_code(404);
    exit('Not found');
}
rate_limit('download', 30, 3600);
header('Content-Type: application/vnd.android.package-archive');
header('Content-Length: ' . filesize($path));
header('Content-Disposition: attachment; filename="KAITHI-' . preg_replace('/[^0-9.]/', '', $rel['version']) . '.apk"');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: public, max-age=86400');
readfile($path);
