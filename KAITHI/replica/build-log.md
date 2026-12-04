# Build log

| screen | date | status | missing | harder than expected |
| --- | --- | --- | --- | --- |
| Shell (config, db, schema, api router, tokens) | 2026-12-03 | done | | |
| S1 Home | 2026-12-03 | done | | |
| S2 Join | 2026-12-03 | done | | |
| S3 Lobby | 2026-12-03 | done | | |
| S4 Kallan-Police table | 2026-12-03 | done | | |
| S5 Round result | 2026-12-03 | done | | |
| S6 Rummy table | 2026-12-03 | partial | real drag-and-drop (tap-to-group instead) | scoring losers fairly: needed a solver for the best arrangement |
| S7 Final results | 2026-12-03 | done | | |
| Step 4 polish: Malayalam, sounds, chat drawer, preview image | 2026-12-03 | done | Malayalam review by a native speaker | system chat lines had to become message keys so each player reads them in their own language |

## Tests (all passing, MariaDB 10.11 + PHP 8.5 via XAMPP)

- `php tests/rummy_rules_test.php` — 51 checks: decks, card values, pure/impure sequences
  (ace low/high, no wrap, wild card in its own place stays pure), sets (no duplicate suits from 2 decks,
  max 4), declare rules, loser scoring, 80 cap, solver uses every card once, solver speed.
- `python tests/api_test.py` — 58 checks for Kallan-Police (see earlier notes).
- `python tests/rummy_api_test.py` — 40 checks: deal, hands hidden from others, turn order,
  double-tap discard, no joker from the open pile, valid show, wrong show (80), first drop (20),
  last player in wins, timeouts auto-play then drop on the 2nd miss (40), leaving = drop,
  3 deals then lowest total wins.

Browser: played Rummy at 1440px and 375px: draw from deck and open pile, select + group,
live labels (pure / sequence / set), declare, deal result with all hands, final ranking, rematch.

## Rummy rule choices (worth a look)

- **Decks**: 2 players use 1 deck + 1 joker; 3–6 use 2 decks + 2 jokers. The plan said 1 deck for up
  to 4, but 4 × 13 = 52 cards leaves nothing for the deck and open pile.
- **Cut card**: one card is cut and shown; it stays out of play. If it is a printed joker, aces are wild.
- **Jokers can't be taken from the open pile.**
- **Losers don't arrange their cards** after someone declares. The server finds each loser's best
  arrangement and charges that (ungrouped cards if they have 2 sequences incl. a pure one, otherwise
  all cards; max 80). Faster and fairer for a phone game.
- **Wrong show** = 80 and out of the deal; the others keep playing.
- **Timeout**: first miss, the server takes a card and throws it back; second miss in a row = drop.
- **Arranging is per browser**: your groups are saved on your phone for that deal. Only the declare
  sends them to the server.

## Bugs found and fixed while testing

- `hidden` didn't hide fieldsets on the home page (a CSS rule overrode it).
- Native `confirm()` popups are swallowed by some in-app browsers: Declare and Drop now use
  tap-again-to-confirm.
- Saved card groups leaked into the next game after a rematch (keyed by deal number, now by deal id).
- A stray "0" in the deal result (`length && …` in JS).

## Notes

- The PHP built-in server handles one request at a time, so the concurrency tests there are sequential.
  Re-run the tests on Hostinger staging.
- Test gotcha: the MySQL CLI uses local time (Asia/Riyadh); the app uses UTC. Use `UTC_TIMESTAMP()`.

## Step 4 notes

- **Language**: cookie `kg_lang` (en / ml). All words live in `lib/strings.php`; pages render them on the
  server and the same dictionary is handed to the browser. System chat lines are stored as
  `{"k": key, "p": values}`, so two players in the same room can use different languages.
  Older plain-text lines still show as they are.
- **Errors**: English shows the server's own message; Malayalam looks the error code up in `err.*`.
- **Sounds**: Web Audio tones, nothing to download. They only start after the first tap (browser rule).
  Mute is remembered per phone. Phones that support it also buzz when it is your turn.
- **Chat on phones**: a bar at the bottom with the latest line and an unread count; tap to open.
- **Preview image**: `php -d extension=gd tools/make_og.php` rebuilds `assets/og.png`. English text
  only, because GD cannot shape Malayalam script.

## Name: KAITHI (2026-12-03)

- Brand is **KAITHI** (കൈതി, "prisoner"), written in capitals in English letters in both languages.
  Fits the Kallan-Police theme. Changed in `lib/strings.php` (`app.title`, `app.title_local`, share texts),
  the home page wordmark (gold kasavu double stripe) and `assets/og.png`.
- Before launch: "Kaithi" is also a well-known 2019 Tamil film. Check trademarks in classes 9 and 41 (IP India, SAIP),
  the domain and social handles. Store titles max 30 characters, e.g. "KAITHI: Kerala Card Games" (25).
- Naming research notes (Malayalam word bank, naming checklist) are in `research_notes/Kerala game app names/`.

## Night theme (2026-12-03)

- Original "one night" look inspired by the mood of a night chase, not by any film's artwork:
  midnight blue background, sodium-streetlight amber (brand), kasavu gold stripes, police red/blue.
- Always dark (`color-scheme: dark`). Streetlight glow + distant siren glow behind every page,
  a red/blue light bar under the top bar, and the "your turn" banner flashes red/blue
  (off when the phone asks for reduced motion).
