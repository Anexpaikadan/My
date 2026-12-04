# KAITHI sound effects

All 59 files in `assets/sfx/` are cut from four **Kenney** packs, which are **CC0 1.0** (public domain).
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

### Board-animation sounds (v38)

Added for the board animations, from the same CC0 Kenney packs (hashes checked against the mirror's manifest), with
the same processing. **Total:** 165,886 bytes raw → **50,473 bytes** shipped.

| File | Pack | Original file | Max length | Peak | Raw bytes | Shipped bytes |
|---|---|---|---|---|---|---|
| `board-1.mp3` | Kenney Casino Audio | `chips-stack-3.ogg` | 0.4 s | -6 dB | 7,203 | 3,387 |
| `board-2.mp3` | Kenney Casino Audio | `chips-stack-1.ogg` | 0.4 s | -6 dB | 6,469 | 2,133 |
| `chit-3.mp3` | Kenney RPG Audio | `bookFlip3.ogg` | 0.55 s | -4 dB | 9,077 | 2,133 |
| `cuffs.mp3` | Kenney RPG Audio | `metalLatch.ogg` | 0.3 s | -4 dB | 10,208 | 2,551 |
| `flick-1.mp3` | Kenney Casino Audio | `card-shove-1.ogg` | 0.18 s | -6 dB | 10,690 | 1,924 |
| `flick-2.mp3` | Kenney Casino Audio | `card-shove-2.ogg` | 0.18 s | -6 dB | 10,445 | 1,924 |
| `flick-3.mp3` | Kenney Casino Audio | `card-shove-3.ogg` | 0.18 s | -6 dB | 9,948 | 1,924 |
| `flip-1.mp3` | Kenney Casino Audio | `card-slide-4.ogg` | 0.22 s | -8 dB | 7,912 | 2,342 |
| `flip-2.mp3` | Kenney Casino Audio | `card-slide-5.ogg` | 0.22 s | -8 dB | 9,180 | 2,342 |
| `nudge-1.mp3` | Kenney Casino Audio | `dice-grab-1.ogg` | 0.45 s | -10 dB | 10,278 | 4,223 |
| `nudge-2.mp3` | Kenney Casino Audio | `dice-grab-2.ogg` | 0.45 s | -10 dB | 11,437 | 4,223 |
| `stamp-1.mp3` | Kenney RPG Audio | `bookPlace1.ogg` | 0.3 s | -2 dB | 9,901 | 2,760 |
| `stamp-2.mp3` | Kenney RPG Audio | `bookPlace3.ogg` | 0.3 s | -2 dB | 9,570 | 2,551 |
| `sweep-1.mp3` | Kenney Casino Audio | `card-slide-8.ogg` | 0.5 s | -4 dB | 9,863 | 4,641 |
| `sweep-2.mp3` | Kenney Casino Audio | `card-shove-4.ogg` | 0.5 s | -4 dB | 10,875 | 4,641 |
| `whoosh-1.mp3` | Kenney RPG Audio | `cloth2.ogg` | 0.35 s | -8 dB | 11,787 | 3,387 |
| `whoosh-2.mp3` | Kenney RPG Audio | `cloth4.ogg` | 0.35 s | -8 dB | 11,043 | 3,387 |

### Music

Processed with `process_sfx.py` at 96 kbps (music, not effects).

| File | Pack | Original file | Max length | Peak | Raw bytes | Shipped bytes |
|---|---|---|---|---|---|---|
| `win.mp3` | Kenney Short Music Jingles | `jingles_PIZZA02.ogg` | 3 s | -2 dB | 16,360 | 12,270 |
| `lose.mp3` | Kenney Short Music Jingles | `jingles_PIZZA07.ogg` | 3 s | -2 dB | 19,137 | 16,658 |
| `start.mp3` | Kenney Short Music Jingles | `jingles_PIZZA10.ogg` | 3 s | -2 dB | 14,004 | 10,389 |
| `caught.mp3` | Kenney Short Music Jingles | `jingles_PIZZA04.ogg` | 3 s | -2 dB | 11,052 | 7,568 |
| `opening.mp3` | Kenney Short Music Jingles | `jingles_PIZZA12.ogg` | 3 s | -3 dB | 15,969 | 12,583 |

### Game music (v39)

Two loops from the CC0 **OpenGameArt music** mirror on GitHub (`zuujis-cc0/opengameart-music`; hashes checked
against its manifest). Both are made to loop: each is an exact number of bars, and its end runs into its start.
Encoded mono, 44.1 kHz, MP3 64 kbps, with a gain so they sit at about the same loudness.

| File | Used for | Track, author | Original file | Loop | Raw bytes | Shipped bytes |
|---|---|---|---|---|---|---|
| `assets/music/bgm-cards.mp3` | Rummy, Kazhutha, Kallan-Police | "A Respectable Amount of Bounce" by Some Weirdo | `a_respectable_amount_of_bounce_0.ogg` | 76.8 s, about 100 bpm, mellow | 3,102,269 | 614,861 |
| `assets/music/bgm-dice.mp3` | Ludo, Thaayam | "Amusement Park Stage" by MintoDog | `amusement_park_stage_bpm150_0.ogg` | 64.0 s, 150 bpm, bright | 1,911,748 | 512,461 |

Credit is not required (CC0); we name the authors here anyway.

**Loop seams (checked v42).** Measured at the loop point (last sample before against first sample after, and the
level 0.5 s each side) with a seam preview of 6 s either side:
- `bgm-dice`: clean as shipped.
- `bgm-cards`: the source file itself jumps 0.058 at its seam (a click; a normal step is 0.021 at the 99th
  percentile). Re-encoded with `atrim=0:76.8`, a 5 ms fade-in and a 5 ms fade-out and `volume=5.3dB`: the jump is
  now 0.002, level -20.2 dB before the seam and -18.2 dB after. A 5 ms dip is far too short to hear.

**To replace them with your own tracks:** the Suno prompts (two designed loops, cards 96 bpm, dice 136 bpm, both D
major) are kept outside the repo; cut the loop body with the game-asset-pipeline skill's `find_loop.py`, then
update `BGM` (`file`, `len`) in `assets/app.js` and this table.

**How it plays** (`Sound.music()` in `assets/app.js`):
- only while a game is being played: not in the lobby, and it fades out on the result card as the win or lose tune plays;
- only the current game's track is loaded, when the game starts (decoded in memory, about 13 MB at most);
- loops on the exact bar length from the first real sample, so the MP3's padding never makes a gap;
- level 0.3 of the effects (the dice loop a little lower); it fades in over about 2 s;
- steps back: to 20% while a tune plays (start, caught), to 45% in a voice call, to 50% while the game is minimised to chat;
- stops with the app in the background, like every other sound.

**The sound button has three steps**, like a phone's ringer: sound and music → music off (effects only) → silent →
back to sound and music. The icon shows the step (speaker, crossed note, crossed speaker) and a short message
says what the tap did. Both choices are remembered (`kg_sound`, `kg_music`).

### Kerala ambience (v43)

Seven CC0 recordings from the **OpenGameArt sound-effect** mirror on GitHub (`zuujis-cc0/opengameart-sound-effect`;
SHA-256 of every original checked against its manifest). They are in `assets/ambience/`, mono 44.1 kHz MP3 64 kbps.
This is a second source next to the Kenney packs most effects come from.

| File | Original (OpenGameArt page) | Author | Cut | Level (mean / peak) | Raw bytes | Shipped bytes |
|---|---|---|---|---|---|---|
| `amb-cicada.mp3` | `082526-cicadasounds2_0.ogg` ([cicada sounds](https://opengameart.org/content/cicada-sounds)) | syncopika | 5 to 32 s, 24 s loop, 3 s equal-power crossfade baked in, high-pass 250 Hz | -27 / -11.4 dB | 2,003,460 | 192,514 |
| `amb-rain.mp3` | `amb_rain2.ogg` ([AMB Rain Loop 2](https://opengameart.org/content/amb-rain-loop-2)) | Kresiek The Furry | 512 to 552 s (the calmest stretch: no peaks over -5 dB), 36 s loop, 4 s crossfade, band 100 Hz to 11 kHz | -25 / -4.6 dB | 19,002,081 | 288,644 |
| `amb-frog-1.mp3` | `croak_01_0.mp3` ([Frog Croaks](https://opengameart.org/content/frog-croaks)) | EZduzziteh | 0.63 s | peak -3 dB | 13,246 | 5,686 |
| `amb-frog-2.mp3` | `croak_02.mp3` (same page) | EZduzziteh | 0.19 s | peak -3 dB | 3,547 | 2,133 |
| `amb-frog-3.mp3` | `croak_03.mp3` (same page) | EZduzziteh | 0.78 s | peak -3 dB | 16,532 | 6,731 |
| `amb-frog-4.mp3` | `croak_04.mp3` (same page) | EZduzziteh | 0.37 s | peak -3 dB | 8,083 | 3,596 |
| `amb-crow-1.mp3` | `crow_0.ogg` ([Crow](https://opengameart.org/content/crow)) | fvcalderan | 0.58 s | peak -3 dB | 9,910 | 5,268 |

505,570 bytes in all. The one-shots were high-passed at 120 Hz, raised to a -3 dB peak, then trimmed to the croak
or call (10 ms windows over -40 dB) with a 5 ms fade-in and a 30 ms fade-out. The frog recordings were very quiet
(-50 dB), so their hiss came up with them; at the ambience level it sits around -70 dB.

**Loop seams:** both beds have the crossfade baked into the file, so the end runs into the start. The jump at the
seam is smaller than an ordinary step in the sound (cicada 0.023 against a 99th-percentile step of 0.079; rain 0.031
against 0.061). Like the music, the game loops on the exact length from the first real sample.

**Scenes** (`AMB_SCENES` in `assets/app.js`), picked from the phone's clock and month when the room opens:

| Scene | When | Bed | Calls |
|---|---|---|---|
| `day` | 6:00 to 18:00 | cicadas | a crow, once or twice, every 35 to 80 s |
| `night` | 18:00 to 6:00 | cicadas at 70% | frogs, 1 to 4 croaks, every 7 to 20 s |
| `rain` | June to September, by day | rain | none |
| `rain-night` | June to September, at night | rain | frogs, 2 to 5 croaks, every 6 to 16 s |

Each call picks a random take, a ±5% pitch, a random volume and a random place left to right, so it never repeats
the same way.

**How it plays:** in the room from the lobby to the result card, at level 0.22, and at half that while game music
plays. It steps back with the music (tunes, voice call, minimised), stops with the app in the background, and
follows the sound button's music step: "music off" turns the ambience off too. Only the current scene's files
load. Tests: `tests/e2e/ambience_e2e.js` (18 checks); `window.KG_AMB_SCENE` picks a scene for a test.

## How the game plays them (`Sound` in `assets/app.js`)

- **Loading:** the files load and decode after the player's first tap (browsers block audio before that).
- **Several takes:** each event has one to three takes, and the same take never plays twice in a row.
  Each play also varies the pitch by ±4%.
- **Limits:**
  - each sound has a rate limit (for example, `tick` 300 ms, `step` 60 ms, `sweep` 300 ms);
  - the deal's `flick` is cut to 0.2 s so a whole hand dealt 45 ms apart stays under the voice limit;
  - at most 8 sounds play at once.
- **Hidden tab:** audio pauses when the tab is hidden.
- **Fallback:** until a file has decoded, a short synth tone plays in its place.
- **Music:** the opening, win, lose, start and caught tunes are recorded tunes from Kenney's **Short Music Jingles** pack (CC0).
  All five are pizzicato (plucked strings) versions, so they sound like one set.
  The notes below were read from the files by pitch analysis:
  - win: tune 02, a whole-tone run up C–D–E–F♯–G♯–A♯;
  - lose: tune 07, a slow chromatic fall F–E–E♭–D;
  - start: tune 10, a quick climb D–E–F♯–G;
  - caught: tune 04, a two-note leap up A → F♯, a "gotcha!";
  - opening: tune 12, D–C♯–B♭, then up to F–E.
  - The opening tune plays on the first tap of a visit, which is also when the files start loading.
    So it is asked for first, and the first tap waits up to 1.5 s for it; if it still hasn't arrived, the synth stand-in plays.
  - All five play at their true pitch, without the ±4% change the effects get.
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
| New round, reduced motion | `deal`; in Kallan-Police, `chit` (with motion, the animation sounds below replace these) |
| Cards dealt (Rummy, Kazhutha) | `flick` as each card leaves the deck, then `fan` as the hand opens |
| A card turns over (a Rummy deck draw) | `flip` at the moment it turns |
| A Kazhutha trick leaves the table | `sweep` |
| Kallan-Police chits dealt | `whoosh` as each chit spins out, `chit` as it lands |
| The arrest stamp | `stamp` as it hits; then `cuffs` if caught, or two `whoosh` as the thief hops away |
| A Ludo or Thaayam game starts | `board` twice as the squares ripple out, `step` as each pawn drops in |
| Your throw (Ludo, Thaayam) | `nudge` once, with the die's first wiggle |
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
