# KAITHI design system and code rules

KAITHI is a PWA of Kerala chat-room games: Kallan–Police, Rummy, Kazhutha, Thaayam and Ludo. It has rooms, chat and voice.
It runs on plain PHP 8 and MySQL/MariaDB, with vanilla JS and one CSS file. **There is no framework, bundler or build step.**
Use this file when you turn a Figma frame (or any design) into code, and whenever you touch the UI.

---

## 1. Project structure

```
index.php, room.php, join.php, app.php    pages (PHP renders the shell, JS renders the game)
admin.php, admin_upload.php, download.php  owner / developer pages
api.php                                    every JSON action (?action=...), needs header X-KG: 1
sw.php, manifest.webmanifest, offline.html PWA: service worker, install, offline page
lib/
  layout.php       page_head(), page_foot(), tab_bar(), tab_icon(), ASSET_VERSION, QR_LIB
  strings.php      every UI string, English + Malayalam (one key, two languages)
  i18n.php         t(), language choice
  room.php         rooms, seats, game_meta(), game_settings(), poll()
  games.php        shared game engine: gs_* helpers (rounds, turns, timers, idempotent moves)
  <game>_rules.php pure rules, no DB (testable): rummy, kazhutha, thaayam, ludo
  <game>.php       game flow and view on top of the rules: kp, rummy, kazhutha, thaayam, ludo
  view.php         picks the per-game view for poll()
  voice.php        WebRTC signalling (offer/answer relay through poll)
  push.php, notify.php, auth.php, db.php, ratelimit.php, util.php
assets/
  style.css        THE stylesheet: tokens in :root + all components
  app.js           room/game client: el(), T()/TN(), api(), render<Game>(), Motion, makeVoice()
  shell.js         menu pages: tabs, sheet(), toast(), install, push
  admin.js         admin page
  icons/*.png      app icons (made by tools/make_icons.php)
  og.png           link preview image (tools/make_og.php)
  sounds/          optional sound files + sounds.json (default sounds are made by Web Audio)
migrations/NNN_*.sql   schema changes; schema.sql is always the full current schema
tests/             PHP rules tests, Python API tests, tests/e2e/*.js Playwright tests
replica/           recon, feature matrix, build log, design/components.md, screenshots
tools/             CLI helpers: keys, icons, og image, developer account
```

Each feature follows this pattern: `lib/<game>_rules.php` holds the pure rules, `lib/<game>.php` holds the flow, the action, the tick and the view, `api.php` maps the action, `renderX(v)` in `assets/app.js` draws it, the `.x-*` CSS goes in `style.css`, the strings go in `lib/strings.php`, and a migration is added if the schema changes.

---

## 2. Frameworks and build

| concern | what we use |
| --- | --- |
| UI | vanilla JS DOM, built with `el()`. No React, Vue or JSX. |
| styling | one global `assets/style.css`, CSS custom properties. No Tailwind, Sass or CSS-in-JS. |
| build | none. Files are served as they are. |
| cache busting | `ASSET_VERSION` in `lib/layout.php` is added to CSS/JS URLs and names the SW cache. **Bump it on every CSS or JS change.** |
| page transitions | `@view-transition { navigation: auto; }`: push/slide, a `back` type set on `pagereveal` (layout.php), and the game icon shared as `view-transition-name: game-icon` |
| animation | CSS keyframes and the Web Animations API (`el.animate`). No animation library. |
| third-party JS | only the QR generator from cdnjs (`QR_LIB`), loaded on the pages that need it |

---

## 3. Design tokens (`assets/style.css`, `:root` blocks)

Tokens are CSS custom properties. Several `:root` blocks sit next to the component they serve. **Never hard-code a hex value in a component.** Add a token instead, or reuse one.

