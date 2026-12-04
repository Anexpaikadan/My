# Setup

## Run it on this PC (XAMPP)

1. Start MariaDB: XAMPP Control Panel → MySQL → Start.
2. The dev database `kerala_games_dev` and `config.php` already exist. To rebuild from scratch:
   ```
   C:\xampp\mysql\bin\mysql.exe -uroot -e "CREATE DATABASE kerala_games_dev CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
   C:\xampp\mysql\bin\mysql.exe -uroot kerala_games_dev < schema.sql
   ```
3. Start PHP's server in this folder and open http://localhost:8080
   ```
   C:\xampp\php\php.exe -S 127.0.0.1:8080 -t .
   ```
4. To play with yourself, use one normal window and up to three private/incognito windows
   (each one is a different guest player).
5. Run the tests (the API tests need the server running). The server allows 20 new guest players a
   minute per address, so run the API suites one at a time, or wait a minute between them:
   ```
   C:\xampp\php\php.exe tests\rummy_rules_test.php
   C:\xampp\php\php.exe tests\new_games_rules_test.php
   python tests\api_test.py
   python tests\rummy_api_test.py
   python tests\new_games_api_test.py
   ```
6. **Database set up earlier?** Run the migrations you haven't run yet, in order, once each:
   `migrations\002_more_games.sql` (Kazhutha, Thaayam, open tables), `migrations\003_app_push_admin.sql`
   (notifications, developer page, releases) `migrations\004_voice.sql` (voice chat) and `migrations\005_ludo.sql` (Ludo). A fresh `schema.sql` already includes all of them.
7. Push and login tests: `C:\xampp\php\php.exe tests\push_test.php` and `python tests\app_admin_api_test.py`
   (the second logs in with the local test developer saved in `.dev-admin.txt`).

## Put it on Hostinger

1. hPanel → Databases → MySQL: create a database and user. Open phpMyAdmin and run `schema.sql`.
2. Upload everything except `config.php`, `.dev-admin.txt`, `uploads/`, `tests/`, `migrations/`, `replica/`, `research_notes/` and `.claude/`
   to `public_html/game/`. Upload `tools/` too (you run `make_keys.php` and `create_developer.php` from it); its `.htaccess` blocks web access.
3. Copy `config.example.php` to `config.php` on the server and fill in the database details and
   `base_url` (for example `https://yoursite.com/game`).
4. hPanel → Advanced → Cron Jobs, hourly:
   `/usr/bin/php /home/USERNAME/public_html/game/cron/cleanup.php`
5. `assets/og.png` is the picture WhatsApp shows with invite links (rebuild with `php -d extension=gd tools/make_og.php`).
6. Use HTTPS (Hostinger's free SSL). Installing the app, notifications and the secure cookie all need it.
7. **Push notifications and the developer page:** on the server run `php tools/make_keys.php` and paste the printed
   lines into `config.php`. Set `vapid_subject` to your site address (for example `https://yoursite.com`).
   Keep these keys: new keys would cut off every phone that already turned notifications on.
8. **Your developer login:** `php tools/create_developer.php yourname` (it asks for a password, 10+ characters).
   Then open `https://yoursite.com/game/admin.php`. More developers can be added from that page.
9. **Updates:** upload new website files as usual (File Manager or Git), then on `admin.php` add a release with a
   higher version number and press Publish. Every open KAITHI shows "New version ready, Update now".
   An Android `.apk` can be attached to a release; it is kept in `uploads/` (blocked from direct access) and served by
   `download.php`. Upload size is limited by PHP `upload_max_filesize` / `post_max_size` (raise them in hPanel).
10. The hourly cron job also sends any notifications that could not go out straight away.
11. **Voice chat** (private rooms): import `migrations/004_voice.sql` in phpMyAdmin once. It needs HTTPS (the microphone
    only works on secure pages). Calls go phone to phone; free STUN servers connect most of them. If two phones on
    some mobile networks can't reach each other, their chips turn red after a minute and the players are told "Can't
    reach … on this network": add a TURN relay in `config.php` → `ice_servers` (see `config.example.php`); free tiers
    exist (for example metered.ca or Cloudflare Calls), and they need an account.
    To switch voice off: `'voice_enabled' => false`. Tests: `python tests/voice_api_test.py`, `node tests/e2e/voice_e2e.js`, `node tests/e2e/voice_recover_e2e.js`.

## Icons

Every icon is KAITHI's own artwork, drawn in code by `tools/draw_icons.py` (run `python3 tools/draw_icons.py` after
changing it; `--sheet out.html` writes a contact sheet of all icons). There is nothing to credit. Each icon has its
own short animation in the "own icons" part of `assets/style.css`.
