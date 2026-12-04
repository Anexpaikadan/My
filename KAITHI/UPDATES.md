# KAITHI updates, step by step

Each step was built, tested and saved as its own version, so any one of them can be looked at or undone on its own.
The newest steps are at the top.

## Play online with computer players, and an app that feels like an app (version 55)

- **Play online never leaves you waiting.** Tap Play online and KAITHI looks for real players for 20 seconds (the
  lobby counts down). Whoever came in that time plays together, and computer players take the empty seats: 3 real
  players and 1 computer player, for example. Computer players have Kerala nicknames and a **Computer** tag. They take
  about 2 seconds a turn, play real Rummy (they keep melds and make correct shows), and say "Good game" at the end.
  When the last real player leaves, the table closes.
- **The board was cut off on open tables.** Open tables have no voice bar, and the game area shrank to a thin strip
  without it: the board was hidden on phones and the chat panel sat in the wrong place on laptops. Fixed, including
  the minimised game.
- **The screen stays on** while KAITHI is open, and comes back on after you switch apps and return. (Low battery mode
  can still turn it off; that is the phone's choice.)
- **Feels like an app, not a web page:** no pull-down-to-refresh or bouncing page, no double-tap zoom, no text
  selection or long-press menus on buttons, cards and boards (typing fields and chat messages still allow them).
  Round buttons, voice chips, chits and board squares now sink a little when pressed, like the big buttons, and
  Android phones give a tiny buzz on every tap.
- **Server update needed:** run `migrations/006_bots.sql` once in phpMyAdmin (adds the computer players).

## Every game played to the end, and fairer results (version 54)

All five games were played start to finish by test players, again and again: 65 full matches with random moves,
10 more where every player just waits for the timer, players leaving in the middle, and every game also played on
screens from a small 320-wide phone to a laptop. The scores, the turns, the timers and Rematch all worked, and no
player could ever see another player's hidden cards or chits. One thing on the result card was wrong and is fixed:

- **Ties.** When two or more players finish with the same score, the card now says they **share the win**, and they
  all get the gold medal. Before, it named only one of them as the winner.
- **Players who left.** Someone who left the game can no longer be shown as the winner. They now appear at the end
  of the list with a dash instead of a medal.

## A relay for voice calls: Metered TURN (version 53)

Some mobile networks can't connect two phones directly, so those players couldn't hear each other. KAITHI can now
use a Metered TURN relay for exactly those calls.

- **To switch it on:** make a free account at metered.ca, open TURN Server, and put your app name and API key in
  `config.php`: `'metered' => ['app' => 'yourapp', 'api_key' => 'YOUR_KEY'],`. SETUP.md has the steps.
- **Safe:** the API key stays on the server. Phones only get the relay addresses and a login for them.
- **Light:** the server asks Metered once an hour, not on every call. Phones still talk directly whenever they can, so
  the relay only carries the calls that need it.
- **Never in the way:** if Metered is down, the last good relay list is used for up to a day, and with no list at all
  calls still start the old way.
- **Developer page:** a new **Voice relay** line says "Metered (API key) ✓", "Not set" or "Not working", with a note
  saying what to fix.

## Voice chat that fixes itself (version 52)

The group call was tested hard: four phones joining at the same moment, leaving and coming straight back, a reload
mid-call, two people leaving and rejoining together, the game starting during the call. Every pair connected in about
4 seconds with sound going both ways. Four things that happen on real phones were fixed:

- **The microphone stops by itself.** A phone call, a headset or the phone putting the app to sleep can take the
  microphone away, and the others then heard silence while you thought they could hear you. Now the app gets the
  microphone back by itself on the same call (no reconnecting) and says "Your microphone is back". If it can't, a
  **Mic on** button appears. If you were muted, you stay muted.
- **Cut off after being away.** If the phone was away from KAITHI too long (over 90 seconds in WhatsApp, say), the call
  dropped and you had to tap Join voice again. Now you come back into the call by yourself when you return, still
  muted if you were ("Back in voice chat"). Leaving on purpose with the hang-up button still keeps you out.
- **Gave up too early.** A connection that failed 6 times stopped trying for good. Now it keeps trying every 30
  seconds, so it comes back when the network does.
- **"Connecting…" forever.** On some mobile networks two phones can't reach each other at all. After a minute their
  chip now turns red and the player is told why: "Can't reach Biju's phone on this network. Try Wi-Fi, or ask the
  site owner to add a relay (TURN) server." Tapping the chip shows it again. The rest of the call keeps working.

## Bigger, colourful icons (version 51)

The icons are bigger and every one has its own colours now, like little stickers, instead of one plain tone.

- **Games:** silver handcuffs, white, blue and gold cards with a red heart, a grey donkey with pink ears, a white die
  and a red die, a white pawn. They sit on their coloured tiles, which are bigger too (56 px, 42 px icon).
- **Chits:** a gold crown with red gems, a parchment scroll on wooden rolls, a blue police badge with a gold star, a
  thief in a red cap with a slate mask.
- **Everything else:** a gold trophy and medal on red and blue ribbon, a green play button and tick, a blue and green
  globe, a gold bell and chat bubble, a red roof on the home, red arrows to leave, blue phones, a cyan speaker. Every
  "off" icon (mic, music, sound, ear) turns grey with a red slash, so you can see at a glance what is off.
- **Bigger everywhere:** icons in buttons and text are about 15% bigger, the round buttons' icons 28 px, the tab bar
  28 px, the chits about 20% bigger.
- Icons on the solid orange, blue, green and red buttons, and the Ludo and Thaayam pieces (which show each player's
  colour) keep one colour so they stay clear.

## KAITHI's own icons, each with its own move (version 50)

Every icon in the app is now KAITHI's own drawing, made for these games: 52 icons in one chunky, two-tone style
with cut-out details, in place of the borrowed icon packs (so the credit line on the Get-the-app page now just says
the icons are drawn for KAITHI).

- **The five games:** handcuffs with a chain (Kallan-Police), a fan of three cards with a heart (Rummy), a donkey
  with tall ears (Kazhutha), two dice (Thaayam), a pawn (Ludo).
- **Kallan-Police chits:** a crown with gems (Raja), a scroll (Manthri), a badge with a star (Police), a masked
  thief in a cap (Kallan).
- **Everything else:** dice, star, the four Ludo shapes, lock, trophy, medal, mic, speaker, music, headphones, hang
  up, phone, turn the phone, minimize, maximize, close, home, leave, play, world, chat, players, WhatsApp, share,
  copy, send, check, info, clock, download, bell.
- **Each icon moves in its own way** when you press its button (or move a mouse onto it): the cuffs swing and the
  chain hops, the cards fan out, the donkey's ears flop, the dice roll, the crown hops and its gems twinkle, the
  scroll unrolls, the badge flips, the thief's mask slides, the lock's shackle jumps, the bell rings, the clock's hand
  goes round, send flies off and back, download drops, minimize pulls its corners in, and so on. Every "off" icon
  (mic, music, sound, ear) pops its slash and shakes.
- **The home tiles take turns** doing their move every 2 seconds, one at a time, so the menu feels alive without
  getting busy.
- With "reduce motion" switched on in the phone's settings, nothing moves. Only position, size and fading are
  animated, so phones keep a smooth frame rate.

## The smallest phones too: 320×568 (version 49)

Every game now plays on a 320×568 phone (the smallest still in use, like the first iPhone SE) without scrolling to
reach a card or a button. Checked for every seat, waiting and on your turn, at 320×568, 360×640, 375×667 and 390×844.

- **Rummy and Kazhutha:** on 320 px wide phones the cards are 40 px wide, so 7 fit in a row and your hand is two rows.
  On phones 600 px tall or shorter the cards are a little shorter, the meld tip and pile captions step aside (each
  group still says "Pure sequence" or "Not a meld", and each pile keeps its note: "8s are jokers", "24 left",
  "Tap to take"). The suit (or JKR) on a card now sits in the part you can see, never under the next card.
- **Kallan-Police:** on phones 700 px tall or shorter (360×640 and 375×667 too) the police could not see every
  suspect and their "This is the Kallan" button at once. Now the chits on the table are a slim strip with the icon
  beside the name, your own chit card is smaller, and while you choose as the police it steps aside (the banner says
  "You are the Police!"). On the smallest phones each player's total sits beside their name.
- **Ludo and Thaayam:** on 320×568 the Throw button was below the chat bar. The die and Throw button are 44 px now,
  the player boxes are two lines, and the gaps are tighter. The Ludo board keeps its 238 px; the Thaayam board grew
  from 198 to 222 px.
- **Player boxes:** on 320 px wide phones the in-game player boxes drop the "Host" badge (the lobby still shows it),
  so names no longer shrink to "A...".
- **Home:** on 320×568 all five game tiles fit (the Ludo tile was half under the footer). Tiles show the icon and
  name; the set-up sheet has the description.
- **Join a room:** on 320 px phones "Make your own room instead" wrapped to two big lines and slid under the footer.
  Big buttons use a slightly smaller font there.
- **Chat reactions** fit on one row on 320 px phones.

## 360×640 phones: the whole Rummy hand too (version 48)

- **No more scrolling for Group, Ungroup and Sort on 360×640 phones.** On phones 660 px tall or shorter, the pile
  cards are a little shorter, the meld tip is one line, and the banner and the rows around the hand are a few pixels
  tighter. Every hand card and button now fits on Rummy (waiting and on your turn) and Kazhutha.
- **Player boxes no longer run off the edge** on 360 px phones (two now sit side by side), and Kazhutha's
  "Donkey points" drops to its own line instead of being cut off.
- **All 7 chat reactions show on 360 px phones.** The last one (😈) sat just past the edge of the screen; the row
  now spreads across the full width.

## Your whole hand on one screen (version 47)

- **Rummy and Kazhutha hands fit on phones without scrolling.** On an iPhone SE (375×667) you had to scroll to
  reach half your Rummy cards and the Group, Ungroup and Sort buttons; on your own turn it was worse (all 14 cards
  were below the chat bar). Even a 390×844 phone needed a scroll on your turn. Now:
  - the cards in your hand overlap a little, so 13 or 14 cards sit in two rows. Each card still shows its number
    and suit in the part you tap;
  - the cards are a bit shorter, and the player boxes are two lines instead of three;
  - Throw and Declare sit side by side, and so do Group, Ungroup and Sort;
  - on your own Rummy turn, the player boxes and the meld tip step aside (the banner says what to do).

  | Phone | Rummy, waiting | Rummy, your turn | Kazhutha |
  | --- | --- | --- | --- |
  | 390×844 | fits | fits (needed 112 px of scrolling) | fits |
  | iPhone SE (375×667) | fits (needed 212 px) | fits (needed 359 px) | fits (needed 52 px) |
  | 360×640 | cards fit; Group, Ungroup and Sort need a 43 px scroll (needed 239 px; fits from version 48) | fits (needed 386 px) | fits (needed 79 px) |

  On a 320×568 phone you still scroll. Taller phones keep the full-size cards.

## Small phones (version 46)

- **Bigger Ludo and Thaayam boards on small phones.** The board used to shrink to whatever space was left, so on
  small phones the Ludo squares were too small to tap:

  | Phone | Ludo board before | Ludo board now |
  | --- | --- | --- |
  | 360×640 | 180 px | 238 px |
  | iPhone SE (375×667) | 207 px | 248 px |
  | 320×568 | 108 px | 238 px |

  On 360×640 and up, the Throw button still fits on screen. On 320×568 you scroll a little to reach it.
- **The game name shows on the narrowest phones.** At 320 px wide it was cut to one letter ("K."). The language
  button now hides there (switch language on the home page), and the name fits.
- **More room between taps:** the chat reactions and the language button above the tab bar sit 8 px apart now.

## Easier to read and tap (versions 44 and 45)

- **No more false "something broke" card.** On some Android phones the room showed the error card for a harmless
  browser warning about resizing. The room no longer causes that warning, and the error card ignores it anyway.
- **Easier to read:**
  - the blue "Play online now" button and the red number on the Alerts tab are a little darker, so their white
    text is easy to read in sunlight;
  - the small "You", "Host" and "Away" labels in the game, the board hint, and the game window's name label are a
    little bigger (never under 12 px now);
  - a long game name in the room's top bar (Kallan-Police) goes onto two lines instead of being cut to
    "Kallan-P…", in English and Malayalam.
- **Easier to tap:** the chat reactions, the game icon in the top bar, "How it works" in the game pop-up, and the
  Police's "This is the Kallan" button are all at least 44 px now.
- **Get app page offline:** if the QR code can't load, the box shows the link in words instead of a blank square.

## Kerala ambience (version 43)

- **The sound of a Kerala evening in the room.** While you wait in the lobby and while you play, a soft background
  plays from real recordings, chosen by the time on your phone:
  - by day: cicadas, and now and then a crow;
  - at night: cicadas, and frogs croaking to each other;
  - in the monsoon months (June to September): rain, with frogs at night.
- **It stays in the background:** it's quieter than the music, drops to half when the game music plays, steps back
  in a voice call or while you chat, and stops when the app is in the background.
- **The sound button's music step turns it off too.** The messages now say "music and background".

## Smoother card-game music (version 42)

- The card-game music had a faint click every time it looped. It's gone.

## Polish from a quality check (versions 40 and 41)

- **Your own moves sound once, straight away:**
  - in Rummy and Kazhutha, drawing or throwing a card played its sound twice: once on your tap, and again when the
    server confirmed the move. Now it plays once, the moment you tap;
  - the generic button click no longer plays on top of a card's own sound.
- **Other players' moves sound right:**
  - when someone else draws in Rummy, you hear a draw, not a card being thrown;
  - when their throw makes it your turn, you hear their card land, then your turn chime a moment later. Before, the
    chime replaced the card sound.
- **Phone held sideways:** the room is made for an upright phone, and sideways the board was hidden under the chat.
  Now a card asks you to turn the phone upright, and the game keeps going meanwhile. Desktop windows are not affected,
  and opening the keyboard to chat doesn't trigger it.
- **Messages at the bottom of the screen** (the small pop-up notes) no longer block taps on the button under them,
  show one at a time, and fade out instead of vanishing.
- **Music loads earlier:** the game's music now loads while everyone waits in the lobby, not at the moment the game
  starts.

## Game music (version 39)

- **Music while you play:** each game now has a background tune that loops without a gap.
  - Rummy, Kazhutha and Kallan-Police: a mellow, laid-back tune.
  - Ludo and Thaayam: a bright, bouncy tune.
- **It stays out of the way:**
  - it plays quietly under the sound effects;
  - it fades in after the game-start tune, and fades out for the win or lose tune;
  - it gets quieter while a tune plays, while you're in a voice call, and while the game is minimised to the chat;
  - there's no music in the waiting room, or while the app is in the background.
- **Turning it off:** the sound button now has three steps, like a phone's ringer: **sound and music → music off
  (sound effects stay on) → everything off**, then back to the start. A short message says which step you're on, and
  your choice is remembered.
- **Source:** two free tracks from OpenGameArt, public domain (free for commercial use, no credit needed). About 1.1 MB
  together, and each one loads only when its game starts.

## Board animations (versions 34 to 38)

### Step 5: sounds for the board animations (v38)
Every board animation now has its own recorded sound, timed to land with the movement:
- **Dealing (Rummy, Kazhutha):** a card flick for each card as it leaves the deck, then the hand fans open.
- **Drawing:** a card drawn from the deck snaps as it turns over.
- **Kazhutha:** a finished trick sweeps off the table.
- **Kallan-Police:**
  - each chit swishes as it spins out, and lands with a paper flick;
  - the arrest stamp lands with a thud, then handcuffs click if the Kallan is caught, or the thief swishes away twice
    as they hop off.
- **Ludo and Thaayam:**
  - the board pieces clatter in as the squares ripple out, and each pawn clicks down as it drops into place;
  - when it's your throw, the die gives one soft rattle with its first wiggle. It doesn't keep rattling.
- **Reduced motion:** with no animation there is nothing to time the sounds to, so the game plays the single deal or
  chit sound it played before.
- **Source:** 17 new recordings from the same free Kenney packs as the other sounds (public domain, free for
  commercial use, no credit needed). Together they add about 50 KB.

### Step 4: Thaayam and Ludo boards (v37)
- **The board builds itself in:** at the start of a game the squares ripple out from the centre, then the pawns drop
  into place.
- **Thaayam pawns hop:** a Thaayam pawn now hops square by square to where it lands, like a Ludo pawn, and the step
  sound plays for each square.
- **"Your throw":** the die wiggles every few seconds when it is your turn to throw.
- **Movable pawns bob:** in Thaayam, the pawns you can move bob gently, as they already did in Ludo.

### Step 3: Kallan-Police (v36)
- **Chits are dealt:** at the start of each round the chits fly out from the middle of the table, spinning, one to
  each player.
- **The arrest stamp:** when the police guess, a stamp slams down on the guessed player: handcuffs if caught, a cross
  if not.
  - Caught: the chit shakes.
  - Missed: the thief's chit hops away.

### Step 2: Rummy and Kazhutha cards (v35)
- **Dealing:** a new hand is dealt from the deck face down, and each card turns over as it lands.
- **Drawing:** a card drawn from the deck arrives face down and turns over in your hand.
- **Throwing:** a card someone else discards flies in from their name to the open pile, and lands at a slight angle
  like a real card.
- **Kazhutha:**
  - a card played by another player flies from their name onto the table;
  - when a trick is done, its cards fly off the table (to whoever has to pick them up after a cut) instead of
    vanishing.

### Step 1: the motion engine (v34)
- The behind-the-scenes engine the other steps use: things can enter from a given place, turn over, spin, and leave
  towards a given place.

### For every step
- **Reduced motion:** with "reduce motion" on, the boards simply appear as they are.
- **Speed:** on a simulated phone (4× slower processor), the Ludo board's 225 squares ripple in at a steady 60 frames
  a second. The one slow frame (about 130 ms) is the board being drawn at the start of the game, and it is just as
  slow with all animation off.
- **Tests:** a new test file, `tests/e2e/boardfx_e2e.js`, checks the deal, draw, throw, trick, chits, stamp, board
  ripple, die nudge and pawn hop (16 checks). All the older tests pass too.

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
