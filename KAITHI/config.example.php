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
    // Optional. Free STUN servers are used by default, which connect most calls. Some mobile networks
    // can't connect phone to phone; a TURN server relays those calls. Add yours here, for example:
    // 'ice_servers' => [
    //     ['urls' => ['stun:stun.l.google.com:19302']],
    //     ['urls' => ['turn:turn.example.com:3478', 'turns:turn.example.com:5349'],
    //      'username' => 'USER', 'credential' => 'PASSWORD'],
    // ],
];