### Colour roles (dark "night street" theme; `color-scheme: dark`)
```css
--bg #0a0e18  --surface #121a2a  --surface-2 #1a2438  --line #2a3550
--ink #ece6d6 (text)   --ink-2 #a3acbf (muted text)
--brand #f2a53a (amber, primary action)  --brand-ink #1a1206 (text on brand)  --brand-soft
--accent #d9a42b (kasavu gold)  --accent-soft
--siren-red #ff4d57  --siren-blue #3d7bff
--danger #c42f37 + --danger-ink #fff (buttons)   --danger-text #ff8a8f (red text on dark)
--good #34c27a  --good-soft  --bad-soft
--wa #187a42 + --wa-ink (WhatsApp share)
--role-raja/-manthri/-police/-kallan (+ -ink)   Kallan–Police chits
--card-face/-ink/-red/-sel/-new, --card-w/-h(-sm)  playing cards (sizes change at breakpoints)
--p0 amber, --p1 blue, --p2 green, --p3 pink         one colour per pawn side (Thaayam, Ludo)
--th-cell, --th-inner, --ld-sq, --ld-board, --ld-line board surfaces
--bubble, --bubble-bg, --bubble-ring, --bubble-mine(-ink), --bubble-urgent(-ink)  minimised game button
```
Contrast: body text is at least 4.5:1 and large text and focus rings at least 3:1. The pairs are checked in `replica/design/components.md`. Colour must never be the only signal: Ludo yards also carry a shape (`LD_SHAPES`), and turns also show a label.

### Type
```css
--font: system-ui, ..., "Noto Sans Malayalam", "Nirmala UI", ...;   /* Malayalam must render */
--fs-sm .85rem  --fs-md 1rem  --fs-lg 1.25rem  --fs-xl 1.6rem
```
Numbers that tick, such as timers and scores, use `font-variant-numeric: tabular-nums`.

### Space, shape, layout
```css
--s1 4px  --s2 8px  --s3 12px  --s4 16px  --s5 24px  --s6 32px      /* 4-px scale */
--radius 16px  --radius-sm 10px  --radius-pill 999px
--shadow   --focus: 0 0 0 3px var(--brand)
--tap 44px            /* minimum touch target */
--max-narrow 520px  --max-wide 1100px  --chat-h 62vh  --chat-bar 52px  --tabbar-h 64px
--topbar-h, --voice-h  (set by JS with a ResizeObserver)
```

### Motion
```css
--t-fast 120ms (press)   --t-med 240ms (pop, slide)   --t-slow 420ms (fly)
--ease: cubic-bezier(.2, .8, .2, 1)          /* JS mirror: const EASE in app.js */
```

---

## 4. Components

Components are **JS builder functions that return DOM nodes**, plus a CSS block with a prefix. There is no Storybook. The living reference is `replica/design/components.md` together with the screenshots in `replica/clone-screens/`.

### The DOM builder (`assets/app.js`, `assets/shell.js`)
```js
el('button', { class: 'btn btn-primary', type: 'button', 'aria-label': T('ld.roll'), onclick: roll },
   dieEl(r.roll), T('ld.roll'));
// props: class, text, on<event>, any attribute; null/false props and kids are skipped
```

