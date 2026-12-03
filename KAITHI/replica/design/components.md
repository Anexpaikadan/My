# KAITHI components: game window, game bubble, group view (2026-12-03)

Tokens live in `assets/style.css` (`:root`). New tokens: `--bubble`, `--bubble-bg`, `--bubble-ring`,
`--bubble-mine`, `--bubble-mine-ink`, `--bubble-urgent`, `--bubble-urgent-ink`, plus Ludo's `--ld-sq`, `--ld-board`.

## Game window
  what      the game (lobby, table, results) filling the room, under the top bar and voice bar
  states    open (default), minimised (hidden; the group view shows instead)
  control   top-bar button: "▁" Minimize game ↔ "▢" Open the game (aria-label says which)
  behaviour pops up by itself when a game starts; remembered per room for the browser session
  a11y      real <button>, keyboard: Tab + Enter, focus ring = --focus

## Game bubble (minimised game)
  size      --bubble 64px, round, fixed on the left edge, 40% down; drag up/down (position remembered)
  content   game icon (👑 🃏 🫏 🎲 🏁) + seconds left; lobby: players joined (3/4); finished: 🏆
  label     small pill under it: "Your turn!", whose turn it is, "Waiting", "Results"
  states    idle      bg --bubble-bg, text --ink, ring --bubble-ring (gold)
            your turn bg --bubble-mine (amber), text --bubble-mine-ink, pulsing glow (off with reduced motion)
            urgent    ≤ 5 s on your turn: bg --bubble-urgent (red), text white
            focus     --focus ring
  behaviour tap = open the game; a drag of 8 px or more moves it and does not open
  a11y      <button> with a full label ("Ludo: Your turn! 14s. Tap to open the game."), reachable by Tab
  sound     your-turn sound + vibration still play while minimised (existing cue)

## Group view (minimised)
  layout    top bar → voice/call bar → chat filling the rest (max 760 px, centred on desktop)
  parts     messages, emoji row, text box (or quick phrases on open tables), voice bar: join / mute / leave
  rules     messages keep clear of the bubble (left padding --bubble + 24 px); unread count off (chat is open)

## Contrast (WCAG)
  bubble text #ece6d6 on #1a2438      12.45:1  pass (4.5)
  your-turn text #1a1206 on #f2a53a    9.02:1  pass (4.5)
  urgent text #ffffff on #c42f37       5.51:1  pass (4.5)
  ring #d9a42b vs page #0a0e18         8.54:1  pass (3, non-text)
  urgent fill #c42f37 vs chat #121a2a  3.16:1  pass (3, non-text)

## Motion
| what | how | time |
| --- | --- | --- |
| card or pawn moves | FLIP on `data-flip` keys (`Motion.after`) | 420ms `--ease` |
| new element | scale .6 → 1 with a fade | 240ms |
| new screen (status, round, scored) | stage children rise in, staggered 45ms | 320ms |
| Ludo move | hop along the path cells (`data-k`) | 110ms per square |
| die throw | tumble through faces, then the result | 480ms |
| minimise | stage shrinks toward the left, then the bubble pops in | 200 + 280ms |
| your turn | the banner pops and the bubble pulses | 380ms, loop 1.1s |
| chat, toast | slide or rise in | `--t-med` |
| win | confetti, winner's phone only | ~2s |
All of it is skipped under `prefers-reduced-motion: reduce`.
