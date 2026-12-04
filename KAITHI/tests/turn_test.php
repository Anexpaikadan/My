<?php
// php tests/turn_test.php   TURN relay settings for voice chat (Metered), against a fake Metered on 127.0.0.1:8093.
declare(strict_types=1);

$CFG = [];
function config(): array { global $CFG; return $CFG; }
class ApiError extends Exception {}
require __DIR__ . '/../lib/voice.php';

$pass = $fail = 0;
function t(bool $cond, string $label): void
{
    global $pass, $fail;
    $cond ? $pass++ : $fail++;
    echo ($cond ? '  ok    ' : '  FAIL  ') . $label . "\n";
}
$tmp = sys_get_temp_dir();
$mode = fn(string $m) => file_put_contents("$tmp/kg_fake_metered_mode", $m);
$hits = fn() => (int)@file_get_contents("$tmp/kg_fake_metered_hits");
$clear = function () use ($tmp) { foreach (glob("$tmp/kg_ice_*.json") as $f) unlink($f); @unlink("$tmp/kg_fake_metered_hits"); };
$hasTurn = fn(array $l) => (bool)array_filter($l, fn($e) => (bool)preg_grep('/^turns?:/', (array)$e['urls']));

$srv = proc_open(['php', '-S', '127.0.0.1:8093', __DIR__ . '/fixtures/fake_metered.php'], [1 => ['file', '/dev/null', 'w'], 2 => ['file', '/dev/null', 'w']], $pipes);
usleep(400000);
$EP = 'http://127.0.0.1:8093/api/v1/turn/credentials';

echo "1. nothing set: free STUN only\n";
$CFG = [];
$l = voice_ice_servers();
t(count($l) === 1 && !$hasTurn($l) && str_starts_with($l[0]['urls'][0], 'stun:'), 'STUN only');

echo "2. your own ice_servers list wins\n";
$CFG = ['ice_servers' => [['urls' => ['turn:mine.example:3478'], 'username' => 'a', 'credential' => 'b']],
        'metered' => ['app' => 'x', 'api_key' => 'test-key', 'endpoint' => $EP]];
t(voice_ice_servers()[0]['urls'][0] === 'turn:mine.example:3478', 'config ice_servers used as it is');

echo "3. Metered API key: the server fetches the list\n";
$clear(); $mode('ok');
$CFG = ['metered' => ['app' => 'kaithi', 'api_key' => 'test-key', 'endpoint' => $EP]];
$l = voice_ice_servers();
t($hasTurn($l), 'TURN relay in the list');
t(str_starts_with($l[0]['urls'][0], 'stun:stun.l.google'), 'free STUN kept first');
t(count($l) === 4, 'STUN + the 3 Metered entries');
t(!array_key_exists('extra', $l[3]), 'unknown fields dropped');
t($l[2]['username'] === 'u1' && $l[2]['credential'] === 'p1', 'username and password passed on');
t(!str_contains(json_encode($l), 'test-key'), 'the API key is never in what phones get');
$h = $hits(); voice_ice_servers(); voice_ice_servers();
t($hits() === $h, 'cached: Metered is not asked again on every join');
$f = glob("$tmp/kg_ice_*.json")[0] ?? '';
t($f && (fileperms($f) & 0077) === 0, 'cache file readable by the site only');

echo "4. Metered down\n";
touch($f, time() - 7200); $mode('down');
$l = voice_ice_servers();
t($hasTurn($l), 'an hour-old list is still used when Metered is down');
$h = $hits(); voice_ice_servers();
t($hits() === $h, 'and Metered is not hammered while it is down (next try in 5 minutes)');
$clear();
$l = voice_ice_servers();
t(count($l) === 1 && !$hasTurn($l), 'no list at all: STUN only, the call still starts');

echo "5. bad answers and bad settings\n";
$clear(); $mode('junk');
$l = voice_ice_servers();
t(count($l) === 1, 'junk from Metered ignored (javascript:, spaces, non-objects)');
$clear(); $mode('ok');
$CFG = ['metered' => ['app' => 'kaithi', 'api_key' => 'wrong', 'endpoint' => $EP]];
t(count(voice_ice_servers()) === 1, 'wrong key: STUN only');
$CFG = ['metered' => ['app' => 'bad/app?x=', 'api_key' => 'test-key']];
t(count(voice_ice_servers()) === 1, 'odd app name refused (no request made)');
$CFG = ['metered' => ['app' => 'kaithi', 'api_key' => 'test-key', 'endpoint' => 'http://127.0.0.1:1/none']];
$t0 = microtime(true);
t(count(voice_ice_servers()) === 1 && microtime(true) - $t0 < 5, 'unreachable: gives up within the timeout');

echo "6. Metered fixed username and password\n";
$CFG = ['metered' => ['username' => 'fixed', 'credential' => 'secret']];
$l = voice_ice_servers();
t(count($l) === 2 && $l[1]['username'] === 'fixed' && in_array('turns:global.relay.metered.ca:443?transport=tcp', $l[1]['urls'], true),
  'global.relay.metered.ca on 80 and 443, TLS too');

$clear(); @unlink("$tmp/kg_fake_metered_mode");
proc_terminate($srv);
echo "\n$pass passed, $fail failed\n";
exit($fail ? 1 : 0);