### Building blocks
| component | where | notes |
| --- | --- | --- |
| buttons | `.btn` + `.btn-primary / -gold / -siren / -wa / -ghost / -danger`, `.btn-sm`, `.icon-btn` | 44px minimum height; press scales to .97; hover lifts (pointer devices only) |
| card container | `.card` | surface, radius, shadow |
| choice chips | `.choice` > `.choice-body` | game and option pickers on index.php |
| playing card | `cardEl(c, wild, {small, selected, fresh, onclick, selectable})` | carries `data-flip="c<card>"` so it flies between hand and pile |
| die | `dieEl(n)` and `setPips(d, n)` → `.die.die-pips`, sized by `--die` | `rollIfNew(v)` tumbles it once per new throw |
| pawn | `.th-dot.th-p<side>` with `data-flip="p<seat>-<i>"` | Ludo adds a shape glyph |
| board | `.th-*` (Thaayam 5×5), `.ld-board` 15×15 grid, squares carry `data-k="r,c"` | `.ld-can` / `.th-target` show where you can move |
| opponents strip | `.opp`, `.opp-turn` | the player whose turn it is lifts and glows |
| turn banner | `.banner-act` | pops when it becomes your turn |
| chat | `.msg`, `.msg-me`, `.msg-in` (slide in) | |
| voice bar | `makeVoice({...})` → `#voice.voice`, `.vchip`, `.is-speaking` ripple | private rooms only |
| game tile + set-up sheet | `.game-tile.gt-<game>` buttons → `#game-sheet` dialog (index.php, `initHome`) | the tile's icon and colour carry into the sheet |
| game window / bubble | `#stage` + `#min-btn`; `.game-bubble` (`.is-mine`, `.is-urgent`), `.gb-icon`, `.gb-secs`, `.gb-label`; `body.game-min` | the bubble is draggable, stays on the left edge, and counts down |
| toast | `toast(text)` | `.toast` rises in |
| sheet (modal) | `sheet({icon, title, text, body, actions})` in shell.js | |
| confetti | `confetti()` | only on the winner's phone |
| tab bar | `tab_bar($active)` + `tab_icon($name)` (PHP) | menu pages only, never inside a game |
| splash | `#splash.splash` in index.php + `initSplash()` | once per visit (`kg_splash` in sessionStorage); `html.show-splash` is set by an inline script before the first paint; preloads the sounds (`Sound.preload`) and calls `Sound.welcome()` on the tap |
| menu build-in | `html.home-anim` (inline script) holds the hero, tiles and tab bar at their first frame; `body.home-in` runs them | tiles carry `--i` for the stagger; an inline 2.5 s fallback adds `home-in` if app.js never runs |
| callout banner | `callout(text, iconName, kind)` in app.js → `.callout.callout-<kind>` | "Game on!", "Game N of M", "Your turn!"; queued, `pointer-events: none`, `aria-hidden` (the stage says the same) |
| result card | `renderFinal` → `.final-card` > `.result-hero.is-win / .is-lose` | trophy or medal over `.rh-rays`; rows slide in and scores count up only when `.is-fresh` (once per finished game, keyed by `S.finalKey`) |

### Per-game renderers
`renderLobby`, `renderKP`, `renderRummy`, `renderRummyResult`, `renderKazhutha`, `renderThaayam`, `renderLudo`, `renderFinal`, `renderGone`. `render(v)` rebuilds `#stage` from the polled view `v` every time `v.version` changes:
```js
function render(v) {
  const before = Motion.snapshot();   // rects of every [data-flip]
  ... stage.replaceChildren(RENDER[game](v)) ...
  Motion.after(v, before);            // FLIP, pop-in, ludo hop, screen fade, banner pop
  rollIfNew(v);
}
```

---

## 5. Animation rules

1. **Rebuild, then animate the difference.** The stage is recreated on every update. To make something move, give it a stable `data-flip` key (unique per stage). `Motion` flies it from its old rect to its new one, and pops in new keys.
2. A screen change (status, round number, or scored phase) staggers the stage children in (320ms, 45ms apart).
3. A Ludo move hops square by square (`ludoHop` and `hopAlong`, 110ms per square). A captured pawn waits until the hop lands.
4. Use the duration tokens: CSS uses `var(--t-*)` and `var(--ease)`, JS uses `EASE`. Keep everything under 500ms except loops and confetti.
5. **Reduced motion is mandatory.** In JS, check `calm.matches` and skip. In CSS, put looping or decorative animation inside `@media (prefers-reduced-motion: no-preference)`. The game must play the same with motion off.
6. Animate only `transform` and `opacity` (and `box-shadow` for glows). Don't animate layout properties.
7. **Entrance animations use the separate `translate`, `scale` and `rotate` properties**, never `transform`, so they cannot fight a component's own transform (centring, hover, press).
8. **A big moment plays once.** The stage is rebuilt on every poll, so a celebration (result card, count-up) is keyed and only replays for a new result.
9. **Board motion hooks** (`Motion` in app.js, set in the per-game section):
   - `Motion.enter(node, {from, turn, spin, delay, duration})` flies a new node in from a selector (`from`), optionally face down turning over (`turn`) or spinning (`spin`, degrees).
   - `cardEl(c, wild, {tilt, from, turn})` sets `--tilt`, `data-from` and `data-turn`, so a card says where it comes from.
   - `dealIn(v)` runs on a new round (deal, chits, board ripple); `boardIn(v, prev)` on a phase change (the Kallan-Police stamp); `exitTo(key, v, prev)` names where a removed card flies (`.kz-gone` = off the table); `ludoHop` / `thaayamHop` return `{key, cells}` for a square-by-square hop.
   - Thaayam's view sends `sides[].path` (25 squares, side coordinates) for the hop; board cells carry `data-k="row,col"` in shown coordinates.
   - Opponent chips carry `data-seat` so motion can start or end at a player.
   - **Every movement has a sound timed to it** (`setTimeout` to the moment it lands: a flick per dealt card, `flip` when a card turns, `stamp` at 60% of the slam). `Motion.enter(n, {quiet: true})` silences the turn-over snap when a batch (a deal) has its own sound. With reduced motion, the cue plays one plain sound instead (`deal`, `chit`).
   - Tests read `window.KG_SFX_LOG` (set it to `[]` in an init script): `Sound.play` logs `[name, ms]` for every call.
