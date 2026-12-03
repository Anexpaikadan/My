# KAITHI updates, step by step

Each step was built, tested and saved as its own version, so any one of them can be looked at or undone on its own.
The newest steps are at the top.

## Game-app feel (versions 29 to 33)

### Step 4: banners and the result card (v32, v33)
- **Banners during a game:** "Game on!", "Game 2 of 3" and "Your turn!" sweep across the middle of the screen in
  the game's colour.
  - Each one holds for a moment, then sweeps off.
  - They never block a tap, and two never land on top of each other.
- **End of the game:**
  - The winner sees a gold trophy pop in over spinning light rays, with "You win!".
  - Everyone else sees a silver medal and "Good game!".
  - The ranking rows slide in one by one and the scores count up.
  - This plays once, not again every time the screen refreshes.
- **Fixed:** the first turn of every game used to be silent. It now plays the turn sound and shows "Your turn!".
- **Fixed:** on a first visit, the page reloaded itself a moment after arriving, because the offline-support worker
  was installing. Now only a real update ("Update now") reloads the page.

### Step 3: screen changes like an app (v31)
- **Sliding screens:** moving between screens now slides.
  - The old screen sinks back and the new one slides in.
  - Going back to the menu slides the other way.
- **Flying icon:** when you start a game, its icon flies from the set-up pop-up into the game room's top bar.
- **Game name from the start:** the room's top bar shows the game's icon and name from the first moment, instead of
  "Loading…".

### Step 2: the game menu comes alive (v30)
- **The menu builds itself in:**
  - the KAITHI title drops in;
  - the five game tiles pop in one after another;
  - the bottom bar slides up.
- **Idle life:** each game's icon bobs gently on its own beat.
- **3D tiles:** tiles have a 3D edge in their own colour and press down when tapped, like a real button.

### Step 1: a splash screen (v29)
- **The splash:** opening the app shows the five game icons and the KAITHI title building itself letter by letter,
  with a bar while the sounds load, then a pulsing **Tap to play** button.
- **No waiting for sound:** the sounds load during the splash, so the opening tune plays the instant you tap.
- **Never in the way:**
  - a tap at any moment goes straight to the menu;
  - it shows once per visit, not on every reload.

### For every step
- **Reduced motion:** with "reduce motion" switched on in the phone's settings, the screens appear without movement.
  The sounds still play.
- **Speed:** on a simulated mid-range phone, the splash and the menu animation ran at a steady 60 frames a second.
- **Tests:** a new test file, `tests/e2e/gamefeel_e2e.js`, checks all of this on every change (18 checks). All the
  older tests pass too.

## Sound (versions 24 to 28)

- **v28:** all five tunes (opening, start, caught, win, lose) are now pizzicato (plucked strings).
- **v27:**
  - a recorded opening tune;
  - fixed: the game pop-up played the whole opening theme instead of a short pop.
- **v26:** recorded game-start and "caught" tunes.
- **v25:** recorded win and lose music.
- **v24:**
  - recorded sound effects for every action;
  - capture and pawn-home effects;
  - the friendly error card.