- Every text/background pair checked at 4.5:1 or better (WhatsApp green darkened to #187a42 for 5.4:1).
- `assets/og.png` rebuilt in the same night style.

## More games + play online (2026-12-03)

- **Kazhutha** (`lib/kazhutha_rules.php`, `lib/kazhutha.php`) and **Thaayam** (`lib/thaayam_rules.php`, `lib/thaayam.php`),
  sharing round/turn/timer helpers in `lib/games.php`. State in the new `game_states` table.
- **Play online now**: `quick_match` seats you at the oldest open table for the game (or opens one).
  Open tables start when full, or 30 s after the last join once the minimum is in.
  Strangers can only send 8 ready-made phrases and 7 emoji (server-enforced), shown in each player's language.
- Players who leave a running Kazhutha/Thaayam game get 3-second auto-moves so the table keeps going.
- Migration `migrations/002_more_games.sql` (enum, `is_public`, 2–8 players, `game_states`); `schema.sql` updated.
- Tests: `tests/new_games_rules_test.php` (64), `tests/new_games_api_test.py` (32). All suites: 245 checks passing.
- Browser: Kazhutha on an open table with 2 scripted players (auto-start, A♠ lead, follow, greyed cards, quick chat),
  Thaayam at 375 px (board turned to your side, safe crosses, glowing movable pawns, throw again on 6).
- Thaayam house rules vary a lot across Kerala; this is one common version. Easy to adjust in `thaayam_rules.php`.

## Installable app, notifications, developer page (2026-12-03)

- **App icon**: original artwork (gold handcuff "K", chain, midnight blue) by `tools/make_icons.php`. The film fan-art
  the user supplied was not used: it is another artist's work showing a real actor and the film's logo.
- **Installable (PWA)**: `manifest.webmanifest`, `sw.php` (cache name follows the published version), `offline.html`.
  Install popup (Android: real Install button; iPhone: Add-to-Home-Screen steps), then a notifications popup.
- **Notifications**: inbox per player (Alerts tab), web push without payload (the service worker fetches the text),
  VAPID ES256 signing with OpenSSL only (`lib/push.php`), push hosts allow-listed. Sent for: your turn (when away),
  game started, developer broadcasts, new version.
- **Developer page** `admin.php`: login (signed HttpOnly cookie, 5 tries per 15 min), stats, app link + QR + WhatsApp,
  releases (version, notes, optional .apk checked as a real zip), Publish shows "Update now" everywhere, broadcast,
  add/remove developers. Website code is deliberately not uploadable from the page.
- **Game-app UI**: bottom tab bar (Play / Online / Alerts / Get app), game tiles, bottom sheets, press feedback,
  short vibration on taps, page transitions, every link a button.
- Figma: the connector in this session exposed no design tools, so the redesign was done in code.
- Tests: `tests/push_test.php` (17), `tests/app_admin_api_test.py` (54). All 7 suites: 316 checks passing.
- Not testable here: real push delivery (the in-app browser blocks the permission) and the native install prompt.
  Test both on a phone against the live HTTPS site.

## Sound themes (2026-12-03)

- The user supplied six film songs/BGMs (Kaithi theme and BGM, Pushpa "Oo Bolega", Jailer mashup and others) to use
  as 4-second sounds. Not used: they are commercial music owned by composers and labels; short clips are still copying.
- Instead: original themes synthesised in the browser (`Sound` in assets/app.js), each hard-stopped at 4 seconds:
  `open` (first tap after opening: night-chase bass, brass, siren), `start` (game starts), `win` (winner's phone:
  chenda roll + fanfare), `lose` (losers' phones: falling comic trombone), `caught` (Police catches the Kallan).
- Win/lose play at the end of every Rummy deal, Kazhutha round and Thaayam game, and at the final results of all games.
- `assets/sounds/` + `sounds.json`: any slot can be swapped for a file the owner has rights to (first 4 s played).
- Mute button on the home page corner and in the game top bar (shared, remembered per phone).

## Voice chat / group call (2026-12-03)

- **What**: a voice bar under the top bar of every private room, in the lobby and during all four games.
  Join voice, Mute/Unmute, Leave voice, a chip per player with a green ring while they talk, a muted icon,
  and tap a player to mute them just on your phone. Malayalam strings added (native review still needed).
- **How**: WebRTC, phone to phone, one connection per pair (up to 8 players). No WebSocket or media server needed,
  which suits Hostinger shared hosting: the phones' connection messages (offer/answer, ICE gathered first so one
  message each) travel through `api.php` and the normal poll, which speeds up to 0.6 s while connecting.
  Players are addressed by seat; player ids never reach the phones. Nothing is recorded; no audio touches the server.
- **Rules**: whoever joins calls everyone already in; afterwards, if a connection fails or never comes up, the lower
  seat calls again (so two phones never call each other at once). Leaving the voice, the room, or closing the page
  sends a hang-up; a phone with no poll for 90 s is dropped.
- **Open tables**: no voice with strangers (server refuses `voice_join`), in line with quick-chat-only.
- **Migration** `migrations/004_voice.sql` (`voice_members`, `voice_signals`); `schema.sql` updated; cleanup cron clears old rows.
- **Config**: `voice_enabled` (default on), `ice_servers` (default: free Google + Cloudflare STUN).
- Tests: `tests/voice_api_test.py` (31), `tests/e2e/voice_e2e.js` (21: three Chromium browsers with fake microphones
  connect, hear each other through the speaking ring, mute, mute-for-me, keep talking after the game starts,
  leave, rejoin, page close hangs up, keyboard, no console errors). Ran here against MariaDB 10.11 + PHP 8.3.
- **Harder than expected / still to check on real phones**: some mobile networks (CGNAT, strict firewalls) can't
  connect phone to phone with STUN alone. Those calls need a TURN relay in `ice_servers`; without one, a pair
  stays on "Connecting…". Test on two phones on different mobile networks (Jio + Airtel) before launch.

## Ludo (2026-12-03)

- **Rules** (`lib/ludo_rules.php`, pure functions): 15×15 board, 52-square track, 5-square lane per colour, home needs an
  exact throw. A 6 brings a pawn out. 6, a capture or a pawn home: throw again; three 6s in a row end the turn.
  Captures except on the 4 start squares and 4 stars. Finished players keep their place; the rest play on.
  Points by place (n players: n-1 … 0), most points after 1 or 3 games wins. Quick mode: 2 pawns each.
- **Flow** (`lib/ludo.php`) reuses the Thaayam pattern on `game_states`: server throws the die (`random_int`),
  one legal move plays itself, 20 s turns with auto throw/move, 3 s auto-moves for players who left.
- **Board** (`renderLudo` in assets/app.js): CSS grid drawn in KAITHI's night style, turned so each player's yard
  is bottom-left; colour + shape marks (● ▲ ■ ◆) for colour-blind players; movable pawns glow; centre shows pawns home.
  Board comes first on phones, then the die, then the players.
- **Not built**: play vs computer (owner said no), team mode, 5–6 players, blocks.
- Migration `migrations/005_ludo.sql` (adds `ludo` to the game list); `schema.sql` updated.
- Tests: `tests/ludo_rules_test.php` (42: board geometry, paths, safe squares, moves, captures, places, auto move),
  `tests/ludo_api_test.py` (27: turns, idempotent throws, whole 2- and 3-player games by timeouts, quick mode,
  leaver auto-play, Play online), `tests/e2e/ludo_e2e.js` (15: home options, 4 browsers each see their yard
  bottom-left, throw by keyboard, pick a pawn, Malayalam, no console errors). Earlier suites still pass.

## Game window + round game bubble (2026-12-03)

- Minimize button in the room's top bar turns the room into the group: voice/call bar + full-screen chat.
  The game waits in a round button on the left edge: game icon + seconds left, amber and pulsing on your turn,
  red in the last 5 s, players joined in the lobby, 🏆 at the end. Tap to open, drag to move (remembered).
- The game window pops up by itself when a game starts. State is remembered per room for the session.
- Specs: `replica/design/components.md`. Test: `tests/e2e/game_window_e2e.js` (22 checks, phone + desktop, keyboard).
- Review fixes: button says "Results" during the pause between rounds (no stale Kallan-Police name), "Closed" on an
  abandoned room; the phone chat drawer comes back as it was; a cancelled touch/mouse gesture ends the drag.

## Motion and polish across all game windows (2026-12-03)

- `Motion` in `assets/app.js`:
  - The stage is rebuilt on every update. Elements with `data-flip` (cards, pawns) fly from their old place to their new one; new ones pop in.
  - A screen change fades the stage in with a stagger, and the turn banner pops when it becomes your turn.
- Ludo pawns hop square by square along their path. A captured pawn flies back to its yard after the hop lands.
- The die has real pips and tumbles on each new throw, the first throw included.
- Minimising the game shrinks it into the round button, which pops in and pulses on your turn.
- New chat lines slide in. Toasts rise. Buttons press and lift. Squares you can move to breathe. Whoever is talking in voice gets a ripple. The winner's phone gets confetti.
- Tokens: `--t-fast/med/slow`, `--ease`. Everything is off under reduced motion.
- `CLAUDE.md` holds the design-system rules (tokens, components, motion, styling, assets, checklist).
- `ASSET_VERSION` is 22.
- Tests:
  - `tests/e2e/motion_e2e.js` 8/8.
  - game_window 22/22. Its checks now wait for the shrink animation.
  - ludo 15/15, voice 21/21.

## App shell, game pop-up, own icons, dice fix (2026-12-03)

- **Dice bug:** after a throw, Ludo and Thaayam showed a plain white die.
  - Cause: `.die-pips` had `padding: 18%`. CSS takes that from the *parent card's* width, so on a phone it came to 53px per side of a 52px die and the dots were 0px.
  - Fix: size everything from `--die`.
  - New check in `ludo_e2e.js`: a dot is at least 5px after a throw.
- **No page scroll:**
  - The home, app, join and room pages are fixed `100dvh` screens. The header, tab bar and chat bar stay put, and only the content area scrolls, only when needed.
  - At 390×844 every page and every game fits with no scrolling: home, the app page, and all 5 games in play.
  - At 375×667 the content area scrolls a little (most in Rummy, with its 13 cards).
- **Game pop-up:** the home page is now 5 game tiles. Tapping one opens a set-up sheet (native `<dialog>`) with the nickname, options, rules and the Play with friends / Play online buttons.
- **Icons:**
  - `tools/build_icons.py` reads Iconify `game-icons` (CC BY 3.0) and `tabler` (MIT) and writes `assets/icons.js` and `lib/icons_data.php`.
  - Each game has its own icon and colour: handcuffs, poker hand, donkey, dice, pawn.
  - Board icons:
    - Kallan-Police chits: crown, scroll, badge, mask.
    - Ludo: star squares are SVG stars, and pawns are glossy tokens with a shape per colour.
    - Yards show a pawn.
    - Thaayam pawns get the same shapes.
  - Controls: mic, mute, headphones, hang up, minimise/maximise, trophy, lock, WhatsApp.
  - The round game button shows the game's icon and is ringed in the game's colour.
- `ASSET_VERSION` is 23 and the service worker also caches `assets/icons.js`.
- Tests:
  - Browser: ludo 19/19, game_window 22/22, voice 21/21, motion 8/8.
  - Rules: ludo_rules 42/42.
  - API: ludo_api 27/27, api 58/58.

## v24: recorded sound, move weight, error card

- **Recorded sound effects:** 37 CC0 sound files from Kenney (casino, interface and RPG packs), processed with the game-asset-pipeline skill.
  - Size: 376 KB raw → 128 KB shipped.
  - Sources and settings are in `AUDIO.md`.
- **The sound engine:**
  - Web Audio sample playback with 1–3 takes per event, never the same take twice in a row, and ±4% pitch.
  - A rate limit for each sound, and at most 8 sounds at once.
  - Audio pauses when the tab is hidden.
  - A synth tone plays until the files have decoded.
- **Wired to the game:**
  - Throw: the dice shake, then the die lands.
  - Each square a pawn passes: a step.
  - Capture (shake, ring, buzz) and pawn home (sparks).
  - Cards: draw, play, pick and deal; Kallan-Police chits.
  - Refused actions: the denied sound and a button shake.
  - Minimise and maximise, opening and closing the game sheet, a tap on other buttons, and chat sent.
- **Error card:** shown for script errors and unhandled rejections, with Reload, Copy details and Close. In English and Malayalam.
- **Toast:** no longer a pill; it wraps neatly onto two lines.
- **Phone performance** (390×844 at 3×, CPU 4× slower):
  - Home and the Ludo room: median frame 16.7 ms, worst 16.8 ms, nothing over 50 ms.
  - The Throw button reacts in 5 ms.
  - Minimise to the round button takes 259 ms, including the 200 ms animation.
- `ASSET_VERSION` is 24.

## v25: win and lose music

- **Win and lose music:** recorded tunes from Kenney's CC0 Short Music Jingles pack (steel drums).
  - Win: tune 02, a rising major tune (1.4 s).
  - Lose: tune 07, a falling minor tune (1.55 s).
  - Size: 37 KB at 96 kbps.
  - Their hashes match the pack's manifest.
- **How they play:** they are not pitch-shifted. The synth versions play until the files have loaded, and an owner file in `sounds.json` still overrides both.
- **Checked in a browser:** the win and lose sounds play the 1.39 s and 1.55 s recordings at a playback rate of exactly 1.
- `ASSET_VERSION` is 25.

## v26: start and caught music

- **Start and caught music:** recorded tunes from the same Kenney CC0 jingles pack, steel drums again.
  - Start: tune 10, a quick rising run.
  - Caught: tune 04, a falling "busted!" sting.
  - Size: 23 KB.
  - Their hashes match the pack's manifest.
- **Checked in a browser:** both play their 0.91 s recordings at a playback rate of exactly 1.
- Only the app-opening theme is still synth.
- `ASSET_VERSION` is 26.

## v27: opening music, and a fix for the sheet sound

- **Opening music:** a recorded tune from the same Kenney CC0 jingles pack (steel-drum tune 12, a gentle rising welcome, 1.26 s, 16 KB).
  - It is loaded first, and the first tap waits up to 1.5 s for it.
  - Every theme is now recorded.
- **Bug fixed (from v24):** the game sheet's open sound was called `open`, the same name as the opening theme. So opening the sheet played the whole opening theme. It is now `sheet-open` / `sheet-close`.
- **Checked in a browser:**
  - the first tap plays the 1.26 s recording with no synth;
  - opening and closing the sheet play the 0.25 s pop.
- `ASSET_VERSION` is 27.

## v28: pizzicato music

- **Pizzicato music:** all five tunes (opening, win, lose, start, caught) now use the pizzicato (plucked strings) versions of the same Kenney CC0 jingles, at the owner's request.
  - Size: 59 KB, down from 72 KB.
  - Their hashes match the pack's manifest.
- **Descriptions corrected:** the steel drums' octave overtones had confused the earlier pitch reading. Read from the clean pizzicato notes:
  - caught is a two-note leap up (a "gotcha!"), not a falling sting;
  - the opening tune dips, then lifts.
- `ASSET_VERSION` is 28.

## v29 to v33: game-app feel, step by step (details in UPDATES.md)

- **Step 1 (v29): splash screen.**
  - Five game icons pop in; KAITHI drops in letter by letter; the kasavu line draws.
  - The sounds preload behind a progress bar, then "Tap to play" appears (ready after about 1.5 s locally; 3.5 s at most).
  - Shows once per visit; a tap at any moment skips it.
- **Step 2 (v30): menu build-in.**
  - The title drops in, the tiles pop in 60 ms apart, the tab bar slides up and the icons bob.
  - Tiles have a pressable 3D edge.
  - Inline fallback: the menu shows anyway after 2.5 s.
- **Step 3 (v31): screen transitions.**
  - A push and slide between pages, reversed when going back.
  - The game icon flies from the pop-up into the room's top bar.
  - room.php renders the badge on the server.
- **Step 4 (v32, v33): callouts and the result card.**
  - "Game on!", "Game N of M" and "Your turn!" sweep across the screen.
  - Result card: a trophy or medal hero, rows that slide in, and a score count-up, played once per result.
- **Fixed:**
  - the first turn of a game was silent;
  - the service worker's first install reloaded the page on a first visit.
- **Speed:** the splash and the menu build-in, measured with phone_perf at 390×844, 3× pixels and 4× CPU: median 16.7 ms, worst 16.8 ms, nothing over 50 ms.
- **Tests:**
  - gamefeel 18/18, game_window 22/22, motion 8/8, ludo 21/21, voice 21/21;
  - api 58, ludo_api 27, rummy_api 40, new_games_api 32, voice_api 31;
  - rules 42 + 64 + 51.

## v34 to v37: board animations, step by step (details in UPDATES.md)

- **Step 1 (v34): motion engine.** `Motion.enter` (from, turn, spin), `Motion.exit`, `exitTo`, `dealIn`, `boardIn`, `boardFx`; `snapshot()` keeps the node so a removed card can fly off as a ghost.
- **Step 2 (v35): cards.** Rummy deal from the deck face down, deck draw turns over, an opponent's discard flies from their chip and lands tilted; Kazhutha cards land from the player, a finished trick flies to the taker or off the table.
- **Step 3 (v36): Kallan-Police.** Chits spin out from the table; the arrest stamp (handcuffs or a cross) slams down on the guessed player.
- **Step 4 (v37): Thaayam and Ludo.** Board ripple from the centre and pawn drop on a new game; Thaayam hop along the path the server now sends (`sides[].path`); die nudge on your throw; Thaayam movable pawns bob.
- **Speed:** Ludo ripple at 390×844 and 4× CPU: median frame 16.7 ms; one 133 ms frame is the board render itself (identical with reduced motion).
- **Tests:**
  - boardfx 16/16, gamefeel 18/18, game_window 22/22, motion 8/8, ludo 21/21, voice 21/21;
  - api 58, ludo_api 27, rummy_api 40, new_games_api 32, voice_api 31;
  - rules 42 + 64 + 51.

## v38: sounds for the board animations

- 17 new CC0 Kenney recordings (Casino Audio and RPG Audio; hashes checked against the mirror manifest), 50,473 bytes shipped: `flick` ×3, `flip` ×2, `sweep` ×2, `whoosh` ×2, `stamp` ×2, `cuffs`, `board` ×2, `nudge` ×2, `chit-3`.
- Each is timed to its movement: a flick per dealt card, the turn-over snap, trick sweep, chit swish and land, stamp then cuffs or swishes, board clatter and pawn clicks, one die rattle per throw.
- With motion, the old one-shot `deal` / `chit` cues are replaced by these; with reduced motion they stay.
- `flick` is cut to 0.2 s so a 13-card deal stays under the 8-voice limit (about 5 at once plus the start tune).
- Test hook: `window.KG_SFX_LOG`. boardfx is now 25 checks (9 of them sound checks); every other suite unchanged and passing.

## v39: game music

- Two CC0 loops from the OpenGameArt music mirror (hash-checked): `bgm-cards` (76.8 s, ~100 bpm) for the card games, `bgm-dice` (64 s, 150 bpm) for the dice games. Mono 64 kbps, 1.1 MB together; chosen by measurement (seam level, tempo, brightness), not by ear.
- `Sound.music()` with exact `loopStart`/`loopEnd`, fade in, ducking for tunes, voice calls and the minimised view; stops on the result.
- A separate music button squeezed the game name to "L…" at 390 px, so the sound button became three steps instead (on → music off → silent). Icons `music`, `music-off` added (Tabler, MIT).
- Tests: new `music_e2e.js` (20 checks, real Web Audio running headless).

## v40, v41: game-detail-bar quality check

Checked the board animations, their sounds and the music against the game-detail-bar checklist and the multiplayer guide.
- **Fixed, multiplayer "no echoes":** own Rummy draw/throw and Kazhutha card played twice (press + poll), a Rummy draw by another player played the throw sound, and the generic tap played under card sounds. Measured with the sound log, then made a test (music_e2e section 6).
- **Fixed, response time:** move sounds now play on the press, not after the network round trip.
- **Fixed, lost sound:** another player's throw that made it your turn played only the turn chime; now the card, then the chime 350 ms later.
- **Fixed, layout:** phone landscape (844×390) hid the board under the chat; now a "turn your phone" card (screen.orientation, coarse pointer). Toasts blocked taps on the Throw button at 1280×720 and could stack; now pass-through, one at a time, with an exit fade.
- **Moved ahead:** music decode now happens in the lobby (`Sound.prepareMusic`).
- **Measured, open:** game start on a 4× throttled 390×844 phone: median 16.7 ms, p99 16.8 ms, one start frame of 80 to 150 ms with or without music (the new-game render; ±33 ms run to run). Not fixed in this pass.
- Tests: new layout_e2e.js (8), music_e2e.js now 24; all suites pass.

## v42: music seam

- `bgm-cards` clicked at its loop point (the source jumps 0.058; normal 99th-pct step 0.021). Re-encoded with 5 ms fades at each end: jump 0.002. `bgm-dice` measured clean. Seam previews (6 s each side) made for listening.
- Suno prompts for custom loops written (cards 96 bpm, dice 136 bpm, D major), kept outside the repo.

## v43: Kerala ambience

- 7 CC0 recordings from the OpenGameArt sound-effect mirror (second source besides Kenney; hashes checked): cicada and rain beds with baked crossfades (24 s, 36 s), 4 frog croaks, 1 crow. 505,570 bytes.
- `Sound.ambience(bool)` in the room; scene from clock and month (day, night, rain, rain-night); calls on random timers, pitch, volume and pan; level 0.22, half under music; follows the music switch and ducking.
- Tests: new `ambience_e2e.js` (18). music_e2e's watcher check waited a fixed 1.5 s and missed the 350 ms-delayed chime after a slower poll; it now waits for the chime (measured gap still exactly 350 ms). music 24, boardfx 25, layout 8 pass.

## v44: ResizeObserver false alarm

- Chrome fires a window `error` ("ResizeObserver loop completed with undelivered notifications") when an observer callback changes the layout it watches. The top-bar/voice-bar height observer did, and `showErrorCard` showed the crash card for it (a player sent the copied details). The heights are now set on the next animation frame, and the error listener skips that message.

## v45: UI/UX audit

- New `tests/e2e/uiaudit_e2e.js`: 56 screens (home, game sheet, app, join, and lobby, play, chat and result for all five games) at 390x844 and 1440x900. For each screen it measures tap targets, WCAG contrast, accessible names, alt text, text size, page and sideways overflow, cut-off text and duplicate ids, and collects console errors. `KG_LANG=ml` audits Malayalam; `KG_SHOTS=dir` saves screenshots.
- Found and fixed:
  - contrast: `.btn-siren` 3.84:1 is now 5.22:1 (new `--siren-blue-btn` #2a63e6); `.tab-badge` 3.26:1 is now 5.51:1 (`--danger`);
  - 44 px tap targets: `.emoji` (was 40), `.topbar-home.gt-*` (44 px box; the painted tile stays 40 px), `.rules summary` in the sheet (was 36), KP `.player .btn-danger` (was 40);
  - text at least 12 px: room `.opp .badge` (was 9.9 px), `.th-legend`, `.app-credits`, `.gb-label`;
  - the top-bar game name clamps to 2 lines at 480 px and below (it was cut to "Kallan-P..."; the top bar is 72 px in a KP room);
  - the QR box shows the link in words when the CDN library is missing.
- Clean in both languages: no console errors, no sideways overflow, no page scroll, no unnamed controls, no cut-off text. Keyboard: every Tab stop has a visible ring; the game sheet opens with focus on the nickname field, Esc closes it, and focus goes back to the tile.
- Left as is: `.th-count` (a 9.9 px number drawn inside a pawn dot, which must fit the dot).
- All 9 e2e suites pass (165 checks).

## v46: small phones, second UI/UX pass

- `uiaudit_e2e.js` gains: `KG_SIZES=WxH,...` (other phone sizes), `KG_FONT=125` (large system text), `KG_CALM=1` (reduced motion), a spacing check (neighbouring tap targets under 8 px apart; only targets on top at their centre count, and tab-bar cells are skipped), and an overlap check. Runs: 320x568, 360x640, 375x667, 125% text, reduced motion and Malayalam. No console errors in any run, and no sideways overflow.
- Boards: the old `width: min(100%, N, 100cqh - --board-rest 262px)` guessed the rows around the board. At 375x667 that left 40 px unused, and boards came out at 108, 180 and 207 px at 320, 360 and 375. Now `.stage > .th-wrap` is `flex: 1 1 0` and a size container itself; the board is `min(100%, max, 100cqh)` of its own card, with floors of 240 px (Ludo) and 200 px (Thaayam). The legend shows only at 380 px card height and up. At max-height 700 the stage rows sit 8 px apart. Measured: Ludo is 238 at 360x640 and 248 at 375x667 with Throw on screen; 320x568 is 238 and scrolls. 390x844 and up are unchanged (348 and 370).
- Top bar at 360 px and below: the room's `.topbar-lang` is hidden and the title is .875rem. Before, at 320 px, the name was "R." or "K. P. R.".
- Spacing: `.emoji-row` gap is 8 px; the footer above the tab bar has 8 px bottom padding.
- Forms and error states, checked by hand script: an empty or spaces-only nickname gives a `role=alert` error with focus back on the field; names are capped at 24 characters; an unknown room shows "Room not found" with Make a room; a full or started room says so and offers Try to rejoin; offline, the chat bar shows Reconnecting, Throw gives the "No connection" toast and the denied shake, and the room recovers when back online.
- Not changed (a design call): at 375x667 Rummy scrolls 212 px to reach the last hand cards and the Group, Ungroup and Sort buttons; Kazhutha scrolls 52 px.


## v47: the whole hand on one screen

- The fit was measured for both seats and for the turn seat after drawing (new `tests/e2e/handfit_e2e.js`, `KG_SIZES`, `KG_SHOTS`, exits 1 when a hand card or hand button is under the chat bar). Before: Rummy needed 212 px of scrolling at 375x667 waiting and 359 px on your turn, 386 px on your turn at 360x640, and even 112 px on your turn at 390x844. Kazhutha needed 52 to 79 px.
- At `max-height: 900px` (style.css, after the Rummy piles rules):
  - hand cards overlap 8 px (`margin-right: -8px`, an 8 px right padding on the row holds the overhang), so each card keeps a 36 px tap strip with its rank and suit inside; 13 or 14 cards make two rows;
  - every room `.pc` is 8 px shorter; the piles card, Kazhutha table and hand groups use tighter padding;
  - `.opp` is two lines (name and badges, then count and score), at least 168 px wide so "Donkey points" is not cut;
  - Throw and Declare share one row, and so do Group, Ungroup and Sort (they wrapped to two rows before);
  - the banner is one line at 44 px; the meld tip is .8rem;
  - on your own Rummy turn (`.stage:has(> .hand > .tools-turn)`) the player strip and the meld tip are hidden. Every Rummy hand holds 13 cards, so the strip tells you little while you throw, and the banner says what to do.
- After: everything fits at 390x844, 375x667 and 412x915, waiting and on your turn. At 360x640, Kazhutha and the Rummy turn fit; the waiting Rummy hand fits but the Group, Ungroup and Sort row needs 43 px. 320x568 still scrolls.

## v48: 360x640 Rummy fits too

- New `@media (max-height: 660px)` tier after the 900px hand block: stage top padding 8px, banner min-height 36px, pile cards 46px tall (suit 1rem; the deck stays a 44px+ tap target), hand top padding 4px, meld tip .75rem (one line), chip line-height 1.25. Before, the waiting Rummy hand at 360x640 needed 43 px to reach Group, Ungroup and Sort.
- `.opp` at max-height 900px: `flex-basis: min(168px, 50% - 6px)`, so two chips sit side by side at 360 px (the second ran off the edge). The chip is a wrapping flex row: name line, then count and score, and the score takes a third line only when both do not fit (Kazhutha "Donkey points" was cut to "Donkey poi..." at 360).
- `handfit_e2e.js`: all views fit at 360x640, 375x667 and 390x844, waiting and on your turn.
- `.emoji-row` at max-width 380px: `gap: 4px; padding-inline: 0; justify-content: space-between`. The v46 8px gap made 7 reactions 380px wide, so 😈 sat at 360-368px, off screen (the row scrolls, with no hint). Now at 360 the 44px boxes are 9px apart and end at 360; 375 and 390 unchanged in look; 320 still scrolls 12px.
- Audit at 360x640: no offscreen findings left. Remaining spacing findings are the overlapping hand cards and the lobby's Invite on WhatsApp button 7px above the chat bar at the top of a scrolled stage (it scrolls clear).

## v49: 320x568, and every game at every small size

- New `tests/e2e/boardfit_e2e.js` (Thaayam, Ludo, Kallan-Police; `KG_ALL=1` checks every seat): every stage button above the chat bar. Both fit tests clear `/tmp/kg_rl` before each room so a long run is not rate limited; `handfit_e2e.js` now defaults to 320x568, 360x640, 375x667 and 390x844.
- Found by the new test: Kallan-Police at 360x640 and 375x667 hid the police's "This is the Kallan" buttons (150 and 90 px of scrolling); Ludo and Thaayam at 320x568 hid Throw; Rummy needed 152 px and Kazhutha 82 px at 320x568.
- `max-height: 700px`: KP table chits are a 44px strip (`grid-auto-flow: column`, icon beside the name; the selector needs `.table-grid .player .chit` to beat the later 66px rule); own chit 84x64; while the police guesses (`.stage:has(.player-suspect)`) the own-chit card is hidden; stamp 40px.
- `max-width: 340px`: room `--card-w: 40px` (7 cards a row with the 8px overlap; the tap strip is 32px wide, 46px tall); hand and piles padding-inline 8px; in-game `.opp`/`.player` hide the Host badge; badges never wrap.
- `max-height: 600px`: hand and trick cards 46px; slimmer voice bar; Kazhutha table text tighter; banner 32px, .8rem; tool buttons .8rem; Rummy meld tip and pile labels hidden (pile notes stay); KP total beside the name (`grid-template-columns: 1fr auto`); 44px die and Throw; chip count line `flex: 1 1 0; min-width: 4.5em` so count and score share a row; board card padding 4px with matching min-heights (Ludo board stays 238); stage gap 4px and bottom padding chat bar + 4px.
- Overlapped hand cards get `padding-right: 13px` (not the row's last), so the suit or JKR centres in the visible strip (JKR showed as "JKI").
- Home at max-height 600: tiles drop the description and min-height (all five on screen at 320x568). `.btn-lg` 1.05rem at max-width 340 (join page). `.emoji-row` gap 0 at max-width 340 (7 boxes of 44px, 2px apart, no sideways scroll).
- Left: app.php (Get the app) scrolls 133 px at 320x568; it is a reading page. The game sheet's rules row scrolls under the fixed Play buttons, as designed.

## v50: KAITHI's own icons, each with its own motion

- New `tools/draw_icons.py` draws all 52 icons on a 64×64 grid (helpers `ell`, `rrect`, `star`, filled paths with evenodd cut-outs, round strokes) and writes `assets/icons.js` and `lib/icons_data.php`; `--sheet out.html` writes a contact sheet. `tools/build_icons.py` (Iconify game-icons CC BY 3.0 + Tabler MIT) is removed, and the credit line now says the icons are drawn for KAITHI.
- Moving parts are wrapped in `g.ia` / `g.ib` / `g.ic`. `icon()` in app.js and layout.php outputs `svg.ico.ico-<name>`; `tab_icon()` uses the own icons (play, world, bell, phone).
- style.css "own icons" section: `.ico g { transform-box: fill-box }`, 12 shared keyframes (pop, hop, wiggle, swing, spin, roll, nudge, blink, flip, squash, unroll, fly) tuned per icon with `--r`, `--dx`, `--dy` and transform-origin; all inside `prefers-reduced-motion: no-preference`, transform and opacity only, 0.45 to 0.8 s.
- app.js: pointerdown (and mouse pointerover) on the nearest button, link, label, summary or game tile replays `.is-anim` on its icons; on home the game tiles take turns every 2.2 s, skipped while the page is hidden.
- Checked in headless Chromium: 113 animations run on a strip of all 52 icons, frames at 0, 180 and 330 ms show every part moving without breaking apart; no console errors.

## v51: bigger, colourful icons

- `draw_icons.py`: `P()`/`S()` take a colour slot `c` (class `f1`-`f4` / `s1`-`s4`; default 1, or 2 for a part with an opacity). Opacity is now `style="opacity:var(--io,<op>)"`, so a palette (`--io: 1`) makes second planes solid and mono contexts (`--io: initial`) fall back to the two-tone look. Rummy heart, police star, raja gems, kallan mask, clock hands, arrows and the off slash became their own parts with their own slot.
- style.css "colour and size (v51)": a palette per icon, a 1.5px dark drop-shadow, mono reset on `.btn-primary/.btn-gold/.btn-siren/.btn-wa/.btn-danger`, `.ld-yard-mark`, `.gb-icon`, `.opp-score`, `.dot-shape`, `.ld-star-ico`, `ico-pawn`, `ico-shape-*`.
- Sizes: `.ico` 1.2em → 1.4em, icon buttons 22 → 28px, tabs 24 → 28px, home tiles 48/32 → 56/42 (50/38 at max-height 700, 46/34 at 600), chits about 20% bigger (smaller step at max-height 700), sheet and splash icons 34 → 42. The wide Ludo tile gets a column gap.

## v52: voice chat that fixes itself

- New `tests/e2e/voice_recover_e2e.js` (23 checks): 4 phones joining at once, fast rejoin, reload, two leaving together, game start (every pair connected with audio packets growing both ways, no leftover RTCPeerConnections, about 4 s each); mic track ended; server drop; Leave stays out; a phone with `iceTransportPolicy: 'relay'` and no relay (never connects).
- Mic recovery: `watchMic()` listens for the track's `ended`; `fixMic()` gets a new stream with the same constraints and `replaceTrack`s it into every sender (no renegotiation), keeps the mute state, swaps the level meter; when hidden it waits for `visibilitychange`; on failure a "Mic on" button.
- Auto rejoin: `V.wantOn` is true after a join and false after Leave voice; when a poll says `in_call: false` while we were on, hang up and `join(null, true)` once visible, keeping the mute (`voice_join` gets `muted`); at most 3 times in 5 minutes, then the old "cut off" toast.
- Retries no longer stop after 6: then every 30 s (the higher seat keeps a 30 s check). A chip turns `.is-fail` (red ring, info icon) when its connection has not been up for 60 s (`p.since`, or `firstSeen` with no connection); the reason is a toast once and on tap, since tooltips never show on phones.
- Not fixable in code: networks that block phone-to-phone need a TURN relay in `config.php` (`ice_servers`); SETUP.md says so.

## v53: Metered TURN relay

- `voice_ice_servers()` order: `ice_servers` (as is) > `metered.app + api_key` > `metered.username + credential` > free STUN. With Metered the free STUN entry stays first.
- `metered_ice_servers()`: GET `https://<app>.metered.live/api/v1/turn/credentials?apiKey=…` (`endpoint` overrides it for tests), 4 s timeout (curl, or streams), app name checked against `[a-z0-9-]`; the answer goes through `ice_list_clean()` (list of objects, at most 12, `urls` must be `stun:`/`turn:`/`turns:` with no spaces, only `username`/`credential` kept) and is cached in `sys_get_temp_dir()/kg_ice_<sha1>.json` (0600) for an hour; on failure an up-to-a-day-old list is used and the next try is in 5 minutes.
- `metered_static()`: `global.relay.metered.ca` on 80 (UDP and TCP), 443, and `turns:` 443 over TCP.
- Developer page: `dev_stats()['voice_relay']` from `voice_relay_status()` (how it is set up, whether a TURN entry came back) → "Voice relay" stat and a `#relay-warning` note.
- New `tests/turn_test.php` (18 checks) with `tests/fixtures/fake_metered.php` on :8093 (modes ok, down, junk; 401 on a wrong key). Checked by hand: admin dashboard in all three states; `voice_join` hands out STUN + Metered entries without the key; voice_e2e 21/21 with Metered set.
- Metered's docs could not be fetched from this sandbox (the host is not allowed), so the endpoint and hosts follow Metered's published format from memory; the cleaner and fallbacks make a different answer harmless, and the admin line shows whether it worked on the live site.

## v54: all games played to the end

- New `tests/bots_play_test.py`: random legal-move bots for all five games through the API (env `SEED`, `IDLE` for the share of turns left to the timer, `NO_SHOW`). Checks every move is accepted, no hidden card or chit leaks in any view (Kazhutha's trick, last trick and picked-up cards count as public), the game finishes after `rounds_total`, Kallan-Police points add up to 1900 per round, leaving mid-game, and Rematch. Ran 65 random matches and 10 all-timer matches: 0 problems.
- New `tests/e2e/play_all_e2e.js`: plays each game to the end with phones at 390, 360, 320 and a 1280 laptop open; no script errors, every screen shows the result, the host's Rematch works (33/33).
- Fixed in `renderFinal`: places are worked out from scores (equal score, equal place), so a tie gives every tied player 🥇 and the heading `final.tie` ("{names} share the win!"); players who left are left out of the places, listed last with "–", and never named winner. `iWon` is true for every tied winner. Share text uses the same places.
- Checked at 320×568: every result-card button scrolls clear of the chat bar.

## v55: computer players on open tables, app feel, open-table layout fix

- `lib/bots.php`: `BOT_WAIT_SECONDS` 20, `BOT_THINK_SECONDS` 2, `bot_fill()` (seats a free bot player per empty seat; bot rows are reused when they are not at a waiting or playing table, names unique per table), `bot_goodbye()` ("qc.gg" quick chat at the end), `rm_bot_turn()` (takes the open card when it lands in a meld of `rm_best_arrangement`, else draws; throws the loose card that leaves the lowest penalty; shows when the rest is a valid declare).
- Migration 006: `players.is_bot`, `rooms.search_from` (a rematch restarts the search). `public_autostart()` now: 20 s after `COALESCE(search_from, created_at)`, fill with bots and start (was: 30 s after the last join once the minimum was in). `autostart_ms` is always sent for a waiting open table.
- A bot is an ordinary seat whose `turn_secs()` is 2 s, so each game's timeout move plays for it (Ludo, Thaayam, Kazhutha). Rummy's tick calls `rm_bot_turn` instead of the miss/drop rule; `rm_next_turn` and the first turn of a deal use `turn_secs`. Kallan-Police: a bot Police gets a 3 s deadline and its guess is not marked "auto".
- Bots are never "away" (`is_bot = 0 AND last_seen…`), the view sends `players[].bot` (badge "Computer"), a waiting host hand-over skips bots, and a table is abandoned when `humans_seated()` reaches 0.
- Layout bug: `.room-shell` rows are `auto auto 1fr` (topbar, voice, stage). On open tables `#voice` is hidden, so the stage was auto-placed into the voice row and shrank to its padding (76 px at 390×844: the board was clipped). `.voice[hidden] + .stage { grid-row: 3 }`, and the chat on wide screens and in the minimised state.
- App feel (style.css "app feel (v55)", shell.js): Screen Wake Lock taken on load, on return (`visibilitychange`) and on any tap; `overscroll-behavior: none`, `touch-action: manipulation`, `user-select: none` and `-webkit-touch-callout: none` on the UI (inputs and `.msg-body` keep them), `contextmenu` and `dragstart` blocked outside typing fields, an empty `touchstart` listener so iOS shows `:active`, press states for icon buttons, voice chips, chits and board targets, haptic tap on every button.
- Tests: `tests/bots_online_test.py` (48 checks, all five games), `tests/e2e/online_bots_e2e.js` (12 checks: real 20 s wait on a phone, Computer badges, board fits, bots move at their own pace, app-feel checks, keep-awake with a stand-in wake lock since headless Chromium refuses the real one).

