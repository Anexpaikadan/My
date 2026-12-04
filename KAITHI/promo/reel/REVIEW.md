# KAITHI Reel: review notes

**Output:** `renders/kaithi-reel-final.mp4`. Not in git (it is ignored); `npm run render:final` rebuilds it.
- Video: 1080x1920, 30 fps, H.264, 20.0 s, 4.6 MB.
- Audio: AAC, 48 kHz stereo.

## What it is
Storyline A, "One link, game night":
- A WhatsApp-style chat asks for a room link.
- The Invite button is tapped and zooms to fill the frame.
- Friends join the lobby.
- Quick shots of Ludo, Rummy and Kallan-Police, then the win.
- Three lines: "Make a room. / Share the link. / Play."
- End card with the URL.

Every game shot is a real recording of the app (Playwright, 1170x2532), not a mock-up. The music is the game's
own dice loop at 150 bpm, and the scene cuts sit on its beats. The sound effects are the game's own CC0 sounds,
timed to the recorded moments (`assets/rec/marks.json`).

## Creative calls
- Shots are framed tight inside a phone panel and pushed in on the moment that matters: the joined count, the
  pawn hop, the dealt hand, the Kallan's card being stamped, the trophy.
- Each game has its own colour (taken from the game tiles), and its title is shown in English and Malayalam.
- The win shot is cropped above the score rows: the recorded game ended 0 to 0, which would look odd.
- Not built: storyline B (the Kallan-Police reveal as a mini-thriller) and C (a Malayalam voice-over tour).
  Both are in `../STORYLINES.md`.

## What was checked
- `hyperframes check`: passes with no errors or warnings. There is one info note: the camera zoom overflows the
  panel, which is on purpose.
- Frames were looked at for every scene, in the snapshots and in the final render.
- Sound was measured, not heard:
  - integrated loudness -14.0 LUFS (the Reels and Shorts level);
  - true peak -2.0 dBFS;
  - loudness range 5.4 LU.

## How the sound reaches -14 LUFS
1. `tools/fx_level.py` makes the Reel's own copies of the game's effects. It raises each one so its loudest
   50 ms sits at about -14 dB RMS. It never lowers a sound, and the game's own files are not changed.
2. The music plays at 0.7. A volume lane dips it about 5 dB under the busy moments: the Ludo dice and hop, the
   Rummy deal, and the three ticks.
3. `tools/loudness.sh` adds 4.4 dB of gain and a fast limiter. The limiter takes about 3 dB off the hits.

Before step 1, most taps, pawn steps, card flicks and ticks were 4-9 dB under the music. After it, the
measurement shows them at or above it.

## Weakest points
- **Mix not heard:** the balance between effects and music was set by measurement. The limiter works hardest on
  the first tick (about 5 dB). Listen on a phone speaker before posting.
- **Ludo shot:** the app's own "Your turn!" banner crosses the board during the hop.
- **Kallan-Police push-in:** it shows a cut-off line of text ("…is worth 100 points") at the top.
- **Not tested on a real phone feed:** text sizes were checked at 360 px wide, but the video has not been watched
  inside the Instagram app.
