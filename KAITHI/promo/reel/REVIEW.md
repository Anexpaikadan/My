# KAITHI Reel: review notes

**Output:** `renders/kaithi-reel.mp4`. Not in git (it is ignored); `npm run render` rebuilds it.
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
  - integrated loudness -17.3 LUFS;
  - true peak -1.1 dBFS;
  - the only gap is 0.1 to 0.5 s, between the first two chat sounds.

## Weakest points
- **Loudness:** Reels and Shorts normalise to about -14 LUFS, so this plays a little quiet next to other clips.
  To fix it, raise the music volume in `tools/build.py` or add a loudness pass on export.
- **Ludo shot:** the app's own "Your turn!" banner crosses the board during the hop.
- **Kallan-Police push-in:** it shows a cut-off line of text ("…is worth 100 points") at the top.
- **Not tested on a real phone feed:** text sizes were checked at 360 px wide, but the video has not been watched
  inside the Instagram app.