10. Tests must not depend on animation timing. Wait for the end state (for example `locator.waitFor()`), not for a fixed delay.

---

## 6. Styling approach

- **App shell: pages never scroll like web pages.** Pages with a tab bar, and the room, are `100dvh` with `overflow: hidden`. Only `main` (or `#stage` in the room) scrolls, with `overscroll-behavior: contain`, and only when a phone is too short. Lay new screens out to fit 390×844 without scrolling. Check it with `scrollHeight <= clientHeight`.
- In the room, `#stage` is a **size container**. Boards take the height that is left: `width: min(100%, Npx, calc(100cqh - var(--board-rest)))`. Opponents are a one-line horizontal strip (`.opps`), and the die and Throw button share one row (`.th-dice`) under the board.
- **Every game fits on a phone down to 320×568.** Card hands overlap 8 px in two rows (phones up to 900 px tall), and the room tightens in steps at `max-height` 700, 660 and 600 px and `max-width` 340 px (style.css, after the Rummy piles rules). Check any room change with `tests/e2e/handfit_e2e.js` and `tests/e2e/boardfit_e2e.js`: they exit 1 if a hand card or a stage button sits under the chat bar.
- Choosing a game opens a native `<dialog id="game-sheet">`: a bottom sheet on phones, centred from 560px up. It holds the nickname, that game's options (`[data-for=game]`), its rules and both Play buttons. Use the same pattern for any new "next step" pop-up.
- **Never give an element inside a sized box a % padding or gap.** Percentages come from the parent's *width*. That squashed the die's dots to 0px. Size from a custom property instead (`--die`).

- **One global stylesheet**, organised in sections with banner comments (`/* ---- Ludo */`). New features add a section at the end, with their own `:root` tokens at the top of it.
- **Class prefixes** per area: `pc-` (playing card), `th-` (Thaayam), `ld-` (Ludo), `kz-` (Kazhutha), `opp-`, `msg-`, `vchip-` / `voice` (voice), `gb-` / `game-bubble` (minimised game). States use `.is-*` (`is-sel`, `is-mine`, `is-speaking`). Modifiers use `-suffix` (`btn-primary`).
- **Mobile-first.** Design for 390px first. Breakpoints: `max-width 420/480px` (small phones), `min-width 420/560/600/720/900px` (bigger screens). Board sizes use `clamp()` and `vw`.
- Touch: every control is at least `var(--tap)`, `touch-action: manipulation`, and has no tap highlight.
- Focus: use `:focus-visible { box-shadow: var(--focus) }`. Never remove focus without replacing it.
- Prefer `color-mix(in srgb, var(--c) 30%, var(--ld-board))` for tints derived from a token.

---

## 7. Assets and icons

