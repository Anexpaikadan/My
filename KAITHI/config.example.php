<?php
// Copy this file to config.php and fill in your values.
// On Hostinger, keep the real values outside public_html if you can, e.g.
//   config.php:  <?php return require '/home/USER/kg-config.php';
return [
    'db_host'  => '127.0.0.1',
    'db_port'  => 3306,
    'db_name'  => 'kerala_games',
    'db_user'  => 'kerala_games',
    'db_pass'  => '',
    // Public address of the game folder, no trailing slash.
    // Used for WhatsApp share links. Leave '' to work it out from the request.
    'base_url' => '',

    // Voice chat / group call in private rooms (phone to phone, nothing recorded). Set false to hide it.
    'voice_enabled' => true,
    // Optional, recommended: a TURN relay. Free STUN servers connect most calls phone to phone, but some mobile
    // networks can't, and those players only get a red "Can't reach" chip. A relay carries those calls.
    // Metered (metered.ca, has a free plan): make an account, open "TURN Server" in the dashboard, then either
    //   1. copy your app name (the part before .metered.live) and an API key; the server fetches the relay list,
    //      the key never reaches a phone, and the list is kept for an hour:
    // 'metered' => ['app' => 'yourapp', 'api_key' => 'YOUR_METERED_API_KEY'],
    //   2. or copy the fixed TURN username and password Metered shows you:
    // 'metered' => ['username' => 'METERED_USERNAME', 'credential' => 'METERED_PASSWORD'],
    // Any other TURN server: list it yourself (this wins over 'metered'):
    // 'ice_servers' => [
    //     ['urls' => ['stun:stun.l.google.com:19302']],
    //     ['urls' => ['turn:turn.example.com:3478', 'turns:turn.example.com:5349'],
    //      'username' => 'USER', 'credential' => 'PASSWORD'],
    // ],
];
