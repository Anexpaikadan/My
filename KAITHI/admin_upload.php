<?php
// Developer page: create a release (version + notes + optional .apk). Multipart form, so not part of api.php.
declare(strict_types=1);
require __DIR__ . '/lib/bootstrap.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
try {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST' || ($_SERVER['HTTP_X_KG'] ?? '') !== '1') {
        throw new ApiError('bad_request', 'Bad request', 400);
    }
    if (empty($_POST) && (int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) {
        throw new ApiError('rel_too_big', 'The upload is bigger than the server allows (post_max_size = ' . ini_get('post_max_size') . ')', 413);
    }
    $dev = require_dev();
    $out = release_create($dev, (string)($_POST['version'] ?? ''), (string)($_POST['notes'] ?? ''), $_FILES['apk'] ?? null);
    echo json_encode(['ok' => true] + $out);
} catch (ApiError $e) {
    http_response_code($e->http);
    echo json_encode(['ok' => false, 'error' => $e->codeName, 'message' => $e->getMessage()]);
} catch (Throwable $e) {
    error_log('[kerala-games] upload: ' . $e);
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'server', 'message' => 'Something went wrong']);
}
