<?php
// A stand-in for Metered's TURN credentials API, for tests/turn_test.php. The mode comes from a file the test writes.
$mode = @file_get_contents(sys_get_temp_dir() . '/kg_fake_metered_mode') ?: 'ok';
@file_put_contents(sys_get_temp_dir() . '/kg_fake_metered_hits', ((int)@file_get_contents(sys_get_temp_dir() . '/kg_fake_metered_hits') + 1) . '');
header('Content-Type: application/json');
if (($_GET['apiKey'] ?? '') !== 'test-key') { http_response_code(401); echo '{"error":"bad key"}'; return; }
if ($mode === 'down') { http_response_code(503); echo '{}'; return; }
if ($mode === 'junk') { echo '[{"urls":"javascript:alert(1)"},{"urls":"turn:x y"},"nope"]'; return; }
echo json_encode([
    ['urls' => 'stun:stun.relay.metered.ca:80'],
    ['urls' => 'turn:global.relay.metered.ca:80', 'username' => 'u1', 'credential' => 'p1'],
    ['urls' => 'turns:global.relay.metered.ca:443?transport=tcp', 'username' => 'u1', 'credential' => 'p1', 'extra' => 'dropped'],
]);
