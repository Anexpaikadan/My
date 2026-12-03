<?php
declare(strict_types=1);

const LANGS = ['en', 'ml'];
const LANG_COOKIE = 'kg_lang';

function lang(): string
{
    $l = $_COOKIE[LANG_COOKIE] ?? 'en';
    return in_array($l, LANGS, true) ? $l : 'en';
}

/** English, with the chosen language laid over it (missing words fall back to English). */
function strings(): array
{
    static $s = null;
    if ($s === null) {
        $all = require __DIR__ . '/strings.php';
        $s = array_merge($all['en'], $all[lang()] ?? []);
    }
    return $s;
}

function t(string $key, array $p = []): string
{
    $s = strings()[$key] ?? $key;
    foreach ($p as $k => $v) {
        $s = str_replace('{' . $k . '}', (string)$v, $s);
    }
    return $s;
}

function rounds_label(string $game, int $n): string
{
    if ($game === 'rummy') {
        return $n === 1 ? t('deals.one') : t('deals.n', ['n' => $n]);
    }
    return t('rounds.n', ['n' => $n]);
}