- **Icons are inline SVG from one icon file, all KAITHI's own artwork.** `tools/draw_icons.py` draws every icon on a 64×64 grid (chunky two-tone shapes in `currentColor`, cut-out details) and writes `assets/icons.js` (`window.KG_ICONS`) and `lib/icons_data.php`; both are committed, so the server needs no build. `icon()` (app.js and lib/layout.php) outputs `svg.ico.ico-<name>`. Parts that move are wrapped in `g.ia` / `g.ib` / `g.ic`, and each icon's motion is in the "own icons" section at the end of style.css, played once when app.js adds `.is-anim` (pressing its button, a mouse moving onto it, the home tiles taking turns every 2.2 s). Only transform and opacity move, and nothing moves with reduced motion. Colour: each part has a slot class (`f1`-`f4` fills, `s1`-`s4` strokes); the "colour and size" section of style.css gives each icon a palette (`--i1`..`--i4`, `--io: 1` makes faded planes solid). On solid buttons (`.btn-primary`, `.btn-siren`, ...), player-colour marks and board pieces (`ico-shape-*`, `ico-pawn`) the palette is reset to `currentColor` with `--io: initial`, so the icon is two tones of the text colour. To add an icon, draw it in the script, run it, and add its motion rule. Never copy another app's icons.
- Use `icon('name', 'class', label?)` in **both** PHP (`lib/layout.php`) and JS (`assets/app.js`). It returns `<svg class="ico">` sized `1.2em`, coloured by `currentColor`, with `aria-hidden` unless you pass a label.
- Names: `game-<game>` (one per game: handcuffs, poker hand, donkey, dice, pawn), `role-raja/manthri/police/kallan`, `pawn`, `star`, `shape-0..3` (each pawn colour also has a shape), `dice`, `trophy`, `lock`/`unlock`, and the controls `mic`, `mic-off`, `volume(-off)`, `headphones`, `hang-up`, `minimize`, `maximize`, `close`, `home`, `world`, `users`, `whatsapp`, `download`, `android`, `bell`, `info`.
- Each game has its own colour too: `--g-<game>` tokens and a `.gt-<game>` class that sets `--g`. The home tile, the set-up pop-up, the top-bar badge and the round game button all use it.
- Emoji stay only where they are content: chat reactions, system chat lines, medals in result text. The tab bar keeps its own inline SVG (`tab_icon()`).
- If an emoji or icon carries meaning, its button gets an `aria-label` without the emoji.
- App icons and the OG image are **generated** by `php tools/make_icons.php` and `php tools/make_og.php`. Don't hand-edit the PNGs.
- **Sound effects** are recorded CC0 samples in `assets/sfx/*.mp3`. They are listed in `SFX` inside `Sound` in `assets/app.js`, and their sources and sizes are in `AUDIO.md`.
  - Each event gets 1 to 3 takes, a ±4% pitch change, a rate limit, and a limit of 8 voices.
  - Call `Sound.play('<event>', { delay })`. Never call `new Audio()` from game code.
  - To add a sound:
    1. process it with the game-asset-pipeline skill (`process_sfx.py`);
    2. add the takes to `SFX`;
    3. add a row to `AUDIO.md`.
  - Only sounds that are free for commercial use with no credit required (CC0 or the Pixabay/Mixkit licences).
