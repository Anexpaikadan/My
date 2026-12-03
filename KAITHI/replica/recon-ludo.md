# Recon: Ludo for KAITHI

Date: 2026-12-03. Slice: classic 4-colour Ludo as a fifth game inside KAITHI's rooms
(private WhatsApp rooms, "Play online" open tables, chat and voice already exist).

## 1. Scope

| question | answer |
| --- | --- |
| app, platform | KAITHI web app / installable PWA (Android, iPhone, desktop browsers) |
| slice | one Ludo game, 2–4 players, in the existing room → lobby → game → result → rematch loop |
| who for | Kerala friend groups on WhatsApp who already know Ludo from phone apps |

Ludo is a public-domain game (a 19th-century simplification of the Indian game Pachisi).
The **rules** are free to use. What popular Ludo apps own and we do **not** take: their name/logo,
board art, dice and pawn graphics, sounds, animations, coins/shop, and their exact screen layouts.

## 2. Sources

| source | URL | what it gives | used how |
| --- | --- | --- | --- |
| Wikipedia: Ludo | https://en.wikipedia.org/wiki/Ludo | standard rules, board, common variants | rules |
| Wikipedia: Pachisi | https://en.wikipedia.org/wiki/Pachisi | origin, Indian rule traditions | background |
| Play Store / App Store listings of popular Ludo apps | (search "Ludo" in the stores) | which options players expect: 2/3/4 players, star safe squares, quick mode, online with friends | expectations only, no assets |
| KAITHI's own Thaayam (`lib/thaayam_rules.php`, `lib/thaayam.php`) | in this repo | a working dice + pawn race engine on the same room/turn/timer helpers | engine to reuse |
| the owner, as a player | — | which house rules their gang plays | open questions in §9 |

The URLs were not opened in this session: the network here blocks outside sites. The rules below are
the widely published standard ones; the open questions in §9 cover where groups differ.

## 3. Rules (standard, as the server will enforce them)

- **Board**: 15×15 cross. Four coloured yards in the corners, a 52-square shared track round the cross,
  a 5-square coloured home column per colour, and the home triangle in the middle.
- **Players**: 2–4. Two players sit opposite (red vs yellow-style diagonal), 3 leave one corner empty.
- **Pawns**: 4 each, start in the yard.
- **Dice**: one die, 1–6. A **6** brings a pawn out onto its start square.
- **Moving**: a pawn moves the number thrown, clockwise, 51 track squares, then up its own home column (5),
  then home. **Home needs an exact throw.** Path length from start to home: 57 steps.
- **Extra throw**: on a 6, on a capture, and on bringing a pawn home.
  **Three 6s in a row**: the turn ends and the third 6 is not played.
- **Capture**: landing on a single opponent pawn sends it back to its yard.
- **Safe squares**: each colour's start square and the four star squares (8 in all). No captures there.
- **No legal move**: the turn passes. **One legal move**: played automatically after a short pause.
- **Win**: first to bring all 4 pawns home. Others keep playing for 2nd and 3rd places (or stop: §9).
- **Timer**: 20 s per action like Thaayam; a missed turn auto-throws and auto-moves; players who left get 3-second auto-moves.

## 4. Screen inventory (inside KAITHI)

| ID | screen | how you get there | purpose | key components | states |
| --- | --- | --- | --- | --- | --- |
| L1 | Home: game picker tile | index.php | pick Ludo, 2/3/4 players, 1/3 games | game tile, choice chips, Create | default, selected |
| L2 | Lobby | room.php (waiting) | existing lobby, Ludo name + rules summary | seat list, invite, Start now | 1/4…4/4, host vs guest |
| L3 | Ludo table | room.php (playing) | the game | board (SVG/CSS grid), 4 yards, pawns, die button, turn banner, player strip with timers, voice bar, chat | my turn: throw; my turn: choose pawn (movable pawns glow); others' turn; no move; three 6s; capture; pawn home; player left/away; mobile 390 px; reduced motion |
| L4 | Game result | room.php | places 1–4, points, next game countdown | rank list | win (my phone), lose |
| L5 | Final results | room.php (finished) | totals, rematch, share | rank list, rematch, WhatsApp share | host / not host |
| L6 | Play online | index.php → Online | quick match into an open Ludo table | quick-match button | searching, seated |

## 5. User flows

```
F-L1 Friends play Ludo from a WhatsApp link
     L1 pick Ludo → Create → share on WhatsApp → friends join (L2) → full: starts → L3 … → L4 → L5 → Rematch
     clicks for the host: 3 (Ludo tile, Create, Share) — same as the other games
     edge: 3 players (one corner empty), host starts early with 2, someone leaves mid-game, refresh mid-turn

F-L2 One turn
     L3 tap die → (6? pawn out / extra throw) → tap a glowing pawn → it moves → capture / home → extra throw or next player
     happy path: 2 taps per turn, 1 tap when only one pawn can move (auto)
     edge: no legal move, three 6s, exact-throw-only near home, double tap on die, timeout

F-L3 Stranger match
     L6 Play online → Ludo → open table → auto-start → L3 (quick chat only, no voice)
```

## 6. Components

