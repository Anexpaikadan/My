# KAITHI sound effects

All 42 files in `assets/sfx/` are cut from four **Kenney** packs, which are **CC0 1.0** (public domain).
They are free for commercial use and need no credit. We credit Kenney here anyway.
We took the files from the CC0 mirror on GitHub (`opengameart-kenney-sound-effect`) and checked their hashes,
because kenney.nl and the other sound sites are blocked from the build machine.

No sounds come from Ludo King or any other game.

## How the files were processed

We used the `game-asset-pipeline` skill (`process_sfx.py`) on each file:

- trim the silence at the start;
- cut to a maximum length, with a short fade at the end;
- normalise to the peak level for that sound;
- mono, 44.1 kHz, MP3 at about 64 kbps.

**Total size:** 375,971 bytes raw (OGG) → **127,826 bytes** shipped (MP3).

| File | Pack | Original file | Max length | Peak | Raw bytes | Shipped bytes |
|---|---|---|---|---|---|---|
| `bad.mp3` | Kenney Interface Sounds | `error_006.ogg` | 0.4 s | -4 dB | 8,288 | 3,805 |
| `capture-1.mp3` | Kenney Casino Audio | `chips-collide-1.ogg` | 0.35 s | -1 dB | 6,356 | 1,924 |
| `capture-2.mp3` | Kenney Casino Audio | `chips-collide-3.ogg` | 0.35 s | -1 dB | 6,301 | 1,715 |
| `card-draw-1.mp3` | Kenney Casino Audio | `card-slide-1.ogg` | 0.45 s | -4 dB | 8,833 | 4,223 |
| `card-draw-2.mp3` | Kenney Casino Audio | `card-slide-2.ogg` | 0.45 s | -4 dB | 9,042 | 4,223 |
| `card-draw-3.mp3` | Kenney Casino Audio | `card-slide-3.ogg` | 0.45 s | -4 dB | 9,164 | 4,223 |
| `card-pick-1.mp3` | Kenney Casino Audio | `card-slide-6.ogg` | 0.3 s | -10 dB | 8,780 | 2,969 |
| `card-pick-2.mp3` | Kenney Casino Audio | `card-slide-7.ogg` | 0.3 s | -10 dB | 9,580 | 2,969 |
| `card-play-1.mp3` | Kenney Casino Audio | `card-place-1.ogg` | 0.45 s | -3 dB | 9,624 | 4,223 |
| `card-play-2.mp3` | Kenney Casino Audio | `card-place-2.ogg` | 0.45 s | -3 dB | 8,046 | 3,805 |
| `card-play-3.mp3` | Kenney Casino Audio | `card-place-3.ogg` | 0.45 s | -3 dB | 11,503 | 4,223 |
| `chit-1.mp3` | Kenney RPG Audio | `bookFlip1.ogg` | 0.55 s | -4 dB | 18,248 | 5,059 |
| `chit-2.mp3` | Kenney RPG Audio | `bookFlip2.ogg` | 0.55 s | -4 dB | 12,393 | 4,014 |
| `close.mp3` | Kenney Interface Sounds | `close_002.ogg` | 0.25 s | -8 dB | 14,752 | 2,551 |
| `deal.mp3` | Kenney Casino Audio | `card-shuffle.ogg` | 1.4 s | -4 dB | 30,002 | 11,746 |
| `denied.mp3` | Kenney Interface Sounds | `error_004.ogg` | 0.25 s | -5 dB | 6,393 | 1,297 |
| `dice-shake-1.mp3` | Kenney Casino Audio | `dice-shake-1.ogg` | 0.9 s | -5 dB | 19,388 | 7,776 |
| `dice-shake-2.mp3` | Kenney Casino Audio | `dice-shake-2.ogg` | 0.9 s | -5 dB | 19,976 | 7,776 |
| `die-land-1.mp3` | Kenney Casino Audio | `die-throw-1.ogg` | 0.6 s | -2 dB | 8,410 | 3,596 |
| `die-land-2.mp3` | Kenney Casino Audio | `die-throw-2.ogg` | 0.6 s | -2 dB | 9,824 | 5,059 |
| `die-land-3.mp3` | Kenney Casino Audio | `die-throw-3.ogg` | 0.6 s | -2 dB | 10,018 | 5,268 |
| `fan.mp3` | Kenney Casino Audio | `card-fan-1.ogg` | 0.7 s | -4 dB | 12,489 | 6,104 |
| `good.mp3` | Kenney Interface Sounds | `confirmation_001.ogg` | 0.4 s | -4 dB | 8,968 | 2,969 |
| `maximize.mp3` | Kenney Interface Sounds | `maximize_003.ogg` | 0.3 s | -7 dB | 11,748 | 2,133 |
| `minimize.mp3` | Kenney Interface Sounds | `minimize_003.ogg` | 0.3 s | -7 dB | 11,739 | 2,342 |
| `msg-in.mp3` | Kenney Interface Sounds | `pluck_001.ogg` | 0.2 s | -9 dB | 6,317 | 1,297 |
| `msg-out.mp3` | Kenney Interface Sounds | `drop_002.ogg` | 0.2 s | -9 dB | 6,411 | 2,133 |
| `open.mp3` | Kenney Interface Sounds | `open_002.ogg` | 0.25 s | -8 dB | 14,975 | 2,551 |
| `pawn-home.mp3` | Kenney Interface Sounds | `confirmation_002.ogg` | 0.6 s | -3 dB | 14,169 | 4,850 |
| `pawn-step-1.mp3` | Kenney Casino Audio | `chip-lay-1.ogg` | 0.2 s | -9 dB | 5,720 | 1,506 |
| `pawn-step-2.mp3` | Kenney Casino Audio | `chip-lay-2.ogg` | 0.2 s | -9 dB | 6,123 | 2,133 |
| `pawn-step-3.mp3` | Kenney Casino Audio | `chip-lay-3.ogg` | 0.2 s | -9 dB | 6,327 | 2,133 |
| `tap-1.mp3` | Kenney Interface Sounds | `click_002.ogg` | 0.12 s | -12 dB | 4,275 | 670 |
| `tap-2.mp3` | Kenney Interface Sounds | `click_003.ogg` | 0.12 s | -12 dB | 4,371 | 670 |
| `tick.mp3` | Kenney Interface Sounds | `tick_002.ogg` | 0.1 s | -8 dB | 4,514 | 670 |
| `toggle.mp3` | Kenney Interface Sounds | `toggle_002.ogg` | 0.2 s | -8 dB | 8,056 | 1,715 |
| `turn.mp3` | Kenney Interface Sounds | `bong_001.ogg` | 0.4 s | -3 dB | 4,848 | 1,506 |