- **Themes:** open (file `opening.mp3`), win, lose, start and caught are recorded CC0 pizzicato tunes, listed in `MUSIC` and played at true pitch. The Web Audio synth versions in `THEMES` are only stand-ins until the files load. Theme names win over effect names in `Sound.play`, so an effect must never reuse a theme name: the game sheet uses `sheet-open` and `sheet-close`. An owner can override one by dropping a file into `assets/sounds/` and listing it in `sounds.json` (see that folder's README.txt).
- **Move weight:** in Ludo and Thaayam, `Feel` (in app.js) plays `step` for each square. A capture adds a board shake, a ring at the pawn and a buzz. A pawn reaching home adds sparks.
  - With reduced motion the movement is skipped but the sound stays.
- **Script errors:** a script error shows the error card (`showErrorCard`, `.err-card`), with Reload, Copy details and Close. Network refusals stay as toasts.
- There is no CDN for our own files. Hostinger serves them directly, and the service worker caches them by `ASSET_VERSION`.
- **Clean-room rule:** never copy another app's name, logo, board art, pawns, dice, sounds or coins (Ludo King included). Rebuild the mechanics and draw your own art.

---

## 8. From a Figma design to code: checklist

1. Map every colour, size, radius and shadow in the frame to an existing token. Add a token only when no role fits, then check its contrast.
2. Build the piece as a `renderX` / `xEl()` function with `el()`, give its CSS block a prefix, and use `.is-*` for states.
3. Put every visible string in `lib/strings.php`, **in both English and Malayalam**, and use `T('key', {params})` or `TN()` for strings that contain nodes. Malayalam drafts need a native speaker's review before release.
4. Give anything that moves between updates a `data-flip` key. Wrap decorative animation in reduced-motion guards.
5. Check it at 390px and at 1440px. Tap targets must be at least 44px, and focus must be visible.
6. Bump `ASSET_VERSION`.
7. Run the tests (they need the dev server on :8080 and the DB):
   ```bash
   php tests/ludo_rules_test.php                          # and the other *_rules_test.php
   php tests/turn_test.php                                # voice relay settings (Metered) against a fake Metered on :8093
   rm -rf /tmp/kg_rl; python3 tests/ludo_api_test.py      # clear the rate limit between suites
   NODE_PATH=$(npm root -g) node tests/e2e/motion_e2e.js  # gamefeel, game_window, ludo, voice, motion
   NODE_PATH=$(npm root -g) node tests/e2e/voice_recover_e2e.js # 4 phones at once, rejoin, reload, mic lost, dropped, unreachable
   NODE_PATH=$(npm root -g) node tests/e2e/handfit_e2e.js # Rummy and Kazhutha hands fit at 320x568 to 390x844
   NODE_PATH=$(npm root -g) KG_ALL=1 node tests/e2e/boardfit_e2e.js # Throw and "This is the Kallan" on screen for every seat
   NODE_PATH=$(npm root -g) node tests/e2e/uiaudit_e2e.js # every screen: tap size, contrast, names, overflow (KG_LANG=ml too)
   rm -rf /tmp/kg_rl; SEED=1 python3 tests/bots_play_test.py   # bots play every game to the end: no leaks, scores add up, rematch
   NODE_PATH=$(npm root -g) node tests/e2e/play_all_e2e.js # every game played to the result card on 4 screen sizes
   rm -rf /tmp/kg_rl; python3 tests/bots_online_test.py   # Play online: 20 s search, computer players fill seats and play
   NODE_PATH=$(npm root -g) node tests/e2e/online_bots_e2e.js # the same on a phone, plus screen kept on and app feel
   ```
8. Never commit `config.php` or `.dev-admin.txt`.
9. Game music: `Sound.music('cards' | 'dice' | null)` is called on every render (idempotent). Step it back with `Sound.duck(reason, level)` (`call`, `min`; tunes duck it themselves). The sound button cycles `on → fx → off` (`data-step`); never add another round button to the room's top bar: at 390 px it squeezes the game name out.
10. **No echoes.** Your own action's sound plays in `act()` on the press; the poll cue (`cue()`) only sounds moves made by *other* seats (`pr.turn_seat !== me`). Any button or card with its own sound carries `data-sfx`, so the global tap click skips it. When another player's move and "your turn" land together, the move plays first and the chime 350 ms later.
11. **Toasts:** one at a time (a new one replaces the old), `pointer-events: none`, fade out with `.is-out`.
12. **Phone held sideways:** `turnPhone()` in app.js shows `.turn-card` when a coarse-pointer screen is in landscape (from `screen.orientation`, never the window shape, which flips when the keyboard opens).
13. The service worker only reloads the page on a real update (`controllerchange` when the page already had a controller). Never reload on the first install: it threw new players back to the start.
14. **Ambience:** `Sound.ambience(true|false)` is called on every render (idempotent): on in the lobby, game and result, off when the room is gone. Scenes live in `AMB_SCENES` (bed + spaced calls); bed files carry a baked crossfade and their exact length goes in `AMB_LEN`. It sits under the music and follows the music switch.
15. **Computer players** (`lib/bots.php`): open tables search for real players for `BOT_WAIT_SECONDS`, then `bot_fill()` seats bots (`players.is_bot`). A bot's turn timer is `BOT_THINK_SECONDS` via `turn_secs()`, so a game's timeout move is its move; give a game a real bot move where the timeout move is a penalty (Rummy: `rm_bot_turn`). Any new turn timer must use `turn_secs($room, $seat)`. Bots are never away and a table with no humans closes.
16. **App feel** (shell.js, every page): the screen is kept on with the Screen Wake Lock (taken again on return and on tap); the UI is not selectable and has no long-press menu, typing fields and `.msg-body` are. Anything tappable needs a pressed state.
17. **Hidden voice bar:** open tables hide `#voice`; anything placed in the room grid must not depend on the voice row existing (see the `.voice[hidden]` rules).
