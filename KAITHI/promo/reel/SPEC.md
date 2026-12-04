# SPEC: KAITHI Reel, storyline A "One link, game night"

GOAL:    a viewer in a WhatsApp group thinks "we could do this tonight" and remembers the link.
OUTPUT:  HyperFrames, 1080 x 1920, 30 fps.
TIME:    20 s x 30 = 600 frames. Music: KAITHI's own dice-game loop, 150 bpm = 12 frames a beat, a bar = 1.6 s.
         Music enters at 1.6 s; every scene starts on a beat (2.0, 5.2, 8.0, 10.4, 12.8, 15.6, 17.2).
LOOK:    the app's own palette. Grounds are flat brand colours, one per world: amber #f2a53a (the chat, the
         claim), WhatsApp-invite green #187a42 (the lobby), then each game's own colour from the app: Ludo
         #ff5fa2, Rummy #ff4d57, Kallan-Police #3d7bff, gold #d9a42b for the win, navy #0a0e18 for the end card.
         Each ground carries its game's icon, 1300 px, ink at 10%, cropped off the edge, turning 4°/s.
         Type: Poppins 800 for titles (84 to 104 px), ink #1a1206 on bright grounds (contrast 4.8:1 or more),
         Noto Sans Malayalam 700 for the Malayalam names (56 to 70 px).
         The medium is the real app on a phone: a 768 px wide screen panel, 10 px #05070c bezel, 44 px corners,
         shadow 0 30 60 rgba(0,0,0,.35). Screens are real recordings at 3x (1170 x 2532), shown at 1.97 to 3.5x
         their phone size.
SAFE:    every word and every screen inside x 120 to 888, y 288 to 1248 (Reels, Shorts, TikTok).
OBJECTS: chat bubbles (white, and dark for the reply) with sender names; the real "Invite on WhatsApp" button
         (screenshot); a pointing hand (Tabler icon) 110 px; the real lobby, Ludo, Rummy, Kallan-Police and
         result screens; the real app icon (K in a gold ring with a chain).
MOTION:  arrivals expo.out 0.35 to 0.45 s; camera power2.inOut 0.4 to 0.5 s; exits power3.in 0.25 s (whips with
         20 px blur); springs back.out(1.6) for the button only; titles per word, blur 6 px to 0 in 0.13 s,
         0.067 s apart, then dead still.
SHOTS:
  0.0-2.0   hook (amber). Frame 0: "Ludo tonight?" bubble from Biju. 0.5 the reply "Room link?" from Devu.
            0.95 the real Invite on WhatsApp button springs up; the hand flies in and taps it at 1.5; the button
            zooms through to fill the frame green (1.55 to 1.95). Sound: two message pops, tap, whoosh.
  2.0-5.2   lobby (green, floods to Ludo pink at 4.3). The real lobby fills: Biju, Chinnu, then Devu, and the
            game starts by itself (1.5x speed). Title "Friends join / from the link". The camera pulls back
            from the player list to the whole board as it builds. Then "Ludo / ലൂഡോ". Sound: join pops, the
            game's start tune, board clatter.
  5.2-8.0   Ludo (pink). Match cut on the same framing; Anu throws, taps the glowing pawn, it hops 3 squares;
            the camera eases in on the board. Whip out left. Sound: dice shake and land, tap, 3 steps, whoosh.
  8.0-10.4  Rummy (red). Whip in from the right; Start, the deal flies out and the hand fans open; the camera
            moves to the hand. Whip out up. Sound: tap, a flick per card, the fan, whoosh.
  10.4-12.8 Kallan-Police (blue). Rises in; Devu, the Police, taps Arrest on Chinnu; the stamp and handcuffs
            land; the camera punches in on the stamp. Dip cut. Sound: tap, stamp, cuffs.
  12.8-15.6 Win (gold). The real result: trophy, "You win!", confetti. The payoff, at normal speed. The screen
            carries away as amber floods in. Sound: the game's win tune.
  15.6-17.2 Claim (amber). "Make a room." "Share the link." "Play." one line per beat. Sound: a tick per line.
  17.2-20.0 End card (navy). The app icon slams down like the arrest stamp, "KAITHI" wipes in, "കൈതി", the five
            game names, then the link kaithi.daybill.online as an amber button, held 1.4 s. Sound: stamp.
BANNED:  everything in spec.md's default list; product UI tilted in 3D; a fake screen; a fake button label
         ("Share on WhatsApp": the real one says "Invite on WhatsApp"); click rings; titles drifting after
         they land; the logo docked in a corner; scores shown as 0 to 0 in the win shot (cropped out).
QA:      0.0 (thumbnail: the bubble reads alone), 1.7 (zoom through), 3.3 (three players in), 4.6 (board
         built, pink), 6.6 (pawn mid-hop), 9.0 (deal), 11.3 (stamp), 13.6 (trophy), 17.0 (three lines),
         19.5 (end card), all at phone width.