| component | variants / states | screens | new or reuse |
| --- | --- | --- | --- |
| Ludo board | 2/3/4 colours, rotated so my colour is bottom-left | L3 | **new** (SVG, own drawing) |
| Pawn | 4 colours; idle, movable (glow), moving, captured, home; stacked count badge | L3 | new, same idea as Thaayam pawns |
| Die | idle, rolling (respects reduced motion), result, disabled | L3 | reuse Thaayam die |
| Turn banner, timer, player strip | mine / theirs / away / left | L3 | reuse |
| Result + final rank list, rematch | | L4, L5 | reuse |
| Game tile on home | | L1 | reuse |
| Voice bar, chat drawer | | L2–L5 | reuse |

Colours: four player colours as new tokens (`--ludo-1`…`--ludo-4`), picked to keep 3:1 against the board
and readable for colour-blind players (each yard also gets a shape mark, not colour alone).

## 7. Data model (inferred, fits the existing tables)

```
rooms.game        add 'ludo' to the enum                          confidence: high
game_states.state JSON per round, like Thaayam:
                  {sides: {seat: corner}, pawns: {seat: [p0,p1,p2,p3]},   -1 yard, 0..56 path, 57 home
                   die: int|null, sixes: 0..2, must_move: bool,
                   finished: [seats in order], last: {seat, from, to, captured}}
                                                                   confidence: high (same shape as Thaayam)
rounds            one per Ludo game; turn_seat + turn_deadline   reuse
room_players.score  points per game (e.g. 3/2/1/0 by place)       guess: confirm with owner
```

## 8. Feature matrix

Rows L01–L20 added to `replica/features.csv` (clone = `no` until built).

## 9. Open questions (house rules — defaults in bold)

1. Safe squares: **start squares + 4 star squares** / start squares only / none.
2. Capture gives an extra throw: **yes** / no.
3. Reaching home gives an extra throw: **yes** / no.
4. Do you need to capture at least once before entering the home column (like Thaayam)? **no** / yes.
5. Two of your own pawns on one square make a block opponents can't pass: **no** / yes.
6. After the winner, keep playing for 2nd and 3rd: **yes** / no (game ends at first winner).
7. Quick mode (2 pawns each, or first pawn home wins): **not now** / add as an option.

## 10. What we don't take (skip)

- Names, logos, board art, dice/pawn graphics, sounds and animations of any Ludo app.
- Coins, wagers, shop, leaderboards with real-money prizes (KAITHI is points-only).
- Other apps' players and online matchmaking network.

## 11. Size

1 new screen (L3 board) + small changes to 4 existing screens, 3 flows, 0 new tables (enum change only).
Hardest parts: (1) the board drawing and path mapping on a 15×15 grid, readable at 390 px;
(2) rule edge cases (exact throw, three 6s, extra-throw chains, auto-move with one choice) — needs a full rules test;
(3) board rotation so every player sees their colour at the bottom-left, with pawns in the right place for everyone.
**Size: S–M** (a few days), because Thaayam's engine, timers, auto-moves and views are reused.

## 12. Reference app: Ludo King (Play Store `com.ludo.king`)

Listing: https://play.google.com/store/apps/details?id=com.ludo.king — **not opened**: this session's network
blocks play.google.com. The list below is from general knowledge of its public store listing and marketing,
**not verified**; check it against the listing on your phone before relying on it. Nothing from the app
(name, crown/logo, board art, dice, pawns, sounds, coins) goes into KAITHI. We match what players can **do**.

| what players get in Ludo King (unverified) | KAITHI today / plan | row |
| --- | --- | --- |
| Play online with strangers | "Play online" quick match exists; add Ludo | L14 |
| Play with friends in a private room with a code | rooms + WhatsApp link exist | L01 |
| Voice chat with friends in private rooms | **done** (voice bar, private rooms only) | V01 |
| Chat and emoji / quick messages in game | done; strangers get quick chat only | F13, F43 |
| Play vs computer (offline) | not in KAITHI: every game needs people | L22 |
| Local pass-and-play on one phone | not in KAITHI | L23 |
| Quick mode (faster game) | planned as an option | L20 |
| Team-up mode (2 vs 2) | not planned | L24 |
| 5–6 player board | not planned (4 max) | L25 |
| Snakes & Ladders as a second game | separate game, not part of Ludo | L26 |
| Themes / board skins | KAITHI has one night theme | L27 |
| Coins, bets, shop, ads | **skip**: KAITHI is points-only, no ads | L21 |

### What KAITHI already does better for a WhatsApp gang
- No install or sign-up: a WhatsApp link opens the room in the browser; the app install is optional.
- Malayalam throughout, and four Kerala games next to Ludo in the same room (rematch into another game later).
- No coins, ads or betting pressure.

### Worth adding (beyond the plan above)
1. **Play vs computer** (L22): fills a room with bots so 1–3 friends can still start. The auto-move code for
   players who left is half of a bot already. Biggest win.
2. **Quick mode** (L20): 2 pawns each, games of 5–8 minutes. Matters on phones.
3. **Team-up 2 vs 2** (L24): fits voice chat well; small rule change (partners sit opposite, a team wins together).