### Music

Processed with `process_sfx.py` at 96 kbps (music, not effects).

| File | Pack | Original file | Max length | Peak | Raw bytes | Shipped bytes |
|---|---|---|---|---|---|---|
| `win.mp3` | Kenney Short Music Jingles | `jingles_STEEL02.ogg` | 3 s | -2 dB | 21,919 | 17,599 |
| `lose.mp3` | Kenney Short Music Jingles | `jingles_STEEL07.ogg` | 3 s | -3 dB | 22,460 | 19,480 |
| `start.mp3` | Kenney Short Music Jingles | `jingles_STEEL10.ogg` | 3 s | -3 dB | 16,151 | 11,643 |
| `caught.mp3` | Kenney Short Music Jingles | `jingles_STEEL04.ogg` | 3 s | -2 dB | 14,951 | 11,643 |
| `opening.mp3` | Kenney Short Music Jingles | `jingles_STEEL12.ogg` | 3 s | -3 dB | 18,971 | 16,031 |

## How the game plays them (`Sound` in `assets/app.js`)

- **Loading:** the files load and decode after the player's first tap (browsers block audio before that).
- **Several takes:** each event has one to three takes, and the same take never plays twice in a row.
  Each play also varies the pitch by ±4%.
- **Limits:**
  - each sound has a rate limit (for example, `tick` 300 ms and `step` 60 ms);
  - at most 8 sounds play at once.
- **Hidden tab:** audio pauses when the tab is hidden.
- **Fallback:** until a file has decoded, a short synth tone plays in its place.
- **Music:** the opening, win, lose, start and caught tunes are recorded tunes from Kenney's **Short Music Jingles** pack (CC0).
  All five are steel-drum versions, so they sound like one set. We picked them by pitch analysis:
  - win: tune 02, rises in a major key;
  - lose: tune 07, falls in a minor key;
  - start: tune 10, a quick run up D–E–F♯ that lands on G;
  - caught: tune 04, a three-note drop of about nine semitones, the "busted!" sting;
  - opening: tune 12, a gentle rising five-note welcome.
    It plays on the first tap of a visit, which is also when the files start loading.
    So the game is asked for it first and waits up to 1.5 s for it; if it still hasn't arrived, the synth stand-in plays.
  - They play at their true pitch, without the ±4% change the effects get.
  - The old synth tunes play only until the files have loaded.
- **No synth themes left:** every theme is recorded; the synth versions are only stand-ins until the files load.
- **Owner override:** a file listed in `assets/sounds/sounds.json` replaces any theme, the win and lose tunes included.

| Event | Sound |
|---|---|
| Throw pressed | `dice`, then `land` when the die stops |
| Ludo or Thaayam pawn moves | `step` for each square it passes |
| Capture | `capture`, with a board shake, a ring at the pawn, and a buzz |
| Pawn reaches home | `home`, with a burst of sparks in the pawn's colour |
| Rummy draw | `draw` |
| Rummy discard, Kazhutha card | `play` |
| Rummy card picked | `pick` |
| New round | `deal`; in Kallan-Police, `chit` |
| Refused action | `denied`, and the button shakes |
| Minimise or open the game | `minimize` / `maximize` |
| Game sheet opens or closes | `sheet-open` / `sheet-close` (files `open.mp3` / `close.mp3`) |
| Any other button | `tap` |
| Chat sent / received | `msg-out` / `msg-in` |
| Sound turned on | `toggle` |
| You win the game | `win` (music) |
| You lose the game | `lose` (music) |
| First tap of a visit | `open` (music, `opening.mp3`) |
| A game starts | `start` (music) |
| The Police catches the Kallan | `caught` (music) |

When the phone asks for reduced motion, the sounds still play but the shake, ring and sparks are skipped.
