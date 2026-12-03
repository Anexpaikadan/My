<?php
declare(strict_types=1);

require __DIR__ . '/lib/bootstrap.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

/** Pushes are sent after the reply has gone out, so nobody waits for the push services. */
function send_pending_pushes(): void
{
    if (empty($GLOBALS['kg_push_pending'])) {
        return;
    }
    if (function_exists('fastcgi_finish_request')) {
        fastcgi_finish_request();
    }
    try {
        push_flush();
    } catch (Throwable $e) {
        error_log('[kerala-games] push: ' . $e->getMessage());
    }
}

function need_post(): void
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        throw new ApiError('bad_method', 'Use POST', 405);
    }
}

try {
    // Every request must carry this header. Browsers will not send a custom
    // header cross-site without a CORS preflight, which we never allow.
    if (($_SERVER['HTTP_X_KG'] ?? '') !== '1') {
        throw new ApiError('bad_request', 'Bad request', 400);
    }
    $action = (string)($_GET['action'] ?? '');
    $in = $_GET;
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $raw = (string)file_get_contents('php://input');
        if (strlen($raw) > 16384) {
            throw new ApiError('too_big', 'Request too large', 413);
        }
        $in = json_decode($raw === '' ? '{}' : $raw, true);
        if (!is_array($in)) {
            throw new ApiError('bad_request', 'Bad JSON', 400);
        }
    }

    switch ($action) {
        case 'hello':
            need_post();
            $out = hello((string)($in['nickname'] ?? ''));
            break;

        case 'room_create':
            need_post();
            $out = room_create(require_player(), (string)($in['game'] ?? ''),
                (int)($in['max_players'] ?? 4), (int)($in['rounds'] ?? 5), ['pawns' => (int)($in['pawns'] ?? 4)]);
            break;

        case 'room_info':
            $out = room_info(clean_code($in['code'] ?? ''));
            break;

        case 'room_join':
            need_post();
            $out = room_join(require_player(), clean_code($in['code'] ?? ''));
            break;

        case 'room_leave':
            need_post();
            $out = room_leave(require_player(), clean_code($in['code'] ?? ''));
            break;

        case 'room_start':
            need_post();
            $out = room_start(require_player(), clean_code($in['code'] ?? ''));
            break;

        case 'rematch':
            need_post();
            $out = rematch(require_player(), clean_code($in['code'] ?? ''));
            break;

        case 'poll':
            $out = poll(require_player(), clean_code($in['code'] ?? ''),
                (int)($in['since'] ?? 0), (int)($in['v'] ?? 0));
            break;

        case 'chat':
            need_post();
            $out = chat(require_player(), clean_code($in['code'] ?? ''),
                (string)($in['body'] ?? ''), clean_action_id($in['action_id'] ?? ''));
            break;

        case 'kp_guess':
            need_post();
            $out = kp_guess(require_player(), clean_code($in['code'] ?? ''),
                (int)($in['target_seat'] ?? -1), clean_action_id($in['action_id'] ?? ''));
            break;

        case 'rummy_draw':
            need_post();
            $out = rummy_draw(require_player(), clean_code($in['code'] ?? ''),
                (string)($in['from'] ?? ''), clean_action_id($in['action_id'] ?? ''));
            break;

        case 'rummy_discard':
            need_post();
            $out = rummy_discard(require_player(), clean_code($in['code'] ?? ''),
                clean_card($in['card'] ?? ''), clean_action_id($in['action_id'] ?? ''));
            break;

        case 'rummy_drop':
            need_post();
            $out = rummy_drop(require_player(), clean_code($in['code'] ?? ''), clean_action_id($in['action_id'] ?? ''));
            break;

        case 'rummy_declare':
            need_post();
            $groups = $in['groups'] ?? null;
            if (!is_array($groups) || count($groups) < 1 || count($groups) > 13) {
                throw new ApiError('bad_groups', 'Send your groups');
            }
            $groups = array_map(function ($g) {
                if (!is_array($g) || count($g) > 14) {
                    throw new ApiError('bad_groups', 'Send your groups');
                }
                return array_map('clean_card', array_values($g));
            }, array_values($groups));
            $out = rummy_declare(require_player(), clean_code($in['code'] ?? ''), $groups,
                clean_card($in['card'] ?? ''), clean_action_id($in['action_id'] ?? ''));
            break;

        case 'quick_match':
            need_post();
            $game = (string)($in['game'] ?? '');
            if (!in_array($game, GAMES, true)) {
                throw new ApiError('bad_game', 'Unknown game');
            }
            $out = quick_match(require_player(), $game);
            break;

        case 'kz_play':
            need_post();
            $out = kazhutha_play(require_player(), clean_code($in['code'] ?? ''),
                clean_card($in['card'] ?? ''), clean_action_id($in['action_id'] ?? ''));
            break;

        case 'th_roll':
            need_post();
            $out = thaayam_roll(require_player(), clean_code($in['code'] ?? ''), clean_action_id($in['action_id'] ?? ''));
            break;

        case 'th_move':
            need_post();
            $out = thaayam_move(require_player(), clean_code($in['code'] ?? ''),
                (int)($in['pawn'] ?? -1), clean_action_id($in['action_id'] ?? ''));
            break;

        case 'ld_roll':
            need_post();
            $out = ludo_roll(require_player(), clean_code($in['code'] ?? ''), clean_action_id($in['action_id'] ?? ''));
            break;

        case 'ld_move':
            need_post();
            $out = ludo_move(require_player(), clean_code($in['code'] ?? ''),
                (int)($in['pawn'] ?? -1), clean_action_id($in['action_id'] ?? ''));
            break;

        // ---- voice chat / group call
        case 'voice_join':
            need_post();
            $out = voice_join(require_player(), clean_code($in['code'] ?? ''), !empty($in['muted']));
            break;

        case 'voice_leave':
            need_post();
            $out = voice_leave(require_player(), clean_code($in['code'] ?? ''));
            break;

        case 'voice_mute':
            need_post();
            $out = voice_mute(require_player(), clean_code($in['code'] ?? ''), !empty($in['muted']));
            break;

        case 'voice_signal':
            need_post();
            $out = voice_signal(require_player(), clean_code($in['code'] ?? ''), (int)($in['to'] ?? -1),
                (string)($in['kind'] ?? ''), (string)($in['sdp'] ?? ''));
            break;

        // ---- app, push, notifications (players)
        case 'app_info':
            $out = app_info() + ['push_key' => push_ready() ? config()['vapid_public'] : null];
            break;

        case 'push_subscribe':
            need_post();
            $out = push_subscribe(require_player(), (string)($in['endpoint'] ?? ''));
            break;

        case 'push_unsubscribe':
            need_post();
            $out = push_unsubscribe(require_player(), (string)($in['endpoint'] ?? ''));
            break;

        case 'notif_list':
            $out = notif_list(require_player());
            break;

        case 'notif_read':
            need_post();
            $out = notif_read(require_player());
            break;

        case 'notif_latest':
            $out = notif_latest(current_player());
            break;

        // ---- developer page
        case 'dev_login':
            need_post();
            $out = dev_login((string)($in['username'] ?? ''), (string)($in['password'] ?? ''));
            break;

        case 'dev_logout':
            need_post();
            dev_set_cookie(null);
            $out = [];
            break;

        case 'dev_overview':
            $me = require_dev();
            $out = ['me' => $me['username'], 'stats' => dev_stats(), 'releases' => release_list(),
                    'developers' => dev_list(), 'broadcasts' => dev_recent_broadcasts(), 'app' => app_info()];
            break;

        case 'dev_broadcast':
            need_post();
            require_dev();
            $title = clean_text((string)($in['title'] ?? ''), 60);
            $text = clean_text((string)($in['text'] ?? ''), 240);
            $url = (string)($in['url'] ?? 'index.php');
            if ($title === '' || $text === '') {
                throw new ApiError('empty', 'Write a title and a message');
            }
            if (!preg_match('~^(index|app)\.php([?#].*)?$~', $url)) {
                $url = 'index.php';
            }
            $out = ['recipients' => notify_broadcast('broadcast', ['title' => $title, 'text' => $text], $url)];
            break;

        case 'dev_publish':
            need_post();
            require_dev();
            $out = release_publish((int)($in['id'] ?? 0), !empty($in['notify']));
            break;

        case 'dev_release_delete':
            need_post();
            require_dev();
            release_delete((int)($in['id'] ?? 0));
            $out = [];
            break;

        case 'dev_add':
            need_post();
            require_dev();
            $out = ['id' => dev_create((string)($in['username'] ?? ''), (string)($in['password'] ?? ''))];
            break;

        case 'dev_remove':
            need_post();
            dev_remove(require_dev(), (int)($in['id'] ?? 0));
            $out = [];
            break;

        default:
            throw new ApiError('bad_action', 'Unknown action', 404);
    }

    echo json_encode(['ok' => true] + $out, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    send_pending_pushes();
} catch (ApiError $e) {
    http_response_code($e->http);
    echo json_encode(['ok' => false, 'error' => $e->codeName, 'message' => $e->getMessage()], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('[kerala-games] ' . $e);
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'server', 'message' => 'Something went wrong. Try again.']);
}
