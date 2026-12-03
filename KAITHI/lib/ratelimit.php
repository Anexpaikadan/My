<?php
declare(strict_types=1);

/**
 * Simple per-IP sliding-window limiter stored in temp files.
 * Good enough for shared hosting; stops room-code guessing and spam.
 */
function rate_limit(string $bucket, int $max, int $windowSec): void
{
    $dir = sys_get_temp_dir() . '/kg_rl';
    if (!is_dir($dir)) {
        @mkdir($dir, 0700, true);
    }
    $file = $dir . '/' . sha1($bucket . '|' . client_ip());
    $fh = @fopen($file, 'c+');
    if (!$fh) {
        return; // never block play because the limiter is broken
    }
    try {
        flock($fh, LOCK_EX);
        $now = time();
        $hits = json_decode(stream_get_contents($fh) ?: '[]', true);
        $hits = is_array($hits) ? $hits : [];
        $hits = array_values(array_filter($hits, fn($t) => is_int($t) && $t > $now - $windowSec));
        if (count($hits) >= $max) {
            throw new ApiError('slow_down', 'Too many tries. Wait a minute and try again.', 429);
        }
        $hits[] = $now;
        ftruncate($fh, 0);
        rewind($fh);
        fwrite($fh, json_encode($hits));
    } finally {
        flock($fh, LOCK_UN);
        fclose($fh);
    }
}
